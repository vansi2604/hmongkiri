from abc import ABC, abstractmethod
from pathlib import Path
from typing import BinaryIO, Tuple

from app.core.exceptions import BadRequestException, InternalServerErrorException

CHUNK_SIZE = 64 * 1024  # 64KB


class StorageBackend(ABC):
    """Lớp trừu tượng cho backend lưu trữ tệp media (Local disk, S3/R2/MinIO...)."""

    @abstractmethod
    def ensure_folders(self, public_folders: list[str], private_folders: list[str]) -> None:
        """Khởi tạo cây thư mục lưu trữ."""

    @abstractmethod
    def save_stream(
        self,
        stream: BinaryIO,
        folder: str,
        filename: str,
        max_bytes: int,
        size_error_message: str,
        size_error_code: str,
        is_private: bool = False,
    ) -> Tuple[str, int]:
        """Lưu luồng dữ liệu theo chunk, kiểm tra giới hạn kích thước và trả về (file_path, file_size)."""

    @abstractmethod
    def save_bytes(
        self,
        data: bytes,
        folder: str,
        filename: str,
        is_private: bool = False,
    ) -> Tuple[str, int]:
        """Lưu dữ liệu nhị phân đã xử lý vào thư mục lưu trữ và trả về (file_path, file_size)."""

    @abstractmethod
    def delete(self, file_path: str) -> None:
        """Xóa tệp khỏi hệ thống lưu trữ."""

    @abstractmethod
    def get_url(self, folder: str, filename: str, is_private: bool = False) -> str:
        """Trả về đường dẫn truy cập tệp (URL công khai hoặc endpoint private)."""

    @abstractmethod
    def resolve_safe_path(self, file_path: str, is_private: bool = False) -> Path:
        """Kiểm tra đường dẫn an toàn nằm trong thư mục gốc lưu trữ."""


class LocalStorageBackend(StorageBackend):
    """Lưu trữ tệp media trên ổ đĩa cục bộ với bảo vệ path traversal chặt chẽ."""

    def __init__(
        self,
        public_root: Path,
        private_root: Path,
        public_url_prefix: str = "/uploads",
        private_url_prefix: str = "/api/v1/media/private",
    ):
        self.public_root = public_root.resolve()
        self.private_root = private_root.resolve()
        self.public_url_prefix = "/" + public_url_prefix.strip("/")
        self.private_url_prefix = "/" + private_url_prefix.strip("/")

    def _get_root(self, is_private: bool) -> Path:
        return self.private_root if is_private else self.public_root

    def ensure_folders(self, public_folders: list[str], private_folders: list[str]) -> None:
        self.public_root.mkdir(parents=True, exist_ok=True)
        self.private_root.mkdir(parents=True, exist_ok=True)
        for folder in public_folders:
            self.resolve_folder_dir(folder, is_private=False).mkdir(parents=True, exist_ok=True)
        for folder in private_folders:
            self.resolve_folder_dir(folder, is_private=True).mkdir(parents=True, exist_ok=True)

    def resolve_folder_dir(self, folder: str, is_private: bool = False) -> Path:
        root = self._get_root(is_private)
        cleaned = folder.strip("/").replace("\\", "/")
        if not cleaned or ".." in cleaned.split("/"):
            raise BadRequestException(
                message="Đường dẫn thư mục phân cấp không an toàn hoặc không hợp lệ.",
                error_code="INVALID_FOLDER_PATH",
            )
        target = (root / cleaned).resolve()
        if not target.is_relative_to(root):
            raise BadRequestException(
                message="Đường dẫn thư mục phân cấp vượt quá phạm vi lưu trữ cho phép.",
                error_code="INVALID_FOLDER_PATH",
            )
        return target

    def resolve_safe_path(self, file_path: str, is_private: bool = False) -> Path:
        root = self._get_root(is_private)
        candidate = Path(file_path).resolve()
        if not candidate.is_relative_to(root):
            raise BadRequestException(
                message="Đường dẫn tệp không hợp lệ.",
                error_code="INVALID_FILE_PATH",
            )
        return candidate

    def _resolve_destination(self, folder: str, filename: str, is_private: bool) -> Path:
        if Path(filename).name != filename or ".." in filename:
            raise BadRequestException(
                message="Tên tệp không hợp lệ.",
                error_code="INVALID_FILE",
            )

        target_dir = self.resolve_folder_dir(folder, is_private=is_private)
        target_dir.mkdir(parents=True, exist_ok=True)
        destination = (target_dir / filename).resolve()
        root = self._get_root(is_private)
        if not destination.is_relative_to(root):
            raise BadRequestException(
                message="Đường dẫn đích không hợp lệ.",
                error_code="INVALID_FILE_PATH",
            )
        return destination

    def save_stream(
        self,
        stream: BinaryIO,
        folder: str,
        filename: str,
        max_bytes: int,
        size_error_message: str,
        size_error_code: str,
        is_private: bool = False,
    ) -> Tuple[str, int]:
        destination = self._resolve_destination(folder, filename, is_private)

        total_bytes = 0
        try:
            stream.seek(0)
        except Exception:
            pass

        try:
            with open(destination, "wb") as buffer:
                while True:
                    chunk = stream.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    total_bytes += len(chunk)
                    if total_bytes > max_bytes:
                        raise BadRequestException(
                            message=size_error_message,
                            error_code=size_error_code,
                        )
                    buffer.write(chunk)
        except BadRequestException:
            self.delete(str(destination))
            raise
        except Exception as e:
            self.delete(str(destination))
            raise InternalServerErrorException(
                message=f"Lỗi khi lưu trữ tệp lên máy chủ: {str(e)}",
                error_code="FILE_WRITE_FAILED",
            )

        return str(destination), total_bytes

    def save_bytes(
        self,
        data: bytes,
        folder: str,
        filename: str,
        is_private: bool = False,
    ) -> Tuple[str, int]:
        destination = self._resolve_destination(folder, filename, is_private)
        try:
            with open(destination, "wb") as buffer:
                buffer.write(data)
        except Exception as e:
            self.delete(str(destination))
            raise InternalServerErrorException(
                message=f"Lỗi khi lưu trữ tệp lên máy chủ: {str(e)}",
                error_code="FILE_WRITE_FAILED",
            )
        return str(destination), len(data)

    def get_url(self, folder: str, filename: str, is_private: bool = False) -> str:
        if is_private:
            return f"{self.private_url_prefix}/{filename}"
        cleaned_folder = folder.strip("/").replace("\\", "/")
        return f"{self.public_url_prefix}/{cleaned_folder}/{filename}"

    def delete(self, file_path: str) -> None:
        if not file_path:
            return
        try:
            candidate = Path(file_path).resolve()
            if not (
                candidate.is_relative_to(self.public_root)
                or candidate.is_relative_to(self.private_root)
            ):
                return
            if candidate.is_file():
                candidate.unlink()
        except OSError:
            pass
