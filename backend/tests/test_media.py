import io
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.auth.models import CustomerProfile, Role, User
from app.categories.models import ProductCategory
from app.core.config import settings
from app.core.database import Base, get_db
from app.core.exceptions import BadRequestException
from app.core.security import create_access_token, hash_password
from app.main import app
from app.media import services as media_services
from app.media.models import MediaFile
from app.media.schemas import MediaFolder
from app.media.storage import LocalStorageBackend
from app.orders.models import Order, Payment


def _make_jpeg_bytes(width: int = 800, height: int = 400, with_exif: bool = False) -> bytes:
    img = Image.new("RGB", (width, height), color=(180, 90, 40))
    buf = io.BytesIO()
    if with_exif:
        exif = img.getexif()
        # Tag 274 = Orientation (6 = Rotate 90 CW), Tag 271 = Make
        exif[274] = 6
        exif[271] = "TestPhone"
        img.save(buf, format="JPEG", exif=exif.tobytes())
    else:
        img.save(buf, format="JPEG")
    return buf.getvalue()


def _make_png_bytes(width: int = 120, height: int = 120) -> bytes:
    img = Image.new("RGBA", (width, height), color=(20, 120, 200, 180))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture()
def media_client(tmp_path, monkeypatch):
    """Isolated SQLite DB, isolated storage directories, and FastAPI TestClient for media tests."""
    db_file = tmp_path / "test_media.db"
    public_dir = tmp_path / "uploads"
    private_dir = tmp_path / "uploads_private"

    isolated_backend = LocalStorageBackend(
        public_root=public_dir,
        private_root=private_dir,
        public_url_prefix=f"/{settings.upload_dir}",
        private_url_prefix=f"{settings.api_v1_prefix}/media/private",
    )
    monkeypatch.setattr(media_services, "storage_backend", isolated_backend)
    monkeypatch.setattr(media_services, "STORAGE_ROOT", str(public_dir))
    monkeypatch.setattr(media_services, "PRIVATE_STORAGE_ROOT", str(private_dir))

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
        staff_role = Role(code="ROLE_STAFF", name="Staff")
        customer_role = Role(code="ROLE_CUSTOMER", name="Customer")
        db.add_all([admin_role, staff_role, customer_role])
        db.flush()

        def create_user(username: str, role: Role) -> tuple[User, str]:
            user = User(
                username=username,
                email=f"{username}@example.com",
                phone=f"09{uuid.uuid4().int % 100000000:08d}",
                password_hash=hash_password("TestPass123!"),
                status="ACTIVE",
            )
            user.roles = [role]
            db.add(user)
            db.flush()
            db.add(CustomerProfile(user_id=user.id, full_name=username))
            db.flush()
            token = create_access_token(
                subject=user.id,
                email=user.email,
                roles=[role.code],
                permissions=[],
            )
            return user, token

        admin_user, admin_token = create_user("media_admin", admin_role)
        staff_user, staff_token = create_user("media_staff", staff_role)
        customer_user, customer_token = create_user("media_customer", customer_role)
        other_user, other_token = create_user("media_other_customer", customer_role)
        db.commit()

        admin_id = admin_user.id
        customer_id = customer_user.id
        other_id = other_user.id

    try:
        with TestClient(app) as client:
            yield {
                "client": client,
                "SessionLocal": TestingSessionLocal,
                "public_dir": public_dir,
                "private_dir": private_dir,
                "admin_token": admin_token,
                "staff_token": staff_token,
                "customer_token": customer_token,
                "other_token": other_token,
                "admin_id": admin_id,
                "customer_id": customer_id,
                "other_id": other_id,
            }
    finally:
        app.dependency_overrides.pop(get_db, None)
        test_engine.dispose()


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_list_and_get_media_require_admin_or_staff(media_client):
    client: TestClient = media_client["client"]

    # Chưa đăng nhập -> 401
    assert client.get("/api/v1/media/list").status_code == 401
    assert client.get("/api/v1/media/1").status_code == 401
    assert client.get("/api/v1/media/stats").status_code == 401

    # Khách hàng thường -> 403
    cust_headers = _auth(media_client["customer_token"])
    assert client.get("/api/v1/media/list", headers=cust_headers).status_code == 403
    assert client.get("/api/v1/media/1", headers=cust_headers).status_code == 403
    assert client.get("/api/v1/media/stats", headers=cust_headers).status_code == 403

    # Staff / Admin -> 200
    staff_headers = _auth(media_client["staff_token"])
    res_list = client.get("/api/v1/media/list", headers=staff_headers)
    assert res_list.status_code == 200
    res_stats = client.get("/api/v1/media/stats", headers=staff_headers)
    assert res_stats.status_code == 200


