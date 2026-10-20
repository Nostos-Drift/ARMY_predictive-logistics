import logging
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.interval import IntervalTrigger

from app.db.session import SessionLocal
from app.services.dos_engine import dos_engine
from app.services.anomaly_detector import anomaly_detector
from app.services import inventory_alerts
from app.ml.road_risk_model import road_predictor
from app.realtime.ws_manager import ws_manager

logger = logging.getLogger("predictive_logistics.jobs")

scheduler = BackgroundScheduler()

def periodic_recompute_job():
    logger.info("[Job] Running periodic DoS and alert recomputation...")
    db = SessionLocal()
    try:
        dos_engine.calculate_dos_for_all(db=db)
        road_predictor.update_all_road_risks(db)
        summary = inventory_alerts.scan(db)
        logger.info(f"[Job] Inventory alerts: {summary}")
    except Exception as e:
        logger.error(f"[Job] Error during periodic recompute: {e}")
    finally:
        db.close()

def periodic_anomaly_scan_job():
    logger.info("[Job] Scanning for telemetry consumption anomalies...")
    db = SessionLocal()
    try:
        anomaly_detector.scan_for_anomalies(db)
    except Exception as e:
        logger.error(f"[Job] Error during anomaly scan: {e}")
    finally:
        db.close()

def start_scheduler():
    if not scheduler.running:
        scheduler.add_job(
            periodic_recompute_job,
            trigger=IntervalTrigger(minutes=5),
            id="recompute_dos",
            replace_existing=True
        )
        scheduler.add_job(
            periodic_anomaly_scan_job,
            trigger=IntervalTrigger(minutes=10),
            id="anomaly_scan",
            replace_existing=True
        )
        scheduler.start()
        logger.info("APScheduler background jobs started successfully.")

def stop_scheduler():
    if scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("APScheduler stopped.")
