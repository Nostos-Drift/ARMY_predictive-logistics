from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user, require_role
from app.models.models import User, Scenario
from app.schemas.scenario import (
    ScenarioRunRequest, ScenarioOut, ScenarioCompareRequest, ScenarioCompareOut
)
from app.services.scenario_engine import scenario_engine

router = APIRouter(prefix="/scenario", tags=["Scenarios (What-If Analysis)"])

@router.post("/run", response_model=ScenarioOut)
def run_scenario(
    req: ScenarioRunRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    sc = scenario_engine.run_scenario(
        db=db,
        name=req.name,
        closed_edge_ids=req.closed_edge_ids or [],
        temp_drop_c=req.temp_drop_c or 0.0,
        strength_multiplier_pct=req.strength_multiplier_pct or 0.0,
        convoy_delay_days=req.convoy_delay_days or 0.0,
        disabled_modes=req.disabled_modes or []
    )
    return sc

@router.get("", response_model=List[ScenarioOut])
def get_scenarios(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    return db.query(Scenario).order_by(Scenario.created_at.desc()).limit(50).all()

@router.get("/{scenario_id}", response_model=ScenarioOut)
def get_scenario(
    scenario_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    sc = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not sc:
        raise HTTPException(status_code=404, detail=f"Scenario {scenario_id} not found")
    return sc

@router.post("/compare", response_model=ScenarioCompareOut)
def compare_scenarios(
    req: ScenarioCompareRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    comparison = scenario_engine.compare_scenarios(
        db=db,
        scenario_id_1=req.scenario_id_1,
        scenario_id_2=req.scenario_id_2
    )
    return comparison
