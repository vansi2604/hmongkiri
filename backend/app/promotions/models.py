from datetime import datetime, timezone
from typing import TYPE_CHECKING, List, Optional
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base

if TYPE_CHECKING:
    from app.categories.models import ProductCategory
    from app.products.models import Product


class Promotion(Base):
    """Chiến dịch giảm giá hỗ trợ theo sản phẩm, danh mục, toàn cửa hàng & khoảng thời gian."""

    __tablename__ = "promotions"
    __table_args__ = (
        Index("ix_promotions_active_window", "is_active", "start_at", "end_at", "priority"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    code: Mapped[Optional[str]] = mapped_column(String(60), unique=True, index=True, nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    promo_type: Mapped[str] = mapped_column(String(30), default="PRODUCT_DISCOUNT", nullable=False)
    scope_type: Mapped[str] = mapped_column(String(30), default="SPECIFIC", nullable=False)

    apply_to_sale: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    apply_to_rent: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    apply_to_tailor: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    discount_type: Mapped[str] = mapped_column(String(20), default="PERCENT", nullable=False)
    discount_value: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    max_discount_amount: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    start_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True, index=True)
    end_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True, index=True)
    priority: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)

    created_by: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        nullable=False,
    )
    updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        nullable=True,
    )

    targets: Mapped[List["PromotionTarget"]] = relationship(
        "PromotionTarget",
        back_populates="promotion",
        cascade="all, delete-orphan",
        order_by="PromotionTarget.id.asc()",
    )


class PromotionTarget(Base):
    """Phạm vi áp dụng của chiến dịch (từng sản phẩm hoặc từng danh mục) kèm override & quota."""

    __tablename__ = "promotion_targets"
    __table_args__ = (
        Index(
            "uq_promotion_targets_product",
            "promotion_id",
            "product_id",
            unique=True,
            sqlite_where=text("product_id IS NOT NULL"),
            postgresql_where=text("product_id IS NOT NULL"),
        ),
        Index(
            "uq_promotion_targets_category",
            "promotion_id",
            "category_id",
            unique=True,
            sqlite_where=text("category_id IS NOT NULL"),
            postgresql_where=text("category_id IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    promotion_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("promotions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_type: Mapped[str] = mapped_column(String(20), nullable=False)  # PRODUCT | CATEGORY
    product_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("products.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    category_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("product_categories.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    include_child_categories: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    override_discount_type: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    override_discount_value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    override_max_discount_amount: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    quota_limit: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    sold_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        nullable=False,
    )

    promotion: Mapped["Promotion"] = relationship("Promotion", back_populates="targets")
    product: Mapped[Optional["Product"]] = relationship("Product")
    category: Mapped[Optional["ProductCategory"]] = relationship("ProductCategory")
