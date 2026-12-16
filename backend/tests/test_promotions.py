import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.auth.models import CustomerProfile, Role, User
from app.categories.models import ProductCategory, ProductCategoryLink
from app.categories.services import seed_default_categories_and_backfill
from app.core.database import Base, get_db
from app.core.security import create_access_token, hash_password
from app.main import app
from app.products.models import Product


@pytest.fixture()
def promo_ctx(tmp_path):
    """Isolated SQLite DB + TestClient for promotions tests."""
    db_file = tmp_path / "test_promotions.db"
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
        cust_role = Role(code="ROLE_CUSTOMER", name="Customer")
        db.add_all([admin_role, cust_role])
        db.flush()

        admin_user = User(
            username="promo_admin",
            email="promo_admin@example.com",
            phone=f"09{uuid.uuid4().int % 100000000:08d}",
            password_hash=hash_password("TestPass123!"),
            status="ACTIVE",
        )
        admin_user.roles = [admin_role]
        cust_user = User(
            username="promo_cust",
            email="promo_cust@example.com",
            phone=f"09{uuid.uuid4().int % 100000000:08d}",
            password_hash=hash_password("TestPass123!"),
            status="ACTIVE",
        )
        cust_user.roles = [cust_role]
        db.add_all([admin_user, cust_user])
        db.flush()
        db.add(CustomerProfile(user_id=admin_user.id, full_name="Promo Admin", address="Lào Cai"))
        db.add(CustomerProfile(user_id=cust_user.id, full_name="Promo Customer", address="Sa Pa, Lào Cai"))
        db.flush()

        seed_default_categories_and_backfill(db)

        cat_for_sale = db.scalar(select(ProductCategory).where(ProductCategory.code == "FOR_SALE"))
        cat_for_rent = db.scalar(select(ProductCategory).where(ProductCategory.code == "FOR_RENT"))
        cat_for_tailor = db.scalar(select(ProductCategory).where(ProductCategory.code == "CUSTOM_TAILOR"))

        parent_cat = ProductCategory(name="Trang Phục Lễ Hội", slug="trang-phuc-le-hoi")
        db.add(parent_cat)
        db.flush()
        child_cat = ProductCategory(name="Váy Xòe Thêu Tay", slug="vay-xoe-theu-tay", parent_id=parent_cat.id)
        db.add(child_cat)
        db.flush()

        p_sale = Product(
            name="Váy H'Mông Hoa Đỏ",
            slug="vay-hmong-hoa-do",
            price=1_000_000.0,
            rental_price_per_day=0.0,
            stock=10,
            is_active=True,
        )
        p_rent = Product(
            name="Áo Choàng Thuê Lễ Hội",
            slug="ao-choang-thue-le-hoi",
            price=2_000_000.0,
            rental_price_per_day=200_000.0,
            stock=5,
            is_active=True,
        )
        p_tailor = Product(
            name="Bộ May Đo Thổ Cẩm",
            slug="bo-may-do-tho-cam",
            price=1_500_000.0,
            rental_price_per_day=0.0,
            stock=3,
            is_active=True,
        )
        db.add_all([p_sale, p_rent, p_tailor])
        db.flush()

        db.add_all(
            [
                ProductCategoryLink(product_id=p_sale.id, category_id=cat_for_sale.id, is_primary=False),
                ProductCategoryLink(product_id=p_sale.id, category_id=child_cat.id, is_primary=True),
                ProductCategoryLink(product_id=p_rent.id, category_id=cat_for_rent.id, is_primary=False),
                ProductCategoryLink(product_id=p_rent.id, category_id=parent_cat.id, is_primary=True),
                ProductCategoryLink(product_id=p_tailor.id, category_id=cat_for_tailor.id, is_primary=True),
            ]
        )
        db.commit()

        admin_token = create_access_token(
            subject=admin_user.id,
            email=admin_user.email,
            roles=[admin_role.code],
            permissions=[],
        )
        cust_token = create_access_token(
            subject=cust_user.id,
            email=cust_user.email,
            roles=[cust_role.code],
            permissions=[],
        )

        ids = {
            "p_sale": p_sale.id,
            "p_rent": p_rent.id,
            "p_tailor": p_tailor.id,
            "parent_cat": parent_cat.id,
            "child_cat": child_cat.id,
        }

    try:
        with TestClient(app) as client:
            yield {
                "client": client,
                "SessionLocal": TestingSessionLocal,
                "admin_headers": {"Authorization": f"Bearer {admin_token}"},
                "cust_headers": {"Authorization": f"Bearer {cust_token}"},
                **ids,
            }
    finally:
        app.dependency_overrides.pop(get_db, None)
        test_engine.dispose()


