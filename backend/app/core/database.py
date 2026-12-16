from collections.abc import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from app.core.config import settings


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models."""
    pass


connect_args = {}
if settings.database_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(
    settings.database_url,
    connect_args=connect_args,
    pool_pre_ping=True,
    echo=settings.db_echo,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def _migrate_sqlite_products_category(target_engine) -> None:
    """Chuyển cột `products.category` từ `VARCHAR(50) NOT NULL` sang `VARCHAR(140) NULL` trên SQLite."""
    with target_engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
        cols = conn.execute(text("PRAGMA table_info(products)")).fetchall()
        cat_col = next((row for row in cols if row[1] == "category"), None)
        if not cat_col:
            return
        col_type = str(cat_col[2] or "").upper()
        is_not_null = bool(cat_col[3])
        if not is_not_null and "140" in col_type:
            return

        fk_was_on = bool(conn.execute(text("PRAGMA foreign_keys")).scalar())
        if fk_was_on:
            conn.execute(text("PRAGMA foreign_keys = OFF"))

        try:
            conn.execute(text("BEGIN IMMEDIATE"))
            conn.execute(text("DROP TABLE IF EXISTS products_new"))
            conn.execute(
                text(
                    """
                    CREATE TABLE products_new (
                        id INTEGER NOT NULL,
                        name VARCHAR(200) NOT NULL,
                        slug VARCHAR(220) NOT NULL,
                        description TEXT,
                        price FLOAT NOT NULL,
                        rental_price_per_day FLOAT NOT NULL,
                        stock INTEGER NOT NULL,
                        category VARCHAR(140),
                        primary_media_id INTEGER,
                        primary_image_url VARCHAR(500),
                        is_active BOOLEAN NOT NULL,
                        created_at DATETIME NOT NULL,
                        PRIMARY KEY (id),
                        FOREIGN KEY(primary_media_id) REFERENCES media_files (id) ON DELETE SET NULL
                    )
                    """
                )
            )
            conn.execute(
                text(
                    """
                    INSERT INTO products_new (
                        id, name, slug, description, price, rental_price_per_day,
                        stock, category, primary_media_id, primary_image_url,
                        is_active, created_at
                    )
                    SELECT
                        id, name, slug, description, price, rental_price_per_day,
                        stock, NULLIF(TRIM(category), ''), primary_media_id, primary_image_url,
                        is_active, created_at
                    FROM products
                    """
                )
            )
            conn.execute(text("DROP TABLE products"))
            conn.execute(text("ALTER TABLE products_new RENAME TO products"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_products_id ON products (id)"))
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_products_slug ON products (slug)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_products_category ON products (category)"))
            conn.execute(text("COMMIT"))
        except Exception:
            conn.execute(text("ROLLBACK"))
            raise
        finally:
            if fk_was_on:
                conn.execute(text("PRAGMA foreign_keys = ON"))


def _migrate_product_images(target_engine, is_sqlite: bool) -> None:
    """Chuẩn hóa bảng `product_images` (cột bổ sung, partial unique indexes) và backfill ảnh chính từ `products`."""
    with target_engine.begin() as conn:
        if is_sqlite:
            cols = [row[1] for row in conn.execute(text("PRAGMA table_info(product_images)")).fetchall()]
            if not cols:
                return
            if "alt_text" not in cols:
                conn.execute(text("ALTER TABLE product_images ADD COLUMN alt_text VARCHAR(255)"))
            if "created_at" not in cols:
                conn.execute(text("ALTER TABLE product_images ADD COLUMN created_at DATETIME"))
                conn.execute(
                    text("UPDATE product_images SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL")
                )

            # Dọn dữ liệu cũ trùng (nếu có) trước khi tạo partial unique index
            conn.execute(
                text(
                    """
                    UPDATE product_images
                    SET is_primary = 0
                    WHERE is_primary = 1
                      AND id NOT IN (
                          SELECT MIN(id)
                          FROM product_images
                          WHERE is_primary = 1
                          GROUP BY product_id
                      )
                    """
                )
            )
            conn.execute(
                text(
                    """
                    DELETE FROM product_images
                    WHERE media_id IS NOT NULL
                      AND id NOT IN (
                          SELECT MIN(id)
                          FROM product_images
                          WHERE media_id IS NOT NULL
                          GROUP BY product_id, media_id
                      )
                    """
                )
            )

            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS uq_product_images_single_primary
                    ON product_images (product_id)
                    WHERE is_primary = 1
                    """
                )
            )
            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS uq_product_images_product_media
                    ON product_images (product_id, media_id)
                    WHERE media_id IS NOT NULL
                    """
                )
            )
            conn.execute(
                text(
                    """
                    CREATE INDEX IF NOT EXISTS ix_product_images_product_order
                    ON product_images (product_id, is_primary, display_order, id)
                    """
                )
            )

            # Backfill ảnh đại diện của các sản phẩm cũ vào product_images nếu chưa có dòng is_primary=1
            conn.execute(
                text(
                    """
                    INSERT INTO product_images (
                        product_id, media_id, image_url, alt_text, display_order, is_primary, created_at
                    )
                    SELECT
                        p.id,
                        p.primary_media_id,
                        COALESCE(NULLIF(TRIM(p.primary_image_url), ''), mf.url),
                        p.name,
                        0,
                        1,
                        COALESCE(p.created_at, CURRENT_TIMESTAMP)
                    FROM products p
                    LEFT JOIN media_files mf ON mf.id = p.primary_media_id
                    WHERE (p.primary_media_id IS NOT NULL OR NULLIF(TRIM(p.primary_image_url), '') IS NOT NULL)
                      AND COALESCE(NULLIF(TRIM(p.primary_image_url), ''), mf.url) IS NOT NULL
                      AND NOT EXISTS (
                          SELECT 1 FROM product_images pi
                          WHERE pi.product_id = p.id AND pi.is_primary = 1
                      )
                      AND NOT EXISTS (
                          SELECT 1 FROM product_images pi
                          WHERE pi.product_id = p.id
                            AND p.primary_media_id IS NOT NULL
                            AND pi.media_id = p.primary_media_id
                      )
                    """
                )
            )
        else:
            conn.execute(
                text("ALTER TABLE product_images ADD COLUMN IF NOT EXISTS alt_text VARCHAR(255)")
            )
            conn.execute(
                text(
                    "ALTER TABLE product_images ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP"
                )
            )
            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS uq_product_images_single_primary
                    ON product_images (product_id)
                    WHERE is_primary IS TRUE
                    """
                )
            )
            conn.execute(
                text(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS uq_product_images_product_media
                    ON product_images (product_id, media_id)
                    WHERE media_id IS NOT NULL
                    """
                )
            )
            conn.execute(
                text(
                    """
                    CREATE INDEX IF NOT EXISTS ix_product_images_product_order
                    ON product_images (product_id, is_primary, display_order, id)
                    """
                )
            )
            conn.execute(
                text(
                    """
                    INSERT INTO product_images (
                        product_id, media_id, image_url, alt_text, display_order, is_primary, created_at
                    )
                    SELECT
                        p.id,
                        p.primary_media_id,
                        COALESCE(NULLIF(TRIM(p.primary_image_url), ''), mf.url),
                        p.name,
                        0,
                        TRUE,
                        COALESCE(p.created_at, CURRENT_TIMESTAMP)
                    FROM products p
                    LEFT JOIN media_files mf ON mf.id = p.primary_media_id
                    WHERE (p.primary_media_id IS NOT NULL OR NULLIF(TRIM(p.primary_image_url), '') IS NOT NULL)
                      AND COALESCE(NULLIF(TRIM(p.primary_image_url), ''), mf.url) IS NOT NULL
                      AND NOT EXISTS (
                          SELECT 1 FROM product_images pi
                          WHERE pi.product_id = p.id AND pi.is_primary IS TRUE
                      )
                      AND NOT EXISTS (
                          SELECT 1 FROM product_images pi
                          WHERE pi.product_id = p.id
                            AND p.primary_media_id IS NOT NULL
                            AND pi.media_id = p.primary_media_id
                      )
                    """
                )
            )


def _migrate_promotions_and_order_snapshots(target_engine, is_sqlite: bool) -> None:
    """Bổ sung các cột snapshot khuyến mãi cho `orders`, `order_items`, `rental_bookings`, `tailor_orders`."""
    snapshot_columns = {
        "orders": [
            ("subtotal_amount", "FLOAT NOT NULL DEFAULT 0.0"),
            ("discount_amount", "FLOAT NOT NULL DEFAULT 0.0"),
            ("promotion_id", "INTEGER"),
            ("promotion_name", "VARCHAR(150)"),
        ],
        "order_items": [
            ("original_unit_price", "FLOAT NOT NULL DEFAULT 0.0"),
            ("unit_discount_amount", "FLOAT NOT NULL DEFAULT 0.0"),
            ("discount_amount", "FLOAT NOT NULL DEFAULT 0.0"),
            ("promotion_id", "INTEGER"),
            ("promotion_target_id", "INTEGER"),
            ("promotion_name", "VARCHAR(150)"),
        ],
        "rental_bookings": [
            ("original_daily_price", "FLOAT NOT NULL DEFAULT 0.0"),
            ("discounted_daily_price", "FLOAT NOT NULL DEFAULT 0.0"),
            ("promotion_id", "INTEGER"),
            ("promotion_target_id", "INTEGER"),
            ("promotion_name", "VARCHAR(150)"),
        ],
        "tailor_orders": [
            ("original_price", "FLOAT NOT NULL DEFAULT 0.0"),
            ("discount_amount", "FLOAT NOT NULL DEFAULT 0.0"),
            ("promotion_id", "INTEGER"),
            ("promotion_target_id", "INTEGER"),
            ("promotion_name", "VARCHAR(150)"),
        ],
    }

    with target_engine.begin() as conn:
        for table_name, columns in snapshot_columns.items():
            if is_sqlite:
                existing = {
                    row[1]
                    for row in conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
                }
                if not existing:
                    continue
                for col_name, col_def in columns:
                    if col_name not in existing:
                        conn.execute(
                            text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}")
                        )
            else:
                for col_name, col_def in columns:
                    conn.execute(
                        text(
                            f"ALTER TABLE {table_name} ADD COLUMN IF NOT EXISTS {col_name} {col_def}"
                        )
                    )

        # Backfill đơn cũ chưa có snapshot giá gốc
        conn.execute(
            text(
                """
                UPDATE orders
                SET subtotal_amount = total_amount
                WHERE subtotal_amount = 0 AND total_amount > 0 AND discount_amount = 0
                """
            )
        )
        conn.execute(
            text(
                """
                UPDATE order_items
                SET original_unit_price = unit_price
                WHERE original_unit_price = 0 AND unit_price > 0 AND unit_discount_amount = 0
                """
            )
        )


def init_db() -> None:
    """Tự động khởi tạo bảng và migrate cột bổ sung nhẹ cho SQLite khi dev."""
    Base.metadata.create_all(bind=engine)
    if settings.database_url.startswith("sqlite"):
        _migrate_sqlite_products_category(engine)
        _migrate_product_images(engine, is_sqlite=True)
        _migrate_promotions_and_order_snapshots(engine, is_sqlite=True)
        with engine.begin() as conn:
            try:
                # 1. Migrate media_files
                res = conn.execute(text("PRAGMA table_info(media_files)"))
                cols = [row[1] for row in res.fetchall()]
                if cols:
                    if "folder" not in cols:
                        conn.execute(text("ALTER TABLE media_files ADD COLUMN folder VARCHAR(100) DEFAULT 'products/originals'"))
                    if "media_type" not in cols:
                        conn.execute(text("ALTER TABLE media_files ADD COLUMN media_type VARCHAR(20) DEFAULT 'IMAGE'"))
                    if "is_avatar_allowed" not in cols:
                        conn.execute(text("ALTER TABLE media_files ADD COLUMN is_avatar_allowed BOOLEAN NOT NULL DEFAULT 0"))

                # 2. Migrate product_categories (thêm is_system)
                res_cats = conn.execute(text("PRAGMA table_info(product_categories)"))
                cat_cols = [row[1] for row in res_cats.fetchall()]
                if cat_cols and "is_system" not in cat_cols:
                    conn.execute(text("ALTER TABLE product_categories ADD COLUMN is_system BOOLEAN NOT NULL DEFAULT 0"))
            except Exception:
                pass
    elif settings.database_url.startswith("postgresql"):
        _migrate_product_images(engine, is_sqlite=False)
        _migrate_promotions_and_order_snapshots(engine, is_sqlite=False)
        with engine.begin() as conn:
            row = conn.execute(
                text(
                    """
                    SELECT is_nullable, character_maximum_length
                    FROM information_schema.columns
                    WHERE table_name = 'products' AND column_name = 'category'
                    """
                )
            ).first()
            if row:
                is_nullable, max_len = row[0], row[1]
                if is_nullable == "NO":
                    conn.execute(text("ALTER TABLE products ALTER COLUMN category DROP NOT NULL"))
                if max_len is not None and max_len < 140:
                    conn.execute(text("ALTER TABLE products ALTER COLUMN category TYPE VARCHAR(140)"))
            conn.execute(
                text(
                    "ALTER TABLE media_files ADD COLUMN IF NOT EXISTS is_avatar_allowed BOOLEAN NOT NULL DEFAULT FALSE"
                )
            )


def get_db() -> Generator[Session, None, None]:
    """Dependency that yields a database session and closes it afterwards."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
