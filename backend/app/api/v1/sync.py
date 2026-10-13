from typing import Optional
from datetime import datetime
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user
from app.models.models import User
from app.schemas.sync import SyncPushRequest, SyncPushResponse, SyncPullResponse
from app.services.sync_service import sync_service

router = APIRouter(prefix="/sync", tags=["Offline PWA Sync"])

@router.post("/push", response_model=SyncPushResponse)
def push_sync_actions(
    req: SyncPushRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    results = sync_service.process_push_actions(
        db=db,
        client_id=current_user.username,
        items=req.items
    )
    return SyncPushResponse(
        processed_count=len(results),
        results=results
    )

@router.get("/pull", response_model=SyncPullResponse)
def pull_sync_data(
    since: Optional[str] = Query(None, description="ISO-8601 UTC timestamp to pull incremental updates"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    parsed_since = None
    if since:
        try:
            clean_ts = since.strip().replace(" ", "+").replace("Z", "+00:00")
            parsed_since = datetime.fromisoformat(clean_ts)
        except Exception:
            parsed_since = None

    data = sync_service.pull_sync_data(db=db, user=current_user, since=parsed_since)
    return SyncPullResponse(
        server_timestamp=data["server_timestamp"],
        locations=data["locations"],
        stock_levels=data["stock_levels"],
        alerts=data["alerts"],
        plans=data["plans"]
    )
