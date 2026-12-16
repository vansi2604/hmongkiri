from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.categories.models import ProductCategoryLink
from app.core.database import Base


class Product(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(220), unique=True, index=True, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    price: Mapped[float] = mapped_column(Float, default=0.0)
    rental_price_per_day: Mapped[float] = mapped_column(Float, default=0.0)
    stock: Mapped[int] = mapped_column(Integer, default=0)
    # Cột tương thích ngược lưu code/slug của danh mục chính; nguồn chân lý N-N nằm ở product_category_links.
    category: Mapped[Optional[str]] = mapped_column(String(140), nullable=True, default=None, index=True)
    
    # Liên kết với module media (chọn media_id hoặc URL trực tiếp)
    primary_media_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("media_files.id", ondelete="SET NULL"),
        nullable=True,
    )
    primary_image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
    )

    # Danh sách hình ảnh của sản phẩm (ảnh đại diện đứng đầu, sau đó theo thứ tự display_order)
    images: Mapped[List["ProductImage"]] = relationship(
        "ProductImage",
        back_populates="product",
        cascade="all, delete-orphan",
        order_by="desc(ProductImage.is_primary), ProductImage.display_order, ProductImage.id",
    )

    # Liên kết N-N với bảng product_categories
    category_links: Mapped[List["ProductCategoryLink"]] = relationship(
        "ProductCategoryLink",
        back_populates="product",
        cascade="all, delete-orphan",
        order_by="desc(ProductCategoryLink.is_primary), ProductCategoryLink.category_id",
    )

    @property
    def categories(self) -> List[Dict[str, Any]]:
        items: List[Dict[str, Any]] = []
        for link in self.category_links:
            if link.category is not None:
                items.append(
                    {
                        "id": link.category.id,
                        "name": link.category.name,
                        "slug": link.category.slug,
                        "code": link.category.code,
                        "icon": link.category.icon,
                        "image_url": link.category.image_url,
                        "is_primary": link.is_primary,
                    }
                )
        return items

    @property
    def primary_category(self) -> Optional[Dict[str, Any]]:
        cats = self.categories
        if not cats:
            return None
        for cat in cats:
            if cat["is_primary"]:
                return cat
        return cats[0]

    def service_type_codes(self) -> set[str]:
        """Tập mã danh mục dịch vụ (FOR_SALE, FOR_RENT, CUSTOM_TAILOR) đang gắn với sản phẩm."""
        codes: set[str] = set()
        for link in self.category_links:
            if link.category and link.category.code:
                code_upper = link.category.code.upper()
                if code_upper in {"FOR_SALE", "FOR_RENT", "CUSTOM_TAILOR"}:
                    codes.add(code_upper)
        return codes

    @property
    def is_for_sale(self) -> bool:
        """Sản phẩm bán sẵn hoặc cho thuê (vẫn mua đứt được) và có giá bán > 0."""
        codes = self.service_type_codes()
        if codes:
            return ("FOR_SALE" in codes or "FOR_RENT" in codes) and float(self.price or 0) > 0
        return float(self.price or 0) > 0

    @property
    def is_for_rent(self) -> bool:
        """Cho phép thuê nếu gắn FOR_RENT (hoặc sản phẩm legacy chưa gắn nhóm dịch vụ) và giá thuê/ngày > 0."""
        codes = self.service_type_codes()
        if codes:
            return "FOR_RENT" in codes and float(self.rental_price_per_day or 0) > 0
        return float(self.rental_price_per_day or 0) > 0

    @property
    def is_for_tailor(self) -> bool:
        """Chỉ nhận may đo theo yêu cầu nếu gắn danh mục CUSTOM_TAILOR và có giá trang phục > 0."""
        return "CUSTOM_TAILOR" in self.service_type_codes() and float(self.price or 0) > 0

    @property
    def sale_pricing(self):
        cached = getattr(self, "_sale_pricing", None)
        if cached is not None:
            return cached
        from app.promotions.schemas import ServicePricingInfo

        base = float(round(float(self.price or 0.0), 0)) if self.is_for_sale else 0.0
        return ServicePricingInfo(original_price=base, final_price=base)

    @property
    def rental_pricing(self):
        cached = getattr(self, "_rental_pricing", None)
        if cached is not None:
            return cached
        from app.promotions.schemas import ServicePricingInfo

        base = float(round(float(self.rental_price_per_day or 0.0), 0)) if self.is_for_rent else 0.0
        return ServicePricingInfo(original_price=base, final_price=base)

    @property
    def tailor_pricing(self):
        cached = getattr(self, "_tailor_pricing", None)
        if cached is not None:
            return cached
        from app.promotions.schemas import ServicePricingInfo

        base = float(round(float(self.price or 0.0), 0)) if self.is_for_tailor else 0.0
        return ServicePricingInfo(original_price=base, final_price=base)


class ProductImage(Base):
    __tablename__ = "product_images"
    __table_args__ = (
        Index(
            "uq_product_images_single_primary",
            "product_id",
            unique=True,
            sqlite_where=text("is_primary = 1"),
            postgresql_where=text("is_primary IS TRUE"),
        ),
        Index(
            "uq_product_images_product_media",
            "product_id",
            "media_id",
            unique=True,
            sqlite_where=text("media_id IS NOT NULL"),
            postgresql_where=text("media_id IS NOT NULL"),
        ),
        Index(
            "ix_product_images_product_order",
            "product_id",
            "is_primary",
            "display_order",
            "id",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    product_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("products.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    media_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("media_files.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    image_url: Mapped[str] = mapped_column(String(500), nullable=False)
    alt_text: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    product: Mapped["Product"] = relationship("Product", back_populates="images")
