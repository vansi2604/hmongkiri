"""Script / cron dọn dẹp tệp media mồ côi trong tailors, avatars và private/payment-proofs.

Chỉ xóa các tệp không được tham chiếu ở bất kỳ bảng nào và đã quá thời gian ân hạn
(mặc định 48 giờ kể từ lúc tạo) để tránh xóa nhầm tệp khách vừa tải lên chưa kịp submit đơn.

Ví dụ chạy:
    uv run python -m scripts.cleanup_orphan_media --dry-run
    uv run python -m scripts.cleanup_orphan_media --grace-hours 48
"""

import argparse
import json

import app.auth.models  # noqa: F401
import app.cart.models  # noqa: F401
import app.categories.models  # noqa: F401
import app.media.models  # noqa: F401
import app.orders.models  # noqa: F401
import app.products.models  # noqa: F401
import app.rentals.models  # noqa: F401
import app.settings.models  # noqa: F401
import app.tailors.models  # noqa: F401
from app.core.database import SessionLocal
from app.media.services import cleanup_orphan_media


def main() -> None:
    parser = argparse.ArgumentParser(description="Dọn dẹp tệp media mồ côi quá hạn ân hạn.")
    parser.add_argument(
        "--grace-hours",
        type=int,
        default=48,
        help="Số giờ ân hạn tối thiểu kể từ lúc tải lên trước khi xem xét xóa (mặc định: 48)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Chỉ liệt kê các tệp sẽ bị xóa mà không thực hiện xóa thật",
    )
    args = parser.parse_args()

    with SessionLocal() as db:
        result = cleanup_orphan_media(
            db=db,
            grace_hours=args.grace_hours,
            dry_run=args.dry_run,
        )

    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
