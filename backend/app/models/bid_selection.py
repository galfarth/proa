"""Decision history. Only reversal metadata may change after creation."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.company import Record


class BidSelection(Record, Base):
    __tablename__ = "bid_selections"
    __table_args__ = (
        ForeignKeyConstraint(
            ["proposal_id", "bid_id"],
            ["proposals.id", "proposals.bid_id"],
            name="fk_selection_proposal_bid",
        ),
        Index(
            "uq_bid_selection_active",
            "bid_id",
            unique=True,
            postgresql_where=text("reversed_at IS NULL"),
            sqlite_where=text("reversed_at IS NULL"),
        ),
        CheckConstraint(
            "length(trim(justification)) > 0", name="ck_selection_justification"
        ),
        CheckConstraint(
            "(reversed_at IS NULL AND reversed_by IS NULL "
            "AND reversal_reason IS NULL) OR (reversed_at IS NOT NULL "
            "AND reversed_by IS NOT NULL AND reversal_reason IS NOT NULL "
            "AND length(trim(reversal_reason)) > 0 AND reversed_at >= selected_at)",
            name="ck_selection_reversal",
        ),
    )
    bid_id: Mapped[UUID] = mapped_column(ForeignKey("bids.id"), index=True)
    proposal_id: Mapped[UUID] = mapped_column(index=True)
    selected_by: Mapped[UUID] = mapped_column(
        ForeignKey("user_profiles.id"), index=True
    )
    selected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    justification: Mapped[str] = mapped_column(Text)
    decision_snapshot: Mapped[dict] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql")
    )
    reversed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reversed_by: Mapped[UUID | None] = mapped_column(
        ForeignKey("user_profiles.id"), index=True
    )
    reversal_reason: Mapped[str | None] = mapped_column(Text)
