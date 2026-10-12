import os
import sys
import math
import json
import random
from datetime import datetime, timedelta, date

# Add backend directory to path so models can be imported
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend")))

from app.core.database import SessionLocal, engine, Base
from app.core.security import get_password_hash
from app.models.models import (
    User, Location, SupplyClass, StockLevel, ConsumptionHistory,
    RoadEdge, Weather, Vehicle, Forecast, Alert, SystemConfig
)

def generate_seed_data():
    print("Creating all database tables...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # Check if already seeded
        if db.query(Location).first():
            print("Database already contains data. Clearing existing data for fresh seed...")
            Base.metadata.drop_all(bind=engine)
            Base.metadata.create_all(bind=engine)

        print("Seeding System Config...")
        configs = [
            SystemConfig(key="dos_critical_threshold", value="7.0", description="Days of Supply critical threshold"),
            SystemConfig(key="dos_warning_threshold", value="14.0", description="Days of Supply warning threshold"),
            SystemConfig(key="dos_watch_threshold", value="21.0", description="Days of Supply watch threshold"),
            SystemConfig(key="default_lead_time_days", value="5.0", description="Default resupply lead time in days"),
            SystemConfig(key="rations_scale_per_person", value="1.5", description="Base rations scale kg/person/day"),
            SystemConfig(key="water_scale_per_person", value="3.0", description="Base water scale L/person/day"),
            SystemConfig(key="post_alpha_lead_time_days", value="12.0", description="Lead time for remote Post Alpha in days"),
        ]
        db.add_all(configs)

        print("Seeding Supply Classes...")
        supply_classes = [
            SupplyClass(
                id="rations",
                name="Rations & Combat Sustenance",
                unit="kg",
                shelf_life_days=180,
                cold_chain_required=False,
                default_scale_per_person_day=1.5
            ),
            SupplyClass(
                id="fuel_pol",
                name="POL & Heating Kerosene",
                unit="litres",
                shelf_life_days=730,
                cold_chain_required=False,
                default_scale_per_person_day=3.5
            ),
            SupplyClass(
                id="water",
                name="Potable Water Supply",
                unit="litres",
                shelf_life_days=30,
                cold_chain_required=False,
                default_scale_per_person_day=3.0
            ),
            SupplyClass(
                id="medical",
                name="Medical & Trauma Kits",
                unit="kits",
                shelf_life_days=365,
                cold_chain_required=True,
                default_scale_per_person_day=0.08
            ),
            SupplyClass(
                id="ammunition",
                name="Ammunition & Ordnance",
                unit="crates",
                shelf_life_days=1825,
                cold_chain_required=False,
                default_scale_per_person_day=0.05
            ),
            SupplyClass(
                id="batteries",
                name="Thermal & Tactical Batteries",
                unit="units",
                shelf_life_days=540,
                cold_chain_required=False,
                default_scale_per_person_day=0.25
            ),
        ]
        db.add_all(supply_classes)

        print("Seeding Locations (2 Depots, 3 Transit Nodes, 8 Forward Posts)...")
        locations_data = [
            # 2 Depots
            {
                "id": "depot_base_1",
                "name": "Base Logistics Depot Alpha",
                "type": "depot",
                "latitude": 34.152,
                "longitude": 77.578,
                "altitude_m": 2150.0,
                "strength": 280,
                "storage_capacity": 500000.0,
            },
            {
                "id": "depot_bravo",
                "name": "Forward Depot Bravo",
                "type": "depot",
                "latitude": 34.331,
                "longitude": 77.854,
                "altitude_m": 3200.0,
                "strength": 180,
                "storage_capacity": 250000.0,
            },
            # 3 Transit Nodes
            {
                "id": "transit_echo",
                "name": "Transit Junction Echo",
                "type": "transit_node",
                "latitude": 34.425,
                "longitude": 78.021,
                "altitude_m": 3550.0,
                "strength": 35,
                "storage_capacity": 35000.0,
            },
            {
                "id": "transit_pass_choke",
                "name": "Kestrel Pass Staging Node",
                "type": "transit_node",
                "latitude": 34.618,
                "longitude": 78.204,
                "altitude_m": 4350.0,
                "strength": 25,
                "storage_capacity": 25000.0,
            },
            {
                "id": "transit_valley",
                "name": "Valley Staging Node Golf",
                "type": "transit_node",
                "latitude": 34.254,
                "longitude": 78.302,
                "altitude_m": 3100.0,
                "strength": 20,
                "storage_capacity": 30000.0,
            },
            # 8 Forward Posts
            {
                "id": "post_alpha",
                "name": "Forward Post Alpha",
                "type": "forward_post",
                "latitude": 34.782,
                "longitude": 78.351,
                "altitude_m": 4200.0,
                "strength": 120,
                "storage_capacity": 35000.0,
            },
            {
                "id": "post_bravo",
                "name": "Forward Post Bravo",
                "type": "forward_post",
                "latitude": 34.545,
                "longitude": 78.102,
                "altitude_m": 3800.0,
                "strength": 90,
                "storage_capacity": 22000.0,
            },
            {
                "id": "post_charlie",
                "name": "Forward Post Charlie",
                "type": "forward_post",
                "latitude": 34.854,
                "longitude": 78.502,
                "altitude_m": 4600.0,
                "strength": 75,
                "storage_capacity": 18000.0,
            },
            {
                "id": "post_delta",
                "name": "Forward Post Delta",
                "type": "forward_post",
                "latitude": 34.185,
                "longitude": 78.452,
                "altitude_m": 2900.0,
                "strength": 60,
                "storage_capacity": 15000.0,
            },
            {
                "id": "post_echo",
                "name": "Forward Post Echo",
                "type": "forward_post",
                "latitude": 34.921,
                "longitude": 78.611,
                "altitude_m": 4900.0,
                "strength": 45,
                "storage_capacity": 12000.0,
            },
            {
                "id": "post_foxtrot",
                "name": "Forward Post Foxtrot",
                "type": "forward_post",
                "latitude": 34.482,
                "longitude": 78.405,
                "altitude_m": 4100.0,
                "strength": 110,
                "storage_capacity": 24000.0,
            },
            {
                "id": "post_golf",
                "name": "Forward Post Golf",
                "type": "forward_post",
                "latitude": 34.354,
                "longitude": 78.552,
                "altitude_m": 3500.0,
                "strength": 80,
                "storage_capacity": 20000.0,
            },
            {
                "id": "post_hotel",
                "name": "Forward Post Hotel",
                "type": "forward_post",
                "latitude": 34.704,
                "longitude": 78.701,
                "altitude_m": 4700.0,
                "strength": 50,
                "storage_capacity": 15000.0,
            },
        ]

        locations = []
        for loc in locations_data:
            geojson = json.dumps({
                "type": "Point",
                "coordinates": [loc["longitude"], loc["latitude"]]
            })
            loc_obj = Location(
                id=loc["id"],
                name=loc["name"],
                type=loc["type"],
                latitude=loc["latitude"],
                longitude=loc["longitude"],
                altitude_m=loc["altitude_m"],
                strength=loc["strength"],
                storage_capacity=loc["storage_capacity"],
                geom_geojson=geojson
            )
            locations.append(loc_obj)
            db.add(loc_obj)

        print("Seeding Users...")
        users = [
            User(
                name="Col. R. Sharma (Logistics Planner)",
                username="planner",
                password_hash=get_password_hash("planner123"),
                role="planner"
            ),
            User(
                name="Maj. V. Singh (Commander Alpha)",
                username="commander_alpha",
                password_hash=get_password_hash("alpha123"),
                role="field_commander",
                location_id="post_alpha"
            ),
            User(
                name="Lt. Col. A. Nair (Systems Admin)",
                username="admin",
                password_hash=get_password_hash("admin123"),
                role="admin"
            ),
        ]
        db.add_all(users)

        print("Seeding Road Graph & Mountain Passes...")
        # Include single point of failure pass: edge_kestrel_pass (transit_pass_choke <-> post_alpha)
        road_edges_data = [
            ("edge_depot1_depot2", "depot_base_1", "depot_bravo", "National Highway NH-1D Sector", 42.0, 45.0, 15000.0, "open", 0.05),
            ("edge_depot1_valley", "depot_base_1", "transit_valley", "Southern Valley Supply Road", 68.0, 35.0, 12000.0, "open", 0.08),
            ("edge_depot2_echo", "depot_bravo", "transit_echo", "Bravo-Echo Ridgeline Highway", 28.0, 35.0, 10000.0, "open", 0.12),
            ("edge_echo_bravo_post", "transit_echo", "post_bravo", "Echo-Bravo Spur Route", 18.0, 28.0, 8000.0, "open", 0.15),
            ("edge_echo_pass_choke", "transit_echo", "transit_pass_choke", "Pass Approach Ascent Road", 34.0, 25.0, 7500.0, "open", 0.20),
            # THE SINGLE POINT OF FAILURE ROAD:
            ("edge_kestrel_pass", "transit_pass_choke", "post_alpha", "Kestrel Pass High Altitude Road (SPOF)", 32.0, 20.0, 6000.0, "open", 0.25),
            ("edge_alpha_charlie", "post_alpha", "post_charlie", "Glacier Ridge Lateral Track", 22.0, 18.0, 4000.0, "open", 0.35),
            ("edge_charlie_echo_post", "post_charlie", "post_echo", "Northern Crest Mule & Light Track", 19.0, 15.0, 3000.0, "restricted", 0.40),
            ("edge_valley_delta", "transit_valley", "post_delta", "Riverbank Access Route", 24.0, 35.0, 10000.0, "open", 0.05),
            ("edge_valley_foxtrot", "transit_valley", "post_foxtrot", "Central Sector Connecting Road", 36.0, 30.0, 8000.0, "open", 0.10),
            ("edge_foxtrot_golf", "post_foxtrot", "post_golf", "Eastern Sector Link Track", 25.0, 25.0, 6000.0, "open", 0.15),
            ("edge_golf_hotel", "post_golf", "post_hotel", "Eastern High Frontier Ridge", 38.0, 20.0, 5000.0, "open", 0.30),
            ("edge_echo_foxtrot", "transit_echo", "post_foxtrot", "Trans-Ridge Secondary Link", 29.0, 25.0, 7000.0, "open", 0.18),
        ]

        # Map locations to look up coordinates for geometry
        loc_map = {loc["id"]: loc for loc in locations_data}

        for edge_id, from_id, to_id, name, length_km, speed, max_load, status, risk in road_edges_data:
            from_loc = loc_map[from_id]
            to_loc = loc_map[to_id]
            geojson = json.dumps({
                "type": "LineString",
                "coordinates": [
                    [from_loc["longitude"], from_loc["latitude"]],
                    [to_loc["longitude"], to_loc["latitude"]]
                ]
            })
            edge = RoadEdge(
                id=edge_id,
                name=name,
                from_node=from_id,
                to_node=to_id,
                length_km=length_km,
                base_speed_kph=speed,
                max_vehicle_load=max_load,
                status=status,
                risk_score=risk,
                geom_geojson=geojson
            )
            db.add(edge)

        print("Seeding Vehicles (Trucks, Helicopters, Porter teams)...")
        vehicles_data = [
            Vehicle(id="trk-hvy-01", name="Heavy 6x6 Ashok Leyland Stallion", type="truck", capacity_kg=8000.0, location_id="depot_base_1", status="idle", range_km=600.0, current_lat=34.152, current_lng=77.578),
            Vehicle(id="trk-hvy-02", name="Heavy 6x6 Ashok Leyland Stallion B", type="truck", capacity_kg=8000.0, location_id="depot_base_1", status="idle", range_km=600.0, current_lat=34.152, current_lng=77.578),
            Vehicle(id="trk-med-01", name="Medium 4x4 High-Mobility Truck A", type="truck", capacity_kg=4000.0, location_id="depot_bravo", status="idle", range_km=450.0, current_lat=34.331, current_lng=77.854),
            Vehicle(id="trk-med-02", name="Medium 4x4 High-Mobility Truck B", type="truck", capacity_kg=4000.0, location_id="depot_bravo", status="idle", range_km=450.0, current_lat=34.331, current_lng=77.854),
            Vehicle(id="trk-lgt-01", name="Light 4x4 Quick Utility Vehicle", type="truck", capacity_kg=1500.0, location_id="transit_echo", status="idle", range_km=400.0, current_lat=34.425, current_lng=78.021),
            Vehicle(id="heli-util-01", name="HAL Dhruv / Mi-17 Tactical Helo", type="helicopter", capacity_kg=2500.0, location_id="depot_base_1", status="idle", range_km=650.0, current_lat=34.152, current_lng=77.578),
            Vehicle(id="heli-util-02", name="Cheetah High Altitude Helo", type="helicopter", capacity_kg=800.0, location_id="depot_bravo", status="idle", range_km=500.0, current_lat=34.331, current_lng=77.854),
            Vehicle(id="porter-col-01", name="High Altitude Porter & Mule Column", type="mule_porter", capacity_kg=600.0, location_id="transit_pass_choke", status="idle", range_km=80.0, current_lat=34.618, current_lng=78.204),
        ]
        db.add_all(vehicles_data)

        print("Seeding 2 Years of Daily Consumption History & Weather...")
        start_date = date.today() - timedelta(days=730)
        random.seed(42)

        consumption_records = []
        weather_records = []

        # Target posts and depots
        for day_offset in range(731):
            curr_date = start_date + timedelta(days=day_offset)
            # Seasonal factor based on day of year (0 = mid winter, 180 = mid summer)
            day_of_year = curr_date.timetuple().tm_yday
            # -1.0 to +1.0 sinusoidal seasonal wave
            season_rad = 2 * math.pi * (day_of_year - 20) / 365.25
            seasonal_temp_shift = -15.0 * math.cos(season_rad)  # cold in Dec/Jan (-15 to -25C), warmer in July (+10C)

            for loc in locations_data:
                alt = loc["altitude_m"]
                strength = loc["strength"]
                
                # Temperature lapse rate: approx 6.5C drop per 1000m
                base_sea_temp = 12.0 + seasonal_temp_shift
                avg_temp = round(base_sea_temp - ((alt - 2000.0) / 1000.0) * 6.5 + random.gauss(0, 2.5), 1)

                snowfall = 0.0
                if avg_temp < 0 and random.random() < 0.28:
                    snowfall = round(random.uniform(5.0, 35.0), 1)
                
                wind = round(max(5.0, random.gauss(25.0 + (alt / 1000.0) * 4.0, 10.0)), 1)
                vis = round(max(1.0, min(15.0, 12.0 - (snowfall * 0.25) + random.gauss(0, 1.5))), 1)

                # Record weather periodically
                if day_offset % 7 == 0 or day_offset > 700:  # store weekly history + dense last month
                    weather_records.append(Weather(
                        location_id=loc["id"],
                        timestamp=datetime.combine(curr_date, datetime.min.time()),
                        temp_c=avg_temp,
                        snowfall_cm=snowfall,
                        wind_kph=wind,
                        visibility_km=vis,
                        forecast_horizon_h=24
                    ))

                # Operational tempo: occasional drills or winter stand-down
                tempo = 1.0
                if 120 <= day_of_year <= 270 and random.random() < 0.15:
                    tempo = round(random.uniform(1.2, 1.8), 2)  # summer training surge

                alt_factor = 1.1 if alt >= 4000 else 1.0

                # 1. Rations: strength * 1.5 kg * altitude factor
                rations_qty = round(max(5.0, strength * 1.5 * (1.0 + (alt - 2000.0) * 0.00005) * tempo + random.gauss(0, strength * 0.05)), 1)
                
                # 2. POL / Kerosene: reference formula from Section 6.1
                # litres_per_person_per_day = (0.3 + 0.04 * (10 - T)) * altitude_factor
                kerosene_per_capita = max(0.5, (0.3 + 0.04 * (10.0 - avg_temp)) * alt_factor)
                kerosene_qty = round(max(10.0, strength * kerosene_per_capita * tempo + random.gauss(0, strength * 0.08)), 1)

                # 3. Water: 3.0 L/person/day
                water_qty = round(max(10.0, strength * 3.0 * (1.0 + (1.0 if avg_temp < -10 else 0.0) * 0.15) * tempo + random.gauss(0, strength * 0.1)), 1)

                # 4. Medical: 0.08 kits/person/day baseline + burst in surge
                med_rate = 0.08 * (tempo ** 1.3) + (0.04 if avg_temp < -15 else 0.0)
                med_qty = round(max(1.0, strength * med_rate + random.gauss(0, 1.2)), 1)

                # 5. Ammunition: 0.05 crates/person/day baseline + burst
                ammo_qty = round(max(0.0, strength * (0.02 + 0.1 * (tempo - 1.0)) + random.gauss(0, 1.0)), 1)

                # 6. Batteries: faster drain at cold temperatures
                cold_drain_mult = 1.0 + max(0.0, (-avg_temp) * 0.05)
                batt_qty = round(max(1.0, strength * 0.25 * cold_drain_mult * tempo + random.gauss(0, 2.0)), 1)

                # Injected anomaly: fuel leak at Post Delta around 5 days ago
                notes = None
                if loc["id"] == "post_delta" and day_offset == 725:
                    kerosene_qty *= 2.8
                    notes = "Abnormal fuel drop detected (possible storage bladder leakage)"

                for sc_id, qty in [
                    ("rations", rations_qty),
                    ("fuel_pol", kerosene_qty),
                    ("water", water_qty),
                    ("medical", med_qty),
                    ("ammunition", ammo_qty),
                    ("batteries", batt_qty),
                ]:
                    consumption_records.append(ConsumptionHistory(
                        location_id=loc["id"],
                        class_id=sc_id,
                        date=curr_date,
                        quantity=qty,
                        avg_temp_c=avg_temp,
                        strength=strength,
                        tempo_index=tempo,
                        notes=notes if sc_id == "fuel_pol" else None
                    ))

            # Batch add every 100 days to avoid memory pressure
            if len(consumption_records) >= 2000:
                db.add_all(consumption_records)
                db.add_all(weather_records)
                db.commit()
                consumption_records = []
                weather_records = []

        if consumption_records:
            db.add_all(consumption_records)
        if weather_records:
            db.add_all(weather_records)
        db.commit()

        print("Seeding Initial Current Stock Levels...")
        # For Post Alpha (120 strength):
        # Daily kerosene demand ~ 145 L/day.
        # Stock: 3000 L -> DoS = 3000 / 145 ~ 20.7 days.
        # Lead time: 12 days. Expected closure: if normal (P=0.25, 2 days -> 12 + 0.5 = 12.5 days < 20.7 -> OK)
        # If simulated closure (P=0.7, 10 days closure -> 12 + 10 = 22 days > 20.7 -> CRITICAL!)
        initial_stocks = [
            # Depots have massive stocks
            ("depot_base_1", "rations", 120000.0),
            ("depot_base_1", "fuel_pol", 220000.0),
            ("depot_base_1", "water", 90000.0),
            ("depot_base_1", "medical", 4500.0),
            ("depot_base_1", "ammunition", 8000.0),
            ("depot_base_1", "batteries", 12000.0),

            ("depot_bravo", "rations", 60000.0),
            ("depot_bravo", "fuel_pol", 95000.0),
            ("depot_bravo", "water", 40000.0),
            ("depot_bravo", "medical", 2200.0),
            ("depot_bravo", "ammunition", 4000.0),
            ("depot_bravo", "batteries", 6000.0),

            # Transit nodes
            ("transit_echo", "rations", 5000.0),
            ("transit_echo", "fuel_pol", 8000.0),
            ("transit_echo", "water", 4000.0),
            ("transit_echo", "medical", 300.0),
            ("transit_echo", "ammunition", 500.0),
            ("transit_echo", "batteries", 800.0),

            ("transit_pass_choke", "rations", 3500.0),
            ("transit_pass_choke", "fuel_pol", 5500.0),
            ("transit_pass_choke", "water", 2500.0),
            ("transit_pass_choke", "medical", 200.0),
            ("transit_pass_choke", "ammunition", 300.0),
            ("transit_pass_choke", "batteries", 500.0),

            ("transit_valley", "rations", 4000.0),
            ("transit_valley", "fuel_pol", 6000.0),
            ("transit_valley", "water", 3000.0),
            ("transit_valley", "medical", 250.0),
            ("transit_valley", "ammunition", 400.0),
            ("transit_valley", "batteries", 600.0),

            # Post Alpha (Key demonstration post)
            ("post_alpha", "rations", 3800.0),     # 120 * 1.5 = 180kg/day -> ~21 days
            ("post_alpha", "fuel_pol", 3000.0),    # ~145 L/day -> ~20.7 days (Demo benchmark!)
            ("post_alpha", "water", 7200.0),       # 120 * 3 = 360 L/day -> ~20 days
            ("post_alpha", "medical", 180.0),      # ~10 kits/day -> 18 days
            ("post_alpha", "ammunition", 250.0),   # ~6 crates/day -> 41 days
            ("post_alpha", "batteries", 650.0),    # ~30/day -> 21 days

            # Post Bravo
            ("post_bravo", "rations", 4500.0),
            ("post_bravo", "fuel_pol", 6500.0),
            ("post_bravo", "water", 6000.0),
            ("post_bravo", "medical", 220.0),
            ("post_bravo", "ammunition", 300.0),
            ("post_bravo", "batteries", 700.0),

            # Post Charlie (Remote high ridge - 4600m)
            ("post_charlie", "rations", 2200.0),
            ("post_charlie", "fuel_pol", 2600.0),
            ("post_charlie", "water", 3500.0),
            ("post_charlie", "medical", 120.0),
            ("post_charlie", "ammunition", 180.0),
            ("post_charlie", "batteries", 350.0),

            # Post Delta
            ("post_delta", "rations", 3200.0),
            ("post_delta", "fuel_pol", 1800.0),  # Recent leak caused drop!
            ("post_delta", "water", 4000.0),
            ("post_delta", "medical", 150.0),
            ("post_delta", "ammunition", 200.0),
            ("post_delta", "batteries", 450.0),

            # Post Echo (High summit 4900m)
            ("post_echo", "rations", 1600.0),
            ("post_echo", "fuel_pol", 2200.0),
            ("post_echo", "water", 2500.0),
            ("post_echo", "medical", 90.0),
            ("post_echo", "ammunition", 120.0),
            ("post_echo", "batteries", 280.0),

            # Post Foxtrot
            ("post_foxtrot", "rations", 5000.0),
            ("post_foxtrot", "fuel_pol", 8500.0),
            ("post_foxtrot", "water", 8000.0),
            ("post_foxtrot", "medical", 260.0),
            ("post_foxtrot", "ammunition", 350.0),
            ("post_foxtrot", "batteries", 800.0),

            # Post Golf
            ("post_golf", "rations", 3800.0),
            ("post_golf", "fuel_pol", 5500.0),
            ("post_golf", "water", 6000.0),
            ("post_golf", "medical", 200.0),
            ("post_golf", "ammunition", 280.0),
            ("post_golf", "batteries", 600.0),

            # Post Hotel (High ridge 4700m)
            ("post_hotel", "rations", 2000.0),
            ("post_hotel", "fuel_pol", 2800.0),
            ("post_hotel", "water", 3200.0),
            ("post_hotel", "medical", 110.0),
            ("post_hotel", "ammunition", 160.0),
            ("post_hotel", "batteries", 320.0),
        ]

        now = datetime.utcnow()
        stock_objs = [
            StockLevel(
                location_id=loc_id,
                class_id=sc_id,
                quantity=qty,
                timestamp=now,
                source="iot"
            )
            for loc_id, sc_id, qty in initial_stocks
        ]
        db.add_all(stock_objs)

        print("Seeding Initial Alerts...")
        initial_alerts = [
            Alert(
                severity="WARNING",
                type="ANOMALY_LEAK",
                location_id="post_delta",
                message="Sudden 65% drop in Kerosene tank telemetry at Post Delta. Suspected fuel bladder fracture or pilferage.",
                created_at=now - timedelta(hours=6),
                is_acknowledged=False
            ),
            Alert(
                severity="WATCH",
                type="ROAD_CLOSURE",
                location_id="transit_pass_choke",
                message="Snow accumulation at Kestrel Pass (4350m) approaching 28 cm. Wind gusts exceeding 45 kph.",
                created_at=now - timedelta(hours=2),
                is_acknowledged=False
            ),
        ]
        db.add_all(initial_alerts)

        db.commit()
        print("Data seeding completed successfully!")

    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise e
    finally:
        db.close()

if __name__ == "__main__":
    generate_seed_data()