def test_guest_and_customer_cannot_upload_any_folder(media_client):
    client: TestClient = media_client["client"]
    cust_headers = _auth(media_client["customer_token"])

    for folder in (
        MediaFolder.TAILORS.value,
        MediaFolder.AVATARS.value,
        MediaFolder.PAYMENT_PROOFS.value,
        MediaFolder.PRODUCTS_ORIGINALS.value,
    ):
        guest_res = client.post(
            "/api/v1/media/upload",
            data={"folder": folder},
            files={"file": ("sample.png", _make_png_bytes(), "image/png")},
        )
        assert guest_res.status_code == 401

        cust_res = client.post(
            "/api/v1/media/upload",
            data={"folder": folder},
            files={"file": ("sample.png", _make_png_bytes(), "image/png")},
            headers=cust_headers,
        )
        assert cust_res.status_code == 403
        assert cust_res.json()["error_code"] == "INSUFFICIENT_ROLE"


def test_upload_rejects_bad_files_and_cleans_disk(media_client):
    client: TestClient = media_client["client"]
    public_dir: Path = media_client["public_dir"]
    staff_headers = _auth(media_client["staff_token"])

    # 1. Cấm SVG chứa script độc hại
    svg_res = client.post(
        "/api/v1/media/upload",
        data={"folder": "banners"},
        files={"file": ("evil.svg", b"<svg><script>alert(1)</script></svg>", "image/svg+xml")},
        headers=staff_headers,
    )
    assert svg_res.status_code == 400
    assert list((public_dir / "banners").glob("*")) == []

    # 2. Giả mạo magic bytes JPEG với dữ liệu rác -> Pillow verify fail & tự xóa file
    fake_jpg = b"\xFF\xD8\xFF\xE0not-a-real-jpeg-body"
    bad_jpg_res = client.post(
        "/api/v1/media/upload",
        data={"folder": "banners"},
        files={"file": ("fake.jpg", fake_jpg, "image/jpeg")},
        headers=staff_headers,
    )
    assert bad_jpg_res.status_code == 400
    assert list((public_dir / "banners").glob("*")) == []

    # 3. Đuôi .exe bị từ chối ngay trước khi lưu
    exe_res = client.post(
        "/api/v1/media/upload",
        data={"folder": "banners"},
        files={"file": ("payload.exe", b"MZ12345", "application/octet-stream")},
        headers=staff_headers,
    )
    assert exe_res.status_code == 400
    assert list((public_dir / "banners").glob("*")) == []


def test_service_path_traversal_blocked(media_client):
    with media_client["SessionLocal"]() as db:
        with pytest.raises(BadRequestException):
            media_services.storage_backend.resolve_folder_dir("../etc")

        from starlette.datastructures import UploadFile as StarletteUploadFile

        fake_upload = StarletteUploadFile(filename="test.jpg", file=io.BytesIO(_make_jpeg_bytes()))
        with pytest.raises(BadRequestException):
            media_services.save_upload_file(
                file=fake_upload,
                folder="../../etc",
                alt_text=None,
                db=db,
            )


