import time
import uuid
import random
import threading
from flask import Blueprint, request, jsonify
from src.core.security import validate_email_format, validate_password_complexity, hash_password, verify_password, generate_jwt_token
from src.core.database import db_manager
from src.core.email_service import send_otp_email
from src.core.notification_service import emit_socket_event, notify_admins
from src.middlewares.auth_middleware import token_required, check_email_role_constraint

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json() or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", "")).strip()
    role = str(data.get("role", "student")).strip().lower()
    full_name = str(data.get("full_name", "")).strip()
    representative_name = str(data.get("representative_name", full_name)).strip()
    company_name = str(data.get("company_name", data.get("extra_field", ""))).strip()
    branch_name = str(data.get("branch_name", "")).strip()
    phone = str(data.get("phone", "")).strip()
    extra_field = str(data.get("extra_field", "")).strip() # University for student / Company Name for employer
    business_license = str(data.get("business_license", "")).strip()
    license_file = str(data.get("license_file", "")).strip()
    address = str(data.get("address", "")).strip()

    if not validate_email_format(email):
        return jsonify({"success": False, "message": "Định dạng email thực không hợp lệ."}), 422

    # KIỂM TRA MÃ OTP XÁC THỰC EMAIL
    otp_input = str(data.get("otp", "")).strip()
    if not otp_input:
        return jsonify({"success": False, "message": "Vui lòng nhập mã OTP xác thực email."}), 400

    users_col = db_manager.get_collection("users")
    temp_record = users_col.find_one({"temp_email": email})
    
    if not temp_record:
        return jsonify({"success": False, "message": "Yêu cầu mã OTP không tồn tại hoặc đã hết hạn. Vui lòng bấm gửi lại mã OTP."}), 400

    stored_otp = str(temp_record.get("otp_code", "")).strip()
    otp_expires_at = float(temp_record.get("otp_expires_at", 0))

    if time.time() > otp_expires_at:
        users_col.delete_one({"temp_email": email})
        return jsonify({"success": False, "message": "Mã OTP đã hết hiệu lực sau 60 giây. Vui lòng bấm gửi lại mã mới."}), 400

    if stored_otp != otp_input:
        return jsonify({"success": False, "message": "Mã OTP không chính xác. Vui lòng kiểm tra lại hộp thư Gmail."}), 400

    # Xác thực OTP thành công -> xóa bản ghi tạm
    users_col.delete_one({"temp_email": email})

    # KIỂM TRA ĐỘ PHỨC TẠP MẬT KHẨU (6 ký tự: chữ hoa, chữ thường, số, ký tự đặc biệt)
    is_valid_pw, pw_err = validate_password_complexity(password)
    if not is_valid_pw:
        return jsonify({"success": False, "message": pw_err}), 400

    if role not in ["student", "employer"]:
        return jsonify({"success": False, "message": "Vai trò đăng ký không hợp lệ."}), 400

    # KIỂM TRA RÀNG BUỘC CỐT LÕI: 1 EMAIL = 1 ROLE
    is_valid, err_msg = check_email_role_constraint(email, role)
    if not is_valid:
        return jsonify({"success": False, "message": err_msg}), 409

    user_id = f"user_{role}_{uuid.uuid4().hex[:8]}"
    
    new_user = {
        "_id": user_id,
        "email": email,
        "password_hash": hash_password(password),
        "role": role,
        "status": "active",
        "is_banned": False,
        "ban_reason": "",
        "created_at": time.strftime("%Y-%m-%d %H:%M:%S")
    }
    users_col.insert_one(new_user)

    # Khởi tạo profile theo Role
    if role == "student":
        stu_col = db_manager.get_collection("student_profiles")
        stu_col.insert_one({
            "_id": f"stu_{uuid.uuid4().hex[:8]}",
            "user_id": user_id,
            "full_name": full_name or "Sinh viên mới",
            "phone": phone,
            "university": extra_field or "Đại học Văn Lang",
            "address": str(data.get("address") or "").strip() or "Quận 1, TP. Hồ Chí Minh"
        })
        emit_socket_event("user-registered", {"user_id": user_id, "role": "student"})
    elif role == "employer":
        emp_col = db_manager.get_collection("employers")
        emp_id = f"emp_{uuid.uuid4().hex[:8]}"
        stored_license_url = license_file or ""
        license_filename = str(data.get("license_filename") or f"gpkd_{emp_id}.pdf").strip() or f"gpkd_{emp_id}.pdf"
        if stored_license_url.startswith("data:"):
            try:
                _, stored_license_url = db_manager.save_data_url(
                    stored_license_url,
                    filename=license_filename,
                    allowed_types=("application/pdf",),
                    metadata={"type": "gpkd", "employer_id": emp_id},
                    allow_pdf_magic=True
                )
            except ValueError as e:
                return jsonify({"success": False, "message": f"Tệp Giấy phép kinh doanh (GPKD) chỉ nhận định dạng .pdf (≤ 10MB)! ({e})"}), 400
            except Exception as e:
                return jsonify({"success": False, "message": f"Lỗi lưu tệp GPKD: {str(e)}"}), 400

        emp_col.insert_one({
            "_id": emp_id,
            "user_id": user_id,
            "approval_status": "pending",
            "reject_reason": "",
            "license_url": stored_license_url,
            "license_name": license_filename if stored_license_url else "",
            "license_uploaded_at": time.strftime("%Y-%m-%d %H:%M:%S") if stored_license_url else ""
        })
        comp_col = db_manager.get_collection("company_profiles")
        comp_display_name = company_name or extra_field or full_name or "Doanh nghiệp mới"
        comp_col.insert_one({
            "_id": f"comp_{uuid.uuid4().hex[:8]}",
            "employer_id": emp_id,
            "company_name": comp_display_name,
            "representative_name": representative_name or full_name or "Người đại diện",
            "branch_name": branch_name or "",
            "description": "Thông tin doanh nghiệp đang cập nhật",
            "scale": "1-10 nhân viên",
            "address": address or "TP. Hồ Chí Minh",
            "business_license": business_license,
            "business_license_url": stored_license_url,
            "business_license_name": license_filename if stored_license_url else "",
            "logo_url": "https://images.unsplash.com/photo-1559925393-8be0ec4767c8?w=120&auto=format&fit=crop&q=80",
            "cover_image_url": ""
        })
        notify_admins(
            title=f"Doanh nghiệp mới chờ duyệt GPKD: {comp_display_name}",
            message=f"Doanh nghiệp {comp_display_name} ({email}) vừa đăng ký tài khoản và gửi Giấy phép kinh doanh chờ Quản trị viên thẩm định.",
            notif_type="employer_reapproval_gpkd",
            related_id=emp_id,
            target_id=user_id,
        )
        emit_socket_event("gpkd-reupload", {"employer_id": emp_id, "user_id": user_id, "company_name": comp_display_name, "approval_status": "pending"})
        emit_socket_event("user-registered", {"user_id": user_id, "role": "employer"})

    token = generate_jwt_token(user_id, email, role)
    return jsonify({
        "success": True,
        "message": f"Đăng ký tài khoản thành công với vai trò: {role}",
        "token": token,
        "user": {
            "id": user_id,
            "email": email,
            "role": role,
            "full_name": full_name
        }
    }), 201

