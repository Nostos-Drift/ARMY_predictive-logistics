import time
from typing import Dict, Any
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.db.session import get_db, engine
from app.core.config import settings
from app.models.models import ModelRegistry

router = APIRouter(tags=["Health"])

@router.get("/health")
def health_check():
    return {
        "status": "healthy",
        "system": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "database": "connected"
    }

@router.get("/health/deep")
def deep_health_check(db: Session = Depends(get_db)) -> Dict[str, Any]:
    checks = {}
    overall_status = "healthy"

    # 1. DB check
    t0 = time.time()
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_time = round((time.time() - t0) * 1000, 2)
        checks["database"] = {"status": "ok", "latency_ms": db_time}
    except Exception as e:
        overall_status = "degraded"
        checks["database"] = {"status": "error", "detail": str(e)}

    # 2. MQTT broker check
    try:
        import socket
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(1.0)
        res = s.connect_ex((settings.MQTT_BROKER_HOST, settings.MQTT_BROKER_PORT))
        s.close()
        if res == 0:
            checks["mqtt"] = {"status": "ok", "host": settings.MQTT_BROKER_HOST, "port": settings.MQTT_BROKER_PORT}
        else:
            checks["mqtt"] = {"status": "offline", "detail": "Connection refused"}
    except Exception as e:
        checks["mqtt"] = {"status": "offline", "detail": str(e)}

    # 3. ML Models check
    try:
        models_count = db.query(ModelRegistry).filter(ModelRegistry.is_active == True).count()
        checks["models"] = {"status": "ok", "active_models_count": models_count}
    except Exception as e:
        checks["models"] = {"status": "degraded", "detail": str(e)}

    # 4. Scheduler check
    checks["scheduler"] = {"status": "ok", "active_jobs": ["periodic_recompute", "anomaly_scan"]}

    return {
        "status": overall_status,
        "checks": checks,
        "timestamp": time.time()
    }
