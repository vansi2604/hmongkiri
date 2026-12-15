from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.auth.dependencies import (
    get_current_user,
    require_roles,
)
from app.auth.models import User
from app.core.database import get_db
from app.core.exceptions import (
    AppException,
    ErrorResponse,
    NotFoundException,
)
from app.media.schemas import (
    MediaAvatarBulkUpdate,
    MediaBulkDeleteRequest,
    MediaBulkDeleteResponse,
    MediaFolder,
    MediaResponse,
    MediaStorageStats,
    MediaUpdate,
)
from app.media.services import (
    bulk_delete_media_files,
    bulk_update_avatar_allowed,
    delete_media_file,
    get_allowed_avatar_media,
    get_media_by_id,
    get_media_files,
    get_media_storage_stats,
    get_private_media_file,
    save_upload_file,
    update_media_file,
)

# Kiểm tra thư viện python-multipart an toàn
try:
    import python_multipart  # noqa: F401
    from fastapi import File, Form, UploadFile
    HAS_MULTIPART = True
except ImportError:
    try:
        import multipart  # noqa: F401
        from fastapi import File, Form, UploadFile
        HAS_MULTIPART = True
    except ImportError:
        HAS_MULTIPART = False

router = APIRouter(
    prefix="/media",
    tags=["Media - Quản lý hình ảnh tập trung"],
    responses={
        400: {"model": ErrorResponse, "description": "Dữ liệu yêu cầu hoặc tệp tải lên không hợp lệ"},
        401: {"model": ErrorResponse, "description": "Chưa xác thực hoặc token không hợp lệ"},
        403: {"model": ErrorResponse, "description": "Quyền bị từ chối"},
        404: {"model": ErrorResponse, "description": "Không tìm thấy tệp media"},
        409: {"model": ErrorResponse, "description": "Xung đột dữ liệu"},
        422: {"model": ErrorResponse, "description": "Lỗi xác thực dữ liệu đầu vào"},
        429: {"model": ErrorResponse, "description": "Quá nhiều yêu cầu tải lên"},
        500: {"model": ErrorResponse, "description": "Lỗi lưu trữ tệp hoặc máy chủ nội bộ"},
    },
)


if HAS_MULTIPART:
    @router.post(
        "/upload",
        response_model=MediaResponse,
        status_code=status.HTTP_201_CREATED,
        summary="[Admin/Staff] Upload hình ảnh/media theo thư mục phân loại",
        description=(
            "Chỉ Quản trị viên (`ROLE_ADMIN`) hoặc Nhân viên (`ROLE_STAFF`) được phép tải lên tệp vào các thư mục: "
            "`products/originals`, `products/thumbnails`, `products/zooms`, "
            "`tailors`, `private/payment-proofs`, `banners`, `avatars`, `videos/products`. "
            "Khách vãng lai và khách hàng thường không được phép tải lên tệp."
        ),
        dependencies=[Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF"))],
    )
    def upload_media(
        file: UploadFile = File(..., description="File hình ảnh hoặc video cần upload"),
        folder: MediaFolder = Form(
            MediaFolder.PRODUCTS_ORIGINALS,
            description="Thư mục phân cấp lưu trữ tệp",
        ),
        alt_text: Optional[str] = Form(None, description="Mô tả alt cho hình ảnh"),
        db: Session = Depends(get_db),
    ):
        return save_upload_file(
            file=file,
            folder=folder.value,
            alt_text=alt_text,
            db=db,
        )
else:
    @router.post(
        "/upload",
        summary="Upload hình ảnh/media lên hệ thống (Cần python-multipart)",
    )
    def upload_media_fallback():
        raise AppException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            message="Tính năng upload yêu cầu `python-multipart`. Vui lòng chạy `pip install python-multipart`.",
            error_code="NOT_IMPLEMENTED",
        )