def test_private_payment_proof_rbac_and_isolation(media_client):
    client: TestClient = media_client["client"]
    public_dir: Path = media_client["public_dir"]
    private_dir: Path = media_client["private_dir"]

    # Nhân viên tải tệp vào private/payment-proofs
    upload_res = client.post(
        "/api/v1/media/upload",
        data={"folder": MediaFolder.PAYMENT_PROOFS.value, "alt_text": "Biên lai CK"},
        files={"file": ("receipt.png", _make_png_bytes(), "image/png")},
        headers=_auth(media_client["staff_token"]),
    )
    assert upload_res.status_code == 201
    payload = upload_res.json()
    assert payload["folder"] == "private/payment-proofs"
    assert payload["url"].startswith("/api/v1/media/private/")

    # File chỉ nằm trong uploads_private, không nằm trong uploads công khai
    private_files = list((private_dir / "private" / "payment-proofs").glob("*.png"))
    assert len(private_files) == 1
    assert not (public_dir / "private").exists()

    # Gắn URL biên lai vào 1 Payment thuộc đơn hàng của customer_id
    with media_client["SessionLocal"]() as db:
        order = Order(
            order_code="TAILOR-20261215-TEST01",
            user_id=media_client["customer_id"],
            order_type="TAILOR",
            customer_name="Khách A",
            customer_phone="0912345678",
            total_amount=500000,
            status="PENDING_PAYMENT",
            payments=[
                Payment(
                    payment_type="FULL",
                    method="BANK_TRANSFER",
                    amount=500000,
                    status="PENDING_VERIFICATION",
                    proof_url=payload["url"],
                )
            ],
        )
        db.add(order)
        db.commit()

    # 1. Không đăng nhập -> 401
    assert client.get(payload["url"]).status_code == 401
    # 2. Khách hàng khác -> 403
    assert client.get(payload["url"], headers=_auth(media_client["other_token"])).status_code == 403
    # 3. Chính chủ đơn hàng -> 200
    owner_res = client.get(payload["url"], headers=_auth(media_client["customer_token"]))
    assert owner_res.status_code == 200
    assert owner_res.headers.get("cache-control") == "private, no-store"
    # 4. Staff -> 200
    staff_res = client.get(payload["url"], headers=_auth(media_client["staff_token"]))
    assert staff_res.status_code == 200

    # 5. Bộ lọc exclude_private=true không trả về chứng từ riêng tư
    public_list_res = client.get(
        "/api/v1/media/list?exclude_private=true",
        headers=_auth(media_client["staff_token"]),
    )
    assert public_list_res.status_code == 200
    assert all(item["folder"] != MediaFolder.PAYMENT_PROOFS.value for item in public_list_res.json())


def test_pillow_exif_strip_orientation_without_extra_webp_variants(media_client):
    client: TestClient = media_client["client"]
    raw_bytes = _make_jpeg_bytes(width=800, height=400, with_exif=True)

    res = client.post(
        "/api/v1/media/upload",
        data={"folder": MediaFolder.PRODUCTS_ORIGINALS.value, "alt_text": "Áo H'Mông"},
        files={"file": ("ao_hmong.jpg", raw_bytes, "image/jpeg")},
        headers=_auth(media_client["staff_token"]),
    )
    assert res.status_code == 201
    created = res.json()

    # Kiểm tra ảnh gốc đã được xoay đúng chiều (800x400 + Orientation 6 -> 400x800) và xóa EXIF
    with media_client["SessionLocal"]() as db:
        orig_media = db.get(MediaFile, created["id"])
        assert orig_media is not None
        with Image.open(orig_media.file_path) as processed:
            assert processed.size == (400, 800)
            assert len(processed.getexif()) == 0

        # Đã tắt tự sinh biến thể _thumb.webp / _zoom.webp để 1 ảnh upload = 1 bản ghi duy nhất
        thumbs = list(
            db.scalars(
                select(MediaFile).where(MediaFile.folder == MediaFolder.PRODUCTS_THUMBNAILS.value)
            ).all()
        )
        zooms = list(
            db.scalars(
                select(MediaFile).where(MediaFile.folder == MediaFolder.PRODUCTS_ZOOMS.value)
            ).all()
        )
        assert len(thumbs) == 0
        assert len(zooms) == 0


