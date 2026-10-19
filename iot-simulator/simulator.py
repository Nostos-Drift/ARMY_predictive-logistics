import os
import sys
import time
import json
import random
import threading
from datetime import datetime, timezone
import requests
import paho.mqtt.client as mqtt

MQTT_HOST = os.getenv("MQTT_BROKER_HOST", "localhost")
MQTT_PORT = int(os.getenv("MQTT_BROKER_PORT", "1883"))
BACKEND_URL = os.getenv("BACKEND_API_URL", "http://localhost:8000/api/v1")

class IoTSimulator:
    def __init__(self):
        self.is_running = True
        self.is_online = True
        self.buffer = []
        self.mqtt_connected = False
        self.client = None

        # State tracking for simulation
        self.tank_levels = {
            "post_alpha": {"fuel_pol": 3000.0, "water": 7200.0},
            "post_bravo": {"fuel_pol": 6500.0, "water": 6000.0},
            "post_delta": {"fuel_pol": 1800.0, "water": 4000.0},
            "post_charlie": {"fuel_pol": 2600.0, "water": 3500.0},
        }

        self.vehicles = [
            {"id": "trk-hvy-01", "lat": 34.152, "lng": 77.578, "heading": 1},
            {"id": "trk-med-01", "lat": 34.331, "lng": 77.854, "heading": 1},
            {"id": "heli-util-01", "lat": 34.425, "lng": 78.021, "heading": 1},
        ]

        self.auth_token = None
        self.authenticate_backend()

    def authenticate_backend(self):
        try:
            r = requests.post(f"{BACKEND_URL}/auth/login", json={"username": "admin", "password": "admin123"}, timeout=3.0)
            if r.status_code == 200:
                self.auth_token = r.json().get("access_token")
                print("[IoT] Authenticated with backend REST API successfully.")
        except Exception as e:
            print(f"[IoT] Backend authentication notice: {e}")

    def setup_mqtt(self):
        try:
            self.client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="army_iot_sim_01")
            self.client.connect(MQTT_HOST, MQTT_PORT, 60)
            self.client.loop_start()
            self.mqtt_connected = True
            print(f"[IoT] Connected to MQTT broker at {MQTT_HOST}:{MQTT_PORT}")
        except Exception as e:
            print(f"[IoT] MQTT broker unavailable ({e}). Operating in HTTP Fallback / Standalone mode.")
            self.mqtt_connected = False

    def publish_payload(self, topic: str, payload: dict):
        if not self.is_online:
            # Buffer readings offline
            self.buffer.append({"topic": topic, "payload": payload, "buffered_at": datetime.now(timezone.utc).isoformat()})
            print(f"[IoT Offline] Buffered reading for {topic} (Buffer count: {len(self.buffer)})")
            return

        # Online: send via MQTT and/or direct to backend
        if self.mqtt_connected and self.client:
            try:
                self.client.publish(topic, json.dumps(payload))
            except Exception as e:
                print(f"[IoT] MQTT publish error: {e}")

        # Send to backend via REST if it's stock or vehicle update
        if "stock" in topic:
            try:
                headers = {"Authorization": f"Bearer {self.auth_token}"} if self.auth_token else {}
                requests.post(f"{BACKEND_URL}/stock/manual", json={
                    "location_id": payload["location_id"],
                    "class_id": payload["class_id"],
                    "quantity": payload["quantity"],
                    "source": "iot"
                }, headers=headers, timeout=2.0)
            except Exception:
                pass

    def simulate_telemetry_loop(self):
        print("[IoT] Telemetry simulation loop started.")
        while self.is_running:
            try:
                # 1. Subtle realistic consumption drop (every tick simulates periodic hourly consumption)
                for loc_id, stocks in self.tank_levels.items():
                    for class_id in stocks:
                        # Small drop
                        drop = random.uniform(0.1, 0.4)
                        stocks[class_id] = max(0.0, stocks[class_id] - drop)
                        # Section 3: publish to sensors/{location_id}/tank or sensors/{location_id}/stock
                        topic_name = f"sensors/{loc_id}/tank" if class_id == "fuel_pol" else f"sensors/{loc_id}/stock"
                        self.publish_payload(topic_name, {
                            "location_id": loc_id,
                            "class_id": class_id,
                            "quantity": round(stocks[class_id], 1),
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                            "source": "iot_sensor"
                        })

                # 2. Vehicle GPS drift / progress along route
                for v in self.vehicles:
                    v["lat"] += (0.0008 * v["heading"])
                    v["lng"] += (0.0006 * v["heading"])
                    if v["lat"] > 34.65 or v["lat"] < 34.15:
                        v["heading"] *= -1  # reverse heading
                    # Section 3: publish to vehicles/{vehicle_id}/gps
                    self.publish_payload(f"vehicles/{v['id']}/gps", {
                        "vehicle_id": v["id"],
                        "lat": round(v["lat"], 5),
                        "lng": round(v["lng"], 5),
                        "timestamp": datetime.now(timezone.utc).isoformat()
                    })

            except Exception as e:
                print(f"[IoT Error in loop]: {e}")

            time.sleep(4)

    # Demo Event Injection
    def inject_fuel_leak(self, location_id="post_delta"):
        print(f"[IoT Event] INJECTING FUEL LEAK at {location_id}!")
        current = self.tank_levels.get(location_id, {}).get("fuel_pol", 1800.0)
        leaked = max(100.0, current * 0.45) # 55% drop
        self.tank_levels[location_id]["fuel_pol"] = leaked
        self.publish_payload(f"logistics/telemetry/{location_id}/fuel_pol", {
            "location_id": location_id,
            "class_id": "fuel_pol",
            "quantity": leaked,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "source": "iot_sensor",
            "event": "RAPID_TANK_PRESSURE_LOSS"
        })
        return {"status": "injected", "message": f"Fuel leak simulated at {location_id}. Stock dropped to {leaked:.1f} L."}

    def inject_road_closure(self, edge_id="edge_kestrel_pass"):
        print(f"[IoT Event] INJECTING ROAD CLOSURE on {edge_id}!")
        try:
            requests.post(
                f"{BACKEND_URL}/routes/{edge_id}/status",
                json={"status": "closed", "risk_score": 0.95},
                timeout=3.0
            )
        except Exception as e:
            print(f"Could not notify backend: {e}")
        return {"status": "injected", "message": f"Blizzard closure simulated on {edge_id}."}

    def toggle_connectivity(self, online: bool):
        self.is_online = online
        if online and self.buffer:
            print(f"[IoT Sync] Reconnected! Flushing {len(self.buffer)} buffered readings...")
            buffered_to_send = list(self.buffer)
            self.buffer.clear()
            for item in buffered_to_send:
                self.publish_payload(item["topic"], item["payload"])
            return {"status": "online", "flushed_count": len(buffered_to_send)}
        return {"status": "online" if online else "offline", "buffer_count": len(self.buffer)}

if __name__ == "__main__":
    simulator = IoTSimulator()
    simulator.setup_mqtt()
    # Run in background thread
    t = threading.Thread(target=simulator.simulate_telemetry_loop, daemon=True)
    t.start()
    
    print("[IoT] Simulator active. Press Ctrl+C to terminate.")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("[IoT] Stopped.")
