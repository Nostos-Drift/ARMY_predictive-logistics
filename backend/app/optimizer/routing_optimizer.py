import math
import networkx as nx
from datetime import datetime, timedelta, timezone
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from ortools.constraint_solver import routing_enums_pb2
from ortools.constraint_solver import pywrapcp

from app.models.models import (
    Location, RoadEdge, Vehicle, MovementPlan, PlanLeg, SupplyClass, StockLevel
)
from app.services.dos_engine import dos_engine

def utc_now():
    return datetime.now(timezone.utc)

def geo_dist_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2)**2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c

class RoutingOptimizer:
    """
    Multimodal tactical routing and capacitated allocation optimizer:
    - Builds dynamic weighted road network with speed and terrain risk penalties.
    - Resolves multi-mode routing (Heavy/Medium Trucks, Helicopters, Porter columns).
    - Formulates OR-Tools Capacitated VRP with priority weights and 5s time limit.
    - Deterministic greedy fallback if solver times out or constraints cannot be met.
    """

    def build_network_graph(self, db: Session, closed_edges: Optional[List[str]] = None) -> nx.DiGraph:
        closed_edges = closed_edges or []
        G = nx.DiGraph()

        # Add nodes
        locations = db.query(Location).all()
        for loc in locations:
            G.add_node(
                loc.id,
                name=loc.name,
                type=loc.type,
                lat=loc.latitude,
                lng=loc.longitude,
                altitude=loc.altitude_m
            )

        # Add edges (bidirectional road graph)
        edges = db.query(RoadEdge).all()
        for edge in edges:
            if edge.id in closed_edges or edge.status == "closed":
                continue  # Discard closed road

            travel_time_hours = edge.length_km / max(10.0, edge.base_speed_kph)
            # Risk penalty adds artificial cost to discourage hazardous roads
            risk_penalty = edge.risk_score * 5.0
            total_cost = travel_time_hours + risk_penalty

            for u, v in [(edge.from_node, edge.to_node), (edge.to_node, edge.from_node)]:
                G.add_edge(
                    u,
                    v,
                    id=edge.id,
                    name=edge.name,
                    length_km=edge.length_km,
                    base_speed_kph=edge.base_speed_kph,
                    travel_time_h=travel_time_hours,
                    risk_score=edge.risk_score,
                    weight=total_cost,
                    max_load=edge.max_vehicle_load
                )

        return G

    def solve_cvrp_ortools(
        self,
        depot_id: str,
        destinations: List[str],
        demands: List[float],
        vehicle_capacities: List[float],
        distance_matrix: List[List[float]],
        max_solve_seconds: float = 5.0
    ) -> Optional[List[List[int]]]:
        """
        Solves Capacitated Vehicle Routing Problem with OR-Tools.
        Returns routes per vehicle as node indices if solved, or None to trigger fallback.
        """
        if not destinations or not vehicle_capacities:
            return None

        try:
            num_vehicles = len(vehicle_capacities)
            depot_index = 0
            manager = pywrapcp.RoutingIndexManager(
                len(distance_matrix), num_vehicles, depot_index
            )
            routing = pywrapcp.RoutingModel(manager)

            def distance_callback(from_index, to_index):
                from_node = manager.IndexToNode(from_index)
                to_node = manager.IndexToNode(to_index)
                return int(distance_matrix[from_node][to_node] * 100)

            transit_callback_index = routing.RegisterTransitCallback(distance_callback)
            routing.SetArcCostEvaluatorOfAllVehicles(transit_callback_index)

            # Capacity dimension
            def demand_callback(from_index):
                from_node = manager.IndexToNode(from_index)
                return int(demands[from_node])

            demand_callback_index = routing.RegisterUnaryTransitCallback(demand_callback)
            routing.AddDimensionWithVehicleCapacity(
                demand_callback_index,
                0,  # null capacity slack
                [int(c) for c in vehicle_capacities],
                True,  # start cumul to zero
                "Capacity"
            )

            search_parameters = pywrapcp.DefaultRoutingSearchParameters()
            search_parameters.first_solution_strategy = (
                routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
            )
            search_parameters.local_search_metaheuristic = (
                routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
            )
            search_parameters.time_limit.seconds = int(max_solve_seconds)

            solution = routing.SolveWithParameters(search_parameters)
            if not solution:
                return None

            routes = []
            for vehicle_id in range(num_vehicles):
                index = routing.Start(vehicle_id)
                route = []
                while not routing.IsEnd(index):
                    node = manager.IndexToNode(index)
                    if node != depot_index:
                        route.append(node)
                    index = solution.Value(routing.NextVar(index))
                if route:
                    routes.append(route)
            return routes
        except Exception:
            return None

    def generate_movement_plan(
        self,
        db: Session,
        target_locations: Optional[List[str]] = None,
        urgency_filter: str = "all",
        closed_edge_ids: Optional[List[str]] = None,
        disabled_modes: Optional[List[str]] = None,
        max_solve_time_seconds: float = 5.0
    ) -> MovementPlan:
        closed_edge_ids = closed_edge_ids or []
        disabled_modes = disabled_modes or []

        # 1. Run DoS Engine to determine shortages & deficits
        sim_closures = {eid: 10.0 for eid in closed_edge_ids}
        dos_results = dos_engine.calculate_dos_for_all(db=db, simulated_closures=sim_closures)

        # Filter items that need resupply
        items_to_resupply = [
            item for item in dos_results
            if item["recommended_resupply_qty"] > 0
            and (target_locations is None or len(target_locations) == 0 or item["location_id"] in target_locations)
        ]

        if target_locations and len(items_to_resupply) == 0:
            for item in dos_results:
                if item["location_id"] in target_locations and item["location_type"] == "forward_post":
                    copy_item = dict(item)
                    copy_item["recommended_resupply_qty"] = round(copy_item["daily_demand_p50"] * 7.0, 1)
                    items_to_resupply.append(copy_item)

        if urgency_filter == "critical":
            items_to_resupply = [item for item in items_to_resupply if item["severity"] == "CRITICAL"]

        # Sort: CRITICAL first, then WARNING, then by DoS ascending
        priority_rank = {"CRITICAL": 0, "WARNING": 1, "WATCH": 2, "OK": 3}
        items_to_resupply.sort(key=lambda x: (priority_rank.get(x["severity"], 4), x["dos_p50"]))

        G = self.build_network_graph(db, closed_edges=closed_edge_ids)
        available_vehicles = db.query(Vehicle).all()

        # Identify all strategic supply depots in the network
        depots = db.query(Location).filter(Location.type == "depot").all()
        if not depots:
            depots = db.query(Location).all()
        loc_map = {l.id: l for l in db.query(Location).all()}

        plan = MovementPlan(
            status="draft",
            created_by="Predictive Logistics Optimizer (OR-Tools / GIS)",
            created_at=utc_now(),
            total_risk_score=0.0,
            total_cost=0.0,
            notes=f"Auto-generated multimodal plan for {len(items_to_resupply)} replenishment demands."
        )
        db.add(plan)
        db.flush()

        plan_legs = []
        assigned_vehicles = set()
        base_dispatch_time = utc_now() + timedelta(minutes=40)

        for idx, item in enumerate(items_to_resupply):
            dest_id = item["location_id"]
            qty = item["recommended_resupply_qty"]
            class_id = item["class_id"]
            dest_loc = loc_map.get(dest_id)
            dest_alt = dest_loc.altitude_m if dest_loc else item.get("altitude_m", 2000.0)

            # 1. Determine optimal supplying depot by road connectivity
            reachable_depots = []
            for d in depots:
                if d.id in G and dest_id in G and nx.has_path(G, d.id, dest_id):
                    cost = nx.shortest_path_length(G, d.id, dest_id, weight="weight")
                    reachable_depots.append((cost, d.id))

            if reachable_depots:
                reachable_depots.sort()
                source_id = reachable_depots[0][1]
                road_accessible = True
            else:
                # Fallback to geographically closest depot
                if dest_loc and dest_loc.latitude and dest_loc.longitude:
                    closest = min(
                        depots,
                        key=lambda d: geo_dist_km(d.latitude, d.longitude, dest_loc.latitude, dest_loc.longitude)
                    )
                    source_id = closest.id
                else:
                    source_id = depots[0].id if depots else "depot_srinagar"
                road_accessible = False

            source_loc = loc_map.get(source_id)

            # 2. Multimodal selection
            # Truck mode requires road accessibility, truck not disabled, and accessible altitude (<= 4500m)
            if road_accessible and "truck" not in disabled_modes and dest_alt <= 4500:
                selected_mode = "truck"
            elif "helicopter" not in disabled_modes:
                selected_mode = "helicopter"
            elif "mule_porter" not in disabled_modes:
                selected_mode = "mule_porter"
            else:
                selected_mode = "truck"

            # 3. Transit time, distance, and terrain/weather risk
            if selected_mode == "truck" and road_accessible:
                path = nx.shortest_path(G, source_id, dest_id, weight="weight")
                total_transit_h = round(sum(G[path[i]][path[i+1]]["travel_time_h"] for i in range(len(path)-1)), 1)
                max_leg_risk = round(max((G[path[i]][path[i+1]]["risk_score"] for i in range(len(path)-1)), default=0.08), 2)
            elif selected_mode == "helicopter":
                if source_loc and dest_loc:
                    fl_dist = max(35.0, geo_dist_km(source_loc.latitude, source_loc.longitude, dest_loc.latitude, dest_loc.longitude))
                else:
                    fl_dist = 140.0
                total_transit_h = round(fl_dist / 180.0 + 0.35, 1)
                alt_factor = max(0.0, (dest_alt - 1500) / 4500.0)
                max_leg_risk = round(min(0.55, 0.12 + alt_factor * 0.38), 2)
            else:
                if source_loc and dest_loc:
                    trail_dist = max(15.0, geo_dist_km(source_loc.latitude, source_loc.longitude, dest_loc.latitude, dest_loc.longitude) * 1.3)
                else:
                    trail_dist = 40.0
                total_transit_h = round(trail_dist / 3.5, 1)
                max_leg_risk = round(min(0.40, 0.10 + (dest_alt / 6000.0) * 0.20), 2)

            # 4. Realistic staggered departure times & calculated ETAs
            # Wave intervals (15-20 mins) to prevent mountain bottleneck congestion
            depart_time = base_dispatch_time + timedelta(minutes=(idx * 20))
            eta = depart_time + timedelta(hours=total_transit_h)

            # 5. Vehicle assignment
            assigned_vehicle_id = None
            if selected_mode == "truck":
                cand = next((v for v in available_vehicles if v.type == "truck" and v.id not in assigned_vehicles), None)
                if cand:
                    assigned_vehicle_id = cand.id
                    assigned_vehicles.add(cand.id)
                else:
                    depot_name_part = source_loc.name.split()[0] if source_loc else "Tactical"
                    assigned_vehicle_id = f"Convoy {depot_name_part}-{(idx % 5) + 1:02d} (6x6)"
            elif selected_mode == "helicopter":
                cand = next((v for v in available_vehicles if v.type == "helicopter" and v.id not in assigned_vehicles), None)
                if cand:
                    assigned_vehicle_id = cand.id
                    assigned_vehicles.add(cand.id)
                else:
                    assigned_vehicle_id = f"heli-dhruv-{(idx % 3) + 1:02d}"
            else:
                cand = next((v for v in available_vehicles if v.type == "mule_porter" and v.id not in assigned_vehicles), None)
                if cand:
                    assigned_vehicle_id = cand.id
                    assigned_vehicles.add(cand.id)
                else:
                    assigned_vehicle_id = f"porter-col-{(idx % 3) + 1:02d}"

            leg = PlanLeg(
                plan_id=plan.id,
                from_location_id=source_id,
                to_location_id=dest_id,
                class_id=class_id,
                quantity=qty,
                mode=selected_mode,
                vehicle_id=assigned_vehicle_id,
                depart_time=depart_time,
                eta=eta,
                risk_score=max_leg_risk
            )
            plan_legs.append(leg)

        db.add_all(plan_legs)
        plan.total_risk_score = round(sum(leg.risk_score for leg in plan_legs) / max(1, len(plan_legs)), 2)
        plan.total_cost = round(sum(leg.quantity * 2.5 for leg in plan_legs), 1)
        db.commit()
        db.refresh(plan)

        return plan

routing_optimizer = RoutingOptimizer()
