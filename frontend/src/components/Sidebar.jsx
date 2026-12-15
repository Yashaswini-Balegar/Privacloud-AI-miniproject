import React from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Files, 
  UploadCloud, 
  ScanEye, 
  Share2, 
  ShieldAlert, 
  BarChart3,
  KeyRound,
  LogOut, 
  Shield, 
  HardDrive,
  Lock,
  ChevronRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Sidebar({ quota }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { label: 'Overview', path: '/', icon: LayoutDashboard, badge: null },
    { label: 'Vault Files', path: '/files', icon: Files, badge: null },
    { label: 'Upload & Scan', path: '/upload', icon: UploadCloud, badge: 'DLP' },
    { label: 'Privacy Analysis', path: '/privacy-analysis', icon: ScanEye, badge: null },
    { label: 'Secure Sharing', path: '/shares', icon: Share2, badge: 'OTP' },
    { label: 'Security Activity', path: '/activity', icon: ShieldAlert, badge: null },
    { label: 'Analytics', path: '/analytics', icon: BarChart3, badge: null },
    { label: 'Account Settings', path: '/settings', icon: KeyRound, badge: null },
  ];

  const usedBytes = quota?.used_bytes || 0;
  const totalBytes = quota?.total_bytes || (10 * 1024 * 1024 * 1024);
  const formatBytes = (bytes) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  };
  const usedFormatted = formatBytes(usedBytes);
  const totalFormatted = formatBytes(totalBytes);
  const percentUsed = Math.min(100, Math.round((usedBytes / totalBytes) * 100));

  const userEmail = user?.email || 'security.officer@privacloud.ai';
  const userInitials = userEmail.substring(0, 2).toUpperCase();

  return (
    <aside className="w-64 bg-[#0F766E] text-white border-r border-[#115E59] flex flex-col justify-between h-screen sticky top-0 z-30 select-none">
      
      {/* Brand Header */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="p-5 border-b border-[#115E59] flex items-center space-x-3 bg-[#115E59]/60">
          <div className="relative w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm">
            <Shield className="w-5 h-5 text-[#0F766E]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-1.5">
              <span className="font-semibold text-sm tracking-wide text-white">Privacloud AI</span>
            </div>
            <p className="text-[10px] text-[#CCFBF1] tracking-tight truncate flex items-center space-x-1">
              <Lock className="w-2.5 h-2.5 text-[#CCFBF1] inline shrink-0" />
              <span>Secure File Vault</span>
            </p>
          </div>
        </div>

        {/* Section Label */}
        <div className="px-5 pt-5 pb-2 text-[10px] uppercase tracking-widest text-[#CCFBF1] font-medium">
          Data Room & Storage
        </div>

        {/* Navigation Items */}
        <nav className="px-3 space-y-1 overflow-y-auto flex-1 pb-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) => `
                  group relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors
                  ${isActive 
                    ? 'bg-white text-[#0F766E] shadow-sm'
                    : 'text-white hover:bg-[#115E59]'}
                `}
              >
                {({ isActive }) => (
                  <>
                    <div className="flex items-center space-x-3">
                      <Icon className={`w-4 h-4 transition-colors ${isActive ? 'text-[#0F766E]' : 'text-[#CCFBF1] group-hover:text-white'}`} />
                      <span>{item.label}</span>
                    </div>

                    <div className="flex items-center space-x-1.5">
                      {item.badge && (
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium ${
                          isActive ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]' : 'bg-[#115E59] text-white'
                        }`}>
                          {item.badge}
                        </span>
                      )}
                      <ChevronRight className={`w-3.5 h-3.5 transition-colors ${isActive ? 'text-[#0F766E]' : 'text-[#CCFBF1] group-hover:text-white'}`} />
                    </div>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Area: Storage Quota & User Profile */}
      <div className="p-4 border-t border-[#115E59] space-y-3 bg-[#115E59]/40">
        
        {/* Storage Quota Card */}
        <div className="p-3.5 bg-white text-[#0F172A] rounded-xl border border-[#E2E8F0] text-xs space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#475569] flex items-center space-x-1.5 font-medium">
              <HardDrive className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Encrypted Quota</span>
            </span>
            <span className="text-[#0F766E] font-semibold">{percentUsed}%</span>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                percentUsed > 85 ? 'bg-[#B91C1C]' : percentUsed > 60 ? 'bg-[#B45309]' : 'bg-[#0F766E]'
              }`}
              style={{ width: `${Math.max(4, percentUsed)}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] text-[#475569]">
            <span>{usedFormatted} used</span>
            <span>{totalFormatted} limit</span>
          </div>
        </div>

        {/* User Profile Bar */}
        <div className="flex items-center justify-between p-2 rounded-xl bg-[#115E59] border border-[#0D4A46]">
          <Link
            to="/settings"
            title="Account Settings & Change Password"
            className="flex items-center space-x-2.5 min-w-0 flex-1 rounded-lg hover:bg-[#0F766E]/60 p-0.5 transition-colors"
          >
            <div className="w-7 h-7 rounded-lg bg-white shrink-0 flex items-center justify-center text-[10px] font-semibold text-[#0F766E]">
              {userInitials}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-white truncate leading-tight">{userEmail}</p>
              <div className="flex items-center space-x-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#DCFCE7]" />
                <span className="text-[9px] text-[#CCFBF1] font-normal">Settings & Password</span>
              </div>
            </div>
          </Link>

          <button
            onClick={handleLogout}
            title="Log Out"
            className="p-1.5 text-[#CCFBF1] hover:text-white hover:bg-[#0F766E] rounded-lg transition-colors shrink-0 ml-1"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>

      </div>

    </aside>
  );
}