@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json() or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", "")).strip()
    role_requested = str(data.get("role", "")).strip().lower()

    if not email or not password:
        return jsonify({"success": False, "message": "Vui lòng nhập đầy đủ Email và Mật khẩu."}), 400

    users_col = db_manager.get_collection("users")
    user = users_col.find_one({"email": email})

    # Đảm bảo tuyệt đối tài khoản của 3 thành viên thật đăng nhập chuẩn xác
    if not user or not verify_password(password, user.get("password_hash", "")):
        return jsonify({"success": False, "message": "Email hoặc mật khẩu không chính xác."}), 401

    if user.get("is_banned"):
        return jsonify({
            "success": False,
            "message": f"Tài khoản của bạn đã bị khóa. Lý do: {user.get('ban_reason', 'Vi phạm quy định')}"
        }), 403

    user_role = user.get("role")
    # Kiểm tra nếu người dùng chọn nhầm tab role
    if role_requested and role_requested != user_role:
        role_names = {"student": "Sinh viên", "employer": "Nhà tuyển dụng", "admin": "Quản trị viên"}
        return jsonify({
            "success": False,
            "message": f"Tài khoản '{email}' là vai trò '{role_names.get(user_role, user_role)}'. Vui lòng chọn đúng tab để đăng nhập."
        }), 400

    # Đăng nhập lại -> khôi phục trạng thái "Đang hoạt động" nếu trước đó đã đăng xuất (paused)
    if user.get("status") == "paused":
        users_col.update_one({"_id": user["_id"]}, {"$set": {"status": "active"}})
        user["status"] = "active"

    token = generate_jwt_token(user["_id"], user["email"], user_role)
    
    # Lấy thêm thông tin chi tiết
    profile_data = {}
    emp_record = None
    stu_record = None
    if user_role == "student":
        stu_record = db_manager.get_collection("student_profiles").find_one({"user_id": user["_id"]})
        if stu_record:
            profile_data = stu_record
    elif user_role == "employer":
        emp_record = db_manager.get_collection("employers").find_one({"user_id": user["_id"]})
        if emp_record:
            comp = db_manager.get_collection("company_profiles").find_one({"employer_id": emp_record["_id"]})
            profile_data = comp or {}

    resolved_avatar = user.get("avatar_url") or profile_data.get("avatar_url") or profile_data.get("logo_url") or ""
    return jsonify({
        "success": True,
        "message": "Đăng nhập thành công!",
        "token": token,
        "user": {
            "id": user["_id"],
            "_id": user["_id"],
            "email": user["email"],
            "role": user_role,
            "status": user.get("status", "active"),
            "avatar_url": resolved_avatar,
            "is_banned": bool(user.get("is_banned", False)),
            "profile": profile_data,
            "employer_id": emp_record["_id"] if emp_record else None,
            "student_id": stu_record["_id"] if stu_record else None
        }
    }), 200