def test_promotion_validation_and_crud(promo_ctx):
    client = promo_ctx["client"]
    admin_headers = promo_ctx["admin_headers"]
    p_sale = promo_ctx["p_sale"]

    # 1. % >= 100 bị từ chối
    bad_pct = client.post(
        "/api/v1/promotions/",
        headers=admin_headers,
        json={
            "name": "Lỗi %",
            "scope_type": "ALL_PRODUCTS",
            "discount_type": "PERCENT",
            "discount_value": 100,
        },
    )
    assert bad_pct.status_code == 400
    assert bad_pct.json()["error_code"] == "INVALID_PROMOTION_DISCOUNT"

    # 2. end_at <= start_at bị từ chối
    now = datetime.now(timezone.utc)
    bad_time = client.post(
        "/api/v1/promotions/",
        headers=admin_headers,
        json={
            "name": "Lỗi ngày",
            "scope_type": "ALL_PRODUCTS",
            "discount_type": "PERCENT",
            "discount_value": 10,
            "start_at": now.isoformat(),
            "end_at": (now - timedelta(hours=1)).isoformat(),
        },
    )
    assert bad_time.status_code == 400
    assert bad_time.json()["error_code"] == "INVALID_PROMOTION_SCHEDULE"

    # 3. SPECIFIC không có targets bị từ chối
    bad_scope = client.post(
        "/api/v1/promotions/",
        headers=admin_headers,
        json={
            "name": "Lỗi thiếu target",
            "scope_type": "SPECIFIC",
            "discount_type": "PERCENT",
            "discount_value": 10,
            "targets": [],
        },
    )
    assert bad_scope.status_code == 400
    assert bad_scope.json()["error_code"] == "PROMOTION_SCOPE_EMPTY"

    # 4. Tạo thành công và toggle
    res_create = client.post(
        "/api/v1/promotions/",
        headers=admin_headers,
        json={
            "name": "Giảm thử nghiệm",
            "code": "TEST-10",
            "promo_type": "PRODUCT_DISCOUNT",
            "scope_type": "SPECIFIC",
            "discount_type": "PERCENT",
            "discount_value": 10,
            "targets": [{"target_type": "PRODUCT", "product_id": p_sale}],
        },
    )
    assert res_create.status_code == 201
    promo_id = res_create.json()["id"]
    assert res_create.json()["runtime_status"] == "ACTIVE"

    res_toggle = client.patch(f"/api/v1/promotions/{promo_id}/toggle", headers=admin_headers)
    assert res_toggle.status_code == 200
    assert res_toggle.json()["is_active"] is False
    assert res_toggle.json()["runtime_status"] == "INACTIVE"

    res_del = client.delete(f"/api/v1/promotions/{promo_id}", headers=admin_headers)
    assert res_del.status_code == 204


