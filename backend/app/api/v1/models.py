from typing import List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user, require_role
from app.models.models import User, ModelRegistry
from app.schemas.model import ModelRegistryOut, RetrainRequest, RollbackRequest
from app.services.audit import record_audit
from app.ml.forecast_models import forecaster
from app.ml.road_risk_model import road_predictor

router = APIRouter(prefix="/models", tags=["Model Registry & MLOps"])

@router.get("", response_model=List[ModelRegistryOut])
def get_model_registry(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return db.query(ModelRegistry).order_by(ModelRegistry.training_date.desc()).all()

@router.post("/retrain")
def retrain_models(
    req: RetrainRequest = RetrainRequest(),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
) -> Dict[str, Any]:
    """
    Retrains forecast and road closure models, benchmarks performance, and updates Model Registry.
    """
    results = forecaster.train_models(db)
    road_predictor.update_all_road_risks(db)

    # Audit log
    record_audit(
        db=db,
        user=current_user.username,
        action="RETRAIN_MODELS",
        details={"results": results}
    )

    return {
        "status": "success",
        "message": "Predictive models successfully retrained and registered.",
        "results": results
    }

@router.post("/{model_id}/rollback", response_model=ModelRegistryOut)
def rollback_model(
    model_id: str,
    req: RollbackRequest = RollbackRequest(),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    model_entry = db.query(ModelRegistry).filter(ModelRegistry.id == model_id).first()
    if not model_entry:
        raise HTTPException(status_code=404, detail=f"Model registry entry {model_id} not found")

    # Set as active and rollback parameters
    db.query(ModelRegistry).filter(ModelRegistry.model_name == model_entry.model_name).update({"is_active": False})
    model_entry.is_active = True
    db.commit()
    db.refresh(model_entry)

    record_audit(
        db=db,
        user=current_user.username,
        action="ROLLBACK_MODEL",
        details={"model_id": model_entry.id, "version": model_entry.version}
    )

    return model_entry
