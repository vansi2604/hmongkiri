import sqlite3
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.auth.models import CustomerProfile, Role, User
from app.categories.services import seed_default_categories_and_backfill
from app.core.database import Base, _migrate_product_images, get_db
from app.core.security import create_access_token, hash_password
from app.main import app
from app.media.models import MediaFile
from app.products.models import Product, ProductImage


@pytest.fixture()
def product_images_ctx(tmp_path):
    """Isolated SQLite DB + TestClient for product images tests."""
    db_file = tmp_path / "test_product_images.db"
    test_engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestingSessionLocal() as db:
        admin_role = Role(code="ROLE_ADMIN", name="Admin")
        db.add(admin_role)
        db.flush()

        admin_user = User(
            username="img_admin",
            email="img_admin@example.com",
            phone=f"09{uuid.uuid4().int % 100000000:08d}",
            password_hash=hash_password("TestPass123!"),
            status="ACTIVE",
        )
        admin_user.roles = [admin_role]
        db.add(admin_user)
        db.flush()
        db.add(CustomerProfile(user_id=admin_user.id, full_name="Image Admin"))
        db.flush()

        seed_default_categories_and_backfill(db)

        media_rows = [
            MediaFile(
                filename=f"img_{i}.jpg",
                file_path=f"/tmp/img_{i}.jpg",
                url=f"/uploads/products/originals/img_{i}.jpg",
                folder="products/originals",
                media_type="IMAGE",
                file_type="image/jpeg",
                file_size=1024 * i,
                alt_text=f"Góc chụp {i}",
            )
            for i in range(1, 6)
        ]
        video_row = MediaFile(
            filename="clip.mp4",
            file_path="/tmp/clip.mp4",
            url="/uploads/videos/products/clip.mp4",
            folder="videos/products",
            media_type="VIDEO",
            file_type="video/mp4",
            file_size=20480,
            alt_text="Video mẫu",
        )
        private_row = MediaFile(
            filename="proof.jpg",
            file_path="/tmp/proof.jpg",
            url="/api/v1/media/private/proof.jpg",
            folder="private/payment-proofs",
            media_type="IMAGE",
            file_type="image/jpeg",
            file_size=2048,
            alt_text="Chứng từ",
        )
        db.add_all([*media_rows, video_row, private_row])
        db.commit()

        admin_token = create_access_token(
            subject=admin_user.id,
            email=admin_user.email,
            roles=[admin_role.code],
            permissions=[],
        )
        media_ids = [m.id for m in media_rows]
        video_id = video_row.id
        private_id = private_row.id

    try:
        with TestClient(app) as client:
            yield {
                "client": client,
                "engine": test_engine,
                "SessionLocal": TestingSessionLocal,
                "headers": {"Authorization": f"Bearer {admin_token}"},
                "media_ids": media_ids,
                "video_id": video_id,
                "private_id": private_id,
            }
    finally:
        app.dependency_overrides.pop(get_db, None)
        test_engine.dispose()


def test_product_images_schema_and_partial_unique_constraints(product_images_ctx):
    engine = product_images_ctx["engine"]
    SessionLocal = product_images_ctx["SessionLocal"]
    m1, m2 = product_images_ctx["media_ids"][:2]

    inspector = inspect(engine)
    cols = {c["name"] for c in inspector.get_columns("product_images")}
    assert {"id", "product_id", "media_id", "image_url", "alt_text", "display_order", "is_primary", "created_at"}.issubset(cols)

    index_names = {idx["name"] for idx in inspector.get_indexes("product_images")}
    assert "uq_product_images_single_primary" in index_names
    assert "uq_product_images_product_media" in index_names
    assert "ix_product_images_product_order" in index_names

    # Kiểm tra DB chặn chèn 2 ảnh is_primary=True cho cùng 1 sản phẩm
    with SessionLocal() as db:
        prod = Product(name="Test constraint", slug="test-constraint", price=100000)
        db.add(prod)
        db.flush()
        db.add(ProductImage(product_id=prod.id, media_id=m1, image_url="/uploads/a.jpg", is_primary=True, display_order=0))
        db.add(ProductImage(product_id=prod.id, media_id=m2, image_url="/uploads/b.jpg", is_primary=True, display_order=1))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()


