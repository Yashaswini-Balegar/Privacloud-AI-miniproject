import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  User,
  Mail,
  LogOut,
  Shield,
  ArrowRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AccountSettings() {
  const { user, isSupabaseConfigured, changePassword, logout } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const displayName = user?.name || user?.email?.split('@')[0] || 'Vault User';
  const userEmail = user?.email || 'Not available';
  const userInitials = userEmail.substring(0, 2).toUpperCase();

  const passwordsMatch = !confirmPassword || newPassword === confirmPassword;

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!currentPassword) {
      setError('Please enter your current password.');
      return;
    }

    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }

    if (newPassword.length > 128) {
      setError('New password must not exceed 128 characters.');
      return;
    }

    if (newPassword === currentPassword) {
      setError('New password must be different from your current password.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New password and confirmation password do not match.');
      return;
    }

    try {
      setLoading(true);
      const res = await changePassword(currentPassword, newPassword, confirmPassword);
      setSuccess(res.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err.message || 'Failed to update password. Please verify your current password.');
    } finally {
      setLoading(false);
    }
  };

  const handleReauthenticate = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="pb-2 border-b border-[#E2E8F0]">
        <div className="flex items-center space-x-2">
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
            ACCOUNT & SECURITY
          </span>
          <span className="text-[#475569] text-xs">• Profile & Credential Management</span>
        </div>
        <h1 className="text-2xl font-semibold text-[#0F766E] tracking-tight flex items-center space-x-2.5 mt-1">
          <KeyRound className="w-6 h-6 text-[#0F766E]" />
          <span>Account Settings & Password</span>
        </h1>
        <p className="text-xs text-[#475569] mt-1">
          Review your authenticated vault profile and securely rotate your account password.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Authenticated Profile Overview */}
        <div className="lg:col-span-5 space-y-4">
          <div className="cyber-panel rounded-2xl p-6 space-y-5">
            <div className="flex items-center space-x-3.5 pb-4 border-b border-[#E2E8F0]">
              <div className="w-12 h-12 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center text-sm font-bold shrink-0">
                {userInitials}
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#0F172A] truncate">{displayName}</h2>
                <p className="text-xs text-[#475569] truncate">{userEmail}</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-[#E2E8F0]">
                <span className="text-[#475569] flex items-center space-x-1.5">
                  <User className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>Account Name</span>
                </span>
                <span className="font-medium text-[#0F172A]">{displayName}</span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-[#E2E8F0]">
                <span className="text-[#475569] flex items-center space-x-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#0369A1]" />
                  <span>Registered Email</span>
                </span>
                <span className="font-medium text-[#0F172A] truncate max-w-[190px]" title={userEmail}>
                  {userEmail}
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-[#E2E8F0]">
                <span className="text-[#475569] flex items-center space-x-1.5">
                  <Shield className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>Authentication Mode</span>
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
                  {isSupabaseConfigured ? 'Supabase Cloud Auth' : 'Local Vault Enclave'}
                </span>
              </div>

              <div className="flex items-center justify-between py-2">
                <span className="text-[#475569] flex items-center space-x-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#166534]" />
                  <span>Session Security</span>
                </span>
                <span className="text-[#166534] font-medium">Active & Verified</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#F0FDFA] border border-[#CCFBF1] text-xs space-y-2">
            <div className="flex items-center space-x-1.5 text-[#0F766E] font-semibold text-[11px]">
              <Lock className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Credential Protection Policy</span>
            </div>
            <p className="text-[11px] text-[#0F172A] leading-relaxed">
              Changing your password verifies your current secret, hashes the new credential with a fresh cryptographic salt, invalidates earlier session tokens, and logs a <code>PASSWORD_CHANGED</code> audit event.
            </p>
          </div>
        </div>

        {/* Right Column: Change Password Form */}
        <div className="lg:col-span-7">
          <div className="cyber-panel-elevated rounded-2xl p-6 space-y-5">
            <div className="flex items-center space-x-2 pb-3 border-b border-[#E2E8F0]">
              <Lock className="w-4 h-4 text-[#0F766E]" />
              <div>
                <h2 className="text-sm font-bold text-[#0F172A] tracking-tight">Change Password</h2>
                <p className="text-[11px] text-[#475569]">
                  Update your password to keep your private document vault protected.
                </p>
              </div>
            </div>

            {error && (
              <div className="p-3.5 bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] text-xs rounded-xl flex items-start space-x-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="p-4 bg-[#DCFCE7] border border-[#BBF7D0] text-[#166534] text-xs rounded-xl space-y-3">
                <div className="flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Password Updated</p>
                    <p className="mt-0.5 text-[11px]">{success}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleReauthenticate}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#F0FDFA] text-[#0F766E] border border-[#BBF7D0] text-[11px] font-medium transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out & Test New Password</span>
                </button>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label htmlFor="current-password" className="block text-xs font-medium text-[#0F172A] mb-1.5">
                  CURRENT PASSWORD
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
                  <input
                    id="current-password"
                    type={showCurrent ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter your current password"
                    className="w-full pl-10 pr-10 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent(!showCurrent)}
                    aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                    className="absolute right-3 top-3 text-[#475569] hover:text-[#0F172A]"
                  >
                    {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="new-password" className="block text-xs font-medium text-[#0F172A]">
                    NEW PASSWORD
                  </label>
                  <span className="text-[10px] text-[#475569]">Minimum 6 characters</span>
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
                  <input
                    id="new-password"
                    type={showNew ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter a new password"
                    className="w-full pl-10 pr-10 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew(!showNew)}
                    aria-label={showNew ? 'Hide new password' : 'Show new password'}
                    className="absolute right-3 top-3 text-[#475569] hover:text-[#0F172A]"
                  >
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirm-new-password" className="block text-xs font-medium text-[#0F172A] mb-1.5">
                  CONFIRM NEW PASSWORD
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
                  <input
                    id="confirm-new-password"
                    type={showConfirm ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className={`w-full pl-10 pr-10 py-2.5 bg-white border rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:ring-2 transition-colors ${
                      passwordsMatch
                        ? 'border-[#E2E8F0] focus:border-[#0369A1] focus:ring-[#0369A1]/20'
                        : 'border-[#FECACA] focus:border-[#B91C1C] focus:ring-[#B91C1C]/20'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3 top-3 text-[#475569] hover:text-[#0F172A]"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {!passwordsMatch && (
                  <p className="text-[11px] text-[#B91C1C] mt-1">Passwords do not match.</p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white font-medium text-xs flex items-center justify-center space-x-2 transition-colors"
              >
                <span>{loading ? 'Updating Password...' : 'Update Password'}</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
