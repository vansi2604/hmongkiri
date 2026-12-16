import io
import json
import logging
import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from fastapi import UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.auth.models import CustomerProfile, User
from app.auth.services import extract_roles_and_permissions
from app.categories.models import ProductCategory
from app.core.config import settings
from app.core.exceptions import (
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
)
from app.media.models import MediaFile
from app.media.schemas import MediaFolder, MediaStorageStats, MediaType, MediaUpdate
from app.media.storage import LocalStorageBackend
from app.orders.models import Order, Payment
from app.products.models import Product, ProductImage
from app.settings.models import SiteSetting
from app.settings.services import invalidate_public_settings_cache
from app.tailors.models import TailorOrder

logger = logging.getLogger(__name__)
Image.MAX_IMAGE_PIXELS = 50_000_000

STORAGE_ROOT = os.path.join(os.getcwd(), settings.upload_dir)
PRIVATE_STORAGE_ROOT = os.path.join(os.getcwd(), settings.private_upload_dir)

PUBLIC_STORAGE_FOLDERS = [
    MediaFolder.PRODUCTS_ORIGINALS.value,
    MediaFolder.PRODUCTS_THUMBNAILS.value,
    MediaFolder.PRODUCTS_ZOOMS.value,
    MediaFolder.TAILORS.value,
    MediaFolder.BANNERS.value,
    MediaFolder.AVATARS.value,
    MediaFolder.VIDEOS_PRODUCTS.value,
]

PRIVATE_STORAGE_FOLDERS = [
    MediaFolder.PAYMENT_PROOFS.value,
]

ALL_STORAGE_FOLDERS = PUBLIC_STORAGE_FOLDERS + PRIVATE_STORAGE_FOLDERS

ALLOWED_RASTER_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
ALLOWED_IMAGE_EXTENSIONS = ALLOWED_RASTER_IMAGE_EXTENSIONS | {".svg"}
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".webm", ".mkv"}

MAX_IMAGE_SIZE = settings.max_image_size_mb * 1024 * 1024
MAX_VIDEO_SIZE = settings.max_video_size_mb * 1024 * 1024

storage_backend = LocalStorageBackend(
    public_root=Path(STORAGE_ROOT),
    private_root=Path(PRIVATE_STORAGE_ROOT),
    public_url_prefix=f"/{settings.upload_dir}",
    private_url_prefix=f"{settings.api_v1_prefix}/media/private",
)

ORPHAN_CLEANUP_FOLDERS = [
    MediaFolder.TAILORS.value,
    MediaFolder.AVATARS.value,
    MediaFolder.PAYMENT_PROOFS.value,
]

_EXPECTED_PILLOW_FORMATS: Dict[str, set[str]] = {
    ".jpg": {"JPEG", "MPO"},
    ".jpeg": {"JPEG", "MPO"},
    ".png": {"PNG"},
    ".webp": {"WEBP"},
    ".gif": {"GIF"},
}

_SANITIZABLE_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

_SVG_DANGEROUS_PATTERN = re.compile(
    r"(<\s*script\b|<\s*foreignObject\b|javascript:|vbscript:|data\s*:\s*text/html|\bon[a-z]+\s*=)",
    re.IGNORECASE,
)


def ensure_storage_hierarchy() -> str:
    """Tự động tạo cây thư mục lưu trữ media công khai và riêng tư theo chuẩn phân cấp."""
    storage_backend.ensure_folders(PUBLIC_STORAGE_FOLDERS, PRIVATE_STORAGE_FOLDERS)
    return STORAGE_ROOT