def test_promotion_conflict_resolution_hierarchy_and_time_windows(promo_ctx):
    client = promo_ctx["client"]
    admin_headers = promo_ctx["admin_headers"]
    p_sale = promo_ctx["p_sale"]
    p_rent = promo_ctx["p_rent"]
    p_tailor = promo_ctx["p_tailor"]
    parent_cat = promo_ctx["parent_cat"]

    now = datetime.now(timezone.utc)

    # 1. Chiến dịch hết hạn -> không áp dụng
    client.post(
        "/api/v1/promotions/",
        headers=admin_headers,
        json={
            "name": "Sale đã hết hạn",
            "promo_type": "HOLIDAY",
            "scope_type": "ALL_PRODUCTS",
            "discount_type": "PERCENT",
            "discount_value": 80,
            "start_at": (now - timedelta(days=5)).isoformat(),
            "end_at": (now - timedelta(days=1)).isoformat(),
            "priority": 100,
        },
    )

    # 2. Chiến dịch theo danh mục cha (include_child_categories=True) -> áp dụng cho cả p_sale (ở child_cat) và p_rent (ở parent_cat)
    res_cat_promo = client.post(
        "/api/v1/promotions/",
        headers=admin_headers,
        json={
            "name": "Lễ Hội Gầu Tào - Danh mục Lễ Hội 20%",
            "promo_type": "CATEGORY_DISCOUNT",
            "scope_type": "SPECIFIC",
            "apply_to_sale": True,
            "apply_to_rent": True,
            "apply_to_tailor": False,
            "discount_type": "PERCENT",
            "discount_value": 20,
            "priority": 5,
            "targets": [
                {
                    "target_type": "CATEGORY",
                    "category_id": parent_cat,
                    "include_child_categories": True,
                }
            ],
        },
    )
    assert res_cat_promo.status_code == 201
    cat_promo_id = res_cat_promo.json()["id"]

    # 3. Chiến dịch toàn shop ngày lễ cho cả 3 dịch vụ nhưng priority thấp hơn (0) -> chỉ thắng trên p_tailor (chưa có cat promo)
    res_holiday = client.post(
        "/api/v1/promotions/",
        headers=admin_headers,
        json={
            "name": "Ưu đãi Toàn Cửa Hàng 10%",
            "promo_type": "HOLIDAY",
            "scope_type": "ALL_PRODUCTS",
            "apply_to_sale": True,
            "apply_to_rent": True,
            "apply_to_tailor": True,
            "discount_type": "PERCENT",
            "discount_value": 10,
            "max_discount_amount": 120_000,
            "start_at": (now - timedelta(hours=1)).isoformat(),
            "end_at": (now + timedelta(days=2)).isoformat(),
            "priority": 0,
        },
    )
    assert res_holiday.status_code == 201
    holiday_id = res_holiday.json()["id"]

    # Kiểm tra giá trên từng sản phẩm
    sale_detail = client.get(f"/api/v1/products/{p_sale}").json()
    assert sale_detail["sale_pricing"]["is_on_sale"] is True
    assert sale_detail["sale_pricing"]["promotion_id"] == cat_promo_id
    assert sale_detail["sale_pricing"]["final_price"] == 800_000.0
    assert sale_detail["sale_pricing"]["discount_percent"] == 20

    rent_detail = client.get(f"/api/v1/products/{p_rent}").json()
    # Mua đứt p_rent (2.000.000 * 80% = 1.600.000) & Thuê p_rent (200.000 * 80% = 160.000)
    assert rent_detail["sale_pricing"]["final_price"] == 1_600_000.0
    assert rent_detail["rental_pricing"]["is_on_sale"] is True
    assert rent_detail["rental_pricing"]["final_price"] == 160_000.0

    tailor_detail = client.get(f"/api/v1/products/{p_tailor}").json()
    # 10% của 1.500.000 = 150.000, nhưng trần max_discount_amount = 120.000 -> còn 1.380.000
    assert tailor_detail["tailor_pricing"]["is_on_sale"] is True
    assert tailor_detail["tailor_pricing"]["promotion_id"] == holiday_id
    assert tailor_detail["tailor_pricing"]["discount_amount"] == 120_000.0
    assert tailor_detail["tailor_pricing"]["final_price"] == 1_380_000.0

    # 4. Thêm chiến dịch cùng priority=5 nhưng giảm 300.000đ cho p_sale -> thắng nhờ discount_amount lớn hơn (300k > 200k)
    res_prod_promo = client.post(
        "/api/v1/promotions/",
        headers=admin_headers,
        json={
            "name": "Flash Sale Váy Đỏ -300K",
            "promo_type": "FLASH_SALE",
            "scope_type": "SPECIFIC",
            "apply_to_sale": True,
            "apply_to_rent": False,
            "apply_to_tailor": False,
            "discount_type": "FIXED_AMOUNT",
            "discount_value": 100_000,
            "priority": 5,
            "targets": [
                {
                    "target_type": "PRODUCT",
                    "product_id": p_sale,
                    "override_discount_type": "FIXED_AMOUNT",
                    "override_discount_value": 300_000,
                }
            ],
        },
    )
    assert res_prod_promo.status_code == 201
    flash_id = res_prod_promo.json()["id"]

    sale_after = client.get(f"/api/v1/products/{p_sale}").json()
    assert sale_after["sale_pricing"]["promotion_id"] == flash_id
    assert sale_after["sale_pricing"]["final_price"] == 700_000.0
    assert sale_after["sale_pricing"]["discount_percent"] == 30

    # Lọc on_sale=true và promotion_id
    on_sale_list = client.get("/api/v1/products/", params={"on_sale": True}).json()
    assert len(on_sale_list) == 3

    by_promo = client.get("/api/v1/products/", params={"promotion_id": flash_id}).json()
    assert [p["id"] for p in by_promo] == [p_sale]

    # Public active promotions, products for promotion & preview-price
    assert len(client.get("/api/v1/promotions/active").json()) == 3
    promo_prods = client.get(f"/api/v1/promotions/{flash_id}/products").json()
    assert [p["id"] for p in promo_prods] == [p_sale]
    preview = client.post(
        "/api/v1/promotions/preview-price",
        headers=admin_headers,
        json={"product_id": p_rent},
    ).json()
    assert preview["rental_pricing"]["final_price"] == 160_000.0


