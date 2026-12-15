import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { 
  Shield, 
  Lock, 
  Clock, 
  Mail, 
  KeyRound, 
  Download, 
  AlertTriangle, 
  CheckCircle2, 
  AlertOctagon, 
  ArrowRight, 
  Loader2,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { api } from '../services/api';

export default function TransferPage() {
  const { token } = useParams();

  // Screen state: 'loading' | 'email_entry' | 'otp_entry' | 'verified_download' | 'expired_or_used'
  const [step, setStep] = useState('loading');
  const [shareInfo, setShareInfo] = useState(null);
  const [email, setEmail] = useState('');
  const [downloadToken, setDownloadToken] = useState(null);
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpExpiresAt, setOtpExpiresAt] = useState(null);
  const [otpRemainingSeconds, setOtpRemainingSeconds] = useState(300);
  const [devOtp, setDevOtp] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [linkRemainingSeconds, setLinkRemainingSeconds] = useState(0);

  const digitInputRefs = useRef([]);

  useEffect(() => {
    checkLinkStatus();
  }, [token]);

  // Overall link TTL countdown
  useEffect(() => {
    if (linkRemainingSeconds <= 0) return;
    const timer = setInterval(() => {
      setLinkRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setStep('expired_or_used');
          setError('HTTP 410 Gone: This secure share link has expired and is no longer accessible.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [linkRemainingSeconds]);

  // OTP 5-minute countdown
  useEffect(() => {
    if (step !== 'otp_entry' || otpRemainingSeconds <= 0) return;
    const timer = setInterval(() => {
      setOtpRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, otpRemainingSeconds]);

  const checkLinkStatus = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getTransferInfo(token);
      const info = res.share || res;
      setShareInfo(info);

      if (info.is_expired || info.status === 'EXPIRED') {
        setStep('expired_or_used');
        setError('HTTP 410 Gone: This secure link has expired.');
        return;
      }

      if (info.status === 'USED') {
        setStep('expired_or_used');
        setError('HTTP 410 Gone: This one-time link has already been consumed and destroyed.');
        return;
      }

      if (info.status === 'REVOKED') {
        setStep('expired_or_used');
        setError('Access Denied: This link has been revoked by the sender.');
        return;
      }

      const remaining = info.remaining_seconds ?? info.seconds_remaining ?? 0;
      if (remaining > 0) {
        setLinkRemainingSeconds(remaining);
      }

      setStep('email_entry');
    } catch (err) {
      setStep('expired_or_used');
      setError(err.message || 'Unable to access share token.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    if (!email) return;

    try {
      setLoading(true);
      setError(null);
      const res = await api.requestOtp(token, email);

      if (res.otp_expires_at) {
        setOtpExpiresAt(res.otp_expires_at);
        setOtpRemainingSeconds(300);
      }
      if (res.dev_otp) {
        setDevOtp(res.dev_otp);
      }

      setStep('otp_entry');
      setTimeout(() => {
        digitInputRefs.current[0]?.focus();
      }, 100);
    } catch (err) {
      setError(err.message || 'Access denied. Please verify your email address.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;

    const newDigits = [...otpDigits];
    newDigits[index] = value.slice(-1);
    setOtpDigits(newDigits);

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

    const newDigits = [...otpDigits];
    for (let i = 0; i < paste.length; i++) {
      newDigits[i] = paste[i];
    }
    setOtpDigits(newDigits);

    const nextIndex = Math.min(paste.length, 5);
    digitInputRefs.current[nextIndex]?.focus();
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const otp = otpDigits.join('');
    if (otp.length !== 6) {
      setError('Please enter all 6 digits of your one-time verification code.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const result = await api.verifyOtp(token, email, otp);
      setDownloadToken(result.download_token);
      setStep('verified_download');
    } catch (err) {
      setError(err.message || 'Invalid verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    try {
      setLoading(true);
      setError(null);
      const blob = await api.downloadMaskedFile(token, email, downloadToken);

      // Trigger automatic browser file download
      const targetName = shareInfo?.filename 
        ? `masked-${shareInfo.filename.replace(/\.[^/.]+$/, '')}.png` 
        : 'masked-document.png';
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = targetName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(downloadUrl), 1000);

      // Transition to clean download success state
      setStep('download_success');
    } catch (err) {
      setError(err.message || 'Download failed or share expired.');
    } finally {
      setLoading(false);
    }
  };

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col items-center justify-center p-4 relative overflow-hidden selection:bg-[#0F766E]/15 selection:text-[#0F766E]">

      {/* Main Recipient Card */}
      <div className="relative z-10 max-w-lg w-full cyber-panel-elevated rounded-3xl p-8">
        
        {/* Top Security Banner */}
        <div className="flex items-center justify-between pb-5 border-b border-[#E2E8F0] mb-6">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0F766E] flex items-center justify-center shadow-sm">
              <div className="w-full h-full rounded-[11px] flex items-center justify-center">
                <Shield className="w-4 h-4 text-white" />
              </div>
            </div>
            <div>
              <span className="font-extrabold text-xs text-[#0F172A] tracking-wider">Privacloud AI</span>
              <span className="text-[10px] text-[#475569] block -mt-0.5 font-mono">Secure File Vault</span>
            </div>
          </div>

          {linkRemainingSeconds > 0 && step !== 'expired_or_used' && (
            <div className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] font-mono text-[11px] font-bold">
              <Clock className="w-3.5 h-3.5 animate-pulse" />
              <span>TTL: {formatTimer(linkRemainingSeconds)}</span>
            </div>
          )}
        </div>

        {error && (
          <div className="p-4 bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] text-xs rounded-xl mb-6 flex items-start space-x-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#B91C1C] mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {/* State 1: Email Verification Form */}
        {step === 'email_entry' && (
          <form onSubmit={handleRequestOtp} className="space-y-5">
            <div className="text-center space-y-1.5">
              <h2 className="text-lg font-bold text-[#0F172A] tracking-tight">Authorized Recipient Verification</h2>
              <p className="text-xs text-[#475569]">
                A confidential document <code>{shareInfo?.filename}</code> has been shared with an authorized email recipient.
              </p>
              {shareInfo?.authorized_email_hint && (
                <p className="text-[11px] text-[#0369A1] font-mono">
                  Authorized hint: {shareInfo.authorized_email_hint}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-mono font-semibold text-[#0F172A] mb-1.5">ENTER YOUR EMAIL ADDRESS</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="recipient@company.com"
                  className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 font-medium"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-xs flex items-center justify-center space-x-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:ring-offset-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying Recipient Authorization...</span>
                </>
              ) : (
                <>
                  <span>Request 6-Digit OTP</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </>
              )}
            </button>
          </form>
        )}

        {/* State 2: OTP Verification Screen */}
        {step === 'otp_entry' && (
          <form onSubmit={handleVerifyOtp} className="space-y-6">
            <div className="text-center space-y-1">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F0FDFA] border border-[#CCFBF1] flex items-center justify-center text-[#0F766E] mb-3">
                <KeyRound className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A] tracking-tight">Enter Verification Code</h2>
              <p className="text-xs text-[#475569]">
                A 6-digit numeric OTP was sent to <strong className="text-[#0F172A]">{email}</strong>
              </p>
            </div>

            {/* Email Dispatch Notice */}
            {!devOtp ? (
              <div className="p-3 bg-[#DCFCE7] border border-[#BBF7D0] rounded-xl text-center space-y-1">
                <p className="text-[11px] text-[#166534] font-semibold flex items-center justify-center space-x-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#166534]" />
                  <span>Verification Email Delivered to Your Inbox</span>
                </p>
                <p className="text-[10px] text-[#475569]">
                  Please check your email inbox (and spam/junk folder) for the 6-digit OTP code.
                </p>
              </div>
            ) : (
              /* Simulated code shown only when SMTP credentials are not yet configured in .env */
              <div className="p-3 bg-[#F0FDFA] border border-[#CCFBF1] rounded-xl text-center space-y-1">
                <div className="flex items-center justify-between text-[10px] text-[#0F766E] font-mono">
                  <span>MOCK DEMO MODE (SMTP NOT CONFIGURED)</span>
                  <button
                    type="button"
                    onClick={() => {
                      const digits = devOtp.split('');
                      setOtpDigits(digits);
                    }}
                    className="px-2 py-0.5 rounded bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-[9px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]"
                  >
                    Auto-Fill
                  </button>
                </div>
                <p className="text-xl font-bold font-mono text-[#0F172A] tracking-widest mt-0.5">{devOtp}</p>
                <p className="text-[9px] text-[#475569]">
                  Add SMTP credentials in <code className="text-[#0369A1]">backend/.env</code> to send real emails directly to personal inboxes.
                </p>
              </div>
            )}

            {/* 6 Individual Digit Inputs with Auto-Focus */}
            <div className="flex justify-center space-x-2.5" onPaste={handleOtpPaste}>
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => (digitInputRefs.current[idx] = el)}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  className="w-11 h-13 text-center text-lg font-bold font-mono bg-white border border-[#E2E8F0] rounded-xl text-[#0F172A] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 transition-all"
                />
              ))}
            </div>

            <div className="flex items-center justify-between text-xs font-mono text-[#475569]">
              <span>Code expires in: <strong className="text-[#0F766E]">{formatTimer(otpRemainingSeconds)}</strong></span>
              <button
                type="button"
                onClick={handleRequestOtp}
                disabled={loading}
                className="text-[#0369A1] hover:text-[#075985] underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]"
              >
                Resend Code
              </button>
            </div>

            <button
              type="submit"
              disabled={loading || otpDigits.join('').length !== 6}
              className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center space-x-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:ring-offset-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Validating OTP Hash...</span>
                </>
              ) : (
                <>
                  <span>Verify Code & Unlock Download</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </>
              )}
            </button>
          </form>
        )}

        {/* State 3: Download Claim Ready */}
        {step === 'verified_download' && (
          <div className="text-center space-y-6">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-[#DCFCE7] border border-[#BBF7D0] flex items-center justify-center text-[#166534]">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-[#0F172A] tracking-tight">Identity Verified Successfully</h2>
              <p className="text-xs text-[#475569] max-w-sm mx-auto">
                You are authorized to claim one single-use download of the server-redacted document:
              </p>
              <p className="font-mono text-xs font-bold text-[#0369A1]">{shareInfo?.filename}</p>
            </div>

            <div className="p-4 bg-[#FEF3C7] border border-[#FDE68A] rounded-2xl text-xs text-[#92400E] text-left space-y-1">
              <p className="font-semibold flex items-center space-x-1.5">
                <AlertTriangle className="w-4 h-4 text-[#92400E]" />
                <span>Single-Use Atomic Protection</span>
              </p>
              <p className="text-[11px] text-[#475569] leading-relaxed">
                Clicking download triggers an atomic PostgreSQL lock. The share transitions to <code>USED</code> status immediately and cannot be claimed again.
              </p>
            </div>

            <button
              onClick={handleDownload}
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-xs flex items-center justify-center space-x-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:ring-offset-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Streaming Redacted Binary...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download Redacted Document (Single Use)</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* State 4: Download Completed Successfully */}
        {step === 'download_success' && (
          <div className="text-center space-y-5 py-4">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-[#DCFCE7] border border-[#BBF7D0] flex items-center justify-center text-[#166534]">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-[#0F172A] tracking-tight">Download Completed Successfully</h2>
              <p className="text-xs text-[#475569] max-w-sm mx-auto">
                Your protected, redacted document has been saved to your downloads folder.
              </p>
            </div>

            <div className="p-4 bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] text-left text-xs space-y-1.5">
              <p className="font-semibold text-[#166534] flex items-center space-x-1.5">
                <Shield className="w-4 h-4" />
                <span>Zero-Trust One-Time Protocol Enforced</span>
              </p>
              <p className="text-[11px] text-[#475569] leading-relaxed">
                In strict accordance with ephemeral privacy policy, this single-use link has now been permanently consumed and destroyed (<code className="text-[#0F172A]">HTTP 410 Gone</code>). It cannot be downloaded again or forwarded.
              </p>
            </div>

            <p className="text-[10px] font-mono text-[#475569]">SESSION TERMINATED • ZERO PLAINTEXT RETAINED</p>
          </div>
        )}

        {/* State 5: Expired or Used */}
        {step === 'expired_or_used' && (
          <div className="text-center space-y-4 py-4">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-[#FEE2E2] border border-[#FECACA] flex items-center justify-center text-[#B91C1C]">
              <AlertOctagon className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#0F172A]">Transfer Link Closed</h2>
              <p className="text-xs text-[#475569] max-w-xs mx-auto">
                This secure one-time link has expired or has already been downloaded.
              </p>
            </div>

            <p className="text-[11px] font-mono text-[#475569]">HTTP 410 GONE • Zero Plaintext Retained</p>
          </div>
        )}

      </div>

    </div>
  );
}
