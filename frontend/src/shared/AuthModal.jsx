import React, { useState, useEffect, useRef } from 'react';
import { 
  X, Lock, Mail, User, Phone, Building, GraduationCap, AlertCircle, 
  CheckCircle2, Clock, KeyRound, ArrowRight, RefreshCw,
  Smartphone, Laptop, Tablet, Monitor, Briefcase, ShieldCheck, Check
} from 'lucide-react';

export default function AuthModal({ isOpen, onClose, onAuthSuccess }) {
  if (!isOpen) return null;

  // Tabs & Modes: 'login' | 'register' | 'otp'
  const [activeTab, setActiveTab] = useState('student'); // 'student' | 'employer' | 'admin'
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register' | 'otp'
  
  // Form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [extraField, setExtraField] = useState('');
  const [address, setAddress] = useState('');
  
  // OTP States (Người dùng tự nhập tay)
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [receivedOtp, setReceivedOtp] = useState('');
  const [otpTimer, setOtpTimer] = useState(60); // 60 seconds (FR-SV-01.01)
  const [isOtpTimerActive, setIsOtpTimerActive] = useState(false);
  const otpInputRefs = useRef([]);

  // Status & Feedback
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [otpNotification, setOtpNotification] = useState(null);

  // 1. Countdown Timer for OTP (60 seconds, FR-SV-01.01)
  useEffect(() => {
    let interval = null;
    if (isOtpTimerActive && otpTimer > 0) {
      interval = setInterval(() => {
        setOtpTimer((prev) => prev - 1);
      }, 1000);
    } else if (otpTimer === 0 && isOtpTimerActive) {
      setIsOtpTimerActive(false);
      setErrorMsg('Mã OTP đã hết hiệu lực sau 60 giây. Vui lòng bấm "Gửi lại mã mới".');
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isOtpTimerActive, otpTimer]);

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // 2. Request OTP (60 Seconds Expiry)
  const handleRequestOtp = async (purpose = 'forgot_password') => {
    if (!email || !email.includes('@')) {
      setErrorMsg('Vui lòng nhập địa chỉ Email thật trước khi nhận mã OTP.');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purpose })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Không thể tạo mã OTP.');
      } else {
        setReceivedOtp('');
        setOtpTimer(data.expires_in || 60); // 60 seconds (FR-SV-01.01)
        setIsOtpTimerActive(true);
        setAuthMode('otp');
        setOtpDigits(['', '', '', '', '', '']);
        setOtpNotification(null);
        setSuccessMsg('Mã OTP gồm 6 chữ số đã được gửi đến Gmail! Vui lòng mở hộp thư và nhập tay vào các ô bên dưới (Hiệu lực 60 giây).');
      }
    } catch (err) {
      setErrorMsg('Không thể kết nối máy chủ để gửi mã OTP. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  // Manual Digit Input
  const handleOtpDigitChange = (index, value) => {
    const cleanVal = value.replace(/\D/g, '').slice(-1);
    const updated = [...otpDigits];
    updated[index] = cleanVal;
    setOtpDigits(updated);

    // Auto-focus next input
    if (cleanVal && index < 5 && otpInputRefs.current[index + 1]) {
      otpInputRefs.current[index + 1].focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted) {
      const updated = [...otpDigits];
      pasted.split('').forEach((d, i) => {
        if (i < 6) updated[i] = d;
      });
      setOtpDigits(updated);
    }
  };

  // 7. Verify OTP & Submit
  const handleVerifyOtpSubmit = async (e) => {
    e.preventDefault();
    const enteredOtp = otpDigits.join('');
    if (enteredOtp.length < 6) {
      setErrorMsg('Vui lòng nhập hoặc tự động điền đủ 6 chữ số mã OTP.');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      if (newPassword) {
        // Reset password flow
        const res = await fetch('/api/auth/reset-password-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, otp: enteredOtp, new_password: newPassword })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setErrorMsg(data.message || 'Mã OTP không đúng hoặc đã hết hạn.');
        } else {
          setSuccessMsg('Đổi mật khẩu thành công! Đang chuyển về đăng nhập...');
          setTimeout(() => {
            setAuthMode('login');
            setPassword(newPassword);
            setNewPassword('');
            setOtpNotification(null);
          }, 1200);
        }
      } else {
        // Quick verification flow
        const res = await fetch('/api/auth/verify-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, otp: enteredOtp })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setErrorMsg(data.message || 'Mã OTP không hợp lệ hoặc đã quá 60 giây.');
        } else {
          setSuccessMsg('Xác thực OTP thành công! Hiệu lực 60 giây hoàn tất.');
          setTimeout(() => {
            setAuthMode('login');
            setOtpNotification(null);
          }, 1000);
        }
      }
    } catch (err) {
      setErrorMsg('Không thể kết nối máy chủ xác thực.');
    } finally {
      setLoading(false);
    }
  };

  // 8. Standard Login / Register Submit
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    const isReg = authMode === 'register';
    const endpoint = isReg ? '/api/auth/register' : '/api/auth/login';
    const payload = isReg ? {
      email,
      password,
      role: activeTab,
      full_name: fullName,
      phone,
      extra_field: extraField,
      address: activeTab === 'student' ? address.trim() : extraField.trim()
    } : {
      email,
      password,
      role: activeTab
    };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Thao tác không thành công.');
      } else {
        setSuccessMsg(data.message || 'Thành công!');
        const uRole = data.user?.role || activeTab || 'student';
        localStorage.setItem(`partime_${uRole}_token`, data.token);
        localStorage.setItem(`partime_${uRole}_user`, JSON.stringify(data.user));
        localStorage.setItem('partime_token', data.token);
        localStorage.setItem('partime_user', JSON.stringify(data.user));
        setTimeout(() => {
          onAuthSuccess(data.user);
          onClose();
        }, 700);
      }
    } catch (err) {
      setErrorMsg('Lỗi kết nối máy chủ API backend.');
    } finally {
      setLoading(false);
    }
  };

  // Demo account helper
  const handleQuickDemoLogin = (demoRole) => {
    const credentials = {
      student: { email: 'vuthelong1009@gmail.com', pass: 'Long123!' },
      employer: { email: 'huynhnguyenbaongoc2k5@gmail.com', pass: 'Huynh120905!' },
      admin: { email: 'lethithuyngan985@gmail.com', pass: 'Le090805!' }
    };
    const c = credentials[demoRole];
    setActiveTab(demoRole);
    setAuthMode('login');
    setEmail(c.email);
    setPassword(c.pass);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-sm animate-in fade-in duration-200">
      
      {/* Main Modal Card (Laptop, PC, iPad, Mobile Responsive) */}
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-100 p-5 sm:p-7 max-h-[92vh] overflow-y-auto">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          title="Đóng modal"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Top Header */}
        <div className="text-center mb-5">
          <div className="w-12 h-12 mx-auto mb-2 rounded-2xl bg-brand-500/10 text-brand-600 flex items-center justify-center shadow-inner">
            {activeTab === 'student' && <GraduationCap className="w-6 h-6" />}
            {activeTab === 'employer' && <Building className="w-6 h-6" />}
            {activeTab === 'admin' && <Lock className="w-6 h-6" />}
          </div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            {authMode === 'login' && 'Đăng nhập hệ thống'}
            {authMode === 'register' && 'Tạo tài khoản mới'}
            {authMode === 'otp' && 'Xác thực OTP 60 giây'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            PARTIME.VN • Đồng bộ hoàn hảo PC, Laptop, iPad & Mobile
          </p>
        </div>

        {/* Role Segment Tabs (Sinh viên, Nhà tuyển dụng, Quản trị viên) */}
        <div className="flex bg-slate-100 p-1.5 rounded-2xl mb-4 text-xs font-semibold">
          <button
            type="button"
            onClick={() => { setActiveTab('student'); setErrorMsg(''); }}
            className={`flex-1 py-2 rounded-xl transition-all whitespace-nowrap ${
              activeTab === 'student' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sinh viên
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('employer'); setErrorMsg(''); }}
            className={`flex-1 py-2 rounded-xl transition-all whitespace-nowrap ${
              activeTab === 'employer' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Nhà tuyển dụng
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('admin'); setAuthMode('login'); setErrorMsg(''); }}
            className={`flex-1 py-2 rounded-xl transition-all ${
              activeTab === 'admin' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Quản Trị Viên
          </button>
        </div>

        {/* Strict Constraint Alert Banner (BR-AUTH-01) */}
        <div className="bg-emerald-50/80 border border-emerald-200/70 rounded-2xl p-3 mb-4 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-xs text-emerald-950 font-medium leading-relaxed">
            <span className="font-bold">Ràng buộc định danh:</span> 1 Email thực chỉ được dùng cho đúng 1 Role. Mã xác thực OTP có hiệu lực tối đa 60 giây.
          </p>
        </div>

        {/* Real-time Incoming Simulated Email Notification (Toast on Top) */}
        {otpNotification && (
          <div className="mb-4 p-3 bg-gradient-to-r from-emerald-600 to-brand-600 text-white rounded-2xl shadow-lg shadow-emerald-500/20 animate-in slide-in-from-top-3 duration-300">
            <div className="flex items-center justify-between text-xs opacity-90 mb-1 border-b border-white/20 pb-1">
              <span className="flex items-center gap-1.5 font-semibold">
                <Mail className="w-3.5 h-3.5" /> Hộp thư đến: {otpNotification.email}
              </span>
              <span>{otpNotification.time}</span>
            </div>
            <div className="flex items-center justify-between mt-1">
              <span className="text-xs font-medium">Mã OTP: <strong className="text-sm font-mono tracking-widest bg-white/20 px-2 py-0.5 rounded-lg">{otpNotification.code}</strong></span>
              <span className="text-xs bg-emerald-700/80 px-2 py-0.5 rounded-full font-bold">60 giây</span>
            </div>
          </div>
        )}

        {/* Error / Success Toast Messages */}
        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl p-3 mb-3 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="bg-green-50 border border-green-200 text-green-700 text-xs font-semibold rounded-xl p-3 mb-3 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* ======================= VIEW 1: OTP RECOVERY / VERIFICATION ======================= */}
        {authMode === 'otp' ? (
          <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
            
            {/* Countdown Timer Header */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 text-center">
              <div className="flex items-center justify-center gap-2 mb-1.5 text-xs font-bold text-slate-700">
                <Clock className="w-4 h-4 text-brand-600 animate-pulse" />
                <span>Thời gian hiệu lực mã OTP (60 giây):</span>
              </div>
              
              {/* Dynamic Countdown Display */}
              <div className="text-3xl font-black font-mono tracking-wider text-brand-600">
                {formatTimer(otpTimer)}
              </div>

              {/* Progress Bar of 60s */}
              <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
                <div 
                  className={`h-full transition-all duration-1000 ${
                    otpTimer < 15 ? 'bg-red-500' : (otpTimer < 30 ? 'bg-amber-500' : 'bg-brand-500')
                  }`}
                  style={{ width: `${(otpTimer / 60) * 100}%` }}
                />
              </div>

              <div className="flex items-center justify-between mt-2 text-xs text-slate-500">
                <span>Email: <strong className="text-slate-800">{email}</strong></span>
                <span className="font-semibold text-emerald-700">Hiệu lực 60 giây</span>
              </div>
            </div>

            {/* 6-Digit OTP Boxes (Người dùng tự nhập tay) */}
            <div>
              <div className="mb-2">
                <label className="text-xs font-bold text-slate-800">
                  Nhập mã 6 chữ số:
                </label>
              </div>

              <div className="flex justify-between gap-1.5 sm:gap-2" onPaste={handleOtpPaste}>
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => (otpInputRefs.current[idx] = el)}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    className={`w-11 h-13 sm:w-12 sm:h-14 text-center text-xl font-bold font-mono rounded-2xl border-2 transition-all focus:outline-none ${
                      digit 
                        ? 'border-brand-500 bg-brand-50/40 text-brand-900 shadow-sm' 
                        : 'border-slate-200 bg-slate-50 text-slate-900 focus:border-brand-500 focus:bg-white'
                    }`}
                  />
                ))}
              </div>

              {receivedOtp && (
                <span className="text-emerald-700 font-medium flex items-center gap-1">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>Đã nhận mã từ hệ thống</span>
                </span>
              )}
            </div>

            {/* Optional New Password Input (If recovering password) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mật khẩu mới (áp dụng khi khôi phục tài khoản)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)"
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={loading || otpTimer === 0}
                className="w-full py-3 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-lg shadow-brand-500/25 transition-all flex items-center justify-center gap-2"
              >
                {loading ? 'Đang xác thực...' : 'Xác Nhận Mã OTP & Tiếp Tục'}
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => handleRequestOtp('resend')}
                  disabled={otpTimer > 0} // Allow resend when 60s countdown expires
                  className="text-xs font-bold text-slate-600 hover:text-brand-600 flex items-center gap-1 disabled:opacity-40"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Gửi lại mã OTP</span>
                </button>

                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setErrorMsg(''); }}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Quay lại đăng nhập
                </button>
              </div>
            </div>
          </form>
        ) : (

        /* ======================= VIEW 2: LOGIN / REGISTER ======================= */
          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            
            {/* Register Specific Fields */}
            {authMode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {activeTab === 'student' ? 'Họ và tên sinh viên' : 'Tên doanh nghiệp / Người đại diện'}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={activeTab === 'student' ? 'Nguyễn Văn A' : 'Tên doanh nghiệp / Công ty'}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-brand-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số điện thoại liên hệ
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0912345678"
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-brand-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {activeTab === 'student' ? 'Trường Đại học *' : 'Địa chỉ trụ sở *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={extraField}
                    onChange={(e) => setExtraField(e.target.value)}
                    placeholder={activeTab === 'student' ? 'Đại học Văn Lang' : 'Quận 1, TP. Hồ Chí Minh'}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-brand-500"
                  />
                </div>

                {activeTab === 'student' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Địa chỉ cư trú (Quận/Huyện, Tỉnh/Thành) *
                    </label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Ví dụ: Quận 1, TP. Hồ Chí Minh"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-brand-500"
                    />
                  </div>
                )}
              </>
            )}

            {/* Email Field */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Địa chỉ Email thực
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Nhập địa chỉ Gmail..."
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Mật khẩu {authMode === 'register' && '(tối thiểu 8 ký tự, gồm hoa, thường, số, ký tự đặc biệt)'}
                </label>
                {authMode === 'login' && (
                  <button
                    type="button"
                    onClick={() => handleRequestOtp('forgot_password')}
                    className="text-xs font-bold text-brand-600 hover:text-brand-700 hover:underline flex items-center gap-1"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Quên mật khẩu? (Nhận OTP 60s)</span>
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu..."
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 mt-2 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-lg shadow-brand-500/25 transition-all flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {loading ? 'Đang xử lý...' : authMode === 'register' ? 'Xác nhận đăng ký' : 'Đăng nhập ngay'}
              <ArrowRight className="w-4 h-4" />
            </button>

            {/* Switch Mode between Login & Register */}
            {activeTab !== 'admin' && (
              <div className="text-center pt-2 text-xs text-slate-600">
                {authMode === 'login' ? (
                  <span>
                    Chưa có tài khoản?{' '}
                    <button
                      type="button"
                      onClick={() => { setAuthMode('register'); setErrorMsg(''); }}
                      className="font-bold text-brand-600 hover:text-brand-700 hover:underline"
                    >
                      Đăng ký vai trò {activeTab === 'student' ? 'Sinh viên' : 'Nhà tuyển dụng'}
                    </button>
                  </span>
                ) : (
                  <span>
                    Đã có tài khoản?{' '}
                    <button
                      type="button"
                      onClick={() => { setAuthMode('login'); setErrorMsg(''); }}
                      className="font-bold text-brand-600 hover:text-brand-700 hover:underline"
                    >
                      Đăng nhập ngay
                    </button>
                  </span>
                )}
              </div>
            )}
          </form>
        )}

        {/* Demo Fast Login Shortcuts (Footer of Modal) */}
        <div className="mt-5 pt-4 border-t border-slate-100">
          <p className="text-xs font-semibold text-slate-600 mb-2 text-center">
            Tài khoản mẫu trải nghiệm nhanh
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleQuickDemoLogin('student')}
              className="p-2 bg-emerald-50 hover:bg-emerald-100 text-slate-900 rounded-xl text-xs font-semibold border border-emerald-200 transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <GraduationCap className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>Sinh viên</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickDemoLogin('employer')}
              className="p-2 bg-blue-50 hover:bg-blue-100 text-slate-900 rounded-xl text-xs font-semibold border border-blue-200 transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Briefcase className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              <span>Tuyển dụng</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickDemoLogin('admin')}
              className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-xl text-xs font-semibold border border-slate-200 transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-slate-700 shrink-0" />
              <span>Quản trị</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