def test_delete_media_in_use_returns_409_and_force_deletes(media_client):
    client: TestClient = media_client["client"]

    res = client.post(
        "/api/v1/media/upload",
        data={"folder": MediaFolder.BANNERS.value, "alt_text": "Banner"},
        files={"file": ("banner.png", _make_png_bytes(), "image/png")},
        headers=_auth(media_client["admin_token"]),
    )
    assert res.status_code == 201
    media = res.json()

    with media_client["SessionLocal"]() as db:
        db.add(
            ProductCategory(
                name="Váy Thổ Cẩm",
                slug="vay-tho-cam",
                image_url=media["url"],
            )
        )
        db.commit()

    # Xóa thường -> 409 Conflict
    del_res = client.delete(
        f"/api/v1/media/{media['id']}",
        headers=_auth(media_client["admin_token"]),
    )
    assert del_res.status_code == 409
    assert del_res.json()["error_code"] == "MEDIA_IN_USE"

    # Xóa với ?force=true -> 204 và gỡ liên kết
    force_res = client.delete(
        f"/api/v1/media/{media['id']}?force=true",
        headers=_auth(media_client["admin_token"]),
    )
    assert force_res.status_code == 204
    with media_client["SessionLocal"]() as db:
        cat = db.scalar(select(ProductCategory).where(ProductCategory.slug == "vay-tho-cam"))
        assert cat is not None
        assert cat.image_url is None


def test_cleanup_orphan_media_respects_grace_period_and_references(media_client):
    client: TestClient = media_client["client"]

    # Tạo 3 file trong tailors: (1) mới tạo trong 48h, (2) quá 48h nhưng đang dùng, (3) quá 48h & mồ côi
    ids = []
    urls = []
    for i in range(3):
        r = client.post(
            "/api/v1/media/upload",
            data={"folder": MediaFolder.TAILORS.value},
            files={"file": (f"t_{i}.png", _make_png_bytes(), "image/png")},
            headers=_auth(media_client["admin_token"]),
        )
        assert r.status_code == 201
        ids.append(r.json()["id"])
        urls.append(r.json()["url"])

    with media_client["SessionLocal"]() as db:
        old_time = datetime.now(timezone.utc) - timedelta(hours=72)
        m1 = db.get(MediaFile, ids[1])
        m2 = db.get(MediaFile, ids[2])
        assert m1 is not None and m2 is not None
        m1.created_at = old_time
        m2.created_at = old_time

        # Gắn m1 vào CustomerProfile.avatar_url
        prof = db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == media_client["customer_id"]))
        assert prof is not None
        prof.avatar_url = urls[1]
        db.commit()

        summary = media_services.cleanup_orphan_media(db=db, grace_hours=48, dry_run=False)
        assert summary["deleted_db_count"] == 1
        assert summary["deleted_db_ids"] == [ids[2]]
        assert summary["skipped_in_grace"] >= 1
        assert summary["skipped_referenced"] >= 1

        assert db.get(MediaFile, ids[0]) is not None
        assert db.get(MediaFile, ids[1]) is not None
        assert db.get(MediaFile, ids[2]) is None


