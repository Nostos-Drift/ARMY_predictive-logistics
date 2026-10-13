from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.security import get_password_hash
from app.core.deps import require_role
from app.models.models import User, SystemConfig, AuditLog
from app.schemas.admin import SystemConfigOut, SystemConfigUpdate, AuditLogOut
from app.schemas.auth import UserOut, UserCreate
from app.services.audit import record_audit

router = APIRouter(prefix="/admin", tags=["Administration"])

@router.get("/config", response_model=List[SystemConfigOut])
def get_system_config(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    return db.query(SystemConfig).all()

@router.put("/config/{key}", response_model=SystemConfigOut)
def update_system_config(
    key: str,
    update: SystemConfigUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    cfg = db.query(SystemConfig).filter(SystemConfig.key == key).first()
    if not cfg:
        cfg = SystemConfig(key=key, value=update.value, description=update.description)
        db.add(cfg)
    else:
        cfg.value = update.value
        if update.description:
            cfg.description = update.description
    db.commit()
    db.refresh(cfg)

    # Audit log
    record_audit(
        db=db,
        user=current_user.username,
        action="UPDATE_SYSTEM_CONFIG",
        details={"key": key, "new_value": cfg.value}
    )

    return cfg

@router.get("/users", response_model=List[UserOut])
def get_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    return db.query(User).all()

@router.post("/users", response_model=UserOut)
def create_user(
    new_user: UserCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    existing = db.query(User).filter(User.username == new_user.username).first()
    if existing:
        raise HTTPException(status_code=400, detail="Username already registered")

    user_obj = User(
        name=new_user.name,
        username=new_user.username,
        password_hash=get_password_hash(new_user.password),
        role=new_user.role,
        location_id=new_user.location_id
    )
    db.add(user_obj)
    db.commit()
    db.refresh(user_obj)

    record_audit(
        db=db,
        user=current_user.username,
        action="CREATE_USER",
        details={"created_username": user_obj.username, "role": user_obj.role}
    )

    return user_obj

@router.get("/audit", response_model=List[AuditLogOut])
def get_audit_logs(
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    return db.query(AuditLog).order_by(AuditLog.timestamp.desc()).offset(offset).limit(limit).all()
