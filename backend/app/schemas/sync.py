from typing import List, Optional, Dict, Any
from datetime import datetime
from pydantic import BaseModel
from app.schemas.common import BaseSchema

class SyncActionItem(BaseModel):
    idempotency_key: str
    client_id: str
    action: str  # "MANUAL_STOCK", "ACK_ALERT", "SUBMIT_REPORT"
    client_timestamp: datetime
    payload: Dict[str, Any]

class SyncPushRequest(BaseModel):
    items: List[SyncActionItem]

class SyncPushResult(BaseModel):
    idempotency_key: str
    status: str  # "applied", "duplicate", "error"
    message: str

class SyncPushResponse(BaseModel):
    processed_count: int
    results: List[SyncPushResult]

class SyncPullResponse(BaseModel):
    server_timestamp: str
    locations: List[Dict[str, Any]]
    stock_levels: List[Dict[str, Any]]
    alerts: List[Dict[str, Any]]
    plans: List[Dict[str, Any]]