def _resolve_media_type_and_limit(ext: str, folder_clean: str) -> Tuple[str, int]:
    """Xác định loại media và giới hạn kích thước tối đa trước khi ghi tệp."""
    if folder_clean == MediaFolder.VIDEOS_PRODUCTS.value:
        if ext in ALLOWED_VIDEO_EXTENSIONS:
            return MediaType.VIDEO.value, MAX_VIDEO_SIZE
        raise BadRequestException(
            message=f"Thư mục '{folder_clean}' chỉ hỗ trợ tệp video ({', '.join(sorted(ALLOWED_VIDEO_EXTENSIONS))}).",
            error_code="UNSUPPORTED_MEDIA_TYPE",
        )

    if ext in ALLOWED_IMAGE_EXTENSIONS:
        return MediaType.IMAGE.value, MAX_IMAGE_SIZE

    if ext in ALLOWED_VIDEO_EXTENSIONS:
        raise BadRequestException(
            message=f"Video chỉ được phép tải lên thư mục '{MediaFolder.VIDEOS_PRODUCTS.value}'.",
            error_code="UNSUPPORTED_MEDIA_TYPE",
        )

    allowed = sorted(list(ALLOWED_IMAGE_EXTENSIONS))
    raise BadRequestException(
        message=f"Định dạng tệp '{ext}' không được hỗ trợ. Các định dạng cho phép: {', '.join(allowed)}",
        error_code="UNSUPPORTED_MEDIA_TYPE",
    )


def validate_file_signature(file_path: str, ext: str, file_size: int) -> None:
    """Kiểm tra magic bytes thực tế (và lọc nội dung nguy hiểm đối với SVG) sau khi ghi."""
    if file_size <= 0:
        raise BadRequestException(
            message="Tệp tải lên rỗng (0 bytes).",
            error_code="INVALID_FILE",
        )

    with open(file_path, "rb") as f:
        header = f.read(65536)

    if ext in {".jpg", ".jpeg"}:
        if not header.startswith(b"\xFF\xD8\xFF"):
            raise BadRequestException(
                message="Nội dung tệp không phải là ảnh JPEG hợp lệ.",
                error_code="INVALID_FILE_SIGNATURE",
            )
    elif ext == ".png":
        if not header.startswith(b"\x89PNG\r\n\x1a\n"):
            raise BadRequestException(
                message="Nội dung tệp không phải là ảnh PNG hợp lệ.",
                error_code="INVALID_FILE_SIGNATURE",
            )
    elif ext == ".gif":
        if not (header.startswith(b"GIF87a") or header.startswith(b"GIF89a")):
            raise BadRequestException(
                message="Nội dung tệp không phải là ảnh GIF hợp lệ.",
                error_code="INVALID_FILE_SIGNATURE",
            )
    elif ext == ".webp":
        if len(header) < 12 or header[:4] != b"RIFF" or header[8:12] != b"WEBP":
            raise BadRequestException(
                message="Nội dung tệp không phải là ảnh WEBP hợp lệ.",
                error_code="INVALID_FILE_SIGNATURE",
            )
    elif ext == ".svg":
        try:
            with open(file_path, "rb") as f:
                svg_bytes = f.read(MAX_IMAGE_SIZE + 1)
            svg_text = svg_bytes.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise BadRequestException(
                message="Tệp SVG không đúng chuẩn mã hóa UTF-8.",
                error_code="INVALID_FILE_SIGNATURE",
            ) from exc

        if "<svg" not in svg_text.lower():
            raise BadRequestException(
                message="Nội dung tệp không phải là ảnh SVG hợp lệ.",
                error_code="INVALID_FILE_SIGNATURE",
            )
        if _SVG_DANGEROUS_PATTERN.search(svg_text):
            raise BadRequestException(
                message="Tệp SVG chứa mã kịch bản hoặc thuộc tính không an toàn.",
                error_code="UNSAFE_SVG_CONTENT",
            )
    elif ext in {".mp4", ".mov"}:
        if len(header) < 12 or header[4:8] not in {b"ftyp", b"moov", b"mdat", b"wide", b"free"}:
            raise BadRequestException(
                message="Nội dung tệp không phải là video MP4/MOV hợp lệ.",
                error_code="INVALID_FILE_SIGNATURE",
            )
    elif ext in {".webm", ".mkv"}:
        if not header.startswith(b"\x1A\x45\xDF\xA3"):
            raise BadRequestException(
                message="Nội dung tệp không phải là video WebM/MKV hợp lệ.",
                error_code="INVALID_FILE_SIGNATURE",
            )

    if ext in _EXPECTED_PILLOW_FORMATS:
        try:
            with Image.open(file_path) as img:
                detected_format = (img.format or "").upper()
                img.verify()
        except Image.DecompressionBombError as exc:
            raise BadRequestException(
                message="Kích thước điểm ảnh vượt quá giới hạn an toàn cho phép.",
                error_code="IMAGE_TOO_LARGE",
            ) from exc
        except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
            raise BadRequestException(
                message="Tệp hình ảnh bị hỏng hoặc không thể giải mã hợp lệ.",
                error_code="INVALID_FILE_SIGNATURE",
            ) from exc

        if detected_format not in _EXPECTED_PILLOW_FORMATS[ext]:
            raise BadRequestException(
                message=f"Định dạng ảnh thực tế ({detected_format or 'unknown'}) không khớp với phần mở rộng '{ext}'.",
                error_code="INVALID_FILE_SIGNATURE",
            )