def test_admin_curated_avatars_and_customer_selection(media_client):
    client: TestClient = media_client["client"]
    staff_headers = _auth(media_client["staff_token"])
    admin_headers = _auth(media_client["admin_token"])
    cust_headers = _auth(media_client["customer_token"])

    # 1. Staff upload 2 ảnh vào avatars và 1 ảnh riêng tư vào private/payment-proofs
    av1 = client.post(
        "/api/v1/media/upload",
        data={"folder": MediaFolder.AVATARS.value, "alt_text": "Avatar 1"},
        files={"file": ("av1.png", _make_png_bytes(), "image/png")},
        headers=staff_headers,
    ).json()
    av2 = client.post(
        "/api/v1/media/upload",
        data={"folder": MediaFolder.AVATARS.value, "alt_text": "Avatar 2"},
        files={"file": ("av2.png", _make_png_bytes(), "image/png")},
        headers=staff_headers,
    ).json()
    priv = client.post(
        "/api/v1/media/upload",
        data={"folder": MediaFolder.PAYMENT_PROOFS.value},
        files={"file": ("priv.png", _make_png_bytes(), "image/png")},
        headers=staff_headers,
    ).json()
    assert av1["is_avatar_allowed"] is False

    # 2. Khách hàng chưa đăng nhập gọi /media/avatars -> 401; khách hàng thường không được sửa quyền avatar -> 403
    assert client.get("/api/v1/media/avatars").status_code == 401
    assert (
        client.patch(
            "/api/v1/media/avatar-allowed",
            headers=cust_headers,
            json={"media_ids": [av1["id"]], "is_avatar_allowed": True},
        ).status_code
        == 403
    )

    # 3. Không cho phép đánh dấu tệp riêng tư làm avatar công khai
    bad_priv = client.put(
        f"/api/v1/media/{priv['id']}",
        headers=admin_headers,
        json={"is_avatar_allowed": True},
    )
    assert bad_priv.status_code == 400
    assert bad_priv.json()["error_code"] == "PRIVATE_MEDIA_NOT_ALLOWED_FOR_AVATAR"

    # 4. Staff tích chọn av1 cho phép làm avatar
    allow_av1 = client.put(
        f"/api/v1/media/{av1['id']}",
        headers=staff_headers,
        json={"is_avatar_allowed": True},
    )
    assert allow_av1.status_code == 200
    assert allow_av1.json()["is_avatar_allowed"] is True

    # Lọc danh sách avatar cho phép
    allowed_res = client.get("/api/v1/media/avatars", headers=cust_headers)
    assert allowed_res.status_code == 200
    allowed_ids = [item["id"] for item in allowed_res.json()]
    assert allowed_ids == [av1["id"]]

    # 5. Khách hàng cố chọn av2 (chưa được cho phép) hoặc URL ngoài -> 400 AVATAR_NOT_ALLOWED
    bad_pick = client.put(
        "/api/v1/auth/me/profile",
        headers=cust_headers,
        json={"avatar_url": av2["url"]},
    )
    assert bad_pick.status_code == 400
    assert bad_pick.json()["error_code"] == "AVATAR_NOT_ALLOWED"

    ext_pick = client.put(
        "/api/v1/auth/me/profile",
        headers=cust_headers,
        json={"avatar_url": "https://evil.example.com/x.png"},
    )
    assert ext_pick.status_code == 400
    assert ext_pick.json()["error_code"] == "AVATAR_NOT_ALLOWED"

    # 6. Khách hàng chọn av1 (đã được cho phép) -> 200 OK
    ok_pick = client.put(
        "/api/v1/auth/me/profile",
        headers=cust_headers,
        json={"avatar_url": av1["url"]},
    )
    assert ok_pick.status_code == 200
    assert ok_pick.json()["profile"]["avatar_url"] == av1["url"]

    # 7. Admin bulk bật av2 và gỡ av1; av2 vẫn không bị xóa nhầm khi chưa ai chọn
    bulk_on = client.patch(
        "/api/v1/media/avatar-allowed",
        headers=admin_headers,
        json={"media_ids": [av2["id"]], "is_avatar_allowed": True},
    )
    assert bulk_on.status_code == 200
    assert bulk_on.json()[0]["is_avatar_allowed"] is True

    # Xóa av2 khi đang trong danh sách avatar cho phép -> 409 Conflict
    del_av2 = client.delete(f"/api/v1/media/{av2['id']}", headers=admin_headers)
    assert del_av2.status_code == 409

    # Khách hàng có thể gỡ avatar về mặc định ("")
    clear_pick = client.put(
        "/api/v1/auth/me/profile",
        headers=cust_headers,
        json={"avatar_url": ""},
    )
    assert clear_pick.status_code == 200
    assert clear_pick.json()["profile"]["avatar_url"] is None