def test_create_product_optional_and_multi_image_flows(product_images_ctx):
    client = product_images_ctx["client"]
    headers = product_images_ctx["headers"]
    m1, m2, m3, m4 = product_images_ctx["media_ids"][:4]

    # 1. Tạo mới không có ảnh (tùy chọn)
    res_empty = client.post(
        "/api/v1/products/",
        headers=headers,
        json={"name": "Váy chưa có ảnh", "price": 500000, "stock": 2},
    )
    assert res_empty.status_code == 201
    empty_data = res_empty.json()
    assert empty_data["primary_media_id"] is None
    assert empty_data["primary_image_url"] is None
    assert empty_data["images"] == []

    # 2. Tạo mới có ảnh đại diện + nhiều ảnh phụ (kèm trùng lặp và lặp primary) -> khử trùng sạch sẽ
    res_multi = client.post(
        "/api/v1/products/",
        headers=headers,
        json={
            "name": "Váy H'Mông Hoa Đỏ Nhiều Ảnh",
            "price": 1800000,
            "stock": 5,
            "primary_media_id": m1,
            "image_media_ids": [m1, m2, m3, m2, m4],
        },
    )
    assert res_multi.status_code == 201
    multi_data = res_multi.json()
    assert multi_data["primary_media_id"] == m1
    assert multi_data["primary_image_url"] == "/uploads/products/originals/img_1.jpg"
    assert [img["media_id"] for img in multi_data["images"]] == [m1, m2, m3, m4]
    assert [img["is_primary"] for img in multi_data["images"]] == [True, False, False, False]
    assert [img["display_order"] for img in multi_data["images"]] == [0, 1, 2, 3]
    assert multi_data["images"][0]["alt_text"] == "Góc chụp 1"

    # 3. Chỉ chọn danh sách nhiều ảnh (không truyền primary_media_id) -> tự động lấy ảnh đầu tiên làm đại diện
    res_auto = client.post(
        "/api/v1/products/",
        headers=headers,
        json={
            "name": "Áo khoác tự đôn ảnh đại diện",
            "price": 1200000,
            "stock": 4,
            "image_media_ids": [m3, m4],
        },
    )
    assert res_auto.status_code == 201
    auto_data = res_auto.json()
    assert auto_data["primary_media_id"] == m3
    assert auto_data["primary_image_url"] == "/uploads/products/originals/img_3.jpg"
    assert [img["media_id"] for img in auto_data["images"]] == [m3, m4]
    assert [img["is_primary"] for img in auto_data["images"]] == [True, False]
    assert [img["display_order"] for img in auto_data["images"]] == [0, 1]


def test_create_product_rejects_invalid_media(product_images_ctx):
    client = product_images_ctx["client"]
    headers = product_images_ctx["headers"]
    m1 = product_images_ctx["media_ids"][0]
    video_id = product_images_ctx["video_id"]
    private_id = product_images_ctx["private_id"]

    res_missing = client.post(
        "/api/v1/products/",
        headers=headers,
        json={"name": "Lỗi thiếu media", "price": 500000, "image_media_ids": [m1, 999999]},
    )
    assert res_missing.status_code == 404
    assert res_missing.json()["error_code"] == "MEDIA_NOT_FOUND"

    res_video = client.post(
        "/api/v1/products/",
        headers=headers,
        json={"name": "Lỗi gắn video", "price": 500000, "primary_media_id": video_id},
    )
    assert res_video.status_code == 400
    assert res_video.json()["error_code"] == "INVALID_PRODUCT_MEDIA"

    res_private = client.post(
        "/api/v1/products/",
        headers=headers,
        json={"name": "Lỗi gắn private", "price": 500000, "image_media_ids": [private_id]},
    )
    assert res_private.status_code == 400
    assert res_private.json()["error_code"] == "INVALID_PRODUCT_MEDIA"


def test_update_product_images_and_auto_promotion(product_images_ctx):
    client = product_images_ctx["client"]
    headers = product_images_ctx["headers"]
    m1, m2, m3, m4, m5 = product_images_ctx["media_ids"]

    created = client.post(
        "/api/v1/products/",
        headers=headers,
        json={
            "name": "Sản phẩm sửa ảnh",
            "price": 1000000,
            "stock": 3,
            "primary_media_id": m1,
            "image_media_ids": [m2, m3],
        },
    ).json()
    pid = created["id"]

    # 1. Cập nhật thông tin khác không động vào ảnh -> giữ nguyên toàn bộ ảnh
    res_meta = client.put(
        f"/api/v1/products/{pid}",
        headers=headers,
        json={"price": 1100000},
    )
    assert res_meta.status_code == 200
    assert [img["media_id"] for img in res_meta.json()["images"]] == [m1, m2, m3]

    # 2. Cập nhật bộ sưu tập ảnh phụ (đổi thứ tự + thêm m4, bỏ m2)
    res_gallery = client.put(
        f"/api/v1/products/{pid}",
        headers=headers,
        json={"image_media_ids": [m4, m3]},
    )
    assert res_gallery.status_code == 200
    assert res_gallery.json()["primary_media_id"] == m1
    assert [img["media_id"] for img in res_gallery.json()["images"]] == [m1, m4, m3]
    assert [img["display_order"] for img in res_gallery.json()["images"]] == [0, 1, 2]

    # 3. Đổi ảnh đại diện sang m4 (đang nằm trong gallery) -> không bị lỗi trùng, m4 lên primary, giữ m3
    res_swap = client.put(
        f"/api/v1/products/{pid}",
        headers=headers,
        json={"primary_media_id": m4},
    )
    assert res_swap.status_code == 200
    assert res_swap.json()["primary_media_id"] == m4
    assert [img["media_id"] for img in res_swap.json()["images"]] == [m4, m3]
    assert [img["is_primary"] for img in res_swap.json()["images"]] == [True, False]

    # 4. Xóa ảnh đại diện khi vẫn còn ảnh phụ -> tự động lấy ảnh phụ đầu tiên (m3) hoặc m5 lên làm đại diện
    res_clear_primary = client.put(
        f"/api/v1/products/{pid}",
        headers=headers,
        json={
            "primary_media_id": None,
            "primary_image_url": None,
            "image_media_ids": [m5, m3],
        },
    )
    assert res_clear_primary.status_code == 200
    assert res_clear_primary.json()["primary_media_id"] == m5
    assert [img["media_id"] for img in res_clear_primary.json()["images"]] == [m5, m3]
    assert [img["is_primary"] for img in res_clear_primary.json()["images"]] == [True, False]

    # 5. Xóa sạch toàn bộ ảnh
    res_clear_all = client.put(
        f"/api/v1/products/{pid}",
        headers=headers,
        json={"primary_media_id": None, "primary_image_url": None, "image_media_ids": []},
    )
    assert res_clear_all.status_code == 200
    assert res_clear_all.json()["primary_media_id"] is None
    assert res_clear_all.json()["primary_image_url"] is None
    assert res_clear_all.json()["images"] == []