def _sanitize_and_orient_raster_image(file_path: str, ext: str) -> int:
    """Chuẩn hóa chiều ảnh theo EXIF (exif_transpose) và xóa toàn bộ EXIF metadata (GPS/thiết bị)."""
    if ext not in _SANITIZABLE_IMAGE_EXTENSIONS:
        return os.path.getsize(file_path)

    try:
        with Image.open(file_path) as raw_img:
            # Bỏ qua re-encode nếu ảnh WebP động nhiều khung hình
            if ext == ".webp" and getattr(raw_img, "is_animated", False):
                return os.path.getsize(file_path)

            transposed = ImageOps.exif_transpose(raw_img)
            buf = io.BytesIO()

            if ext in {".jpg", ".jpeg"}:
                if transposed.mode in ("RGBA", "LA") or (
                    transposed.mode == "P" and "transparency" in transposed.info
                ):
                    rgba = transposed.convert("RGBA")
                    bg = Image.new("RGB", rgba.size, (255, 255, 255))
                    bg.paste(rgba, mask=rgba.split()[-1])
                    out_img = bg
                elif transposed.mode not in ("RGB", "L"):
                    out_img = transposed.convert("RGB")
                else:
                    out_img = transposed
                out_img.save(buf, format="JPEG", quality=88, optimize=True)
            elif ext == ".png":
                if transposed.mode == "CMYK":
                    out_img = transposed.convert("RGB")
                else:
                    out_img = transposed
                out_img.save(buf, format="PNG", optimize=True)
            elif ext == ".webp":
                if transposed.mode not in ("RGB", "RGBA", "L", "LA"):
                    out_img = transposed.convert("RGBA" if "A" in transposed.getbands() else "RGB")
                else:
                    out_img = transposed
                out_img.save(buf, format="WEBP", quality=88, method=6)

        with open(file_path, "wb") as out_file:
            out_file.write(buf.getvalue())
    except BadRequestException:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError) as exc:
        raise BadRequestException(
            message="Không thể xử lý hoặc chuẩn hóa dữ liệu hình ảnh.",
            error_code="INVALID_IMAGE_DATA",
        ) from exc

    return os.path.getsize(file_path)


