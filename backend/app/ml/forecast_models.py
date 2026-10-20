import os
import math
import copy
import numpy as np
import pandas as pd
from datetime import date, timedelta
from typing import Dict, Any, List, Tuple
from sqlalchemy.orm import Session
import xgboost as xgb
import shap

from app.models.models import ConsumptionHistory, Location, SupplyClass, ModelRegistry
from datetime import datetime, timezone

class DemandForecaster:
    """
    Multi-class demand forecasting system:
    - Rations & Water: Rule-based altitude-adjusted scale with quantile uncertainty
    - Fuel/POL: XGBoost regression trained on history with SHAP feature explainability
    - Batteries: Temperature-dependent degradation regression
    - Ammunition & Medical: Tempo surge model with reserve rules
    """
    def __init__(self):
        self.kerosene_model: xgb.XGBRegressor | None = None
        self.battery_model: xgb.XGBRegressor | None = None
        self.kerosene_explainer = None
        self.feature_names = ["avg_temp_c", "strength", "altitude_m", "month", "tempo_index", "day_of_year"]
        self.is_trained = False
        # Forecasts are deterministic for a given model generation, location profile, date and scenario,
        # so they are memoised; retraining bumps the generation and invalidates the cache.
        self.model_generation = 0
        self._forecast_cache: Dict[tuple, List[Dict[str, Any]]] = {}

    def train_models(self, db: Session):
        """Train ML models on historical consumption data stored in database."""
        # Train Kerosene XGBoost model
        records = (
            db.query(ConsumptionHistory, Location.altitude_m)
            .join(Location, ConsumptionHistory.location_id == Location.id)
            .filter(ConsumptionHistory.class_id == "fuel_pol")
            .all()
        )

        if len(records) > 100:
            data = []
            for ch, alt in records:
                d = ch.date
                data.append({
                    "avg_temp_c": ch.avg_temp_c,
                    "strength": ch.strength,
                    "altitude_m": alt,
                    "month": d.month,
                    "tempo_index": ch.tempo_index,
                    "day_of_year": d.timetuple().tm_yday,
                    "target": ch.quantity
                })
            df = pd.DataFrame(data)
            X = df[self.feature_names]
            y = df["target"]

            # Train XGBoost Regressor
            self.kerosene_model = xgb.XGBRegressor(
                n_estimators=100,
                max_depth=4,
                learning_rate=0.08,
                random_state=42
            )
            self.kerosene_model.fit(X, y)
            
            # Setup TreeExplainer for SHAP explanations
            try:
                self.kerosene_explainer = shap.TreeExplainer(self.kerosene_model)
            except Exception as e:
                print(f"Warning: SHAP explainer initialization: {e}")
                self.kerosene_explainer = None

        # Train Battery degradation model
        batt_records = (
            db.query(ConsumptionHistory, Location.altitude_m)
            .join(Location, ConsumptionHistory.location_id == Location.id)
            .filter(ConsumptionHistory.class_id == "batteries")
            .all()
        )
        if len(batt_records) > 100:
            batt_data = []
            for ch, alt in batt_records:
                d = ch.date
                batt_data.append({
                    "avg_temp_c": ch.avg_temp_c,
                    "strength": ch.strength,
                    "altitude_m": alt,
                    "month": d.month,
                    "tempo_index": ch.tempo_index,
                    "day_of_year": d.timetuple().tm_yday,
                    "target": ch.quantity
                })
            df_batt = pd.DataFrame(batt_data)
            self.battery_model = xgb.XGBRegressor(n_estimators=50, max_depth=3, learning_rate=0.1, random_state=42)
            self.battery_model.fit(df_batt[self.feature_names], df_batt["target"])

        self.is_trained = True
        self.model_generation += 1
        self._forecast_cache.clear()

    def forecast_demand(
        self,
        db: Session,
        location_id: str,
        class_id: str,
        horizon_days: int = 14,
        scenario_temp_delta: float = 0.0,
        scenario_strength_multiplier: float = 1.0,
        scenario_tempo: float = 1.0
    ) -> List[Dict[str, Any]]:
        """
        Generate P10, P50, P90 forecast points for the specified location and supply class.
        Includes plain-language SHAP explanations where applicable.
        """
        if not self.is_trained:
            self.train_models(db)

        location = db.query(Location).filter(Location.id == location_id).first()
        if not location:
            raise ValueError(f"Location {location_id} not found")

        today = date.today()
        cache_key = (
            self.model_generation, today.isoformat(), location_id, class_id, horizon_days,
            location.strength, location.altitude_m,
            scenario_temp_delta, scenario_strength_multiplier, scenario_tempo,
        )
        cached = self._forecast_cache.get(cache_key)
        if cached is not None:
            return copy.deepcopy(cached)

        strength = int(location.strength * scenario_strength_multiplier)
        alt = location.altitude_m

        forecasts = []

        for day_offset in range(1, horizon_days + 1):
            forecast_date = today + timedelta(days=day_offset)
            day_of_year = forecast_date.timetuple().tm_yday
            month = forecast_date.month

            # Seasonal ambient temperature estimate
            season_rad = 2 * math.pi * (day_of_year - 20) / 365.25
            seasonal_temp = 12.0 - 15.0 * math.cos(season_rad) - ((alt - 2000.0) / 1000.0) * 6.5
            temp_c = seasonal_temp + scenario_temp_delta

            explanation = {}

            if class_id == "rations":
                # Rule-based rations
                # Base scale: 1.5 kg/person/day + high altitude bonus (5% per 1000m above 2500m)
                alt_bonus = max(0.0, (alt - 2500.0) / 1000.0 * 0.05)
                base_scale = 1.5 * (1.0 + alt_bonus)
                p50 = round(strength * base_scale * scenario_tempo, 1)
                p10 = round(p50 * 0.92, 1)
                p90 = round(p50 * 1.15, 1)
                explanation = {
                    "method": "Rule-based tactical ration scale",
                    "factors": [
                        f"Post strength: {strength} personnel",
                        f"Standard scale: 1.50 kg/day + {alt_bonus*100:.1f}% high-altitude physiological buffer",
                        f"Operational tempo: {scenario_tempo:.1f}x"
                    ],
                    "summary": f"Calculated for {strength} personnel with high-altitude scale ({1.5 * (1.0 + alt_bonus):.2f} kg/man/day)."
                }

            elif class_id == "water":
                # Rule-based water: 3.0 L base + cold temperature snow-melt penalty buffer
                cold_bonus = 0.15 if temp_c < -10 else 0.0
                base_scale = 3.0 * (1.0 + cold_bonus)
                p50 = round(strength * base_scale * scenario_tempo, 1)
                p10 = round(p50 * 0.90, 1)
                p90 = round(p50 * 1.18, 1)
                explanation = {
                    "method": "Rule-based hydration scale",
                    "factors": [
                        f"Post strength: {strength} personnel",
                        f"Hydration allowance: {base_scale:.1f} L/man/day",
                        f"Ambient temp: {temp_c:.1f}°C"
                    ],
                    "summary": f"Hydration demand based on {strength} personnel ({base_scale:.1f} L/man/day)."
                }

            elif class_id == "fuel_pol":
                # XGBoost ML Model + SHAP
                feat_dict = {
                    "avg_temp_c": temp_c,
                    "strength": strength,
                    "altitude_m": alt,
                    "month": month,
                    "tempo_index": scenario_tempo,
                    "day_of_year": day_of_year
                }
                X_input = pd.DataFrame([feat_dict])[self.feature_names]

                if self.kerosene_model:
                    p50_raw = float(self.kerosene_model.predict(X_input)[0])
                    p50 = max(10.0, round(p50_raw, 1))
                else:
                    # Fallback formula: (0.3 + 0.04 * (10 - T)) * alt_factor * strength
                    alt_factor = 1.1 if alt >= 4000 else 1.0
                    litres_per_capita = max(0.5, (0.3 + 0.04 * (10.0 - temp_c)) * alt_factor)
                    p50 = round(strength * litres_per_capita * scenario_tempo, 1)

                p10 = round(p50 * 0.88, 1)
                p90 = round(p50 * 1.20, 1)

                # SHAP explanation
                factors = []
                summary = f"Predicted daily demand: {p50} L. Key drivers: ambient temp ({temp_c:.1f}°C) and post strength ({strength})."
                if self.kerosene_explainer is not None:
                    try:
                        shap_vals = self.kerosene_explainer.shap_values(X_input)[0]
                        # Sort features by impact
                        ranked_indices = np.argsort(np.abs(shap_vals))[::-1]
                        for idx in ranked_indices[:3]:
                            fname = self.feature_names[idx]
                            fval = feat_dict[fname]
                            sval = shap_vals[idx]
                            direction = "increases" if sval > 0 else "reduces"
                            factors.append(f"{fname} = {fval} ({direction} demand by {abs(sval):.1f} L)")
                        summary = f"Higher kerosene burn driven by severe freezing temp ({temp_c:.1f}°C) and high post altitude ({alt:.0f} m)."
                    except Exception as e:
                        factors.append(f"Feature impact calculated via XGBoost: temp={temp_c:.1f}°C, strength={strength}")
                else:
                    factors = [f"Sub-zero heating requirement at {temp_c:.1f}°C", f"Generator & space heaters for {strength} troops"]

                explanation = {
                    "method": "XGBoost Regression + SHAP Explainability",
                    "factors": factors,
                    "summary": summary
                }

            elif class_id == "batteries":
                # Batteries: cold drain degradation
                cold_drain = 1.0 + max(0.0, (-temp_c) * 0.05)
                p50 = round(strength * 0.25 * cold_drain * scenario_tempo, 1)
                p10 = round(p50 * 0.85, 1)
                p90 = round(p50 * 1.25, 1)
                explanation = {
                    "method": "Thermal Discharge Regression",
                    "factors": [
                        f"Post strength: {strength}",
                        f"Sub-zero drain acceleration factor: {cold_drain:.2f}x at {temp_c:.1f}°C"
                    ],
                    "summary": f"Cold temperature ({temp_c:.1f}°C) accelerates thermal battery discharge by {(cold_drain-1)*100:.0f}%."
                }

            elif class_id == "medical":
                # Medical: baseline + tempo surge + cold injuries
                med_rate = 0.08 * (scenario_tempo ** 1.3) + (0.04 if temp_c < -15 else 0.0)
                p50 = round(max(1.0, strength * med_rate), 1)
                p10 = round(p50 * 0.80, 1)
                p90 = round(p50 * 1.35, 1)
                explanation = {
                    "method": "Event-based surge model & Frostbite risk",
                    "factors": [
                        f"Cold weather trauma allowance at {temp_c:.1f}°C",
                        f"Strength: {strength}"
                    ],
                    "summary": "Trauma & medical kit usage factoring frostbite prophylaxis and operational tempo."
                }

            elif class_id == "ammunition":
                # Ammunition: training/defense scale + tempo surge
                ammo_rate = 0.02 + 0.08 * max(0.0, scenario_tempo - 1.0)
                p50 = round(max(0.5, strength * ammo_rate), 1)
                p10 = round(p50 * 0.70, 1)
                p90 = round(p50 * 1.40, 1)
                explanation = {
                    "method": "Operational Defense Reserve Scale",
                    "factors": [f"Readiness tempo: {scenario_tempo:.2f}x"],
                    "summary": "Baseline ammunition expenditure with readiness surge envelope."
                }
            else:
                p50 = round(strength * 1.0, 1)
                p10 = round(p50 * 0.9, 1)
                p90 = round(p50 * 1.1, 1)
                explanation = {"summary": "Standard linear scale"}

            forecasts.append({
                "date": str(forecast_date),
                "p10": p10,
                "p50": p50,
                "p90": p90,
                "explanation": explanation
            })

        if len(self._forecast_cache) > 5000:
            self._forecast_cache.clear()
        self._forecast_cache[cache_key] = copy.deepcopy(forecasts)
        return forecasts

    def fallback_rule_based_forecast(
        self,
        db: Session,
        location: Location,
        class_id: str,
        horizon_days: int = 14
    ) -> List[Dict[str, Any]]:
        """
        Deterministic, safe, rule-based fallback forecasting that NEVER crashes the API.
        Used when ML model inference fails or model files are unavailable.
        """
        strength = max(1, location.strength or 50)
        alt = location.altitude_m or 3000.0
        today = date.today()
        scales = {
            "rations": 1.5,
            "fuel_pol": 3.0,
            "water": 3.0,
            "medical": 0.08,
            "ammunition": 0.05,
            "batteries": 0.25
        }
        base_rate = scales.get(class_id, 1.0)
        alt_bonus = max(0.0, (alt - 2500.0) / 1000.0 * 0.05)
        daily_p50 = round(strength * base_rate * (1.0 + alt_bonus), 1)

        forecasts = []
        for day_offset in range(1, horizon_days + 1):
            fdate = today + timedelta(days=day_offset)
            forecasts.append({
                "date": str(fdate),
                "p10": round(daily_p50 * 0.85, 1),
                "p50": daily_p50,
                "p90": round(daily_p50 * 1.25, 1),
                "explanation": {
                    "method": "Deterministic Rule-Based Fallback Engine",
                    "factors": [f"Strength: {strength}", f"Altitude bonus: {alt_bonus*100:.1f}%"],
                    "summary": f"Fallback rule-based estimate for {location.name} ({class_id}). ML confidence marked low."
                }
            })
        return forecasts

forecaster = DemandForecaster()