@router.get(
    "/list",
    response_model=List[MediaResponse],
    summary="[Admin/Staff] Danh sách tệp media",
    description="Hỗ trợ lọc theo thư mục phân cấp, loại tệp (IMAGE / VIDEO) và trạng thái cho phép làm avatar, kèm phân trang.",
    dependencies=[Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF"))],
)
def list_media(
    folder: Optional[str] = Query(None, description="Lọc theo thư mục phân cấp (vd: products/originals, banners,...)"),
    media_type: Optional[str] = Query(None, description="Lọc theo loại: IMAGE hoặc VIDEO"),
    is_avatar_allowed: Optional[bool] = Query(None, description="Lọc theo ảnh được phép làm avatar"),
    exclude_private: bool = Query(False, description="Loại trừ thư mục chứng từ riêng tư"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return get_media_files(
        db=db,
        folder=folder,
        media_type=media_type,
        is_avatar_allowed=is_avatar_allowed,
        exclude_private=exclude_private,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/avatars",
    response_model=List[MediaResponse],
    summary="[Đã đăng nhập] Danh sách ảnh đại diện được phép lựa chọn",
    description="Trả về danh sách hình ảnh công khai đã được Quản trị viên hoặc Nhân viên cho phép khách hàng chọn làm avatar.",
    dependencies=[Depends(get_current_user)],
)
def list_allowed_avatars(db: Session = Depends(get_db)):
    return get_allowed_avatar_media(db=db)


@router.patch(
    "/avatar-allowed",
    response_model=List[MediaResponse],
    summary="[Admin/Staff] Cập nhật hàng loạt quyền chọn làm avatar",
    description="Cho phép hoặc gỡ bỏ quyền dùng làm ảnh đại diện khách hàng cho danh sách tệp media đã chọn.",
    dependencies=[Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF"))],
)
def bulk_toggle_avatar_allowed(
    payload: MediaAvatarBulkUpdate,
    db: Session = Depends(get_db),
):
    return bulk_update_avatar_allowed(
        db=db,
        media_ids=payload.media_ids,
        is_avatar_allowed=payload.is_avatar_allowed,
    )


@router.post(
    "/bulk-delete",
    response_model=MediaBulkDeleteResponse,
    summary="[Admin/Staff] Xóa vĩnh viễn hàng loạt tệp media",
    description="Xóa nhiều tệp media cùng lúc khỏi cơ sở dữ liệu và ổ đĩa (hỗ trợ force=true để gỡ liên kết).",
    dependencies=[Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF"))],
)
def bulk_remove_media(
    payload: MediaBulkDeleteRequest,
    db: Session = Depends(get_db),
):
    return bulk_delete_media_files(
        db=db,
        media_ids=payload.media_ids,
        force=payload.force,
    )


@router.get(
    "/stats",
    response_model=MediaStorageStats,
    summary="[Admin/Staff] Thống kê dung lượng lưu trữ media",
    dependencies=[Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF"))],
)
def media_stats(db: Session = Depends(get_db)):
    return get_media_storage_stats(db=db)


@router.get(
    "/private/{filename}",
    summary="[Admin/Staff/Chủ đơn] Truy cập tệp chứng từ riêng tư (biên lai thanh toán)",
)
def get_private_media(
    filename: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    safe_path, content_type, original_filename = get_private_media_file(
        db=db,
        filename=filename,
        current_user=current_user,
    )
    return FileResponse(
        path=safe_path,
        media_type=content_type,
        filename=original_filename,
        content_disposition_type="inline",
        headers={"Cache-Control": "private, no-store"},
    )


@router.get(
    "/{media_id}",
    response_model=MediaResponse,
    summary="[Admin/Staff] Lấy chi tiết file media theo ID",
    dependencies=[Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF"))],
)
def get_media(
    media_id: int,
    db: Session = Depends(get_db),
):
    media = get_media_by_id(db=db, media_id=media_id)
    if not media:
        raise NotFoundException(
            message=f"Không tìm thấy tệp media với ID {media_id}.",
            error_code="MEDIA_NOT_FOUND",
        )
    return media


@router.put(
    "/{media_id}",
    response_model=MediaResponse,
    summary="[Admin/Staff] Cập nhật thông tin tệp media",
    dependencies=[Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF"))],
)
def update_media(
    media_id: int,
    payload: MediaUpdate,
    db: Session = Depends(get_db),
):
    return update_media_file(db=db, media_id=media_id, update_in=payload)


@router.delete(
    "/{media_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="[Admin/Staff] Xóa file media khỏi ổ đĩa và DB",
    dependencies=[Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF"))],
)
def remove_media(
    media_id: int,
    force: bool = Query(False, description="Buộc xóa và gỡ liên kết tham chiếu nếu tệp đang được sử dụng"),
    db: Session = Depends(get_db),
):
    delete_media_file(db=db, media_id=media_id, force=force)