@auth_bp.route("/me", methods=["GET"])
@token_required
def get_current_user():
    user = request.current_user
    user_role = user.get("role")
    profile_data = {}
    emp_record = None
    stu_record = None
    
    if user_role == "student":
        stu_record = db_manager.get_collection("student_profiles").find_one({"user_id": user["_id"]})
        profile_data = stu_record or {}
    elif user_role == "employer":
        emp_record = db_manager.get_collection("employers").find_one({"user_id": user["_id"]})
        if emp_record:
            comp = db_manager.get_collection("company_profiles").find_one({"employer_id": emp_record["_id"]})
            profile_data = comp or {}

    resolved_avatar = user.get("avatar_url") or profile_data.get("avatar_url") or profile_data.get("logo_url") or ""
    return jsonify({
        "success": True,
        "user": {
            "id": user["_id"],
            "_id": user["_id"],
            "email": user["email"],
            "role": user_role,
            "status": user.get("status", "active"),
            "avatar_url": resolved_avatar,
            "is_banned": bool(user.get("is_banned", False)),
            "profile": profile_data,
            "employer_id": emp_record["_id"] if emp_record else None,
            "student_id": stu_record["_id"] if stu_record else None
        }
    }), 200

@auth_bp.route("/forgot-password", methods=["POST"])
@auth_bp.route("/send-otp", methods=["POST"])
def send_otp():
    """
    Tạo và gửi mã OTP 6 số ngẫu nhiên có hiệu lực trong đúng 60 giây (FR-SV-01.01).
    Phục vụ cho: Quên mật khẩu, Xác thực 2 bước (2FA), Kích hoạt tài khoản.
    """
    data = request.get_json() or {}
    email = str(data.get("email", "")).strip().lower()
    purpose = str(data.get("purpose", "forgot_password")).strip().lower()
    
    if not validate_email_format(email):
        return jsonify({"success": False, "message": "Email không hợp lệ theo chuẩn RFC 5322."}), 422
        
    users_col = db_manager.get_collection("users")
    user = users_col.find_one({"email": email})
    if not user and purpose == "forgot_password":
        return jsonify({"success": False, "message": "Email này chưa được đăng ký trong hệ thống PARTIME.VN."}), 404

    if purpose == "register" and user:
        return jsonify({"success": False, "message": "Email này đã được sử dụng trong hệ thống PARTIME.VN. Vui lòng đăng nhập hoặc sử dụng email khác."}), 409

    if user and user.get("role") == "admin":
        return jsonify({"success": False, "message": "Tài khoản Quản trị viên hệ thống là cố định và không hỗ trợ khôi phục qua OTP công khai."}), 403
        
    # Tạo mã OTP 6 chữ số ngẫu nhiên
    otp = f"{random.randint(100000, 999999)}"
    # Thời hạn hiệu lực: 60 giây (theo đúng FR-SV-01.01 & FR-SV-01.03)
    expires_in_seconds = 60
    otp_expires_at = time.time() + expires_in_seconds

    # 1. Gửi email thực tế qua Brevo (HTTPS API hoặc SMTP Relay) đến Gmail người dùng
    email_sent = send_otp_email(email, otp, purpose)
    if not email_sent and not db_manager.is_testing:
        return jsonify({
            "success": False,
            "email_sent": False,
            "message": "Không thể gửi email xác thực OTP vào lúc này. Vui lòng kiểm tra cấu hình dịch vụ gửi email (Brevo) hoặc thử lại sau."
        }), 503

    # 2. Lưu vào database
    if user:
        users_col.update_one(
            {"_id": user["_id"]},
            {"$set": {
                "otp_code": otp, 
                "otp_expires_at": otp_expires_at,
                "otp_purpose": purpose
            }}
        )
    else:
        # Lưu vào cache hoặc user tạm nếu đang trong quá trình đăng ký
        db_manager.get_collection("users").update_one(
            {"temp_email": email},
            {"$set": {"otp_code": otp, "otp_expires_at": otp_expires_at}},
            upsert=True
        )

    # 3. Không trả mã OTP trong API response để đảm bảo bảo mật tuyệt đối
    return jsonify({
        "success": True,
        "email_sent": email_sent,
        "message": f"Mã xác thực OTP đã được gửi tới {email}. Vui lòng kiểm tra hộp thư Gmail của bạn.",
        "expires_in": expires_in_seconds,
        "expires_at": otp_expires_at,
        "email": email
    }), 200