def test_force_delete_primary_media_promotes_next_image(product_images_ctx):
    client = product_images_ctx["client"]
    headers = product_images_ctx["headers"]
    m1, m2, m3 = product_images_ctx["media_ids"][:3]

    created = client.post(
        "/api/v1/products/",
        headers=headers,
        json={
            "name": "Sản phẩm xóa media cưỡng bức",
            "price": 950000,
            "primary_media_id": m1,
            "image_media_ids": [m2, m3],
        },
    ).json()
    pid = created["id"]

    # Xóa cưỡng bức ảnh đại diện m1
    res_del = client.delete(f"/api/v1/media/{m1}?force=true", headers=headers)
    assert res_del.status_code == 204

    prod_after = client.get(f"/api/v1/products/{pid}").json()
    assert prod_after["primary_media_id"] == m2
    assert prod_after["primary_image_url"] == "/uploads/products/originals/img_2.jpg"
    assert [img["media_id"] for img in prod_after["images"]] == [m2, m3]
    assert [img["is_primary"] for img in prod_after["images"]] == [True, False]
    assert [img["display_order"] for img in prod_after["images"]] == [0, 1]


def test_migrate_legacy_product_images_backfill(tmp_path):
    legacy_db = tmp_path / "legacy_images.db"
    raw_conn = sqlite3.connect(legacy_db)
    try:
        raw_conn.executescript(
            """
            CREATE TABLE media_files (
                id INTEGER PRIMARY KEY,
                filename VARCHAR(255) NOT NULL,
                file_path VARCHAR(500) NOT NULL,
                url VARCHAR(500) NOT NULL,
                file_type VARCHAR(100) NOT NULL,
                file_size INTEGER NOT NULL,
                alt_text VARCHAR(255),
                created_at DATETIME NOT NULL
            );
            CREATE TABLE products (
                id INTEGER PRIMARY KEY,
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
                created_at DATETIME NOT NULL
            );
            CREATE TABLE product_images (
                id INTEGER PRIMARY KEY,
                product_id INTEGER NOT NULL,
                media_id INTEGER,
                image_url VARCHAR(500) NOT NULL,
                display_order INTEGER NOT NULL,
                is_primary BOOLEAN NOT NULL
            );
            INSERT INTO media_files VALUES (10, 'a.jpg', '/tmp/a.jpg', '/uploads/products/originals/a.jpg', 'image/jpeg', 100, 'Alt', '2026-01-01 00:00:00');
            INSERT INTO products VALUES (1, 'SP Cũ', 'sp-cu', NULL, 500000, 0, 1, 'TRADITIONAL', 10, '/uploads/products/originals/a.jpg', 1, '2026-01-01 00:00:00');
            """
        )
        raw_conn.commit()
    finally:
        raw_conn.close()

    legacy_engine = create_engine(f"sqlite:///{legacy_db}", connect_args={"check_same_thread": False})
    try:
        _migrate_product_images(legacy_engine, is_sqlite=True)
        insp = inspect(legacy_engine)
        cols = {c["name"] for c in insp.get_columns("product_images")}
        assert {"alt_text", "created_at"}.issubset(cols)
        with legacy_engine.connect() as conn:
            rows = conn.execute(
                text("SELECT product_id, media_id, image_url, is_primary, display_order FROM product_images")
            ).fetchall()
        assert len(rows) == 1
        assert tuple(rows[0]) == (1, 10, "/uploads/products/originals/a.jpg", 1, 0)
    finally:
        legacy_engine.dispose()
