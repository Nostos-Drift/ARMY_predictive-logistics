import json
import logging
import asyncio
import threading
from typing import Optional
import paho.mqtt.client as mqtt

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.models import StockLevel, Vehicle
from app.ingest.validators import validate_telemetry_payload
from app.ingest.normalizers import normalize_telemetry_reading
from app.realtime.event_bus import event_bus
from app.realtime.ws_manager import ws_manager

logger = logging.getLogger("predictive_logistics.ingest.mqtt")

class MQTTSubscriber:
    def __init__(self):
        self.client: Optional[mqtt.Client] = None
        self.is_connected = False
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    def start(self, event_loop: Optional[asyncio.AbstractEventLoop] = None):
        self._loop = event_loop
        thread = threading.Thread(target=self._run_client, daemon=True)
        thread.start()

    def _run_client(self):
        try:
            self.client = mqtt.Client(
                mqtt.CallbackAPIVersion.VERSION2,
                client_id="army_logistics_backend_subscriber"
            )
            self.client.on_connect = self._on_connect
            self.client.on_message = self._on_message
            self.client.on_disconnect = self._on_disconnect

            logger.info(f"Connecting to MQTT broker at {settings.MQTT_BROKER_HOST}:{settings.MQTT_BROKER_PORT}...")
            self.client.connect(settings.MQTT_BROKER_HOST, settings.MQTT_BROKER_PORT, keepalive=60)
            self.client.loop_forever()
        except Exception as e:
            logger.warning(f"MQTT broker connection unavailable ({e}). Operating in HTTP Fallback / Standalone mode.")
            self.is_connected = False

    def _on_connect(self, client, userdata, flags, rc, properties=None):
        if rc == 0:
            self.is_connected = True
            logger.info("Successfully connected to MQTT broker.")
            # Subscribe to required topics
            topics = [
                ("sensors/+/stock", 1),
                ("sensors/+/tank", 1),
                ("vehicles/+/gps", 1),
                ("logistics/telemetry/#", 1),
            ]
            client.subscribe(topics)
            logger.info(f"Subscribed to topics: {[t[0] for t in topics]}")
        else:
            logger.warning(f"MQTT connection returned result code {rc}")

    def _on_disconnect(self, client, userdata, flags, rc, properties=None):
        self.is_connected = False
        logger.warning(f"MQTT subscriber disconnected (rc={rc}). Will retry automatically.")

    def _on_message(self, client, userdata, msg):
        try:
            payload_str = msg.payload.decode("utf-8")
            raw_data = json.loads(payload_str)
        except Exception as e:
            logger.debug(f"Invalid payload on topic {msg.topic}: {e}")
            return

        if not validate_telemetry_payload(msg.topic, raw_data):
            logger.debug(f"Payload validation rejected for topic {msg.topic}")
            return

        normalized = normalize_telemetry_reading(msg.topic, raw_data)
        if not normalized:
            return  # Duplicate or dropped

        # Store in DB and dispatch event
        db = SessionLocal()
        try:
            if normalized["type"] == "stock_reading":
                stock = StockLevel(
                    location_id=normalized["location_id"],
                    class_id=normalized["class_id"],
                    quantity=normalized["quantity"],
                    timestamp=normalized["timestamp"],
                    source=normalized["source"]
                )
                db.add(stock)
                db.commit()

                # Dispatch async event
                if self._loop and self._loop.is_running():
                    asyncio.run_coroutine_threadsafe(
                        event_bus.publish("stock_updated", normalized),
                        self._loop
                    )
                    asyncio.run_coroutine_threadsafe(
                        ws_manager.broadcast({
                            "type": "STOCK_UPDATE",
                            "data": {
                                "location_id": normalized["location_id"],
                                "class_id": normalized["class_id"],
                                "quantity": normalized["quantity"],
                                "timestamp": normalized["timestamp"].isoformat()
                            }
                        }),
                        self._loop
                    )

            elif normalized["type"] == "vehicle_position":
                veh = db.query(Vehicle).filter(Vehicle.id == normalized["vehicle_id"]).first()
                if veh:
                    veh.current_lat = normalized["lat"]
                    veh.current_lng = normalized["lng"]
                    db.commit()

                if self._loop and self._loop.is_running():
                    asyncio.run_coroutine_threadsafe(
                        ws_manager.broadcast({
                            "type": "VEHICLE_POSITION",
                            "data": {
                                "vehicle_id": normalized["vehicle_id"],
                                "lat": normalized["lat"],
                                "lng": normalized["lng"],
                                "timestamp": normalized["timestamp"].isoformat()
                            }
                        }),
                        self._loop
                    )

        except Exception as e:
            db.rollback()
            logger.error(f"Error persisting MQTT telemetry: {e}", exc_info=True)
        finally:
            db.close()

mqtt_subscriber = MQTTSubscriber()
