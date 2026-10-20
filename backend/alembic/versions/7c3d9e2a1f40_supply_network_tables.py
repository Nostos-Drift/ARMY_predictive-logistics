"""supply_network_tables

Synthetic canteen facilities, their inventory, and supply proposals.

Revision ID: 7c3d9e2a1f40
Revises: 4ba7b7770a51
Create Date: 2026-10-20 18:30:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '7c3d9e2a1f40'
down_revision: Union[str, Sequence[str], None] = '4ba7b7770a51'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'supply_facilities',
        sa.Column('id', sa.String(50), primary_key=True),
        sa.Column('code', sa.String(20), nullable=False, unique=True),
        sa.Column('name', sa.String(100), nullable=False),
        sa.Column('facility_type', sa.String(30), server_default='canteen'),
        sa.Column('latitude', sa.Float, nullable=True),
        sa.Column('longitude', sa.Float, nullable=True),
        sa.Column('status', sa.String(20), server_default='active'),
        sa.Column('is_synthetic', sa.Boolean, server_default=sa.true()),
        sa.Column('data_source', sa.String(50), server_default='synthetic_seed'),
        sa.Column('notes', sa.String(255), nullable=True),
    )
    op.create_table(
        'facility_inventory',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('facility_id', sa.String(50), sa.ForeignKey('supply_facilities.id'), nullable=False, index=True),
        sa.Column('class_id', sa.String(50), sa.ForeignKey('supply_classes.id'), nullable=False, index=True),
        sa.Column('on_hand', sa.Float, nullable=False),
        sa.Column('reserved', sa.Float, nullable=False, server_default='0'),
        sa.Column('protected_minimum', sa.Float, nullable=False, server_default='0'),
        sa.Column('unit', sa.String(20), nullable=False),
        sa.Column('updated_at', sa.DateTime, nullable=True),
        sa.Column('version', sa.Integer, nullable=False, server_default='1'),
        sa.UniqueConstraint('facility_id', 'class_id', name='uq_facility_inventory_facility_class'),
    )
    op.create_table(
        'supply_proposals',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('base_location_id', sa.String(50), sa.ForeignKey('locations.id'), nullable=False, index=True),
        sa.Column('class_id', sa.String(50), sa.ForeignKey('supply_classes.id'), nullable=False, index=True),
        sa.Column('status', sa.String(20), nullable=False, index=True),
        sa.Column('strategy', sa.String(50), nullable=False),
        sa.Column('outcome', sa.String(20), nullable=False),
        sa.Column('unit', sa.String(20), nullable=False),
        sa.Column('shortage', sa.Float, nullable=False),
        sa.Column('total_quantity', sa.Float, nullable=False),
        sa.Column('remaining_shortage', sa.Float, nullable=False),
        sa.Column('preferred_facility_id', sa.String(50), sa.ForeignKey('supply_facilities.id'), nullable=True),
        sa.Column('inventory_fingerprint', sa.String(64), nullable=False),
        sa.Column('fingerprint_components', sa.JSON, nullable=True),
        sa.Column('explanation', sa.Text, nullable=True),
        sa.Column('idempotency_key', sa.String(100), nullable=True, unique=True),
        sa.Column('created_by', sa.String(50), nullable=False),
        sa.Column('created_at', sa.DateTime, nullable=True),
        sa.Column('decided_by', sa.String(50), nullable=True),
        sa.Column('decided_at', sa.DateTime, nullable=True),
        sa.Column('received_at', sa.DateTime, nullable=True),
        sa.Column('status_reason', sa.Text, nullable=True),
    )
    op.create_table(
        'supply_proposal_lines',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('proposal_id', sa.String(36), sa.ForeignKey('supply_proposals.id'), nullable=False, index=True),
        sa.Column('facility_id', sa.String(50), sa.ForeignKey('supply_facilities.id'), nullable=False),
        sa.Column('facility_inventory_id', sa.String(36), sa.ForeignKey('facility_inventory.id'), nullable=False),
        sa.Column('facility_inventory_version', sa.Integer, nullable=False),
        sa.Column('sequence', sa.Integer, nullable=False, server_default='0'),
        sa.Column('quantity', sa.Float, nullable=False),
        sa.Column('facility_quantity', sa.Float, nullable=False),
        sa.Column('facility_unit', sa.String(20), nullable=False),
        sa.Column('distance_km', sa.Float, nullable=False),
        sa.Column('distance_type', sa.String(20), nullable=False, server_default='straight_line'),
        sa.Column('rationale', sa.Text, nullable=True),
    )


def downgrade() -> None:
    op.drop_table('supply_proposal_lines')
    op.drop_table('supply_proposals')
    op.drop_table('facility_inventory')
    op.drop_table('supply_facilities')