def save_upload_file(
    file: UploadFile,
    folder: str,
    alt_text: Optional[str],
    db: Session,
) -> MediaFile:
    """Lưu trữ tệp upload vào thư mục phân cấp an toàn, kiểm tra magic bytes/Pillow, xóa EXIF và lưu database."""
    if not file or not file.filename:
        raise BadRequestException(
            message="Tệp tải lên không hợp lệ hoặc thiếu tên tệp.",
            error_code="INVALID_FILE",
        )

    ensure_storage_hierarchy()

    folder_clean = folder.strip("/").replace("\\", "/")
    if folder_clean not in ALL_STORAGE_FOLDERS:
        raise BadRequestException(
            message="Thư mục phân cấp không hợp lệ hoặc không được hỗ trợ.",
            error_code="INVALID_FOLDER_PATH",
        )

    is_private = folder_clean in PRIVATE_STORAGE_FOLDERS

    _, ext = os.path.splitext(file.filename or "")
    ext = ext.lower()

    media_type, max_bytes = _resolve_media_type_and_limit(ext, folder_clean)
    max_mb = max_bytes // (1024 * 1024)
    size_error_code = "VIDEO_SIZE_EXCEEDED" if media_type == MediaType.VIDEO.value else "IMAGE_SIZE_EXCEEDED"
    size_error_message = (
        f"Dung lượng {'video' if media_type == MediaType.VIDEO.value else 'ảnh'} "
        f"vượt quá giới hạn cho phép ({max_mb}MB)."
    )

    unique_filename = f"{uuid.uuid4().hex}{ext}"

    destination_path, file_size = storage_backend.save_stream(
        stream=file.file,
        folder=folder_clean,
        filename=unique_filename,
        max_bytes=max_bytes,
        size_error_message=size_error_message,
        size_error_code=size_error_code,
        is_private=is_private,
    )

    try:
        validate_file_signature(destination_path, ext, file_size)
        if media_type == MediaType.IMAGE.value:
            file_size = _sanitize_and_orient_raster_image(destination_path, ext)
    except Exception:
        storage_backend.delete(destination_path)
        raise

    public_url = storage_backend.get_url(folder_clean, unique_filename, is_private=is_private)

    media = MediaFile(
        filename=os.path.basename(file.filename) or unique_filename,
        file_path=destination_path,
        url=public_url,
        folder=folder_clean,
        media_type=media_type,
        file_type=file.content_type or "application/octet-stream",
        file_size=file_size,
        alt_text=alt_text,
    )
    try:
        db.add(media)
        db.commit()
        db.refresh(media)
    except Exception:
        db.rollback()
        storage_backend.delete(destination_path)
        raise

    return media


def get_media_files(
    db: Session,
    folder: Optional[str] = None,
    media_type: Optional[str] = None,
    is_avatar_allowed: Optional[bool] = None,
    exclude_private: bool = False,
    skip: int = 0,
    limit: int = 50,
) -> List[MediaFile]:
    """Lấy danh sách các tệp media có bộ lọc theo folder, media_type, quyền avatar và phạm vi công khai."""
    stmt = select(MediaFile)
    if folder:
        stmt = stmt.where(MediaFile.folder == folder.strip("/"))
    if media_type:
        stmt = stmt.where(MediaFile.media_type == media_type.upper())
    if is_avatar_allowed is not None:
        stmt = stmt.where(MediaFile.is_avatar_allowed == is_avatar_allowed)
    if exclude_private:
        stmt = stmt.where(MediaFile.folder.notin_(PRIVATE_STORAGE_FOLDERS))
    stmt = stmt.order_by(MediaFile.id.desc()).offset(skip).limit(limit)
    return list(db.scalars(stmt).all())


def get_allowed_avatar_media(db: Session) -> List[MediaFile]:
    """Lấy danh sách hình ảnh công khai được quản trị viên cho phép dùng làm avatar."""
    stmt = (
        select(MediaFile)
        .where(
            MediaFile.is_avatar_allowed.is_(True),
            MediaFile.media_type == MediaType.IMAGE.value,
            MediaFile.folder.notin_(PRIVATE_STORAGE_FOLDERS),
        )
        .order_by(MediaFile.id.desc())
    )
    return list(db.scalars(stmt).all())