def test_bulk_delete_media_with_conflict_and_force(media_client):
    client: TestClient = media_client["client"]
    admin_headers = _auth(media_client["admin_token"])
    cust_headers = _auth(media_client["customer_token"])

    # Upload 3 ảnh: 2 ảnh bình thường, 1 ảnh được cho phép làm avatar
    m1 = client.post(
        "/api/v1/media/upload",
        headers=admin_headers,
        files={"file": ("b1.png", _make_png_bytes(), "image/png")},
        data={"folder": MediaFolder.BANNERS.value},
    ).json()
    m2 = client.post(
        "/api/v1/media/upload",
        headers=admin_headers,
        files={"file": ("b2.png", _make_png_bytes(), "image/png")},
        data={"folder": MediaFolder.BANNERS.value},
    ).json()
    m3 = client.post(
        "/api/v1/media/upload",
        headers=admin_headers,
        files={"file": ("av_bulk.png", _make_png_bytes(), "image/png")},
        data={"folder": MediaFolder.AVATARS.value},
    ).json()

    assert client.put(
        f"/api/v1/media/{m3['id']}",
        headers=admin_headers,
        json={"is_avatar_allowed": True},
    ).status_code == 200

    # Khách hàng không được gọi bulk-delete -> 403
    assert (
        client.post(
            "/api/v1/media/bulk-delete",
            headers=cust_headers,
            json={"media_ids": [m1["id"], m2["id"]], "force": False},
        ).status_code
        == 403
    )

    # Bulk delete 2 ảnh không bị tham chiếu -> 200 OK
    ok_res = client.post(
        "/api/v1/media/bulk-delete",
        headers=admin_headers,
        json={"media_ids": [m1["id"], m2["id"]], "force": False},
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["deleted_count"] == 2
    assert set(ok_res.json()["deleted_ids"]) == {m1["id"], m2["id"]}

    # Upload thêm 1 ảnh nữa và bulk delete kèm m3 (đang is_avatar_allowed=True) với force=False -> 409 Conflict
    m4 = client.post(
        "/api/v1/media/upload",
        headers=admin_headers,
        files={"file": ("b4.png", _make_png_bytes(), "image/png")},
        data={"folder": MediaFolder.BANNERS.value},
    ).json()

    conflict_res = client.post(
        "/api/v1/media/bulk-delete",
        headers=admin_headers,
        json={"media_ids": [m3["id"], m4["id"]], "force": False},
    )
    assert conflict_res.status_code == 409
    assert conflict_res.json()["error_code"] == "MEDIA_IN_USE"

    # Vẫn còn nguyên trên DB vì giao dịch bị chặn trước khi xóa
    with media_client["SessionLocal"]() as db:
        assert db.get(MediaFile, m3["id"]) is not None
        assert db.get(MediaFile, m4["id"]) is not None

    # Bulk delete với force=True -> 200 OK và xóa sạch cả DB lẫn file trên đĩa
    force_res = client.post(
        "/api/v1/media/bulk-delete",
        headers=admin_headers,
        json={"media_ids": [m3["id"], m4["id"]], "force": True},
    )
    assert force_res.status_code == 200
    assert force_res.json()["deleted_count"] == 2

    with media_client["SessionLocal"]() as db:
        assert db.get(MediaFile, m3["id"]) is None
        assert db.get(MediaFile, m4["id"]) is None
