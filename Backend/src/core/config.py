import os
from dotenv import load_dotenv

_ENV_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".env"))
if os.path.exists(_ENV_PATH):
    load_dotenv(_ENV_PATH)
else:
    load_dotenv()

def _parse_cors_origins():
    """Đọc danh sách domain được phép gọi API/Socket.IO từ biến môi trường CORS_ORIGINS."""
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if raw == "*":
        return "*"

    origins = [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]

    # Tự động nhận domain Render cấp sẵn (RENDER_EXTERNAL_URL, ví dụ https://partime-vn.onrender.com)
    render_url = os.getenv("RENDER_EXTERNAL_URL", "").strip().rstrip("/")
    if render_url and render_url not in origins:
        origins.append(render_url)

    # Trong môi trường phát triển cục bộ (DEBUG=True), bổ sung các cổng localhost tiêu chuẩn
    is_debug = os.getenv("DEBUG", "False").lower() == "true"
    if is_debug or not origins:
        for local_origin in (
            "http://localhost:3000",
            "http://localhost:3001",
            "http://localhost:3002",
            "http://localhost:3003",
            "http://localhost:5173",
            "http://localhost:8002",
            "http://127.0.0.1:3000",
            "http://127.0.0.1:5173",
            "http://127.0.0.1:8002",
        ):
            if local_origin not in origins:
                origins.append(local_origin)

    return origins


class Config:
    PORT = int(os.getenv("PORT", 8002))
    DEBUG = os.getenv("DEBUG", "False").lower() == "true"
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-local-only-change-in-production")

    # Đọc chuỗi kết nối MongoDB Atlas hoàn toàn từ biến môi trường (không hardcode mật khẩu trong source code)
    MONGO_URI = os.getenv("MONGO_URI", "").strip()
    DATABASE_NAME = os.getenv("DATABASE_NAME", "CDTN02_DB").strip() or "CDTN02_DB"

    # Danh sách domain hợp lệ cho CORS (REST API & Socket.IO)
    CORS_ORIGINS = _parse_cors_origins()

    # Cấu hình gửi Email OTP qua Brevo (hỗ trợ cả Brevo REST API HTTPS cổng 443 và Brevo SMTP cổng 587)
    BREVO_API_KEY = os.getenv("BREVO_API_KEY", "").strip()
    BREVO_SMTP_SERVER = os.getenv("BREVO_SMTP_SERVER", "smtp-relay.brevo.com").strip()
    BREVO_SMTP_PORT = int(os.getenv("BREVO_SMTP_PORT", 587))
    BREVO_SMTP_LOGIN = os.getenv("BREVO_SMTP_LOGIN", "").strip()
    BREVO_SMTP_KEY = os.getenv("BREVO_SMTP_KEY", "").strip()
    BREVO_SENDER_EMAIL = os.getenv("BREVO_SENDER_EMAIL", "").strip()
    BREVO_SENDER_NAME = os.getenv("BREVO_SENDER_NAME", "PARTIME.VN - Viec Lam Linh Hoat").strip()

    # Cấu hình tùy chọn TURN Server cho WebRTC xuyên mạng 4G/NAT chặt (nạp qua Render Environment Variables)
    TURN_URLS = [u.strip() for u in os.getenv("TURN_URLS", "").split(",") if u.strip()]
    TURN_USERNAME = os.getenv("TURN_USERNAME", "").strip()
    TURN_CREDENTIAL = os.getenv("TURN_CREDENTIAL", "").strip()


