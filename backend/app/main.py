import logging
import asyncio
from contextlib import asynccontextmanager
from typing import Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError, HTTPException

from app.core.config import settings
from app.core.logging import setup_logging
from app.core.errors import (
    AppError, app_error_handler, http_exception_handler, unhandled_exception_handler
)
from app.db.base import Base
from app.db.session import engine, SessionLocal, wait_for_db
from app.db.seed import seed_database
from app.db.seed_supply import seed_supply_network
from app.services import inventory_alerts
from app.models.models import Location
from app.api.v1 import api_v1_router
from app.ml.forecast_models import forecaster
from app.ml.road_risk_model import road_predictor
from app.ingest.mqtt_subscriber import mqtt_subscriber
from app.realtime.ws_manager import ws_manager
from app.realtime.event_bus import event_bus
from app.jobs.scheduler import start_scheduler, stop_scheduler
from app.services.dos_engine import dos_engine
from app.services.anomaly_detector import anomaly_detector

setup_logging()
logger = logging.getLogger("predictive_logistics")

async def on_stock_updated_handler(data):
    """Event bus handler: chains Ingest -> Predict -> Decide -> Alert -> Broadcast"""
    db = SessionLocal()
    try:
        location_id = data.get("location_id")
        class_id = data.get("class_id")
        # 1. Anomaly check
        anomaly_detector.scan_for_anomalies(db)
        # 2. Recompute DoS
        all_dos = dos_engine.calculate_dos_for_all(db=db)
        loc_dos = [d for d in all_dos if d["location_id"] == location_id and d["class_id"] == class_id]
        if loc_dos:
            await ws_manager.broadcast({
                "type": "DOS_UPDATE",
                "data": loc_dos[0]
            })
    except Exception as e:
        logger.error(f"Error in on_stock_updated_handler: {e}")
    finally:
        db.close()

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing Predictive Logistics Management System...")
    
    # 1. Wait for database readiness
    wait_for_db(max_retries=15, delay_seconds=2.0)
    Base.metadata.create_all(bind=engine)
    
    # 2. Check if initial seed is present; seed if empty
    db = SessionLocal()
    try:
        if not db.query(Location).first():
            logger.info("Empty database detected. Running automated seed...")
            seed_database(force_reset=False)

        # 3. Pre-train / prime ML models
        forecaster.train_models(db)
        road_predictor.update_all_road_risks(db)
        logger.info("Forecasting and Road Risk models operational.")

        # 4. Seed the synthetic canteen network once (existing databases gain it without a full reseed)
        summary = seed_supply_network(db)
        if summary["facilities"]:
            logger.info(f"Seeded synthetic supply network: {summary['facilities']} facilities, {summary['inventory_rows']} inventory rows.")

        # 5. Raise/close inventory notifications from current status (repeated by the periodic job)
        logger.info(f"Inventory alerts: {inventory_alerts.scan(db)}")
    except Exception as e:
        logger.error(f"Startup data/model initialization notice: {e}")
    finally:
        db.close()

    # 4. Subscribe internal event bus handlers
    event_bus.subscribe("stock_updated", on_stock_updated_handler)

    # 5. Start background MQTT subscriber and APScheduler
    loop = asyncio.get_running_loop()
    mqtt_subscriber.start(loop)
    start_scheduler()

    yield

    # Shutdown
    logger.info("Shutting down Predictive Logistics Management System...")
    stop_scheduler()

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="AI-Driven Tactical Predictive Logistics Management System for Forward Formations (National-Level Hackathon)",
    lifespan=lifespan
)

# Exception Handlers
app.add_exception_handler(AppError, app_error_handler)
app.add_exception_handler(HTTPException, http_exception_handler)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Router
app.include_router(api_v1_router, prefix=settings.API_V1_STR)

# Top-level routes
@app.get("/")
def root():
    return {
        "system": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "status": "OPERATIONAL",
        "docs_url": "/docs",
        "api_v1": settings.API_V1_STR
    }

@app.get("/health")
def health():
    return {"status": "healthy", "database": "connected"}

# WebSocket Endpoint (/ws/live?token= and /api/v1/ws/live?token=)
@app.websocket("/ws/live")
@app.websocket("/api/v1/ws/live")
async def websocket_endpoint(
    websocket: WebSocket,
    token: Optional[str] = Query(None)
):
    connection = await ws_manager.connect(websocket, token=token)
    if not connection:
        return

    try:
        while True:
            # Receive client ping or heartbeat reply
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(connection)
    except Exception as e:
        logger.debug(f"WebSocket client error: {e}")
        ws_manager.disconnect(connection)