def _validate_avatar_eligible(media: MediaFile) -> None:
    """Đảm bảo tệp media đủ điều kiện dùng làm ảnh đại diện công khai cho khách hàng."""
    if media.media_type != MediaType.IMAGE.value:
        raise BadRequestException(
            message=f"Tệp '{media.filename}' không phải hình ảnh nên không thể dùng làm ảnh đại diện.",
            error_code="INVALID_AVATAR_MEDIA",
        )
    if media.folder in PRIVATE_STORAGE_FOLDERS:
        raise BadRequestException(
            message=f"Tệp '{media.filename}' nằm trong thư mục riêng tư nên không thể dùng làm ảnh đại diện công khai.",
            error_code="PRIVATE_MEDIA_NOT_ALLOWED_FOR_AVATAR",
        )


def get_media_by_id(db: Session, media_id: int) -> Optional[MediaFile]:
    """Lấy thông tin media theo ID."""
    return db.get(MediaFile, media_id)


def get_private_media_file(
    db: Session,
    filename: str,
    current_user: User,
) -> Tuple[Path, str, str]:
    """Xác thực quyền (Admin/Staff hoặc chủ đơn hàng) và trả về đường dẫn an toàn của tệp nhạy cảm."""
    if Path(filename).name != filename or ".." in filename:
        raise BadRequestException(
            message="Tên tệp không hợp lệ.",
            error_code="INVALID_FILE",
        )

    expected_url = storage_backend.get_url(MediaFolder.PAYMENT_PROOFS.value, filename, is_private=True)

    roles, _ = extract_roles_and_permissions(current_user)
    is_staff_or_admin = "ROLE_ADMIN" in roles or "ROLE_STAFF" in roles

    if not is_staff_or_admin:
        owner_payment_id = db.scalar(
            select(Payment.id)
            .join(Order, Payment.order_id == Order.id)
            .where(
                Payment.proof_url == expected_url,
                Order.user_id == current_user.id,
            )
            .limit(1)
        )
        if owner_payment_id is None:
            raise ForbiddenException(
                message="Bạn không có quyền xem tệp chứng từ riêng tư này.",
                error_code="INSUFFICIENT_ROLE",
            )

    media = db.scalar(
        select(MediaFile).where(
            MediaFile.folder.in_(PRIVATE_STORAGE_FOLDERS),
            MediaFile.url == expected_url,
        )
    )
    if not media:
        raise NotFoundException(
            message="Không tìm thấy tệp chứng từ yêu cầu.",
            error_code="MEDIA_NOT_FOUND",
        )

    safe_path = storage_backend.resolve_safe_path(media.file_path, is_private=True)
    if not safe_path.is_file():
        raise NotFoundException(
            message="Tệp vật lý không tồn tại trên máy chủ.",
            error_code="MEDIA_FILE_MISSING",
        )

    return safe_path, media.file_type or "application/octet-stream", media.filename


def get_media_storage_stats(db: Session) -> MediaStorageStats:
    """Thống kê số lượng tệp và tổng dung lượng lưu trữ theo từng thư mục."""
    rows = db.execute(
        select(
            MediaFile.folder,
            func.count(MediaFile.id),
            func.coalesce(func.sum(MediaFile.file_size), 0),
        ).group_by(MediaFile.folder)
    ).all()

    total_files = 0
    total_bytes = 0
    by_folder: Dict[str, int] = {}
    for folder_name, count_val, bytes_val in rows:
        count_int = int(count_val or 0)
        bytes_int = int(bytes_val or 0)
        total_files += count_int
        total_bytes += bytes_int
        by_folder[str(folder_name)] = bytes_int

    return MediaStorageStats(
        total_files=total_files,
        total_bytes=total_bytes,
        by_folder=by_folder,
    )


def update_media_file(db: Session, media_id: int, update_in: MediaUpdate) -> MediaFile:
    """Cập nhật thông tin mô tả và quyền dùng làm avatar của tệp media."""
    media = db.get(MediaFile, media_id)
    if not media:
        raise NotFoundException(
            message=f"Không tìm thấy tệp media với ID {media_id}.",
            error_code="MEDIA_NOT_FOUND",
        )

    if update_in.alt_text is not None:
        media.alt_text = update_in.alt_text
    if update_in.is_avatar_allowed is not None:
        if update_in.is_avatar_allowed:
            _validate_avatar_eligible(media)
        media.is_avatar_allowed = update_in.is_avatar_allowed

    db.commit()
    db.refresh(media)
    return media


