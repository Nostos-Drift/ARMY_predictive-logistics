import time
import logging
from typing import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session
from app.core.config import settings

logger = logging.getLogger("predictive_logistics.db")

connect_args = {}
engine_kwargs = {
    "pool_pre_ping": True,
}

if settings.DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}
else:
    # PostgreSQL pooling parameters
    engine_kwargs.update({
        "pool_size": 10,
        "max_overflow": 20,
        "pool_recycle": 1800,
    })

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=connect_args,
    **engine_kwargs
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def wait_for_db(max_retries: int = 15, delay_seconds: float = 2.0) -> bool:
    """
    Retry database connection on startup until the database is healthy.
    """
    for attempt in range(1, max_retries + 1):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Database connection successfully established and verified.")
            return True
        except Exception as e:
            logger.warning(
                f"Database not ready on attempt {attempt}/{max_retries} ({e}). Retrying in {delay_seconds}s..."
            )
            time.sleep(delay_seconds)
            delay_seconds = min(delay_seconds * 1.5, 10.0)

    logger.error(f"Failed to connect to database after {max_retries} attempts.")
    return False

def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
