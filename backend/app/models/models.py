import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column, String, Integer, Float, Boolean, DateTime, Date, ForeignKey, Text, JSON, Index,
    UniqueConstraint
)
from sqlalchemy.orm import relationship
from app.db.base import Base

def generate_uuid():
    return str(uuid.uuid4())

def utc_now():
    return datetime.now(timezone.utc)

class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(100), nullable=False)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(30), nullable=False)  # "planner", "field_commander", "admin"
    location_id = Column(String(50), ForeignKey("locations.id"), nullable=True)
    created_at = Column(DateTime, default=utc_now)

    location = relationship("Location", back_populates="users")

class Location(Base):
    __tablename__ = "locations"

    id = Column(String(50), primary_key=True)  # e.g., "post_alpha", "depot_base_1"
    name = Column(String(100), nullable=False)
    type = Column(String(30), nullable=False)  # "depot", "forward_post", "transit_node"
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    altitude_m = Column(Float, nullable=False)
    strength = Column(Integer, default=0)  # number of personnel
    storage_capacity = Column(Float, default=10000.0)  # in kg or liters capacity
    geom_geojson = Column(Text, nullable=True)

    users = relationship("User", back_populates="location")
    stocks = relationship("StockLevel", back_populates="location")
    consumption = relationship("ConsumptionHistory", back_populates="location")
    alerts = relationship("Alert", back_populates="location")
    forecasts = relationship("Forecast", back_populates="location")

class SupplyClass(Base):
    __tablename__ = "supply_classes"

    id = Column(String(50), primary_key=True)  # "rations", "fuel_pol", "water", "medical", "ammunition", "batteries"
    name = Column(String(100), nullable=False)
    unit = Column(String(20), nullable=False)  # "kg", "litres", "units", "crates"
    shelf_life_days = Column(Integer, default=365)
    cold_chain_required = Column(Boolean, default=False)
    default_scale_per_person_day = Column(Float, default=1.0)

    stocks = relationship("StockLevel", back_populates="supply_class")
    forecasts = relationship("Forecast", back_populates="supply_class")
    consumption = relationship("ConsumptionHistory", back_populates="supply_class")

class StockLevel(Base):
    __tablename__ = "stock_levels"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    location_id = Column(String(50), ForeignKey("locations.id"), nullable=False, index=True)
    class_id = Column(String(50), ForeignKey("supply_classes.id"), nullable=False, index=True)
    quantity = Column(Float, nullable=False)
    timestamp = Column(DateTime, default=utc_now, index=True)
    source = Column(String(20), default="manual")  # "iot", "manual"

    location = relationship("Location", back_populates="stocks")
    supply_class = relationship("SupplyClass", back_populates="stocks")

    __table_args__ = (
        Index("idx_stock_loc_class_time", "location_id", "class_id", "timestamp"),
    )

