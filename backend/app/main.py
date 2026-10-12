import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import SessionLocal, Base, engine
from app.api.endpoints import router as api_router
from app.ml.forecast_models import forecaster
from app.ml.road_risk_model import road_predictor

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("predictive_logistics")

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing Database and Predictive ML Models...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # Pre-train or initialize models on startup
        forecaster.train_models(db)
        road_predictor.update_all_road_risks(db)
        logger.info("Forecaster and Road Risk models primed and operational.")
    except Exception as e:
        logger.error(f"Startup initialization notice: {e}")
    finally:
        db.close()
    yield
    logger.info("Shutting down Predictive Logistics Management System.")

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="AI-Driven Tactical Predictive Logistics Management System for Forward Formations",
    lifespan=lifespan
)

# Enable CORS for Vite frontend and local testing
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API router
app.include_router(api_router, prefix=settings.API_V1_STR)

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
