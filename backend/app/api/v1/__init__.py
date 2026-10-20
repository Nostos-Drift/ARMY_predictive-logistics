from fastapi import APIRouter

from app.api.v1.auth import router as auth_router
from app.api.v1.locations import router as locations_router
from app.api.v1.stock import router as stock_router
from app.api.v1.forecast import router as forecast_router
from app.api.v1.dos import router as dos_router
from app.api.v1.alerts import router as alerts_router
from app.api.v1.routes import router as routes_router
from app.api.v1.vehicles import router as vehicles_router
from app.api.v1.plan import router as plan_router
from app.api.v1.scenario import router as scenario_router
from app.api.v1.prepositioning import router as prepositioning_router
from app.api.v1.analytics import router as analytics_router
from app.api.v1.models import router as models_router
from app.api.v1.sync import router as sync_router
from app.api.v1.admin import router as admin_router
from app.api.v1.demo import router as demo_router
from app.api.v1.health import router as health_router
from app.api.v1.supply import router as supply_router

api_v1_router = APIRouter()

api_v1_router.include_router(auth_router)
api_v1_router.include_router(locations_router)
api_v1_router.include_router(stock_router)
api_v1_router.include_router(forecast_router)
api_v1_router.include_router(dos_router)
api_v1_router.include_router(alerts_router)
api_v1_router.include_router(routes_router)
api_v1_router.include_router(vehicles_router)
api_v1_router.include_router(plan_router)
api_v1_router.include_router(scenario_router)
api_v1_router.include_router(prepositioning_router)
api_v1_router.include_router(analytics_router)
api_v1_router.include_router(models_router)
api_v1_router.include_router(sync_router)
api_v1_router.include_router(admin_router)
api_v1_router.include_router(demo_router)
api_v1_router.include_router(health_router)
api_v1_router.include_router(supply_router)