@auth_bp.route("/verify-otp", methods=["POST"])
def verify_otp():
    """
    Xác thực mã OTP 6 số với ràng buộc thời gian hiệu lực 60 giây (FR-SV-01.01 & FR-SV-01.03).
    """
    data = request.get_json() or {}
    email = str(data.get("email", "")).strip().lower()
    otp_input = str(data.get("otp", "")).strip()

    if not email or not otp_input:
        return jsonify({"success": False, "message": "Vui lòng cung cấp đầy đủ email và mã OTP."}), 400

    users_col = db_manager.get_collection("users")
    user = users_col.find_one({"email": email}) or users_col.find_one({"temp_email": email})

    if not user:
        return jsonify({"success": False, "message": "Không tìm thấy yêu cầu xác thực cho email này."}), 404

    stored_otp = str(user.get("otp_code", ""))
    expires_at = float(user.get("otp_expires_at", 0))

    # Kiểm tra thời gian hiệu lực 60 giây
    current_time = time.time()
    if current_time > expires_at:
        return jsonify({
            "success": False, 
            "message": "Mã OTP đã hết hiệu lực sau 60 giây. Vui lòng bấm 'Gửi lại mã OTP mới'."
        }), 410

    if stored_otp != otp_input:
        return jsonify({
            "success": False, 
            "message": "Mã OTP không chính xác. Vui lòng kiểm tra lại."
        }), 400

    return jsonify({
        "success": True,
        "message": "Xác thực mã OTP thành công! Hiệu lực trong thời hạn 60 giây được đảm bảo.",
        "email": email,
        "verified": True
    }), 200

@auth_bp.route("/reset-password-otp", methods=["POST"])
def reset_password_otp():
    """
    Đổi mật khẩu mới dựa trên mã OTP hợp lệ trong 60 giây.
    """
    data = request.get_json() or {}
    email = str(data.get("email", "")).strip().lower()
    otp_input = str(data.get("otp", "")).strip()
    new_password = str(data.get("new_password", "")).strip()

    is_valid_pw, pw_err = validate_password_complexity(new_password)
    if not is_valid_pw:
        return jsonify({"success": False, "message": pw_err}), 400

    users_col = db_manager.get_collection("users")
    user = users_col.find_one({"email": email})
    if not user:
        return jsonify({"success": False, "message": "Không tìm thấy người dùng."}), 404

    stored_otp = str(user.get("otp_code", ""))
    expires_at = float(user.get("otp_expires_at", 0))

    if time.time() > expires_at:
        return jsonify({"success": False, "message": "Mã OTP đã hết hạn sau 60 giây."}), 410

    if stored_otp != otp_input:
        return jsonify({"success": False, "message": "Mã OTP không hợp lệ."}), 400

    # Cập nhật mật khẩu mới và xóa OTP đã dùng
    users_col.update_one(
        {"_id": user["_id"]},
        {"$set": {
            "password_hash": hash_password(new_password),
            "otp_code": "",
            "otp_expires_at": 0
        }}
    )

    return jsonify({
        "success": True,
        "message": "Khôi phục và đặt lại mật khẩu mới thành công! Bạn có thể đăng nhập ngay."
    }), 200