def bulk_update_avatar_allowed(
    db: Session,
    media_ids: List[int],
    is_avatar_allowed: bool,
) -> List[MediaFile]:
    """Cập nhật hàng loạt quyền sử dụng làm avatar cho danh sách media."""
    unique_ids = list(dict.fromkeys(media_ids))
    items = list(db.scalars(select(MediaFile).where(MediaFile.id.in_(unique_ids))).all())
    if not items:
        raise NotFoundException(
            message="Không tìm thấy tệp media nào khớp với danh sách ID đã chọn.",
            error_code="MEDIA_NOT_FOUND",
        )

    if is_avatar_allowed:
        for media in items:
            _validate_avatar_eligible(media)

    for media in items:
        media.is_avatar_allowed = is_avatar_allowed

    db.commit()
    for media in items:
        db.refresh(media)
    return items


def find_media_references(db: Session, media: MediaFile) -> List[str]:
    """Kiểm tra xem media đang được tham chiếu ở các module khác hay không."""
    refs: List[str] = []

    product_count = db.scalar(
        select(func.count(Product.id)).where(
            or_(Product.primary_media_id == media.id, Product.primary_image_url == media.url)
        )
    ) or 0
    if product_count > 0:
        refs.append(f"{product_count} sản phẩm (ảnh đại diện)")

    product_img_count = db.scalar(
        select(func.count(ProductImage.id)).where(
            or_(ProductImage.media_id == media.id, ProductImage.image_url == media.url)
        )
    ) or 0
    if product_img_count > 0:
        refs.append(f"{product_img_count} ảnh bộ sưu tập sản phẩm")

    category_count = db.scalar(
        select(func.count(ProductCategory.id)).where(ProductCategory.image_url == media.url)
    ) or 0
    if category_count > 0:
        refs.append(f"{category_count} danh mục sản phẩm")

    avatar_count = db.scalar(
        select(func.count(CustomerProfile.id)).where(CustomerProfile.avatar_url == media.url)
    ) or 0
    if avatar_count > 0:
        refs.append(f"{avatar_count} hồ sơ người dùng (avatar)")

    if media.is_avatar_allowed:
        refs.append("danh sách ảnh đại diện cho phép khách hàng chọn")

    tailor_count = db.scalar(
        select(func.count(TailorOrder.id)).where(TailorOrder.design_image_url == media.url)
    ) or 0
    if tailor_count > 0:
        refs.append(f"{tailor_count} đơn may đo (ảnh mẫu)")

    payment_count = db.scalar(
        select(func.count(Payment.id)).where(Payment.proof_url == media.url)
    ) or 0
    if payment_count > 0:
        refs.append(f"{payment_count} biên lai thanh toán")

    setting_rows = list(
        db.scalars(
            select(SiteSetting).where(
                SiteSetting.setting_value.is_not(None),
                SiteSetting.setting_value.contains(media.url),
            )
        ).all()
    )
    if setting_rows:
        keys = ", ".join(s.setting_key for s in setting_rows)
        refs.append(f"cấu hình website ({keys})")

    return refs


