"""
Production WSGI entrypoint cho Gunicorn + Flask-SocketIO (Render / Docker).
Chạy bắt buộc với 1 worker để giữ đồng bộ Socket.IO WebRTC (CALL_PARTIES / ACTIVE_CALL_SESSIONS)
và In-Memory Mirror Cache trên cùng 1 process:
    gunicorn -w 1 --worker-class gthread --threads 64 --timeout 120 --bind 0.0.0.0:${PORT:-10000} wsgi:app
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from server import create_app

app = create_app()
