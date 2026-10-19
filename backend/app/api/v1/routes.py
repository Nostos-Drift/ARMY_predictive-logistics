import json
from typing import List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user, require_role
from app.models.models import User, RoadEdge, Location
from app.schemas.route import RoadEdgeOut, RoadStatusUpdate, RouteRiskOut
from app.services.audit import record_audit
from app.ml.road_risk_model import road_predictor
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/routes", tags=["Routes & Graph"])

@router.get("", response_model=List[RoadEdgeOut])
def get_routes(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> List[RoadEdge]:
    """
    Returns all road corridors with telemetry status, length, and risk scores.
    """
    return db.query(RoadEdge).all()

@router.get("/graph")
def get_routes_graph_geojson(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Dict[str, Any]:
    """
    Returns the network graph as a GeoJSON FeatureCollection with road edges and nodes.
    """
    edges = db.query(RoadEdge).all()
    locations = db.query(Location).all()

    features = []
    # Add locations as Point features
    for loc in locations:
        features.append({
            "type": "Feature",
            "geometry": {
                "type": "Point",
                "coordinates": [loc.longitude, loc.latitude]
            },
            "properties": {
                "id": loc.id,
                "name": loc.name,
                "type": loc.type,
                "altitude_m": loc.altitude_m,
                "strength": loc.strength,
                "storage_capacity": loc.storage_capacity
            }
        })

    # Add road edges as LineString features
    for edge in edges:
        geom = json.loads(edge.geom_geojson) if edge.geom_geojson else None
        features.append({
            "type": "Feature",
            "geometry": geom,
            "properties": {
                "id": edge.id,
                "name": edge.name,
                "from_node": edge.from_node,
                "to_node": edge.to_node,
                "length_km": edge.length_km,
                "base_speed_kph": edge.base_speed_kph,
                "status": edge.status,
                "risk_score": edge.risk_score
            }
        })

    return {
        "type": "FeatureCollection",
        "features": features
    }

@router.get("/risk", response_model=List[RouteRiskOut])
def get_routes_risk(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    edges = db.query(RoadEdge).all()
    results = []
    for e in edges:
        if e.risk_score >= 0.7 or e.status == "closed":
            level = "SEVERE"
        elif e.risk_score >= 0.4:
            level = "HIGH"
        elif e.risk_score >= 0.2:
            level = "MEDIUM"
        else:
            level = "LOW"

        results.append(RouteRiskOut(
            edge_id=e.id,
            edge_name=e.name,
            id=e.id,
            name=e.name,
            status=e.status,
            risk_score=e.risk_score,
            from_node=e.from_node,
            to_node=e.to_node,
            risk_level=level,
            length_km=e.length_km
        ))
    return results

@router.post("/{edge_id}/status", response_model=RoadEdgeOut)
async def update_road_status(
    edge_id: str,
    update: RoadStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    edge = db.query(RoadEdge).filter(RoadEdge.id == edge_id).first()
    if not edge:
        raise HTTPException(status_code=404, detail=f"Road edge {edge_id} not found")

    edge.status = update.status
    if update.risk_score is not None:
        edge.risk_score = update.risk_score
    db.commit()
    db.refresh(edge)

    # Audit log
    record_audit(
        db=db,
        user=current_user.username,
        action="UPDATE_ROAD_STATUS",
        details={"edge_id": edge.id, "status": edge.status, "risk_score": edge.risk_score}
    )

    await ws_manager.broadcast({
        "type": "ROAD_STATUS_CHANGE",
        "data": {
            "edge_id": edge.id,
            "status": edge.status,
            "risk_score": edge.risk_score
        }
    })

    return edge