def _clear_media_references(db: Session, media: MediaFile) -> None:
    """Gỡ liên kết tham chiếu khi buộc xóa (force=True)."""
    affected_product_ids: set[int] = set()
    for prod in db.scalars(
        select(Product).where(
            or_(Product.primary_media_id == media.id, Product.primary_image_url == media.url)
        )
    ).all():
        affected_product_ids.add(prod.id)
        if prod.primary_media_id == media.id:
            prod.primary_media_id = None
        if prod.primary_image_url == media.url:
            prod.primary_image_url = None

    for img in db.scalars(
        select(ProductImage).where(
            or_(ProductImage.media_id == media.id, ProductImage.image_url == media.url)
        )
    ).all():
        affected_product_ids.add(img.product_id)
        db.delete(img)

    if affected_product_ids:
        db.flush()
        for prod_id in affected_product_ids:
            prod = db.get(Product, prod_id)
            if not prod:
                continue
            remaining = list(
                db.scalars(
                    select(ProductImage)
                    .where(ProductImage.product_id == prod_id)
                    .order_by(
                        ProductImage.is_primary.desc(),
                        ProductImage.display_order.asc(),
                        ProductImage.id.asc(),
                    )
                ).all()
            )
            if remaining:
                primary_img = next((r for r in remaining if r.is_primary), None)
                if primary_img is None:
                    primary_img = remaining[0]
                    primary_img.is_primary = True
                primary_img.display_order = 0
                prod.primary_media_id = primary_img.media_id
                prod.primary_image_url = primary_img.image_url
                next_order = 1
                for item in remaining:
                    if item.id != primary_img.id:
                        item.display_order = next_order
                        next_order += 1
            else:
                prod.primary_media_id = None
                prod.primary_image_url = None

    for cat in db.scalars(select(ProductCategory).where(ProductCategory.image_url == media.url)).all():
        cat.image_url = None

    for profile in db.scalars(select(CustomerProfile).where(CustomerProfile.avatar_url == media.url)).all():
        profile.avatar_url = None

    for tailor in db.scalars(select(TailorOrder).where(TailorOrder.design_image_url == media.url)).all():
        tailor.design_image_url = None

    for pay in db.scalars(select(Payment).where(Payment.proof_url == media.url)).all():
        pay.proof_url = None

    updated_settings = False
    for setting in db.scalars(
        select(SiteSetting).where(
            SiteSetting.setting_value.is_not(None),
            SiteSetting.setting_value.contains(media.url),
        )
    ).all():
        val = (setting.setting_value or "").strip()
        if val == media.url:
            setting.setting_value = ""
            updated_settings = True
        elif val.startswith("["):
            try:
                parsed = json.loads(val)
                if isinstance(parsed, list):
                    filtered = [item for item in parsed if item != media.url]
                    setting.setting_value = json.dumps(filtered, ensure_ascii=False)
                    updated_settings = True
            except Exception:
                pass
    if updated_settings:
        invalidate_public_settings_cache(db)


def cleanup_orphan_media(
    db: Session,
    grace_hours: int = 48,
    dry_run: bool = False,
) -> Dict[str, Any]:
    """
    Dọn dẹp tệp mồ côi trong các thư mục khách hàng/người dùng (tailors, avatars, private/payment-proofs)
    khi không còn được tham chiếu ở bất kỳ bảng nào và đã quá thời gian ân hạn (mặc định 48 giờ).
    """
    cutoff = datetime.now(timezone.utc) - timedelta(hours=max(0, grace_hours))
    candidates = list(
        db.scalars(
            select(MediaFile).where(MediaFile.folder.in_(ORPHAN_CLEANUP_FOLDERS))
        ).all()
    )

    deleted_db_ids: List[int] = []
    deleted_files: List[str] = []
    skipped_in_grace = 0
    skipped_referenced = 0

    for media in candidates:
        created_at = media.created_at
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
        else:
            created_at = created_at.astimezone(timezone.utc)

        if created_at > cutoff:
            skipped_in_grace += 1
            continue

        if find_media_references(db, media):
            skipped_referenced += 1
            continue

        deleted_db_ids.append(media.id)
        deleted_files.append(media.file_path)
        if not dry_run:
            file_path = media.file_path
            db.delete(media)
            db.flush()
            storage_backend.delete(file_path)

    if not dry_run and deleted_db_ids:
        db.commit()

    # Dọn các tệp vật lý mồ côi nằm trên đĩa nhưng không có bản ghi trong media_files
    known_paths = {
        str(Path(p).resolve())
        for p in db.scalars(select(MediaFile.file_path)).all()
        if p
    }
    orphan_disk_files: List[str] = []
    for folder in ORPHAN_CLEANUP_FOLDERS:
        is_private = folder in PRIVATE_STORAGE_FOLDERS
        folder_dir = storage_backend.resolve_folder_dir(folder, is_private=is_private)
        if not folder_dir.is_dir():
            continue
        for entry in folder_dir.iterdir():
            if not entry.is_file():
                continue
            resolved = str(entry.resolve())
            if resolved in known_paths:
                continue
            mtime = datetime.fromtimestamp(entry.stat().st_mtime, tz=timezone.utc)
            if mtime > cutoff:
                continue
            orphan_disk_files.append(resolved)
            if not dry_run:
                storage_backend.delete(resolved)

    return {
        "grace_hours": grace_hours,
        "dry_run": dry_run,
        "deleted_db_count": len(deleted_db_ids),
        "deleted_db_ids": deleted_db_ids,
        "deleted_disk_orphans_count": len(orphan_disk_files),
        "deleted_files": deleted_files + orphan_disk_files,
        "skipped_in_grace": skipped_in_grace,
        "skipped_referenced": skipped_referenced,
    }


