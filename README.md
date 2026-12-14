# HmongKiri

Nền tảng thương mại điện tử thời trang & thủ công Hmong (bán lẻ, may đo theo yêu cầu và cho thuê trang phục).

## Cấu trúc dự án

- `backend/` — REST API viết bằng **FastAPI**, **SQLAlchemy 2.0**, **Python 3.12+** (quản lý bằng `uv`).
- `frontend/` — Giao diện bán hàng & trang quản trị (`/dashboard_control`) viết bằng **Next.js 16**, **React 19**, **Tailwind CSS v4**, **TypeScript**.

## Khởi chạy nhanh

### 1. Backend
```bash
cd backend
uv sync
cp .env.example .env
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
- API Docs (Swagger UI): http://127.0.0.1:8000/docs

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
- Website bán hàng: http://localhost:3000
- Trang quản trị: http://localhost:3000/dashboard_control

## Tài liệu chi tiết
- Hướng dẫn & cấu trúc Backend: [backend/README.md](backend/README.md)
- Đặc tả API cho các module: [backend/docs/README.md](backend/docs/README.md)
