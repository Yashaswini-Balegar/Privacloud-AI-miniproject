import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  Shield,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  CheckCircle2,
  KeyRound,
  AlertTriangle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { supabase, isSupabaseConfigured } from '../services/supabaseClient';

export default function Login() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [isSignup, setIsSignup] = useState(location.pathname === '/signup');
  const [isForgotMode, setIsForgotMode] = useState(searchParams.get('mode') === 'recovery');
  const [forgotStep, setForgotStep] = useState('request'); // 'request' | 'verify_otp' | 'reset_password'

  // Sign In / Sign Up state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot Password state
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpRemainingSeconds, setOtpRemainingSeconds] = useState(0);
  const [devOtp, setDevOtp] = useState(null);
  const [resetToken, setResetToken] = useState(null);
  const [supabaseAccessToken, setSupabaseAccessToken] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [loading, setLoading] = useState(false);

  const digitInputRefs = useRef([]);
  const { user, loginWithPassword, loginWithDemo, signupWithPassword } = useAuth();

  useEffect(() => {
    if (user && !isForgotMode) {
      navigate('/', { replace: true });
    }
  }, [user, isForgotMode, navigate]);

  useEffect(() => {
    if (location.pathname === '/signup' && !isForgotMode) {
      setIsSignup(true);
    } else if (location.pathname === '/login' && searchParams.get('mode') !== 'recovery') {
      setIsSignup(false);
    }
  }, [location.pathname]);

  // Handle Supabase password recovery redirect callback when Supabase is configured
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    const checkRecoveryHash = async () => {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const hashType = hashParams.get('type');
      const accessToken = hashParams.get('access_token');
      if (hashType === 'recovery' && accessToken) {
        setSupabaseAccessToken(accessToken);
        setIsForgotMode(true);
        setForgotStep('reset_password');
      }
    };
    checkRecoveryHash();

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsForgotMode(true);
        setForgotStep('reset_password');
        if (session?.access_token) {
          setSupabaseAccessToken(session.access_token);
        }
      }
    });

    return () => {
      subscription?.subscription?.unsubscribe();
    };
  }, []);

  // Recovery OTP countdown timer
  useEffect(() => {
    if (!isForgotMode || forgotStep !== 'verify_otp' || otpRemainingSeconds <= 0) return;
    const timer = setInterval(() => {
      setOtpRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isForgotMode, forgotStep, otpRemainingSeconds]);

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const openForgotPassword = () => {
    setIsForgotMode(true);
    setForgotStep('request');
    setRecoveryEmail(email || '');
    setOtpDigits(['', '', '', '', '', '']);
    setDevOtp(null);
    setResetToken(null);
    setNewPassword('');
    setConfirmNewPassword('');
    setError(null);
    setSuccessMessage(null);
  };

  const exitForgotPassword = () => {
    setIsForgotMode(false);
    setForgotStep('request');
    setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (isSignup && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      setLoading(true);
      if (isSignup) {
        await signupWithPassword(email, password);
      } else {
        await loginWithPassword(email, password);
      }
      navigate('/');
    } catch (err) {
      setError(err.message || 'Authentication failed. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    try {
      setLoading(true);
      setError(null);
      setSuccessMessage(null);
      await loginWithDemo();
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestResetOtp = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const cleanEmail = recoveryEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    try {
      setLoading(true);
      const res = await api.forgotPassword(cleanEmail);

      if (res.mode === 'supabase_link') {
        setSuccessMessage(res.message || 'Recovery link sent! Please check your email inbox.');
        return;
      }

      setOtpDigits(['', '', '', '', '', '']);
      setDevOtp(res.dev_otp || null);
      if (res.otp_expires_at) {
        const secs = Math.max(60, Math.floor((new Date(res.otp_expires_at).getTime() - Date.now()) / 1000));
        setOtpRemainingSeconds(secs);
      } else {
        setOtpRemainingSeconds(600);
      }
      setForgotStep('verify_otp');
      setSuccessMessage(res.message || `A 6-digit recovery code has been sent to ${cleanEmail}.`);
      setTimeout(() => {
        digitInputRefs.current[0]?.focus();
      }, 100);
    } catch (err) {
      setError(err.message || 'Unable to send password recovery code.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;
    const nextDigits = [...otpDigits];
    nextDigits[index] = value.slice(-1);
    setOtpDigits(nextDigits);
    if (value && index < 5) {
      digitInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      digitInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const paste = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!paste) return;
    const nextDigits = [...otpDigits];
    for (let i = 0; i < paste.length; i++) {
      nextDigits[i] = paste[i];
    }
    setOtpDigits(nextDigits);
    digitInputRefs.current[Math.min(paste.length, 5)]?.focus();
  };

  const handleVerifyResetOtp = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const code = otpDigits.join('');
    if (code.length !== 6) {
      setError('Please enter all 6 digits of your recovery code.');
      return;
    }

    try {
      setLoading(true);
      const res = await api.verifyResetOtp(recoveryEmail.trim(), code);
      setResetToken(res.reset_token);
      setForgotStep('reset_password');
      setSuccessMessage(res.message || 'Recovery code verified. Please choose a new password.');
    } catch (err) {
      setError(err.message || 'Invalid or expired recovery code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    try {
      setLoading(true);

      if (isSupabaseConfigured && supabase && supabaseAccessToken && !resetToken) {
        const { error: supaErr } = await supabase.auth.updateUser({ password: newPassword });
        if (supaErr) {
          throw new Error(supaErr.message || 'Failed to update password.');
        }
        await supabase.auth.signOut().catch(() => {});
      } else {
        await api.resetPassword({
          email: recoveryEmail.trim(),
          reset_token: resetToken,
          access_token: supabaseAccessToken,
          new_password: newPassword,
          confirm_password: confirmNewPassword
        });
      }

      setIsForgotMode(false);
      setIsSignup(false);
      setForgotStep('request');
      if (recoveryEmail.trim()) {
        setEmail(recoveryEmail.trim());
      }
      setPassword('');
      setConfirmPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setResetToken(null);
      setDevOtp(null);
      setSuccessMessage('Password reset successfully. You can now sign in with your new password.');
    } catch (err) {
      setError(err.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 bg-[#F8FAFC] text-[#0F172A]">

      {/* Main Authentication Card */}
      <div className="relative z-10 max-w-md w-full bg-white rounded-2xl p-8 shadow-sm border border-[#E2E8F0]">

        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#0F766E] text-white mb-3">
            <Shield className="w-7 h-7 text-white" />
          </div>
          <div className="flex items-center justify-center space-x-1.5">
            <h1 className="text-2xl font-semibold text-[#0F766E] tracking-tight">Privacloud AI</h1>
          </div>
          <p className="text-xs text-[#475569] mt-1">Secure File Vault</p>
        </div>

        {!isForgotMode ? (
          <>
            {/* Tab Switcher */}
            <div className="flex bg-[#F1F5F9] p-1 rounded-xl border border-[#E2E8F0] mb-6 text-xs">
              <button
                type="button"
                onClick={() => { setIsSignup(false); setError(null); setSuccessMessage(null); }}
                className={`flex-1 py-2 rounded-lg font-medium transition-colors ${
                  !isSignup ? 'bg-[#0F766E] text-white shadow-sm' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setIsSignup(true); setError(null); setSuccessMessage(null); }}
                className={`flex-1 py-2 rounded-lg font-medium transition-colors ${
                  isSignup ? 'bg-[#0F766E] text-white shadow-sm' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Create Account
              </button>
            </div>

            {successMessage && (
              <div className="p-3 bg-[#DCFCE7] border border-[#BBF7D0] text-[#166534] text-xs rounded-xl mb-4 font-medium flex items-start space-x-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
            )}

            {error && (
              <div className="p-3 bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] text-xs rounded-xl mb-4 font-medium flex items-center justify-between">
                <span>{error}</span>
                {error.includes('already exists') && isSignup && (
                  <button
                    type="button"
                    onClick={() => { setIsSignup(false); setError(null); }}
                    className="ml-2 text-[#0369A1] underline font-medium shrink-0 hover:text-[#075985]"
                  >
                    Switch to Sign In →
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1.5">EMAIL ADDRESS</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="officer@company.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 transition-colors"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[#0F172A]">PASSWORD</label>
                  {!isSignup && (
                    <button
                      type="button"
                      onClick={openForgotPassword}
                      className="text-xs text-[#0369A1] hover:text-[#075985] hover:underline font-medium"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-3 text-[#475569] hover:text-[#0F172A]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isSignup && (
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1.5">CONFIRM PASSWORD</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 transition-colors"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white font-medium text-xs flex items-center justify-center space-x-2 transition-colors"
              >
                <span>{loading ? 'Authenticating Enclave...' : isSignup ? 'Create Vault Account' : 'Authenticate to Vault'}</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </button>
            </form>

            {/* Demo Login Shortcut */}
            <div className="mt-5 pt-4 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0369A1] font-medium text-xs border border-[#E2E8F0] flex items-center justify-center space-x-2 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0369A1]" />
                <span>Fast Demo Login (Offline Ready)</span>
              </button>
            </div>
          </>
        ) : (
          /* Forgot Password Recovery Flow */
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <div className="flex items-center space-x-2">
                <KeyRound className="w-4 h-4 text-[#0F766E]" />
                <h2 className="text-sm font-semibold text-[#0F172A]">Account Password Recovery</h2>
              </div>
              <button
                type="button"
                onClick={exitForgotPassword}
                className="inline-flex items-center space-x-1 text-xs text-[#0369A1] hover:text-[#075985] font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>
            </div>

            {successMessage && (
              <div className="p-3 bg-[#DCFCE7] border border-[#BBF7D0] text-[#166534] text-xs rounded-xl flex items-start space-x-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
            )}

            {error && (
              <div className="p-3 bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] text-xs rounded-xl flex items-start space-x-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Step 1: Request Recovery Code */}
            {forgotStep === 'request' && (
              <form onSubmit={handleRequestResetOtp} className="space-y-4">
                <p className="text-xs text-[#475569] leading-relaxed">
                  Enter the email address associated with your Privacloud AI account. We will send a 6-digit verification code to recover access.
                </p>

                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1.5">REGISTERED EMAIL ADDRESS</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
                    <input
                      type="email"
                      required
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      placeholder="officer@company.com"
                      className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white font-medium text-xs flex items-center justify-center space-x-2 transition-colors"
                >
                  <span>{loading ? 'Dispatching Recovery Code...' : 'Send Recovery Code'}</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </button>
              </form>
            )}

            {/* Step 2: Verify 6-digit OTP */}
            {forgotStep === 'verify_otp' && (
              <form onSubmit={handleVerifyResetOtp} className="space-y-5">
                <p className="text-xs text-[#475569]">
                  Enter the 6-digit recovery code sent to <strong className="text-[#0F172A]">{recoveryEmail}</strong>.
                </p>

                {devOtp && (
                  <div className="p-3 bg-[#F0FDFA] border border-[#CCFBF1] rounded-xl text-center space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-[#0F766E] font-mono">
                      <span>MOCK DEMO MODE (SMTP NOT CONFIGURED)</span>
                      <button
                        type="button"
                        onClick={() => setOtpDigits(devOtp.split(''))}
                        className="px-2 py-0.5 rounded bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-[9px]"
                      >
                        Auto-Fill
                      </button>
                    </div>
                    <p className="text-xl font-bold font-mono text-[#0F172A] tracking-widest mt-0.5">{devOtp}</p>
                  </div>
                )}

                <div className="flex justify-center space-x-2" onPaste={handleOtpPaste}>
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => (digitInputRefs.current[idx] = el)}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      aria-label={`Recovery code digit ${idx + 1}`}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      onPaste={handleOtpPaste}
                      className="w-10 h-12 text-center text-base font-bold font-mono bg-white border border-[#E2E8F0] rounded-xl text-[#0F172A] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20"
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs font-mono text-[#475569]">
                  <span>Expires in: <strong className="text-[#0F766E]">{formatTimer(otpRemainingSeconds)}</strong></span>
                  <button
                    type="button"
                    onClick={handleRequestResetOtp}
                    disabled={loading}
                    className="text-[#0369A1] hover:text-[#075985] underline"
                  >
                    Resend Code
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading || otpDigits.join('').length !== 6}
                  className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white font-medium text-xs flex items-center justify-center space-x-2 transition-colors"
                >
                  <span>{loading ? 'Verifying Code...' : 'Verify Recovery Code'}</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </button>
              </form>
            )}

            {/* Step 3: Set New Password */}
            {forgotStep === 'reset_password' && (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1.5">NEW PASSWORD</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-3 text-[#475569] hover:text-[#0F172A]"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1.5">CONFIRM NEW PASSWORD</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white font-medium text-xs flex items-center justify-center space-x-2 transition-colors"
                >
                  <span>{loading ? 'Updating Password...' : 'Reset Password'}</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </button>
              </form>
            )}
          </div>
        )}

      </div>

    </div>
  );
}
