from datetime import datetime
from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class MediaFolder(str, Enum):
    """Phân cấp thư mục lưu trữ media chuẩn hóa."""
    PRODUCTS_ORIGINALS = "products/originals"
    PRODUCTS_THUMBNAILS = "products/thumbnails"
    PRODUCTS_ZOOMS = "products/zooms"
    TAILORS = "tailors"
    PAYMENT_PROOFS = "private/payment-proofs"
    BANNERS = "banners"
    AVATARS = "avatars"
    VIDEOS_PRODUCTS = "videos/products"


class MediaType(str, Enum):
    IMAGE = "IMAGE"
    VIDEO = "VIDEO"


class MediaUpdate(BaseModel):
    alt_text: Optional[str] = Field(None, description="Mô tả alt mới cho tệp media", max_length=255)
    is_avatar_allowed: Optional[bool] = Field(
        None,
        description="Cho phép khách hàng chọn tệp ảnh này làm ảnh đại diện cá nhân",
    )


class MediaAvatarBulkUpdate(BaseModel):
    media_ids: List[int] = Field(..., min_length=1, description="Danh sách ID tệp media cần cập nhật")
    is_avatar_allowed: bool = Field(..., description="Trạng thái cho phép dùng làm avatar cho khách hàng")


class MediaBulkDeleteRequest(BaseModel):
    media_ids: List[int] = Field(..., min_length=1, description="Danh sách ID tệp media cần xóa vĩnh viễn")
    force: bool = Field(False, description="Buộc xóa và gỡ liên kết tham chiếu nếu có tệp đang được sử dụng")


class MediaBulkDeleteResponse(BaseModel):
    deleted_ids: List[int]
    deleted_count: int


class MediaResponse(BaseModel):
    id: int
    filename: str
    url: str
    folder: str
    media_type: str
    is_avatar_allowed: bool = False
    file_type: str
    file_size: int
    alt_text: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MediaStorageStats(BaseModel):
    total_files: int
    total_bytes: int
    by_folder: dict[str, int]
