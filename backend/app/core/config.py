import os
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(case_sensitive=True)
    PROJECT_NAME: str = "Forward Predictive Logistics Management System"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"
    
    SECRET_KEY: str = os.getenv("SECRET_KEY", "super-secret-tactical-logistics-key-2026")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    
    # Database URL: default to PostgreSQL if environment variable is set, else local sqlite file for quick standalone testing
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL", 
        f"sqlite:///{os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'logistics.db'))}"
    )
    
    # MQTT
    MQTT_BROKER_HOST: str = os.getenv("MQTT_BROKER_HOST", "localhost")
    MQTT_BROKER_PORT: int = int(os.getenv("MQTT_BROKER_PORT", "1883"))
    MQTT_TOPIC_TELEMETRY: str = "logistics/telemetry/#"
    MQTT_TOPIC_COMMANDS: str = "logistics/commands"

    # Default thresholds & scales
    DOS_CRITICAL_THRESHOLD: float = 7.0  # days
    DOS_WARNING_THRESHOLD: float = 14.0  # days
    DOS_WATCH_THRESHOLD: float = 21.0    # days

settings = Settings()
