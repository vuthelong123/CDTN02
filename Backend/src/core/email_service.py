import json
import os
import smtplib
import urllib.error
import urllib.request
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from dotenv import load_dotenv


def reload_env():
    """
    Nạp biến môi trường từ file .env cục bộ nếu có.
    Sử dụng override=False để biến môi trường cấp bởi Render/Docker luôn được ưu tiên.
    """
    candidate_paths = [
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".env")),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".env")),
        os.path.join(os.getcwd(), ".env"),
        os.path.join(os.getcwd(), "Backend", ".env"),
        os.path.join(os.getcwd(), "backend", ".env"),
    ]
    for p in candidate_paths:
        if os.path.exists(p):
            load_dotenv(p, override=False)
            return True
    load_dotenv(override=False)
    return False


reload_env()


def _send_via_brevo_api(api_key: str, sender_name: str, sender_email: str, recipient_email: str, subject: str, html_content: str, plain_content: str) -> bool:
    """Gửi email OTP qua Brevo REST API (HTTPS cổng 443) - ổn định tuyệt đối trên Render/Cloud."""
    payload = {
        "sender": {"name": sender_name, "email": sender_email},
        "to": [{"email": recipient_email}],
        "subject": subject,
        "htmlContent": html_content,
        "textContent": plain_content,
    }
    req = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "accept": "application/json",
            "api-key": api_key,
            "content-type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            if 200 <= resp.status < 300:
                print(f"[Brevo API] Successfully sent OTP to: {recipient_email}")
                return True
            print(f"[Brevo API Warning] Unexpected status {resp.status}")
            return False
    except urllib.error.HTTPError as e:
        err_body = ""
        try:
            err_body = e.read().decode("utf-8", errors="ignore")[:300]
        except Exception:
            pass
        print(f"[Brevo API Warning] HTTP {e.code}: {err_body}")
        return False
    except Exception as e:
        print(f"[Brevo API Warning] Could not send email: {e}")
        return False


def send_otp_email(recipient_email: str, otp_code: str, purpose: str = "forgot_password") -> bool:
    """
    Gui email chua ma OTP qua Brevo (uu tien Brevo HTTPS API neu co BREVO_API_KEY, sau do fallback sang Brevo SMTP Relay).
    An toan: Khong chua ky tu co dau trong print() de tranh loi UnicodeEncodeError tren Windows cmd.
    """
    reload_env()
    brevo_api_key = os.getenv("BREVO_API_KEY", "").strip()
    smtp_server = os.getenv("BREVO_SMTP_SERVER", "smtp-relay.brevo.com").strip()
    smtp_port = int(os.getenv("BREVO_SMTP_PORT", "587"))
    smtp_login = os.getenv("BREVO_SMTP_LOGIN", "").strip()
    smtp_password = os.getenv("BREVO_SMTP_KEY", "").strip()
    sender_email = os.getenv("BREVO_SENDER_EMAIL", "").strip()
    sender_name = os.getenv("BREVO_SENDER_NAME", "PARTIME.VN - Viec Lam Linh Hoat").strip()

    if purpose == "register":
        purpose_text = "Đăng ký tài khoản"
    elif purpose == "forgot_password":
        purpose_text = "Đặt lại mật khẩu"
    else:
        purpose_text = "Xác thực tài khoản"

    subject = f"[{otp_code}] Ma xac thuc OTP {purpose_text} - PARTIME.VN"

    # HTML Email Template
    html_content = f"""
    <!DOCTYPE html>
    <html lang="vi">
    <head>
        <meta charset="UTF-8">
        <style>
            body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }}
            .container {{ max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }}
            .header {{ background: linear-gradient(135deg, #030712 0%, #1e3a8a 100%); padding: 24px; text-align: center; color: #ffffff; }}
            .brand {{ font-size: 22px; font-weight: bold; letter-spacing: 1px; color: #38bdf8; }}
            .sub-brand {{ font-size: 13px; color: #94a3b8; margin-top: 4px; }}
            .content {{ padding: 28px 24px; }}
            .greeting {{ font-size: 15px; margin-bottom: 16px; color: #334155; }}
            .otp-box {{ text-align: center; margin: 24px 0; background: #f0f9ff; border: 2px dashed #0284c7; border-radius: 10px; padding: 18px; }}
            .otp-code {{ font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #0284c7; font-family: 'Consolas', 'Courier New', monospace; }}
            .warning {{ font-size: 13px; color: #64748b; line-height: 1.6; margin-top: 20px; }}
            .footer {{ background: #f1f5f9; padding: 16px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <div class="brand">PARTIME.VN</div>
                <div class="sub-brand">NEN TANG TUYEN DUNG VIEC LAM LINH HOAT CHO SINH VIEN</div>
            </div>
            <div class="content">
                <p class="greeting">Xin chao <b>{recipient_email}</b>,</p>
                <p>Ban vua yeu cau <b>{purpose_text.lower()}</b> tren he thong PARTIME.VN. Duoi day la ma xac thuc OTP cua ban:</p>
                
                <div class="otp-box">
                    <div class="otp-code">{otp_code}</div>
                </div>

                <p class="warning">
                    <b>Luu y bao mat:</b><br>
                    • Ma xac thuc nay co hieu luc trong 60 giay.<br>
                    • Tuyet doi khong chia se ma nay cho bat ky ai de bao ve tai khoan cua ban.<br>
                    • Neu ban khong yeu cau ma nay, vui long bo qua email nay.
                </p>
            </div>
            <div class="footer">
                © 2026 PARTIME.VN - Nen tang ket noi viec lam linh hoat danh cho sinh vien.<br>
                Thu duoc gui tu dong, vui long khong phan hoi email nay.
            </div>
        </div>
    </body>
    </html>
    """

    plain_content = f"Ma xac thuc OTP {purpose_text} cua ban la: {otp_code}. Ma co hieu luc trong 60 giay. Tuyet doi khong chia se ma nay cho bat ky ai."

    # 1. Ưu tiên gửi qua Brevo REST API (HTTPS cổng 443) nếu có BREVO_API_KEY
    if brevo_api_key and sender_email:
        if _send_via_brevo_api(brevo_api_key, sender_name, sender_email, recipient_email, subject, html_content, plain_content):
            return True

    # 2. Fallback sang Brevo SMTP Relay (cổng 587)
    if not smtp_login or not smtp_password or not sender_email:
        print("[Brevo Email Warning] Missing Brevo credentials (BREVO_API_KEY or BREVO_SMTP_LOGIN/BREVO_SMTP_KEY/BREVO_SENDER_EMAIL).")
        return False

    msg = MIMEMultipart("alternative")
    msg["From"] = f"{sender_name} <{sender_email}>"
    msg["To"] = recipient_email
    msg["Subject"] = subject
    msg.attach(MIMEText(plain_content, "plain", "utf-8"))
    msg.attach(MIMEText(html_content, "html", "utf-8"))

    try:
        with smtplib.SMTP(smtp_server, smtp_port, timeout=10) as server:
            server.starttls()
            server.login(smtp_login, smtp_password)
            server.sendmail(sender_email, recipient_email, msg.as_string())
        print(f"[Brevo SMTP] Successfully sent OTP to: {recipient_email}")
        return True
    except Exception as e:
        print(f"[Brevo SMTP Warning] Could not send email: {e}")
        return False