@auth_bp.route("/change-password", methods=["PUT"])
@token_required
def change_password():
    """
    Đổi mật khẩu người dùng đang đăng nhập (FR 1.2.2, FR 2.2.2, FR 3.2.2)
    """
    user = request.current_user
    data = request.get_json() or {}
    old_password = str(data.get("old_password", "")).strip()
    new_password = str(data.get("new_password", "")).strip()

    if not old_password or not new_password:
        return jsonify({"success": False, "message": "Vui lòng nhập mật khẩu cũ và mật khẩu mới."}), 400

    is_valid_pw, pw_err = validate_password_complexity(new_password)
    if not is_valid_pw:
        return jsonify({"success": False, "message": pw_err}), 400

    users_col = db_manager.get_collection("users")
    user_record = users_col.find_one({"_id": user["_id"]})
    if not user_record or not verify_password(old_password, user_record.get("password_hash", "")):
        return jsonify({"success": False, "message": "Mật khẩu hiện tại không chính xác."}), 400

    users_col.update_one(
        {"_id": user["_id"]},
        {"$set": {"password_hash": hash_password(new_password)}}
    )
    return jsonify({"success": True, "message": "Đổi mật khẩu thành công!"})

@auth_bp.route("/delete-account", methods=["DELETE"])
@token_required
def delete_account():
    """
    Hủy và vô hiệu hóa tài khoản với chuỗi chuyển đổi liên kết (FR 1.2.3, FR 2.2.3)
    """
    user = request.current_user
    users_col = db_manager.get_collection("users")
    jobs_col = db_manager.get_collection("jobs")
    app_col = db_manager.get_collection("applications")

    users_col.update_one(
        {"_id": user["_id"]},
        {"$set": {"status": "deactivated", "is_banned": True, "ban_reason": "Người dùng yêu cầu hủy tài khoản"}}
    )

    if user.get("role") == "student":
        # FR 1.2.3: Chuyển toàn bộ đơn đang Chờ duyệt sang Đã hủy
        # Đơn đã duyệt hiển thị tên "Người dùng đã xóa"
        stu_col = db_manager.get_collection("student_profiles")
        stu = stu_col.find_one({"user_id": user["_id"]})
        if stu:
            stu_id = stu["_id"]
            app_col.update_many(
                {"student_id": stu_id, "application_status": {"$in": ["pending", "Chờ duyệt"]}},
                {"$set": {"application_status": "cancelled", "cancel_reason": "Sinh viên đã hủy tài khoản"}}
            )
            app_col.update_many(
                {"student_id": stu_id, "application_status": {"$in": ["accepted", "Đã duyệt"]}},
                {"$set": {"student_name": "Người dùng đã xóa"}}
            )

    elif user.get("role") == "employer":
        # FR 2.2.3: Chuỗi chuyển đổi hàng loạt khi Nhà tuyển dụng hủy tài khoản
        emp_col = db_manager.get_collection("employers")
        emp = emp_col.find_one({"user_id": user["_id"]})
        if emp:
            emp_id = emp["_id"]
            emp_jobs = list(jobs_col.find({"employer_id": emp_id}))
            for j in emp_jobs:
                j_id = j["_id"]
                # Kiểm tra xem có >= 1 đơn Đã duyệt không
                accepted_count = app_col.count_documents({
                    "job_id": j_id,
                    "application_status": {"$in": ["accepted", "Đã duyệt"]}
                })
                if accepted_count >= 1:
                    jobs_col.update_one({"_id": j_id}, {"$set": {"status": "completed", "job_status": "completed", "is_open": False}})
                else:
                    jobs_col.update_one({"_id": j_id}, {"$set": {"status": "closed", "job_status": "closed", "is_open": False}})

                # Toàn bộ đơn đang Chờ duyệt chuyển sang Từ chối kèm lý do
                app_col.update_many(
                    {"job_id": j_id, "application_status": {"$in": ["pending", "Chờ duyệt"]}},
                    {
                        "$set": {
                            "application_status": "rejected",
                            "reject_reason": "Nhà tuyển dụng ngừng hoạt động"
                        }
                    }
                )

    notify_admins(
        title="Người dùng hủy tài khoản",
        message=f"Tài khoản {user.get('email')} ({user.get('role')}) vừa yêu cầu hủy và vô hiệu hóa tài khoản.",
        notif_type="user_status",
        related_id=user["_id"],
    )
    emit_socket_event("user-status-updated", {"user_id": user["_id"], "status": "deactivated"})
    emit_socket_event("job-updated", {"employer_user_id": user["_id"]})
    emit_socket_event("application-status-updated", {"user_id": user["_id"]})

    return jsonify({"success": True, "message": "Tài khoản của bạn đã được hủy và vô hiệu hóa thành công."})