class ConsumptionHistory(Base):
    __tablename__ = "consumption_history"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    location_id = Column(String(50), ForeignKey("locations.id"), nullable=False, index=True)
    class_id = Column(String(50), ForeignKey("supply_classes.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    quantity = Column(Float, nullable=False)
    avg_temp_c = Column(Float, default=0.0)
    strength = Column(Integer, default=0)
    tempo_index = Column(Float, default=1.0)  # operational tempo multiplier (1.0 = baseline, 2.0 = surge)
    notes = Column(String(255), nullable=True)

    location = relationship("Location", back_populates="consumption")
    supply_class = relationship("SupplyClass", back_populates="consumption")

    __table_args__ = (
        Index("idx_consumption_loc_class_date", "location_id", "class_id", "date"),
    )

class RoadEdge(Base):
    __tablename__ = "road_edges"

    id = Column(String(50), primary_key=True)  # e.g. "edge_depot1_transit1"
    name = Column(String(100), nullable=False)
    from_node = Column(String(50), ForeignKey("locations.id"), nullable=False)
    to_node = Column(String(50), ForeignKey("locations.id"), nullable=False)
    length_km = Column(Float, nullable=False)
    base_speed_kph = Column(Float, default=30.0)
    max_vehicle_load = Column(Float, default=10000.0)  # kg
    status = Column(String(20), default="open")  # "open", "restricted", "closed"
    risk_score = Column(Float, default=0.0)  # 0.0 to 1.0 (closure / disruption probability)
    geom_geojson = Column(Text, nullable=True)

class Weather(Base):
    __tablename__ = "weather"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    location_id = Column(String(50), ForeignKey("locations.id"), nullable=True)
    edge_id = Column(String(50), ForeignKey("road_edges.id"), nullable=True)
    timestamp = Column(DateTime, default=utc_now, index=True)
    temp_c = Column(Float, nullable=False)
    snowfall_cm = Column(Float, default=0.0)
    wind_kph = Column(Float, default=0.0)
    visibility_km = Column(Float, default=10.0)
    forecast_horizon_h = Column(Integer, default=24)

class Vehicle(Base):
    __tablename__ = "vehicles"

    id = Column(String(50), primary_key=True)  # e.g., "trk-heavy-01"
    name = Column(String(100), nullable=False)
    type = Column(String(30), nullable=False)  # "truck", "helicopter", "mule_porter"
    capacity_kg = Column(Float, nullable=False)
    location_id = Column(String(50), ForeignKey("locations.id"), nullable=True)
    status = Column(String(30), default="idle")  # "idle", "in_transit", "maintenance"
    range_km = Column(Float, default=500.0)
    current_lat = Column(Float, nullable=True)
    current_lng = Column(Float, nullable=True)

class Forecast(Base):
    __tablename__ = "forecasts"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    location_id = Column(String(50), ForeignKey("locations.id"), nullable=False, index=True)
    class_id = Column(String(50), ForeignKey("supply_classes.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    p10 = Column(Float, nullable=False)
    p50 = Column(Float, nullable=False)
    p90 = Column(Float, nullable=False)
    model_version = Column(String(50), default="v1.0")
    explanation_json = Column(JSON, nullable=True)
    confidence = Column(String(20), default="high")  # "high", "medium", "low"

    location = relationship("Location", back_populates="forecasts")
    supply_class = relationship("SupplyClass", back_populates="forecasts")

    __table_args__ = (
        Index("idx_forecast_loc_class_date", "location_id", "class_id", "date"),
    )

class Alert(Base):
    __tablename__ = "alerts"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    severity = Column(String(20), nullable=False)  # "OK", "WATCH", "WARNING", "CRITICAL"
    type = Column(String(50), nullable=False)  # "SHORTAGE", "ANOMALY_LEAK", "ROAD_CLOSURE", "COLD_SNAP", "EXPIRY"
    location_id = Column(String(50), ForeignKey("locations.id"), nullable=True, index=True)
    message = Column(Text, nullable=False)
    reason = Column(Text, nullable=True)
    recommended_action = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now, index=True)
    acknowledged_by = Column(String(50), nullable=True)
    is_acknowledged = Column(Boolean, default=False)

    location = relationship("Location", back_populates="alerts")

class MovementPlan(Base):
    __tablename__ = "movement_plans"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    status = Column(String(20), default="draft")  # "draft", "approved", "executed", "rejected"
    created_by = Column(String(50), default="system")
    created_at = Column(DateTime, default=utc_now)
    approved_by = Column(String(50), nullable=True)
    approved_at = Column(DateTime, nullable=True)
    total_risk_score = Column(Float, default=0.0)
    total_cost = Column(Float, default=0.0)
    notes = Column(Text, nullable=True)

    legs = relationship("PlanLeg", back_populates="plan", cascade="all, delete-orphan")

class PlanLeg(Base):
    __tablename__ = "plan_legs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    plan_id = Column(String(36), ForeignKey("movement_plans.id"), nullable=False)
    from_location_id = Column(String(50), ForeignKey("locations.id"), nullable=False)
    to_location_id = Column(String(50), ForeignKey("locations.id"), nullable=False)
    class_id = Column(String(50), ForeignKey("supply_classes.id"), nullable=False)
    quantity = Column(Float, nullable=False)
    mode = Column(String(30), nullable=False)  # "truck", "helicopter", "mule_porter"
    vehicle_id = Column(String(50), ForeignKey("vehicles.id"), nullable=True)
    depart_time = Column(DateTime, nullable=False)
    eta = Column(DateTime, nullable=False)
    risk_score = Column(Float, default=0.0)

    plan = relationship("MovementPlan", back_populates="legs")

class Scenario(Base):
    __tablename__ = "scenarios"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(100), nullable=False)
    params_json = Column(JSON, nullable=False)
    result_json = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=utc_now)

class AuditLog(Base):
    __tablename__ = "audit_log"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user = Column(String(50), nullable=False)
    action = Column(String(100), nullable=False)
    timestamp = Column(DateTime, default=utc_now)
    details_json = Column(JSON, nullable=True)

class SystemConfig(Base):
    __tablename__ = "system_config"

    key = Column(String(50), primary_key=True)
    value = Column(String(255), nullable=False)
    description = Column(String(255), nullable=True)

class ModelRegistry(Base):
    __tablename__ = "model_registry"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    model_name = Column(String(50), nullable=False, index=True)
    class_id = Column(String(50), nullable=True)
    version = Column(String(30), nullable=False)
    metrics_json = Column(JSON, nullable=True)  # {"mape": 0.05, "mae": 4.2}
    training_date = Column(DateTime, default=utc_now)
    is_active = Column(Boolean, default=True)
    artifact_path = Column(String(255), nullable=True)
    parameters_json = Column(JSON, nullable=True)

class SyncLog(Base):
    __tablename__ = "sync_log"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    client_id = Column(String(50), nullable=False)
    action = Column(String(50), nullable=False)
    idempotency_key = Column(String(100), unique=True, index=True, nullable=False)
    client_timestamp = Column(DateTime, nullable=False)
    server_timestamp = Column(DateTime, default=utc_now)
    status = Column(String(20), default="applied")  # "applied", "duplicate", "conflict"
    payload_json = Column(JSON, nullable=True)


# ---------------------------------------------------------------------------
# Connected inventory network: synthetic canteens / supply facilities and the
# transfer proposals generated from them. See app/services/inventory_contract.py
# for the quantity semantics shared by these tables.
# ---------------------------------------------------------------------------

class SupplyFacility(Base):
    __tablename__ = "supply_facilities"

    id = Column(String(50), primary_key=True)  # e.g. "csp_alder"
    code = Column(String(20), unique=True, nullable=False)  # e.g. "CSP-01"
    name = Column(String(100), nullable=False)
    facility_type = Column(String(30), default="canteen")
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    status = Column(String(20), default="active")  # "active", "inactive"
    is_synthetic = Column(Boolean, default=True)
    data_source = Column(String(50), default="synthetic_seed")
    notes = Column(String(255), nullable=True)

    inventory = relationship("FacilityInventory", back_populates="facility", cascade="all, delete-orphan")

class FacilityInventory(Base):
    __tablename__ = "facility_inventory"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    facility_id = Column(String(50), ForeignKey("supply_facilities.id"), nullable=False, index=True)
    class_id = Column(String(50), ForeignKey("supply_classes.id"), nullable=False, index=True)
    on_hand = Column(Float, nullable=False, default=0.0)
    reserved = Column(Float, nullable=False, default=0.0)
    protected_minimum = Column(Float, nullable=False, default=0.0)
    unit = Column(String(20), nullable=False)  # unit the facility records in; may differ from the class unit
    updated_at = Column(DateTime, default=utc_now)
    version = Column(Integer, nullable=False, default=1)  # bumped on every write; used for stale detection

    facility = relationship("SupplyFacility", back_populates="inventory")
    supply_class = relationship("SupplyClass")

    __table_args__ = (
        UniqueConstraint("facility_id", "class_id", name="uq_facility_inventory_facility_class"),
    )

class SupplyProposal(Base):
    __tablename__ = "supply_proposals"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    base_location_id = Column(String(50), ForeignKey("locations.id"), nullable=False, index=True)
    class_id = Column(String(50), ForeignKey("supply_classes.id"), nullable=False, index=True)
    # "pending_approval", "approved" (stock reserved), "received", "rejected", "cancelled", "stale"
    status = Column(String(20), nullable=False, default="pending_approval", index=True)
    strategy = Column(String(50), nullable=False)
    outcome = Column(String(20), nullable=False)  # "full", "partial"
    unit = Column(String(20), nullable=False)
    shortage = Column(Float, nullable=False)
    total_quantity = Column(Float, nullable=False)
    remaining_shortage = Column(Float, nullable=False)
    preferred_facility_id = Column(String(50), ForeignKey("supply_facilities.id"), nullable=True)
    inventory_fingerprint = Column(String(64), nullable=False)
    fingerprint_components = Column(JSON, nullable=True)
    explanation = Column(Text, nullable=True)
    idempotency_key = Column(String(100), unique=True, nullable=True)
    created_by = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=utc_now)
    decided_by = Column(String(50), nullable=True)
    decided_at = Column(DateTime, nullable=True)
    received_at = Column(DateTime, nullable=True)
    status_reason = Column(Text, nullable=True)

    lines = relationship("SupplyProposalLine", back_populates="proposal", cascade="all, delete-orphan")

class SupplyProposalLine(Base):
    __tablename__ = "supply_proposal_lines"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    proposal_id = Column(String(36), ForeignKey("supply_proposals.id"), nullable=False, index=True)
    facility_id = Column(String(50), ForeignKey("supply_facilities.id"), nullable=False)
    facility_inventory_id = Column(String(36), ForeignKey("facility_inventory.id"), nullable=False)
    facility_inventory_version = Column(Integer, nullable=False)
    sequence = Column(Integer, nullable=False, default=0)
    quantity = Column(Float, nullable=False)  # in the supply class's canonical unit
    facility_quantity = Column(Float, nullable=False)  # same amount in the facility's recorded unit
    facility_unit = Column(String(20), nullable=False)
    distance_km = Column(Float, nullable=False)
    distance_type = Column(String(20), nullable=False, default="straight_line")
    rationale = Column(Text, nullable=True)

    proposal = relationship("SupplyProposal", back_populates="lines")
    facility = relationship("SupplyFacility")
