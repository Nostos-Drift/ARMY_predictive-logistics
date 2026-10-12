import numpy as np
import pandas as pd
from typing import Dict, Any, Tuple
from sqlalchemy.orm import Session
from sklearn.linear_model import LogisticRegression
from app.models.models import RoadEdge, Weather

class RoadDisruptionPredictor:
    """
    Predicts probability of road blockage P(closure) and expected closure duration
    based on snowfall, sub-zero temperature, wind velocity, and altitude pass exposure.
    """
    def __init__(self):
        self.model = LogisticRegression(C=1.0, random_state=42)
        # Train on baseline meteorological thresholds
        # Features: [snowfall_cm, temp_c, wind_kph, is_high_altitude_pass]
        X_train = np.array([
            [0.0, 10.0, 15.0, 0],   # Mild valley -> Open (0)
            [2.0, 2.0, 20.0, 0],    # Light snow -> Open (0)
            [12.0, -5.0, 35.0, 0],  # Moderate snow valley -> Open (0)
            [18.0, -8.0, 45.0, 1],  # Heavy snow pass -> Closed (1)
            [28.0, -14.0, 60.0, 1], # Blizzard pass -> Closed (1)
            [35.0, -18.0, 50.0, 1], # Avalanche blockage -> Closed (1)
            [5.0, -4.0, 30.0, 1],   # Moderate pass -> Open (0)
            [22.0, -10.0, 55.0, 0], # Blizzard valley -> Closed (1)
        ])
        y_train = np.array([0, 0, 0, 1, 1, 1, 0, 1])
        self.model.fit(X_train, y_train)

    def predict_edge_risk(self, snowfall_cm: float, temp_c: float, wind_kph: float, is_pass: bool) -> Tuple[float, float]:
        """
        Returns (p_closure, expected_duration_days)
        """
        X = np.array([[snowfall_cm, temp_c, wind_kph, 1 if is_pass else 0]])
        probs = self.model.predict_proba(X)[0]
        p_closure = round(float(probs[1]), 3)

        # Expected duration is proportional to snow accumulation and wind drift
        expected_duration = round(max(0.5, (snowfall_cm / 5.0) * (1.5 if is_pass else 1.0)), 1)
        return p_closure, expected_duration

    def update_all_road_risks(self, db: Session, simulated_edge_overrides: Dict[str, Dict[str, Any]] = None):
        """
        Updates database road_edges with calculated risk scores.
        """
        simulated_edge_overrides = simulated_edge_overrides or {}
        edges = db.query(RoadEdge).all()

        for edge in edges:
            is_pass = "pass" in edge.id.lower() or "pass" in edge.name.lower() or "ridge" in edge.name.lower()

            if edge.id in simulated_edge_overrides:
                override = simulated_edge_overrides[edge.id]
                edge.risk_score = override.get("risk_score", edge.risk_score)
                edge.status = override.get("status", edge.status)
            else:
                # Get latest weather near edge or default
                latest_weather = db.query(Weather).filter(Weather.edge_id == edge.id).order_by(Weather.timestamp.desc()).first()
                if latest_weather:
                    p_closure, _ = self.predict_edge_risk(
                        latest_weather.snowfall_cm,
                        latest_weather.temp_c,
                        latest_weather.wind_kph,
                        is_pass
                    )
                else:
                    # Synthetic baseline risk based on pass profile
                    p_closure = 0.25 if is_pass else 0.08

                edge.risk_score = p_closure
                if p_closure > 0.70:
                    edge.status = "restricted"

        db.commit()

road_predictor = RoadDisruptionPredictor()
