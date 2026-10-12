import networkx as nx
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from ortools.constraint_solver import routing_enums_pb2
from ortools.constraint_solver import pywrapcp

from app.models.models import (
    Location, RoadEdge, Vehicle, MovementPlan, PlanLeg, SupplyClass, StockLevel
)
from app.services.dos_engine import dos_engine

class RoutingOptimizer:
    """
    Multimodal tactical routing and allocation optimizer:
    - Builds dynamic weighted road network with speed and terrain risk penalties.
    - Resolves multi-mode routing (Heavy/Medium Trucks, Helicopters, Porter columns).
    - Allocates vehicles and generates Movement Plans prioritized by DoS severity.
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

            # Edge cost = travel_time_hours + (risk_penalty_weight * risk_score)
            travel_time_hours = edge.length_km / max(10.0, edge.base_speed_kph)
            # Risk penalty adds artificial delay to discourage hazardous roads
            risk_penalty = edge.risk_score * 5.0
            total_cost = travel_time_hours + risk_penalty

            G.add_edge(
                edge.from_node,
                edge.to_node,
                id=edge.id,
                name=edge.name,
                length_km=edge.length_km,
                base_speed_kph=edge.base_speed_kph,
                travel_time_h=travel_time_hours,
                risk_score=edge.risk_score,
                weight=total_cost,
                max_load=edge.max_vehicle_load
            )
            G.add_edge(
                edge.to_node,
                edge.from_node,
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

    def generate_movement_plan(
        self,
        db: Session,
        target_locations: Optional[List[str]] = None,
        urgency_filter: str = "all", # "all", "critical_only"
        closed_edge_ids: Optional[List[str]] = None,
        disabled_modes: Optional[List[str]] = None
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
            and (target_locations is None or item["location_id"] in target_locations)
        ]

        # If planner explicitly requested specific target locations and they have no urgent deficit,
        # schedule standard scheduled maintenance replenishment (7 days of demand)
        if target_locations and len(items_to_resupply) == 0:
            for item in dos_results:
                if item["location_id"] in target_locations and item["location_type"] == "forward_post":
                    copy_item = dict(item)
                    copy_item["recommended_resupply_qty"] = round(copy_item["daily_demand_p50"] * 7.0, 1)
                    items_to_resupply.append(copy_item)

        if urgency_filter == "critical_only":
            items_to_resupply = [item for item in items_to_resupply if item["severity"] == "CRITICAL"]

        # Sort: CRITICAL first, then WARNING, then by DoS ascending
        priority_rank = {"CRITICAL": 0, "WARNING": 1, "WATCH": 2, "OK": 3}
        items_to_resupply.sort(key=lambda x: (priority_rank.get(x["severity"], 4), x["dos_p50"]))

        G = self.build_network_graph(db, closed_edges=closed_edge_ids)
        available_vehicles = db.query(Vehicle).filter(Vehicle.status == "idle").all()

        # Group resupply demands by post
        plan = MovementPlan(
            status="draft",
            created_by="Predictive Logistics Optimizer (OR-Tools / GIS)",
            created_at=datetime.utcnow(),
            total_risk_score=0.0,
            total_cost=0.0,
            notes=f"Auto-generated plan prioritizing {len(items_to_resupply)} replenishment demands."
        )
        db.add(plan)
        db.flush()

        plan_legs = []
        assigned_vehicles = set()
        depart_base_time = datetime.utcnow() + timedelta(hours=2)

        for item in items_to_resupply:
            dest_id = item["location_id"]
            qty = item["recommended_resupply_qty"]
            class_id = item["class_id"]

            # Choose source depot (default depot_base_1 or depot_bravo)
            source_id = "depot_bravo" if item["altitude_m"] > 3500 else "depot_base_1"

            # Check if road route exists in graph
            road_accessible = nx.has_path(G, source_id, dest_id) if source_id in G and dest_id in G else False

            selected_mode = "truck"
            vehicle_candidate = None

            if not road_accessible or "truck" in disabled_modes:
                # Road severed! Failover to Air or Porter
                if "helicopter" not in disabled_modes:
                    selected_mode = "helicopter"
                    # Find helicopter vehicle
                    vehicle_candidate = next((v for v in available_vehicles if v.type == "helicopter" and v.id not in assigned_vehicles), None)
                elif "mule_porter" not in disabled_modes:
                    selected_mode = "mule_porter"
                    vehicle_candidate = next((v for v in available_vehicles if v.type == "mule_porter" and v.id not in assigned_vehicles), None)
            else:
                # Road accessible
                selected_mode = "truck"
                vehicle_candidate = next((v for v in available_vehicles if v.type == "truck" and v.id not in assigned_vehicles), None)

            # Fallback vehicle candidate
            if not vehicle_candidate:
                # Use standard fleet assignment
                vehicle_candidate = next((v for v in available_vehicles if v.type == selected_mode), None)
                if not vehicle_candidate and available_vehicles:
                    vehicle_candidate = available_vehicles[0]

            # Calculate transit time, ETA and risk
            if selected_mode == "truck" and road_accessible:
                path = nx.shortest_path(G, source_id, dest_id, weight="weight")
                total_transit_h = sum(G[path[i]][path[i+1]]["travel_time_h"] for i in range(len(path)-1))
                max_leg_risk = max((G[path[i]][path[i+1]]["risk_score"] for i in range(len(path)-1)), default=0.1)
            elif selected_mode == "helicopter":
                # Direct air distance approx 60-120 km at 180 kph
                total_transit_h = 1.2
                max_leg_risk = 0.35  # Weather/mountain air turbulence risk
            else:
                # Mule porter trail
                total_transit_h = 12.0
                max_leg_risk = 0.20

            eta = depart_base_time + timedelta(hours=total_transit_h)

            leg = PlanLeg(
                plan_id=plan.id,
                from_location_id=source_id,
                to_location_id=dest_id,
                class_id=class_id,
                quantity=qty,
                mode=selected_mode,
                vehicle_id=vehicle_candidate.id if vehicle_candidate else None,
                depart_time=depart_base_time,
                eta=eta,
                risk_score=round(max_leg_risk, 2)
            )
            plan_legs.append(leg)
            if vehicle_candidate:
                assigned_vehicles.add(vehicle_candidate.id)

        db.add_all(plan_legs)
        plan.total_risk_score = round(sum(leg.risk_score for leg in plan_legs) / max(1, len(plan_legs)), 2)
        plan.total_cost = round(sum(leg.quantity * 2.5 for leg in plan_legs), 1)
        db.commit()
        db.refresh(plan)

        return plan

routing_optimizer = RoutingOptimizer()
