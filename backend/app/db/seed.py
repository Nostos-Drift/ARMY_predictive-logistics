import os
import sys
import math
import json
import random
from datetime import datetime, timedelta, date, timezone
from sqlalchemy import text

from app.db.session import engine, SessionLocal
from app.db.base import Base
from app.core.security import get_password_hash
from app.models.models import (
    User, Location, SupplyClass, StockLevel, ConsumptionHistory,
    RoadEdge, Weather, Vehicle, Forecast, Alert, SystemConfig,
    MovementPlan, PlanLeg, Scenario, AuditLog, ModelRegistry, SyncLog
)

def utc_now():
    return datetime.now(timezone.utc)

def seed_database(force_reset: bool = True):
    print("[Seed] Initializing and seeding Indian Army Predictive Logistics database...")
    if force_reset:
        print("[Seed] Recreating all database tables for clean idempotent seed...")
        Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        print("[Seed] 1. Seeding System Config...")
        configs = [
            SystemConfig(key="dos_critical_threshold", value="7.0", description="Days of Supply critical threshold in days"),
            SystemConfig(key="dos_warning_threshold", value="14.0", description="Days of Supply warning threshold in days"),
            SystemConfig(key="dos_watch_threshold", value="21.0", description="Days of Supply watch threshold in days"),
            SystemConfig(key="default_lead_time_days", value="4.2", description="Default resupply lead time in days"),
            SystemConfig(key="post_alpha_lead_time_days", value="12.0", description="Lead time for remote Forward Post Alpha in days"),
            SystemConfig(key="rations_scale_per_person", value="1.5", description="Base rations scale kg/person/day"),
            SystemConfig(key="water_scale_per_person", value="3.0", description="Base water scale L/person/day"),
            SystemConfig(key="fuel_scale_per_person", value="3.5", description="Base POL kerosene scale L/person/day"),
            SystemConfig(key="winter_buffer_multiplier", value="1.3", description="Winter safety stock buffer multiplier"),
            SystemConfig(key="preposition_horizon_weeks", value="12.0", description="Default pre-positioning horizon in weeks"),
        ]
        db.add_all(configs)

        print("[Seed] 2. Seeding Supply Classes...")
        supply_classes = [
            SupplyClass(
                id="fuel_pol",
                name="POL & Heating Kerosene",
                unit="litres",
                shelf_life_days=730,
                cold_chain_required=False,
                default_scale_per_person_day=3.5
            ),
            SupplyClass(
                id="rations",
                name="Rations & Combat Sustenance",
                unit="kg",
                shelf_life_days=180,
                cold_chain_required=False,
                default_scale_per_person_day=1.5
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

        print("[Seed] 3. Seeding 7 Strategic Logistics Depots & 28 Forward Posts...")
        depots_data = [
            {"id": "depot_srinagar", "name": "Srinagar Logistics Depot", "type": "depot", "latitude": 34.0837, "longitude": 74.7973, "altitude_m": 1585.0, "strength": 450, "storage_capacity": 600000.0},
            {"id": "depot_jammu", "name": "Jammu Logistics Hub", "type": "depot", "latitude": 32.7266, "longitude": 74.8570, "altitude_m": 327.0, "strength": 520, "storage_capacity": 750000.0},
            {"id": "depot_pathankot", "name": "Pathankot Supply Depot", "type": "depot", "latitude": 32.2689, "longitude": 75.6527, "altitude_m": 332.0, "strength": 600, "storage_capacity": 850000.0},
            {"id": "depot_bagdogra", "name": "Bage Dogra Air Logistics Base", "type": "depot", "latitude": 26.6896, "longitude": 88.3286, "altitude_m": 126.0, "strength": 400, "storage_capacity": 550000.0},
            {"id": "depot_tezpur", "name": "Tezpur Corps Logistics Depot", "type": "depot", "latitude": 26.6338, "longitude": 92.7926, "altitude_m": 48.0, "strength": 380, "storage_capacity": 500000.0},
            {"id": "depot_guwahati", "name": "Guwahati Logistics Centre", "type": "depot", "latitude": 26.1445, "longitude": 91.7362, "altitude_m": 55.0, "strength": 480, "storage_capacity": 700000.0},
            {"id": "depot_kolkata", "name": "Eastern Command Depot Kolkata", "type": "depot", "latitude": 22.5726, "longitude": 88.3639, "altitude_m": 9.0, "strength": 750, "storage_capacity": 1200000.0},
        ]

        # Exactly 28 Forward Posts across Himalayan and North-Eastern Fronts
        forward_posts_data = [
            # Northern Front (Ladakh & J&K)
            {"id": "post_siachen", "name": "Siachen Glacier Post", "type": "forward_post", "latitude": 35.4212, "longitude": 77.1095, "altitude_m": 5400.0, "strength": 85, "storage_capacity": 25000.0},
            {"id": "post_kargil", "name": "Kargil Forward Post", "type": "forward_post", "latitude": 34.5539, "longitude": 76.1349, "altitude_m": 2676.0, "strength": 110, "storage_capacity": 30000.0},
            {"id": "post_leh", "name": "Leh High Altitude Post", "type": "forward_post", "latitude": 34.1526, "longitude": 77.5771, "altitude_m": 3500.0, "strength": 220, "storage_capacity": 80000.0},
            {"id": "post_dbo", "name": "Daulat Beg Oldi (DBO) Post", "type": "forward_post", "latitude": 35.2500, "longitude": 77.9300, "altitude_m": 5065.0, "strength": 65, "storage_capacity": 20000.0},
            {"id": "post_galwan", "name": "Galwan Valley Post", "type": "forward_post", "latitude": 34.7500, "longitude": 78.2000, "altitude_m": 4300.0, "strength": 70, "storage_capacity": 22000.0},
            {"id": "post_chushul", "name": "Chushul Sector Post", "type": "forward_post", "latitude": 33.5800, "longitude": 78.6500, "altitude_m": 4350.0, "strength": 80, "storage_capacity": 24000.0},
            {"id": "post_dras", "name": "Dras Frontier Post", "type": "forward_post", "latitude": 34.4300, "longitude": 75.7600, "altitude_m": 3280.0, "strength": 90, "storage_capacity": 25000.0},
            {"id": "post_gurez", "name": "Gurez Valley Post", "type": "forward_post", "latitude": 34.6300, "longitude": 74.8300, "altitude_m": 2400.0, "strength": 75, "storage_capacity": 20000.0},
            {"id": "post_uri", "name": "Uri Forward Post", "type": "forward_post", "latitude": 34.0800, "longitude": 74.0300, "altitude_m": 1363.0, "strength": 110, "storage_capacity": 32000.0},
            {"id": "post_poonch", "name": "Poonch Sector Post", "type": "forward_post", "latitude": 33.7700, "longitude": 74.1000, "altitude_m": 981.0, "strength": 95, "storage_capacity": 28000.0},
            {"id": "post_kupwara", "name": "Kupwara Forward Post", "type": "forward_post", "latitude": 34.5300, "longitude": 74.2500, "altitude_m": 1615.0, "strength": 105, "storage_capacity": 30000.0},
            {"id": "post_machil", "name": "Machil Sector Post", "type": "forward_post", "latitude": 34.6100, "longitude": 74.4500, "altitude_m": 2600.0, "strength": 60, "storage_capacity": 18000.0},
            {"id": "post_keran", "name": "Keran Sector Post", "type": "forward_post", "latitude": 34.6600, "longitude": 73.9500, "altitude_m": 1600.0, "strength": 70, "storage_capacity": 20000.0},
            {"id": "post_tangdhar", "name": "Tangdhar Post", "type": "forward_post", "latitude": 34.3800, "longitude": 73.8500, "altitude_m": 2000.0, "strength": 80, "storage_capacity": 22000.0},
            
            # Central & Himachal/Uttarakhand Front
            {"id": "post_manali", "name": "Manali High Altitude Post", "type": "forward_post", "latitude": 32.2396, "longitude": 77.1887, "altitude_m": 2050.0, "strength": 120, "storage_capacity": 35000.0},
            {"id": "post_uttarkashi", "name": "Uttarkashi Forward Post", "type": "forward_post", "latitude": 30.7268, "longitude": 78.4354, "altitude_m": 1158.0, "strength": 95, "storage_capacity": 28000.0},
            {"id": "post_joshimath", "name": "Joshimath Sector Post", "type": "forward_post", "latitude": 30.5500, "longitude": 79.5600, "altitude_m": 1890.0, "strength": 85, "storage_capacity": 25000.0},
            {"id": "post_dharchula", "name": "Dharchula Forward Post", "type": "forward_post", "latitude": 29.8500, "longitude": 80.5400, "altitude_m": 915.0, "strength": 70, "storage_capacity": 20000.0},
            {"id": "post_harsil", "name": "Harsil Alpine Post", "type": "forward_post", "latitude": 31.0300, "longitude": 78.7300, "altitude_m": 2620.0, "strength": 65, "storage_capacity": 18000.0},
            
            # Eastern Front (Sikkim, Assam & Arunachal)
            {"id": "post_nathula", "name": "Nathu La Pass Post", "type": "forward_post", "latitude": 27.3860, "longitude": 88.8310, "altitude_m": 4310.0, "strength": 90, "storage_capacity": 26000.0},
            {"id": "post_tawang", "name": "Tawang High Altitude Post", "type": "forward_post", "latitude": 27.5862, "longitude": 91.8656, "altitude_m": 3048.0, "strength": 140, "storage_capacity": 42000.0},
            {"id": "post_itanagar", "name": "Itanagar Border Post", "type": "forward_post", "latitude": 27.0844, "longitude": 93.6053, "altitude_m": 750.0, "strength": 90, "storage_capacity": 30000.0},
            {"id": "post_kibithu", "name": "Kibithu Easternmost Post", "type": "forward_post", "latitude": 28.2300, "longitude": 97.0100, "altitude_m": 1300.0, "strength": 75, "storage_capacity": 22000.0},
            {"id": "post_walong", "name": "Walong Sector Post", "type": "forward_post", "latitude": 28.1300, "longitude": 96.9800, "altitude_m": 1090.0, "strength": 80, "storage_capacity": 24000.0},
            {"id": "post_mechuka", "name": "Mechuka Advanced Landing Post", "type": "forward_post", "latitude": 28.6000, "longitude": 94.1300, "altitude_m": 1829.0, "strength": 70, "storage_capacity": 20000.0},
            {"id": "post_tuting", "name": "Tuting Frontier Post", "type": "forward_post", "latitude": 28.9800, "longitude": 94.9000, "altitude_m": 600.0, "strength": 65, "storage_capacity": 18000.0},
            {"id": "post_anini", "name": "Anini Valley Post", "type": "forward_post", "latitude": 28.7900, "longitude": 95.9000, "altitude_m": 1968.0, "strength": 60, "storage_capacity": 16000.0},
            {"id": "post_menchuka", "name": "Menchuka Advance Post", "type": "forward_post", "latitude": 28.5500, "longitude": 93.9500, "altitude_m": 2100.0, "strength": 55, "storage_capacity": 15000.0},
        ]

        all_locations = depots_data + forward_posts_data
        for loc in all_locations:
            geojson = json.dumps({
                "type": "Point",
                "coordinates": [loc["longitude"], loc["latitude"]]
            })
            db.add(Location(
                id=loc["id"],
                name=loc["name"],
                type=loc["type"],
                latitude=loc["latitude"],
                longitude=loc["longitude"],
                altitude_m=loc["altitude_m"],
                strength=loc["strength"],
                storage_capacity=loc["storage_capacity"],
                geom_geojson=geojson
            ))

        print("[Seed] 4. Seeding Default Users (Planner, Commander, Admin)...")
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
                location_id="post_tawang"
            ),
            User(
                name="Lt. Col. A. Nair (Systems Admin)",
                username="admin",
                password_hash=get_password_hash("admin123"),
                role="admin"
            ),
        ]
        db.add_all(users)

        print("[Seed] 5. Seeding Road Graph Corridors...")
        road_edges_data = [
            # Active Northern Arteries (Green)
            ("route_jammu_srinagar", "depot_jammu", "depot_srinagar", "NH-44 Jammu-Srinagar Arterial", 260.0, 45.0, 15000.0, "open", 0.05),
            ("route_srinagar_kargil", "depot_srinagar", "post_kargil", "NH-1D Zoji La Strategic Corridor", 204.0, 35.0, 10000.0, "open", 0.08),
            ("route_kargil_leh", "post_kargil", "post_leh", "Kargil-Leh Military Highway", 216.0, 40.0, 12000.0, "open", 0.06),
            ("route_leh_siachen", "post_leh", "post_siachen", "Khardung La Siachen Logistics Track", 210.0, 28.0, 8000.0, "open", 0.12),
            ("route_leh_dbo", "post_leh", "post_dbo", "DS-DBO High Altitude Track", 255.0, 25.0, 7000.0, "open", 0.14),
            ("route_srinagar_uri", "depot_srinagar", "post_uri", "Baramulla-Uri Supply Corridor", 102.0, 42.0, 10000.0, "open", 0.04),
            ("route_srinagar_gurez", "depot_srinagar", "post_gurez", "Razdan Pass Gurez Spur", 123.0, 30.0, 6000.0, "open", 0.10),
            ("route_jammu_poonch", "depot_jammu", "post_poonch", "NH-144A Jammu-Poonch Corridor", 240.0, 38.0, 8000.0, "open", 0.06),

            # Delayed Central Corridors (Amber)
            ("route_pathankot_manali", "depot_pathankot", "post_manali", "Pathankot-Mandi-Manali Route", 285.0, 30.0, 10000.0, "restricted", 0.28),
            ("route_manali_uttarkashi", "post_manali", "post_uttarkashi", "Rohtang Trans-Himalayan Connector", 340.0, 25.0, 7000.0, "restricted", 0.32),
            ("route_uttarkashi_bagdogra", "post_uttarkashi", "depot_bagdogra", "Foothill Northern Link", 820.0, 45.0, 12000.0, "restricted", 0.22),
            ("route_bagdogra_tezpur", "depot_bagdogra", "depot_tezpur", "Assam Valley Arterial NH-27", 420.0, 48.0, 14000.0, "restricted", 0.20),

            # High-Risk & Weather-Impacted Corridors (Red)
            ("route_kolkata_bagdogra", "depot_kolkata", "depot_bagdogra", "NH-12 Bengal Siliguri Corridor", 580.0, 40.0, 14000.0, "closed", 0.45),
            ("route_tezpur_tawang", "depot_tezpur", "post_tawang", "Sela Pass High Frontier Road", 330.0, 22.0, 6000.0, "closed", 0.52),

            # Active North-Eastern Arteries (Green)
            ("route_guwahati_tezpur", "depot_guwahati", "depot_tezpur", "Brahmaputra Expressway Link", 180.0, 50.0, 15000.0, "open", 0.04),
            ("route_guwahati_itanagar", "depot_guwahati", "post_itanagar", "NH-415 Arunachal Express", 320.0, 45.0, 12000.0, "open", 0.08),
            ("route_bagdogra_nathula", "depot_bagdogra", "post_nathula", "Sikkim Border Strategic Ascent", 145.0, 30.0, 8000.0, "open", 0.15),
            ("route_tezpur_mechuka", "depot_tezpur", "post_mechuka", "Along-Mechuka Strategic Track", 410.0, 25.0, 5000.0, "open", 0.18),
            ("route_guwahati_kibithu", "depot_guwahati", "post_kibithu", "Lohit Valley Eastern Route", 560.0, 35.0, 7000.0, "open", 0.12),
        ]

        loc_map = {loc["id"]: loc for loc in all_locations}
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
            db.add(RoadEdge(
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
            ))

        print("[Seed] 6. Seeding Active Convoys & Fleet Vehicles...")
        vehicles_data = [
            # 6 Active Operational Convoys
            Vehicle(id="C-102", name="Convoy C-102 (Ashok Leyland 6x6 Heavy Stallion)", type="truck", capacity_kg=8000.0, location_id="depot_jammu", status="in_transit", range_km=600.0, current_lat=33.3, current_lng=75.1),
            Vehicle(id="C-103", name="Convoy C-103 (Tata 4x4 High Mobility Troop Carrier)", type="truck", capacity_kg=4000.0, location_id="depot_pathankot", status="delayed", range_km=450.0, current_lat=32.24, current_lng=77.19),
            Vehicle(id="C-104", name="Convoy C-104 (Ashok Leyland 4x4 Logistics Truck)", type="truck", capacity_kg=5000.0, location_id="depot_guwahati", status="in_transit", range_km=500.0, current_lat=26.4, current_lng=92.2),
            Vehicle(id="C-105", name="Convoy C-105 (Heavy Tactical Snow-Chain Transport)", type="truck", capacity_kg=7000.0, location_id="depot_tezpur", status="delayed", range_km=400.0, current_lat=27.1, current_lng=92.3),
            Vehicle(id="C-106", name="Convoy C-106 (Pathankot-Leh Arctic Supply Convoy)", type="truck", capacity_kg=8000.0, location_id="depot_pathankot", status="in_transit", range_km=650.0, current_lat=33.1, current_lng=75.9),
            Vehicle(id="C-107", name="Convoy C-107 (Srinagar-Kargil High Altitude Convoy)", type="truck", capacity_kg=6000.0, location_id="depot_srinagar", status="in_transit", range_km=500.0, current_lat=34.3, current_lng=75.4),

            # Aviation & Reserve Tactical Assets
            Vehicle(id="heli-dhruv-01", name="HAL Dhruv Tactical Air Logistics", type="helicopter", capacity_kg=2500.0, location_id="depot_srinagar", status="idle", range_km=650.0, current_lat=34.08, current_lng=74.80),
            Vehicle(id="heli-cheetah-01", name="Cheetah High Altitude Resupply Heli", type="helicopter", capacity_kg=800.0, location_id="post_leh", status="idle", range_km=500.0, current_lat=34.15, current_lng=77.58),
            Vehicle(id="mule-col-01", name="Animal Transport Porter & Mule Column", type="mule_porter", capacity_kg=600.0, location_id="post_tawang", status="idle", range_km=60.0, current_lat=27.58, current_lng=91.86),
        ]
        db.add_all(vehicles_data)

        print("[Seed] 7. Seeding Consumption History & High Altitude Mountain Weather...")
        start_date = date.today() - timedelta(days=90)
        random.seed(42)

        consumption_records = []
        weather_records = []

        now_utc = utc_now()
        for day_offset in range(91):
            curr_date = start_date + timedelta(days=day_offset)
            is_recent = day_offset >= 80

            for loc in all_locations:
                alt = loc["altitude_m"]
                strength = loc["strength"]

                # High altitude thermal physics
                avg_temp = round(15.0 - ((alt / 1000.0) * 6.5) + random.gauss(0, 1.5), 1)
                snowfall = round(random.uniform(5.0, 25.0), 1) if avg_temp < -5 and random.random() < 0.25 else 0.0
                wind = round(max(5.0, random.gauss(20.0 + (alt / 1000.0) * 3.5, 6.0)), 1)
                vis = round(max(2.0, min(15.0, 12.0 - (snowfall * 0.3) + random.gauss(0, 1.0))), 1)

                if is_recent:
                    weather_records.append(Weather(
                        location_id=loc["id"],
                        timestamp=datetime.combine(curr_date, datetime.min.time(), tzinfo=timezone.utc),
                        temp_c=avg_temp,
                        snowfall_cm=snowfall,
                        wind_kph=wind,
                        visibility_km=vis,
                        forecast_horizon_h=24
                    ))

                # Realistic per-capita daily consumption
                rations_qty = round(max(5.0, strength * 1.5 + random.gauss(0, strength * 0.05)), 1)
                cold_mult = 1.0 + max(0.0, (-avg_temp) * 0.04)
                fuel_qty = round(max(10.0, strength * 3.5 * cold_mult + random.gauss(0, strength * 0.08)), 1)
                water_qty = round(max(10.0, strength * 3.0 + random.gauss(0, strength * 0.06)), 1)
                med_qty = round(max(1.0, strength * 0.08 + random.gauss(0, 0.5)), 1)
                ammo_qty = round(max(0.5, strength * 0.05 + random.gauss(0, 0.4)), 1)
                batt_qty = round(max(1.0, strength * 0.25 * cold_mult + random.gauss(0, 1.0)), 1)

                for sc_id, qty in [
                    ("fuel_pol", fuel_qty),
                    ("rations", rations_qty),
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
                        tempo_index=1.0
                    ))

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

        print("[Seed] 8. Seeding Current Stock Levels with Exactly 3 Critical Shortages...")
        stock_objs = []
        for loc in all_locations:
            is_depot = loc["type"] == "depot"
            s = loc["strength"]

            # Depots have massive 45-90 days stock
            if is_depot:
                days_fuel = 65.0
                days_rat = 55.0
                days_wat = 40.0
                days_med = 60.0
                days_ammo = 80.0
                days_bat = 50.0
            else:
                # Forward Posts: Default healthy 18-35 days buffer
                days_fuel = random.uniform(18.0, 32.0)
                days_rat = random.uniform(18.0, 30.0)
                days_wat = random.uniform(15.0, 28.0)
                days_med = random.uniform(20.0, 35.0)
                days_ammo = random.uniform(25.0, 45.0)
                days_bat = random.uniform(18.0, 30.0)

                # SPECIFIC OPERATIONAL CRITICAL SHORTAGES (Exactly 3 Critical Posts < 7 days):
                # 1. Manali Post: Fuel critically low (< 3 days)
                if loc["id"] == "post_manali":
                    days_fuel = 2.4
                # 2. Uttarkashi Post: Rations critically low (< 5 days)
                elif loc["id"] == "post_uttarkashi":
                    days_rat = 4.8
                # 3. Tawang Post: Medical and Ammunition critically low (< 6 days)
                elif loc["id"] == "post_tawang":
                    days_ammo = 5.2
                    days_med = 5.5

            # Calculate physical quantities
            stocks_to_add = [
                ("fuel_pol", round(s * 3.5 * days_fuel, 1)),
                ("rations", round(s * 1.5 * days_rat, 1)),
                ("water", round(s * 3.0 * days_wat, 1)),
                ("medical", round(s * 0.08 * days_med, 1)),
                ("ammunition", round(s * 0.05 * days_ammo, 1)),
                ("batteries", round(s * 0.25 * days_bat, 1)),
            ]

            for sc_id, qty in stocks_to_add:
                stock_objs.append(StockLevel(
                    location_id=loc["id"],
                    class_id=sc_id,
                    quantity=qty,
                    timestamp=now_utc,
                    source="iot_telemetry"
                ))

        db.add_all(stock_objs)

        print("[Seed] 9. Seeding Live Operational Alerts matching Reference...")
        alerts = [
            Alert(
                severity="WARNING",
                type="COLD_SNAP",
                location_id="post_tawang",
                message="Heavy snowfall expected: Tawang Sector",
                reason="IMD Himalayan meteorological advisory indicates 35cm snowfall along Sela Pass.",
                recommended_action="Pre-position snow clearing plows and issue thermal battery replenishment.",
                created_at=now_utc - timedelta(hours=2),
                is_acknowledged=False
            ),
            Alert(
                severity="CRITICAL",
                type="ROAD_CLOSURE",
                location_id="post_tawang",
                message="Convoy delay: Tezpur → Tawang",
                reason="Active landslide reported along Sela Pass ascent corridor. Convoy C-105 halted.",
                recommended_action="Re-route critical emergency rations via Cheetah Helicopter airlift.",
                created_at=now_utc - timedelta(hours=3),
                is_acknowledged=False
            ),
            Alert(
                severity="CRITICAL",
                type="SHORTAGE",
                location_id="post_uttarkashi",
                message="Low ration stock (5 days): Uttarkashi FP",
                reason="Consumption surge due to high altitude induction; reserve below 7 days threshold.",
                recommended_action="Dispatch emergency supply column C-103 from Pathankot.",
                created_at=now_utc - timedelta(hours=5),
                is_acknowledged=False
            ),
            Alert(
                severity="WARNING",
                type="ROAD_CLOSURE",
                location_id="post_manali",
                message="Route blocked (landslide): Manali Sector",
                reason="Rockfall obstruction on NH-3 approach corridor between Mandi and Manali.",
                recommended_action="Deploy Border Roads Organisation (BRO) clearing units; hold civilian traffic.",
                created_at=now_utc - timedelta(hours=6),
                is_acknowledged=False
            ),
            Alert(
                severity="WARNING",
                type="COLD_SNAP",
                location_id="post_siachen",
                message="Blizzard Alert: Siachen Glacier Sector",
                reason="Extreme blizzard condition, temperatures dropping to -28°C with 60kph winds.",
                recommended_action="Check kerosene heating fuel lines and ensure thermal insulation of medical stocks.",
                created_at=now_utc - timedelta(hours=8),
                is_acknowledged=False
            ),
        ]
        db.add_all(alerts)

        # Baseline Model Registry
        db.add(ModelRegistry(
            model_name="fuel_pol_xgboost",
            class_id="fuel_pol",
            version="v1.0.0",
            metrics_json={"mape": 0.048, "mae": 7.2},
            training_date=now_utc,
            is_active=True,
            parameters_json={"n_estimators": 100, "learning_rate": 0.05}
        ))
        db.add(ModelRegistry(
            model_name="rations_xgboost",
            class_id="rations",
            version="v1.0.0",
            metrics_json={"mape": 0.052, "mae": 3.8},
            training_date=now_utc,
            is_active=True,
            parameters_json={"n_estimators": 90, "learning_rate": 0.05}
        ))

        db.commit()

        print("[Seed] 10. Seeding synthetic canteen supply network...")
        from app.db.seed_supply import seed_supply_network
        supply_summary = seed_supply_network(db, reset=True)
        print(f"[Seed] Synthetic canteens: {supply_summary['facilities']} ({supply_summary['inventory_rows']} inventory rows)")
        print("[Seed] Indian Army Predictive Logistics database seeded successfully!")
        print(f"[Seed] Total Strategic Depots: {len(depots_data)}")
        print(f"[Seed] Total Forward Posts: {len(forward_posts_data)}")
        print(f"[Seed] Total Locations: {len(all_locations)}")
        print(f"[Seed] Total Road Corridors: {len(road_edges_data)}")
        print(f"[Seed] Total Fleet Vehicles: {len(vehicles_data)}")

    except Exception as e:
        db.rollback()
        print(f"[Seed] Error seeding database: {e}")
        raise e
    finally:
        db.close()

if __name__ == "__main__":
    seed_database()