def test_cart_checkout_quota_and_cancel_restore(promo_ctx):
    client = promo_ctx["client"]
    admin_headers = promo_ctx["admin_headers"]
    cust_headers = promo_ctx["cust_headers"]
    p_sale = promo_ctx["p_sale"]

    # Tạo Flash Sale giảm 250.000đ cho p_sale với quota_limit = 2
    res_promo = client.post(
        "/api/v1/promotions/",
        headers=admin_headers,
        json={
            "name": "Flash Sale Giới Hạn 2 Suất",
            "promo_type": "FLASH_SALE",
            "scope_type": "SPECIFIC",
            "discount_type": "FIXED_AMOUNT",
            "discount_value": 250_000,
            "targets": [{"target_type": "PRODUCT", "product_id": p_sale, "quota_limit": 2}],
        },
    )
    assert res_promo.status_code == 201
    promo_id = res_promo.json()["id"]

    # Thêm 2 sản phẩm vào giỏ
    res_add = client.post(
        "/api/v1/cart/items",
        headers=cust_headers,
        json={"product_id": p_sale, "quantity": 2, "size": "M"},
    )
    assert res_add.status_code == 201
    cart = res_add.json()
    assert cart["original_subtotal"] == 2_000_000.0
    assert cart["total_discount"] == 500_000.0
    assert cart["subtotal"] == 1_500_000.0
    assert cart["items"][0]["promotion_id"] == promo_id

    # Checkout 2 sản phẩm -> thành công & dùng hết quota 2/2
    res_checkout = client.post(
        "/api/v1/cart/checkout",
        headers=cust_headers,
        json={"payment_method": "COD"},
    )
    assert res_checkout.status_code == 201
    order = res_checkout.json()
    assert order["subtotal_amount"] == 2_000_000.0
    assert order["discount_amount"] == 500_000.0
    assert order["total_amount"] == 1_500_000.0
    assert order["promotion_id"] == promo_id
    assert order["items"][0]["original_unit_price"] == 1_000_000.0
    assert order["items"][0]["unit_discount_amount"] == 250_000.0
    assert order["items"][0]["unit_price"] == 750_000.0

    # Hết quota -> giá sản phẩm quay lại giá gốc 1.000.000đ
    prod_after = client.get(f"/api/v1/products/{p_sale}").json()
    assert prod_after["sale_pricing"]["is_on_sale"] is False
    assert prod_after["sale_pricing"]["final_price"] == 1_000_000.0

    # Hủy đơn -> hoàn tồn kho và hoàn lại quota 0/2
    res_cancel = client.post(f"/api/v1/orders/{order['id']}/cancel", headers=cust_headers)
    assert res_cancel.status_code == 200
    promo_after_cancel = client.get(f"/api/v1/promotions/{promo_id}", headers=admin_headers).json()
    assert promo_after_cancel["targets"][0]["sold_count"] == 0

    prod_restored = client.get(f"/api/v1/products/{p_sale}").json()
    assert prod_restored["sale_pricing"]["is_on_sale"] is True
    assert prod_restored["sale_pricing"]["final_price"] == 750_000.0

    # Thử đặt quota_limit < sold_count (1 < 2) khi vẫn đang có 2 suất -> 400 PROMOTION_QUOTA_INVALID
    res_add_again = client.post(
        "/api/v1/cart/items",
        headers=cust_headers,
        json={"product_id": p_sale, "quantity": 2, "size": "L"},
    )
    assert res_add_again.status_code == 201
    res_checkout_2 = client.post(
        "/api/v1/cart/checkout",
        headers=cust_headers,
        json={"payment_method": "COD"},
    )
    assert res_checkout_2.status_code == 201

    bad_quota_update = client.put(
        f"/api/v1/promotions/{promo_id}",
        headers=admin_headers,
        json={
            "targets": [{"target_type": "PRODUCT", "product_id": p_sale, "quota_limit": 1}],
        },
    )
    assert bad_quota_update.status_code == 400
    assert bad_quota_update.json()["error_code"] == "PROMOTION_QUOTA_INVALID"


