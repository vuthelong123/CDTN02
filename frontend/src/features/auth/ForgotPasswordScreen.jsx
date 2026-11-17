import React, { useState, useEffect, useRef } from 'react';
import BrandLogo from '../../shared/BrandLogo';
import { 
  Key, KeyRound, ShieldCheck, Mail, ArrowRight, ArrowLeft, 
  Clock, AlertCircle, CheckCircle2, RefreshCw, Lock,
  ChevronRight, Eye, EyeOff, Check, ChevronLeft
} from 'lucide-react';

export default function ForgotPasswordScreen({ onNavigate, initialRole = 'student', lockRole = false }) {
  const [role, setRole] = useState(initialRole || 'student');
  const [email, setEmail] = useState('');
  const [step, setStep] = useState(1); // 1: Send OTP | 2: Verify OTP | 3: Reset Password
  
  // OTP state (Người dùng tự nhập tay)
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [receivedOtp, setReceivedOtp] = useState('');
  const [otpTimer, setOtpTimer] = useState(60);
  const [isTimerActive, setIsTimerActive] = useState(false);

  // New password state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const digitRefs = useRef([]);

  useEffect(() => {
    if (initialRole) {
      setRole(initialRole);
    }
  }, [initialRole]);

  // Password complexity check
  const pwChecks = {
    length: newPassword.length >= 8,
    hasUpper: /[A-Z]/.test(newPassword),
    hasLower: /[a-z]/.test(newPassword),
    hasNumber: /[0-9]/.test(newPassword),
    hasSpecial: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(newPassword)
  };
  const isPasswordValid = Object.values(pwChecks).every(Boolean);

  // Countdown
  useEffect(() => {
    let timer = null;
    if (isTimerActive && otpTimer > 0) {
      timer = setInterval(() => {
        setOtpTimer((prev) => prev - 1);
      }, 1000);
    } else if (otpTimer === 0 && isTimerActive) {
      setIsTimerActive(false);
      setErrorMsg('Mã OTP đã hết hiệu lực sau 60 giây. Vui lòng bấm "Gửi lại mã ngay".');
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isTimerActive, otpTimer]);

  const formatTimer = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Step 1: Request OTP
  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    if (!email || !email.includes('@')) {
      setErrorMsg('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }

    if (email.trim().toLowerCase() === 'lethithuyngan985@gmail.com') {
      setErrorMsg('Tài khoản Quản trị viên hệ thống là cố định và không hỗ trợ khôi phục qua OTP công khai.');
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), purpose: 'forgot_password' })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Không thể gửi mã OTP. Vui lòng kiểm tra lại email.');
      } else {
        setReceivedOtp('');
        setOtpTimer(data.expires_in || 60);
        setIsTimerActive(true);
        setStep(2);
        setOtpDigits(['', '', '', '', '', '']);
        setSuccessMsg(`Mã xác thực OTP đã được gửi tới ${email.trim()}. Vui lòng kiểm tra hộp thư Gmail.`);
      }
    } catch (err) {
      setErrorMsg('Không thể kết nối máy chủ để gửi mã OTP. Vui lòng kiểm tra kết nối mạng và thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const handleDigitChange = (index, value) => {
    if (value.length > 1) {
      value = value.slice(-1);
    }
    const newDigits = [...otpDigits];
    newDigits[index] = value;
    setOtpDigits(newDigits);

    if (value && index < 5) {
      digitRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      digitRefs.current[index - 1]?.focus();
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const enteredOtp = otpDigits.join('');
    if (enteredOtp.length !== 6) {
      setErrorMsg('Vui lòng nhập đủ 6 chữ số mã OTP.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), otp: enteredOtp })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStep(3);
      } else {
        setErrorMsg(data.message || 'Mã OTP không chính xác hoặc đã hết hạn.');
      }
    } catch (err) {
      setErrorMsg('Không thể kết nối máy chủ để xác thực OTP. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Reset Password
  const handleResetPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!isPasswordValid) {
      setErrorMsg('Mật khẩu mới phải tối thiểu 8 ký tự gồm chữ hoa, chữ thường, số và ký tự đặc biệt.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Xác nhận mật khẩu mới không khớp.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/reset-password-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          otp: otpDigits.join(''),
          new_password: newPassword
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg('Đổi mật khẩu thành công! Đang chuyển về màn hình đăng nhập...');
        setTimeout(() => {
          const loginPath = role === 'employer' ? '/employer/login' : '/student/login';
          if (window.history && window.history.pushState) window.history.pushState({}, '', loginPath);
          onNavigate('login', role);
        }, 1500);
      } else {
        setErrorMsg(data.message || 'Không thể đổi mật khẩu. Vui lòng kiểm tra mã OTP hoặc thử lại.');
      }
    } catch (err) {
      setErrorMsg('Lỗi kết nối máy chủ. Không thể đặt lại mật khẩu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas-dimension text-slate-900 font-sans selection:bg-blue-600 selection:text-white flex flex-col justify-center items-center p-4 relative">

      <div className="w-full max-w-md">
        
        {/* Brand Header - Bấm vào logo để quay lại trang xem chế độ khách */}
        <div className="flex flex-col items-center mb-6">
          <button
            type="button"
            onClick={() => {
              const landingPath = role === 'employer' ? '/employer' : '/student';
              if (window.history && window.history.pushState) window.history.pushState({}, '', landingPath);
              onNavigate('landing', role);
            }}
            className="cursor-pointer hover:opacity-90 transition-opacity focus:outline-none"
            title="Nhấn vào logo để quay lại trang xem chế độ khách"
          >
            <BrandLogo size="lg" />
          </button>
        </div>

        {/* Card */}
        <div className="glass-card-dimension p-7 sm:p-8 rounded-3xl shadow-2xl border border-slate-200/90 space-y-5 bg-white/95">
          
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Khôi Phục Mật Khẩu
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {step === 1 && 'Nhập email tài khoản để nhận mã OTP xác thực có hiệu lực trong 60 giây.'}
              {step === 2 && `Nhập mã 6 chữ số đã gửi về ${email}.`}
              {step === 3 && 'Thiết lập mật khẩu mới đạt chuẩn bảo mật 8 ký tự.'}
            </p>
          </div>

          {/* Stepper Dots */}
          <div className="flex items-center justify-between px-4 py-2 bg-slate-50 rounded-xl border border-slate-100 text-xs font-bold text-slate-500">
            <span className={step >= 1 ? 'text-blue-600' : ''}>1. Nhập Email</span>
            <span>→</span>
            <span className={step >= 2 ? 'text-blue-600' : ''}>2. Nhập OTP</span>
            <span>→</span>
            <span className={step >= 3 ? 'text-blue-600' : ''}>3. Mật Khẩu Mới</span>
          </div>

          {/* Alerts */}
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* STEP 1: EMAIL */}
          {step === 1 && (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Email đã đăng ký
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={role === 'employer' ? 'Nhatuyendung@gmail.com' : 'Sinhvien@gmail.com'}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl btn-primary-dimension text-xs sm:text-sm font-semibold shadow-md flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                {loading ? 'Đang gửi mã...' : 'Nhận mã OTP (60 giây)'}
              </button>
            </form>
          )}

          {/* STEP 2: VERIFY OTP */}
          {step === 2 && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Thời hạn hiệu lực mã OTP:</span>
                <span className="font-mono font-bold text-blue-600 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {formatTimer(otpTimer)}
                </span>
              </div>

              {/* 6 Digit Inputs */}
              <div className="flex items-center justify-between gap-2">
                {otpDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => (digitRefs.current[index] = el)}
                    type="text"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(index, e)}
                    className="w-11 h-12 text-center text-lg font-black font-mono bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-600 focus:bg-white shadow-inner"
                  />
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Đổi email khác
                </button>
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  disabled={otpTimer > 0}
                  className="text-xs font-semibold text-blue-600 hover:underline disabled:opacity-40"
                >
                  {otpTimer > 0 ? `Gửi lại sau (${otpTimer}s)` : 'Gửi lại mã OTP'}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl btn-primary-dimension text-xs sm:text-sm font-semibold shadow-md flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                {loading ? 'Đang xác thực...' : 'Xác nhận mã OTP'}
              </button>
            </form>
          )}

          {/* STEP 3: NEW PASSWORD */}
          {step === 3 && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Mật khẩu mới (Tối thiểu 8 ký tự)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Xác nhận mật khẩu mới
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl btn-primary-dimension text-xs sm:text-sm font-bold shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? 'Đang lưu...' : 'Lưu Mật Khẩu Mới'}
              </button>
            </form>
          )}

        </div>

      </div>
    </div>
  );
}
