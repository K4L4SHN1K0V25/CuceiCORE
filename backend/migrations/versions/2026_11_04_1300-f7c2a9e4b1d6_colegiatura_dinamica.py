"""Colegiatura dinámica: los trámites con costo se suman a la orden de pago.

Los trámites no se copian a la orden: se calculan al leerla. Aquí solo se guarda
lo acreditado, lo condonado y lo reportado, y se convierten las órdenes que ya
existen. Una orden cerrada con trámites del calendario sin cobrar vuelve a "por
pagar", porque hasta ahora esos trámites no se cobraban en ningún lado.

Revision ID: f7c2a9e4b1d6
Revises: e2c6f4a8b1d3
Create Date: 2026-11-04 13:00:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# Identificadores de la revisión (los usa Alembic para ordenar migraciones).
revision: str = "f7c2a9e4b1d6"
down_revision: Union[str, Sequence[str], None] = "e2c6f4a8b1d3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Agrega los importes y convierte las órdenes existentes."""
    for column in ("paid_amount", "waived_amount"):
        op.add_column("tuition_orders", sa.Column(column, sa.Numeric(8, 2), server_default=sa.text("0"), nullable=False), schema="adm")
    op.add_column("tuition_orders", sa.Column("reported_amount", sa.Numeric(8, 2), nullable=True), schema="adm")
    op.execute("""
        UPDATE adm.tuition_orders SET
            paid_amount = CASE WHEN status = 'pagada' THEN tuition_amount + hologram_amount ELSE 0 END,
            waived_amount = CASE WHEN status = 'condonada' THEN tuition_amount + hologram_amount ELSE 0 END,
            reported_amount = CASE WHEN status = 'por-conciliar' THEN tuition_amount + hologram_amount END
    """)
    op.execute("""
        UPDATE adm.tuition_orders o SET status = 'pendiente', method = NULL, paid_at = NULL
        FROM acad.calendars c
        WHERE c.code = o.calendar AND o.status IN ('pagada', 'condonada') AND EXISTS (
            SELECT 1 FROM adm.requests r JOIN adm.request_types t ON t.type = r.type
            WHERE r.student_code = o.student_code AND t.cost > 0
              AND r.status NOT IN ('rechazada', 'cancelada')
              AND r.created_at::date >= c.starts_on AND (c.is_current OR r.created_at::date <= c.ends_on)
        )
    """)


def downgrade() -> None:
    """Quita los importes; las órdenes reabiertas se quedan por pagar."""
    for column in ("reported_amount", "waived_amount", "paid_amount"):
        op.drop_column("tuition_orders", column, schema="adm")