def delete_media_file(db: Session, media_id: int, force: bool = False) -> bool:
    """Xóa tệp media khỏi ổ đĩa và cơ sở dữ liệu sau khi kiểm tra tham chiếu."""
    media = db.get(MediaFile, media_id)
    if not media:
        raise NotFoundException(
            message=f"Không tìm thấy tệp media với ID {media_id}.",
            error_code="MEDIA_NOT_FOUND",
        )

    refs = find_media_references(db, media)
    if refs and not force:
        raise ConflictException(
            message=f"Không thể xóa tệp vì đang được sử dụng tại: {', '.join(refs)}. Vui lòng gỡ liên kết trước hoặc xác nhận xóa cưỡng bức.",
            error_code="MEDIA_IN_USE",
        )

    if refs and force:
        _clear_media_references(db, media)

    file_path = media.file_path
    db.delete(media)
    db.commit()
    storage_backend.delete(file_path)
    return True


def bulk_delete_media_files(
    db: Session,
    media_ids: List[int],
    force: bool = False,
) -> Dict[str, Any]:
    """Xóa vĩnh viễn hàng loạt tệp media khỏi cơ sở dữ liệu và ổ đĩa."""
    unique_ids = list(dict.fromkeys(media_ids))
    items = list(db.scalars(select(MediaFile).where(MediaFile.id.in_(unique_ids))).all())
    found_ids = {m.id for m in items}
    missing_ids = [mid for mid in unique_ids if mid not in found_ids]
    if missing_ids:
        raise NotFoundException(
            message=f"Không tìm thấy tệp media với ID: {', '.join(str(i) for i in missing_ids)}.",
            error_code="MEDIA_NOT_FOUND",
        )

    if not force:
        conflict_parts: List[str] = []
        for media in items:
            refs = find_media_references(db, media)
            if refs:
                conflict_parts.append(f"#{media.id} ({media.filename}): {', '.join(refs)}")
        if conflict_parts:
            raise ConflictException(
                message=(
                    f"Không thể xóa hàng loạt vì có tệp đang được sử dụng: {'; '.join(conflict_parts)}. "
                    "Vui lòng gỡ liên kết trước hoặc xác nhận buộc xóa."
                ),
                error_code="MEDIA_IN_USE",
            )

    file_paths = [m.file_path for m in items]
    deleted_ids = [m.id for m in items]

    for media in items:
        if force:
            _clear_media_references(db, media)
        db.delete(media)

    db.commit()
    for file_path in file_paths:
        storage_backend.delete(file_path)

    return {
        "deleted_ids": deleted_ids,
        "deleted_count": len(deleted_ids),
    }