def test_rental_and_tailor_promotions_and_server_pricing_guard(promo_ctx):
    client = promo_ctx["client"]
    admin_headers = promo_ctx["admin_headers"]
    cust_headers = promo_ctx["cust_headers"]
    p_rent = promo_ctx["p_rent"]
    p_tailor = promo_ctx["p_tailor"]

    # Tạo chiến dịch lễ giảm 25% cho Thuê và May đo
    res_promo = client.post(
        "/api/v1/promotions/",
        headers=admin_headers,
        json={
            "name": "Ưu Đãi Lễ Hội Thuê & May Đo 25%",
            "promo_type": "HOLIDAY",
            "scope_type": "ALL_PRODUCTS",
            "apply_to_sale": False,
            "apply_to_rent": True,
            "apply_to_tailor": True,
            "discount_type": "PERCENT",
            "discount_value": 25,
        },
    )
    assert res_promo.status_code == 201
    promo_id = res_promo.json()["id"]

    # 1. Đặt thuê 3 ngày (200k/ngày -> giảm 25% còn 150k/ngày -> tổng 450k), truyền giá giả mạo 1.000đ vẫn phải bị server bỏ qua
    start_d = (datetime.now(timezone.utc).date() + timedelta(days=5)).isoformat()
    end_d = (datetime.now(timezone.utc).date() + timedelta(days=7)).isoformat()
    res_rent = client.post(
        "/api/v1/rentals/",
        headers=cust_headers,
        json={
            "product_id": p_rent,
            "start_date": start_d,
            "end_date": end_d,
            "total_price": 1000,
            "deposit_amount": 500_000,
        },
    )
    assert res_rent.status_code == 201
    booking = res_rent.json()
    assert booking["original_daily_price"] == 200_000.0
    assert booking["discounted_daily_price"] == 150_000.0
    assert booking["total_price"] == 450_000.0
    assert booking["discount_amount"] == 150_000.0
    assert booking["deposit_amount"] == 500_000.0
    assert booking["promotion_id"] == promo_id

    # 2. Đặt may đo (1.500.000đ -> giảm 25% = 375.000đ -> còn 1.125.000đ)
    res_tailor = client.post(
        "/api/v1/tailors/",
        headers=cust_headers,
        json={
            "product_id": p_tailor,
            "height": 160,
            "weight": 50,
            "payment_method": "BANK_TRANSFER",
        },
    )
    assert res_tailor.status_code == 201
    tailor = res_tailor.json()
    assert tailor["original_price"] == 1_500_000.0
    assert tailor["discount_amount"] == 375_000.0
    assert tailor["total_amount"] == 1_125_000.0
    assert tailor["promotion_id"] == promo_id
