# ==============================================================================
# STAGE 1: Build Frontend ReactJS (Vite + Tailwind CSS) -> frontend/dist
# ==============================================================================
FROM node:20-alpine AS frontend-builder

WORKDIR /app/frontend

COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

COPY frontend/ ./
RUN npm run build

# ==============================================================================
# STAGE 2: Production Backend Python (Flask + Socket.IO + Gunicorn gthread)
# Phục vụ đồng nhất Frontend (SPA) + API (/api/*) + WebSocket/WebRTC trên 1 cổng
# ==============================================================================
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DEBUG=False \
    PORT=10000

WORKDIR /app

# Cài đặt thư viện Python
COPY Backend/requirements.txt /app/Backend/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r /app/Backend/requirements.txt

# Copy source Backend sạch (không chứa .env hay local_db_store.json nhờ .dockerignore)
COPY Backend/ /app/Backend/

# Copy bản build Frontend từ Stage 1 vào đúng đường dẫn FRONTEND_DIST_DIR (/app/frontend/dist)
COPY --from=frontend-builder /app/frontend/dist /app/frontend/dist

EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=10s --start-period=25s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.getenv(\"PORT\", \"10000\")}/api/health', timeout=5)" || exit 1

# Chạy Gunicorn với đúng 1 worker (-w 1) + 64 threads (gthread) để:
# 1. Hỗ trợ đầy đủ WebSocket (Flask-SocketIO + simple-websocket) không cần monkey-patch gevent/eventlet
# 2. Giữ trọn vẹn CALL_PARTIES, ACTIVE_CALL_SESSIONS và In-Memory Mirror Cache trong 1 process
CMD ["sh", "-c", "gunicorn -w 1 --worker-class gthread --threads 64 --timeout 120 --keep-alive 30 --bind 0.0.0.0:${PORT:-10000} --chdir /app/Backend wsgi:app"]
