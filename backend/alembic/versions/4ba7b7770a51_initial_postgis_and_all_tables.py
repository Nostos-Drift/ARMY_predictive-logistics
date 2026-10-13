"""initial_postgis_and_all_tables

Revision ID: 4ba7b7770a51
Revises: 
Create Date: 2026-10-13 14:56:35.628738

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '4ba7b7770a51'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    # 1. Enable PostGIS extension if PostgreSQL
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS postgis;")

    # 2. Locations
    op.create_table(
        'locations',
        sa.Column('id', sa.String(length=50), primary_key=True),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('type', sa.String(length=30), nullable=False),
        sa.Column('latitude', sa.Float(), nullable=False),
        sa.Column('longitude', sa.Float(), nullable=False),
        sa.Column('altitude_m', sa.Float(), nullable=False),
        sa.Column('strength', sa.Integer(), server_default='0'),
        sa.Column('storage_capacity', sa.Float(), server_default='10000.0'),
        sa.Column('geom_geojson', sa.Text(), nullable=True),
    )

    # 3. Supply Classes
    op.create_table(
        'supply_classes',
        sa.Column('id', sa.String(length=50), primary_key=True),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('unit', sa.String(length=20), nullable=False),
        sa.Column('shelf_life_days', sa.Integer(), server_default='365'),
        sa.Column('cold_chain_required', sa.Boolean(), server_default=sa.false()),
        sa.Column('default_scale_per_person_day', sa.Float(), server_default='1.0'),
    )

    # 4. Users
    op.create_table(
        'users',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('username', sa.String(length=50), nullable=False, unique=True),
        sa.Column('password_hash', sa.String(length=255), nullable=False),
        sa.Column('role', sa.String(length=30), nullable=False),
        sa.Column('location_id', sa.String(length=50), sa.ForeignKey('locations.id'), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
    )
    op.create_index('ix_users_username', 'users', ['username'])

    # 5. Stock Levels
    op.create_table(
        'stock_levels',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('location_id', sa.String(length=50), sa.ForeignKey('locations.id'), nullable=False),
        sa.Column('class_id', sa.String(length=50), sa.ForeignKey('supply_classes.id'), nullable=False),
        sa.Column('quantity', sa.Float(), nullable=False),
        sa.Column('timestamp', sa.DateTime(), nullable=True),
        sa.Column('source', sa.String(length=20), server_default='manual'),
    )
    op.create_index('ix_stock_levels_location_id', 'stock_levels', ['location_id'])
    op.create_index('ix_stock_levels_class_id', 'stock_levels', ['class_id'])
    op.create_index('ix_stock_levels_timestamp', 'stock_levels', ['timestamp'])
    op.create_index('idx_stock_loc_class_time', 'stock_levels', ['location_id', 'class_id', 'timestamp'])

    # 6. Consumption History
    op.create_table(
        'consumption_history',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('location_id', sa.String(length=50), sa.ForeignKey('locations.id'), nullable=False),
        sa.Column('class_id', sa.String(length=50), sa.ForeignKey('supply_classes.id'), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('quantity', sa.Float(), nullable=False),
        sa.Column('avg_temp_c', sa.Float(), server_default='0.0'),
        sa.Column('strength', sa.Integer(), server_default='0'),
        sa.Column('tempo_index', sa.Float(), server_default='1.0'),
        sa.Column('notes', sa.String(length=255), nullable=True),
    )
    op.create_index('ix_consumption_history_location_id', 'consumption_history', ['location_id'])
    op.create_index('ix_consumption_history_class_id', 'consumption_history', ['class_id'])
    op.create_index('ix_consumption_history_date', 'consumption_history', ['date'])
    op.create_index('idx_consumption_loc_class_date', 'consumption_history', ['location_id', 'class_id', 'date'])

    # 7. Road Edges
    op.create_table(
        'road_edges',
        sa.Column('id', sa.String(length=50), primary_key=True),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('from_node', sa.String(length=50), sa.ForeignKey('locations.id'), nullable=False),
        sa.Column('to_node', sa.String(length=50), sa.ForeignKey('locations.id'), nullable=False),
        sa.Column('length_km', sa.Float(), nullable=False),
        sa.Column('base_speed_kph', sa.Float(), server_default='30.0'),
        sa.Column('max_vehicle_load', sa.Float(), server_default='10000.0'),
        sa.Column('status', sa.String(length=20), server_default='open'),
        sa.Column('risk_score', sa.Float(), server_default='0.0'),
        sa.Column('geom_geojson', sa.Text(), nullable=True),
    )

    # 8. Weather
    op.create_table(
        'weather',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('location_id', sa.String(length=50), sa.ForeignKey('locations.id'), nullable=True),
        sa.Column('edge_id', sa.String(length=50), sa.ForeignKey('road_edges.id'), nullable=True),
        sa.Column('timestamp', sa.DateTime(), nullable=True),
        sa.Column('temp_c', sa.Float(), nullable=False),
        sa.Column('snowfall_cm', sa.Float(), server_default='0.0'),
        sa.Column('wind_kph', sa.Float(), server_default='0.0'),
        sa.Column('visibility_km', sa.Float(), server_default='10.0'),
        sa.Column('forecast_horizon_h', sa.Integer(), server_default='24'),
    )
    op.create_index('ix_weather_timestamp', 'weather', ['timestamp'])

    # 9. Vehicles
    op.create_table(
        'vehicles',
        sa.Column('id', sa.String(length=50), primary_key=True),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('type', sa.String(length=30), nullable=False),
        sa.Column('capacity_kg', sa.Float(), nullable=False),
        sa.Column('location_id', sa.String(length=50), sa.ForeignKey('locations.id'), nullable=True),
        sa.Column('status', sa.String(length=30), server_default='idle'),
        sa.Column('range_km', sa.Float(), server_default='500.0'),
        sa.Column('current_lat', sa.Float(), nullable=True),
        sa.Column('current_lng', sa.Float(), nullable=True),
    )

    # 10. Forecasts
    op.create_table(
        'forecasts',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('location_id', sa.String(length=50), sa.ForeignKey('locations.id'), nullable=False),
        sa.Column('class_id', sa.String(length=50), sa.ForeignKey('supply_classes.id'), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('p10', sa.Float(), nullable=False),
        sa.Column('p50', sa.Float(), nullable=False),
        sa.Column('p90', sa.Float(), nullable=False),
        sa.Column('model_version', sa.String(length=50), server_default='v1.0'),
        sa.Column('explanation_json', sa.JSON(), nullable=True),
        sa.Column('confidence', sa.String(length=20), server_default='high'),
    )
    op.create_index('ix_forecasts_location_id', 'forecasts', ['location_id'])
    op.create_index('ix_forecasts_class_id', 'forecasts', ['class_id'])
    op.create_index('ix_forecasts_date', 'forecasts', ['date'])
    op.create_index('idx_forecast_loc_class_date', 'forecasts', ['location_id', 'class_id', 'date'])

    # 11. Alerts
    op.create_table(
        'alerts',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('severity', sa.String(length=20), nullable=False),
        sa.Column('type', sa.String(length=50), nullable=False),
        sa.Column('location_id', sa.String(length=50), sa.ForeignKey('locations.id'), nullable=True),
        sa.Column('message', sa.Text(), nullable=False),
        sa.Column('reason', sa.Text(), nullable=True),
        sa.Column('recommended_action', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('acknowledged_by', sa.String(length=50), nullable=True),
        sa.Column('is_acknowledged', sa.Boolean(), server_default=sa.false()),
    )
    op.create_index('ix_alerts_location_id', 'alerts', ['location_id'])
    op.create_index('ix_alerts_created_at', 'alerts', ['created_at'])

    # 12. Movement Plans
    op.create_table(
        'movement_plans',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('status', sa.String(length=20), server_default='draft'),
        sa.Column('created_by', sa.String(length=50), server_default='system'),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('approved_by', sa.String(length=50), nullable=True),
        sa.Column('approved_at', sa.DateTime(), nullable=True),
        sa.Column('total_risk_score', sa.Float(), server_default='0.0'),
        sa.Column('total_cost', sa.Float(), server_default='0.0'),
        sa.Column('notes', sa.Text(), nullable=True),
    )

    # 13. Plan Legs
    op.create_table(
        'plan_legs',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('plan_id', sa.String(length=36), sa.ForeignKey('movement_plans.id'), nullable=False),
        sa.Column('from_location_id', sa.String(length=50), sa.ForeignKey('locations.id'), nullable=False),
        sa.Column('to_location_id', sa.String(length=50), sa.ForeignKey('locations.id'), nullable=False),
        sa.Column('class_id', sa.String(length=50), sa.ForeignKey('supply_classes.id'), nullable=False),
        sa.Column('quantity', sa.Float(), nullable=False),
        sa.Column('mode', sa.String(length=30), nullable=False),
        sa.Column('vehicle_id', sa.String(length=50), sa.ForeignKey('vehicles.id'), nullable=True),
        sa.Column('depart_time', sa.DateTime(), nullable=False),
        sa.Column('eta', sa.DateTime(), nullable=False),
        sa.Column('risk_score', sa.Float(), server_default='0.0'),
    )

    # 14. Scenarios
    op.create_table(
        'scenarios',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('params_json', sa.JSON(), nullable=False),
        sa.Column('result_json', sa.JSON(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
    )

    # 15. Audit Log
    op.create_table(
        'audit_log',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('user', sa.String(length=50), nullable=False),
        sa.Column('action', sa.String(length=100), nullable=False),
        sa.Column('timestamp', sa.DateTime(), nullable=True),
        sa.Column('details_json', sa.JSON(), nullable=True),
    )

    # 16. System Config
    op.create_table(
        'system_config',
        sa.Column('key', sa.String(length=50), primary_key=True),
        sa.Column('value', sa.String(length=255), nullable=False),
        sa.Column('description', sa.String(length=255), nullable=True),
    )

    # 17. Model Registry
    op.create_table(
        'model_registry',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('model_name', sa.String(length=50), nullable=False),
        sa.Column('class_id', sa.String(length=50), nullable=True),
        sa.Column('version', sa.String(length=30), nullable=False),
        sa.Column('metrics_json', sa.JSON(), nullable=True),
        sa.Column('training_date', sa.DateTime(), nullable=True),
        sa.Column('is_active', sa.Boolean(), server_default=sa.true()),
        sa.Column('artifact_path', sa.String(length=255), nullable=True),
        sa.Column('parameters_json', sa.JSON(), nullable=True),
    )
    op.create_index('ix_model_registry_model_name', 'model_registry', ['model_name'])

    # 18. Sync Log
    op.create_table(
        'sync_log',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('client_id', sa.String(length=50), nullable=False),
        sa.Column('action', sa.String(length=50), nullable=False),
        sa.Column('idempotency_key', sa.String(length=100), nullable=False, unique=True),
        sa.Column('client_timestamp', sa.DateTime(), nullable=False),
        sa.Column('server_timestamp', sa.DateTime(), nullable=True),
        sa.Column('status', sa.String(length=20), server_default='applied'),
        sa.Column('payload_json', sa.JSON(), nullable=True),
    )
    op.create_index('ix_sync_log_idempotency_key', 'sync_log', ['idempotency_key'])

def downgrade() -> None:
    op.drop_table('sync_log')
    op.drop_table('model_registry')
    op.drop_table('system_config')
    op.drop_table('audit_log')
    op.drop_table('scenarios')
    op.drop_table('plan_legs')
    op.drop_table('movement_plans')
    op.drop_table('alerts')
    op.drop_table('forecasts')
    op.drop_table('vehicles')
    op.drop_table('weather')
    op.drop_table('road_edges')
    op.drop_table('consumption_history')
    op.drop_table('stock_levels')
    op.drop_table('users')
    op.drop_table('supply_classes')
    op.drop_table('locations')
