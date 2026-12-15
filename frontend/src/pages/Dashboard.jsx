import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  Files, 
  UploadCloud, 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle2, 
  HardDrive, 
  ArrowRight, 
  Share2, 
  Eye, 
  ScanEye,
  RefreshCw,
  Lock,
  Sparkles,
  ShieldCheck,
  FileText,
  Clock,
  ExternalLink,
  GraduationCap,
  Briefcase,
  HeartPulse,
  Building2,
  Users
} from 'lucide-react';
import { api } from '../services/api';
import RiskBadge from '../components/RiskBadge';
import AuthenticatedImage from '../components/AuthenticatedImage';

export default function Dashboard({ files = [], quota = null, onRefresh }) {
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    loadSummary();
  }, [files.length]);

  const loadSummary = async () => {
    try {
      setLoading(true);
      const res = await api.getAnalyticsSummary();
      setSummary(res.summary);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const highCount = files.filter(f => f.risk_level === 'HIGH').length;
  const medCount = files.filter(f => f.risk_level === 'MEDIUM').length;
  const lowCount = files.filter(f => f.risk_level === 'LOW').length;
  const noneCount = files.filter(f => !f.risk_level || f.risk_level === 'NONE').length;

  const usedBytes = quota?.used_bytes || 0;
  const totalBytes = quota?.total_bytes || (10 * 1024 * 1024 * 1024);
  const formatBytes = (bytes) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };
  const usedFormatted = formatBytes(usedBytes);
  const totalFormatted = formatBytes(totalBytes);
  const remainingFormatted = formatBytes(Math.max(0, totalBytes - usedBytes));
  const percentUsed = Math.min(100, Math.round((usedBytes / totalBytes) * 100));

  const recentFiles = files.slice(0, 5);
  const recentEvents = summary?.security_events?.slice(0, 5) || [];

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      
      {/* Top Hero Banner (Reference 2) */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#E2E8F0] shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <div className="flex items-center space-x-2">
              <span className="px-2.5 py-0.5 rounded text-[10px] font-medium bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
                ACTIVE VAULT ENCLAVE
              </span>
              <span className="text-[11px] text-[#166534] flex items-center space-x-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#166534]" />
                <span>Zero-Plaintext Policy Active</span>
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold text-[#0F766E] tracking-tight">
              Privacy-Aware Document Vault
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed max-w-xl">
              Automated Optical Character Recognition detects Indian identity credentials (Aadhaar, PAN, phone, email) and generates opaque masked variants for one-time ephemeral sharing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/upload"
              className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-medium text-xs flex items-center space-x-2 transition-colors"
            >
              <UploadCloud className="w-4 h-4 text-white" />
              <span>Upload Document</span>
            </Link>

            <Link
              to="/files"
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#F1F5F9] text-[#0F172A] font-medium text-xs border border-[#E2E8F0] flex items-center space-x-1.5 transition-colors"
            >
              <Files className="w-4 h-4 text-[#475569]" />
              <span>Browse Vault</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Row of 4 High-Impact KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Metric 1: Encrypted Storage Quota */}
        <div className="bg-white border border-[#E2E8F0] shadow-sm rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#475569] font-medium flex items-center space-x-1.5">
              <HardDrive className="w-4 h-4 text-[#0F766E]" />
              <span>Storage Quota</span>
            </span>
            <span className="text-[#0F766E] font-semibold">{percentUsed}%</span>
          </div>

          <div>
            <div className="flex items-baseline space-x-1.5">
              <span className="text-2xl font-semibold text-[#0F172A]">{usedFormatted}</span>
              <span className="text-xs text-[#475569]">/ {totalFormatted}</span>
            </div>
            
            <div className="w-full h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden mt-2">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  percentUsed > 85 ? 'bg-[#B91C1C]' : percentUsed > 60 ? 'bg-[#B45309]' : 'bg-[#0F766E]'
                }`}
                style={{ width: `${Math.max(3, percentUsed)}%` }}
              />
            </div>
          </div>

          <p className="text-[10px] text-[#475569]">
            {remainingFormatted} remaining in private bucket
          </p>
        </div>

        {/* Metric 2: Total Protected Files */}
        <div className="bg-white border border-[#E2E8F0] shadow-sm rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#475569] font-medium flex items-center space-x-1.5">
              <Files className="w-4 h-4 text-[#0369A1]" />
              <span>Vault Documents</span>
            </span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD]">
              OWNED
            </span>
          </div>

          <div>
            <p className="text-2xl font-semibold text-[#0F172A]">{files.length}</p>
            <p className="text-[10px] text-[#475569] mt-1">
              JPG/PNG formats • 25 MB max per file
            </p>
          </div>

          <p className="text-[10px] text-[#166534] flex items-center space-x-1">
            <ShieldCheck className="w-3 h-3" />
            <span>Isolated PostgreSQL RLS</span>
          </p>
        </div>

        {/* Metric 3: High Sensitivity Documents */}
        <div className="bg-white border border-[#E2E8F0] shadow-sm rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#475569] font-medium flex items-center space-x-1.5">
              <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />
              <span>High Risk (5m TTL)</span>
            </span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]">
              AADHAAR/PAN
            </span>
          </div>

          <div>
            <p className="text-2xl font-semibold text-[#B91C1C]">{highCount}</p>
            <p className="text-[10px] text-[#475569] mt-1">
              {medCount} Medium (10m) • {lowCount} Low (15m)
            </p>
          </div>

          <p className="text-[10px] text-[#475569]">
            Requires opaque black redaction
          </p>
        </div>

        {/* Metric 4: Ephemeral One-Time Transfers */}
        <div className="bg-white border border-[#E2E8F0] shadow-sm rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#475569] font-medium flex items-center space-x-1.5">
              <Share2 className="w-4 h-4 text-[#0F766E]" />
              <span>Secure Transfers</span>
            </span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
              1-TO-1 OTP
            </span>
          </div>

          <div>
            <p className="text-2xl font-semibold text-[#0F172A]">
              {summary?.shares?.active ?? 0}
            </p>
            <p className="text-[10px] text-[#475569] mt-1">
              {summary?.shares?.total ?? 0} total links generated
            </p>
          </div>

          <p className="text-[10px] text-[#0369A1] flex items-center space-x-1">
            <Lock className="w-3 h-3" />
            <span>Atomic One-Time Invalidation</span>
          </p>
        </div>

      </div>

      {/* Balanced 2-Column Split: Recent Vault Files (65%) & Live Activity (35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: Recent Vault Documents (8 cols) */}
        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] shadow-sm rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div>
              <h2 className="text-base font-semibold text-[#0F766E] tracking-tight flex items-center space-x-2">
                <Files className="w-4 h-4 text-[#0F766E]" />
                <span>Recent Ingested Documents</span>
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Encrypted identity records currently stored in your private bucket
              </p>
            </div>

            <Link
              to="/files"
              className="text-xs text-[#0369A1] hover:text-[#075985] font-medium inline-flex items-center space-x-1 transition-colors"
            >
              <span>View All ({files.length})</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {files.length === 0 ? (
            /* Clean Empty State */
            <div className="py-12 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center">
                <Files className="w-8 h-8 text-[#475569]" />
              </div>
              <div className="max-w-sm mx-auto">
                <p className="text-sm font-semibold text-[#0F172A]">Your Vault is Empty</p>
                <p className="text-xs text-[#475569] mt-1">
                  Upload your first JPG or PNG document to run OCR scanning, calculate sensitivity risk, and generate opaque masked copies.
                </p>
              </div>
              <Link
                to="/upload"
                className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-medium transition-colors"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Upload First Document</span>
              </Link>
            </div>
          ) : (
            /* Recent Files Table */
            <div className="divide-y divide-[#E2E8F0]">
              {recentFiles.map((file) => {
                const d = file.detected_info || {};
                const aadhaar = d.aadhaar ?? d.aadhaar_count ?? d.count_aadhaar ?? 0;
                const pan = d.pan ?? d.pan_count ?? d.count_pan ?? 0;
                const phone = d.phone ?? d.phone_count ?? d.count_phone ?? 0;
                const email = d.email ?? d.email_count ?? d.count_email ?? 0;

                return (
                  <div
                    key={file.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group hover:bg-[#F8FAFC] px-2 -mx-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-center space-x-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                        <AuthenticatedImage
                          fileId={file.id}
                          variant={file.storage_path_masked ? 'masked' : 'original'}
                          alt={file.filename}
                          className="w-full h-full object-cover rounded-lg"
                        />
                      </div>

                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0F172A] truncate group-hover:text-[#0369A1] transition-colors">
                          {file.filename}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-[#475569]">
                          <span>{(file.size_bytes / 1024).toFixed(0)} KB</span>
                          <span>•</span>
                          <span>{new Date(file.uploaded_at).toLocaleDateString()}</span>
                          {aadhaar > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] font-medium">
                              Aadhaar
                            </span>
                          )}
                          {pan > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] font-medium">
                              PAN
                            </span>
                          )}
                          {phone > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                              Phone
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3 self-end sm:self-center shrink-0">
                      <RiskBadge level={file.risk_level} size="sm" />

                      <div className="flex items-center space-x-1">
                        <Link
                          to={`/privacy-analysis?file=${file.id}`}
                          title="DLP Analysis"
                          className="p-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] border border-[#E2E8F0] transition-colors"
                        >
                          <ScanEye className="w-3.5 h-3.5 text-[#0F766E]" />
                        </Link>
                        <Link
                          to={`/shares?file=${file.id}`}
                          title="Share Masked Copy"
                          className="p-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] border border-[#E2E8F0] transition-colors"
                        >
                          <Share2 className="w-3.5 h-3.5 text-[#0369A1]" />
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Live Security Activity Feed (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          
          <div className="bg-white border border-[#E2E8F0] shadow-sm rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h2 className="text-sm font-semibold text-[#0F766E] tracking-tight flex items-center space-x-2">
                <ShieldAlert className="w-4 h-4 text-[#0F766E]" />
                <span>Security Activity Log</span>
              </h2>
              <Link to="/activity" className="text-[11px] font-medium text-[#0369A1] hover:underline">
                Full Log
              </Link>
            </div>

            {recentEvents.length === 0 ? (
              <p className="text-xs text-[#475569] py-6 text-center">
                No recent security activity logged yet.
              </p>
            ) : (
              <div className="space-y-3">
                {recentEvents.map((evt, idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-[#0F172A]">
                        {evt.event_type}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium ${
                        evt.event_status === 'SUCCESS' ? 'text-[#166534] bg-[#DCFCE7]' : 'text-[#475569] bg-[#F1F5F9]'
                      }`}>
                        {evt.event_status}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#475569]">
                      {new Date(evt.created_at).toLocaleTimeString()} • Encrypted Event
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Security Policy Reminder */}
          <div className="p-4 rounded-2xl bg-[#F0FDFA] border border-[#CCFBF1] text-xs space-y-2">
            <div className="flex items-center space-x-1.5 text-[#0F766E] font-semibold text-[11px]">
              <Lock className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Strict Priority Policy Enforcement</span>
            </div>
            <p className="text-[11px] text-[#0F172A] leading-relaxed">
              Links for HIGH risk files (Aadhaar or PAN) automatically expire in 5 minutes. All downloads require recipient email match + 6-digit OTP and are destroyed after first claim.
            </p>
          </div>

        </div>

      </div>

      {/* Real-World Use Cases: How PrivaCloud AI Helps */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 space-y-6 border border-[#E2E8F0] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
          <div>
            <div className="flex items-center space-x-2">
              <span className="px-2.5 py-0.5 rounded text-[10px] font-medium bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD]">
                ECOSYSTEM IMPACT
              </span>
              <span className="text-[11px] text-[#166534] flex items-center space-x-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#166534]" />
                <span>Privacy Protection Matrix</span>
              </span>
            </div>
            <h2 className="text-xl font-semibold text-[#0F766E] tracking-tight mt-1">
              How PrivaCloud AI Helps
            </h2>
          </div>
          <p className="text-xs text-[#475569] max-w-md">
            Target applications and automated privacy safeguarding across everyday personal and professional document exchange.
          </p>
        </div>

        {/* Impact Table Matching Specification */}
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] text-[11px] uppercase tracking-wider">
                <th className="py-3.5 px-6 font-semibold w-1/3">User</th>
                <th className="py-3.5 px-6 font-semibold">How PrivaCloud AI helps</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-[#475569]">
              <tr className="hover:bg-[#F8FAFC] transition-colors">
                <td className="py-4 px-6 font-medium text-[#0F172A] flex items-center space-x-3">
                  <div className="w-7 h-7 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] flex items-center justify-center text-[#0F766E] shrink-0">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <span>College students</span>
                </td>
                <td className="py-4 px-6 text-[#475569]">
                  Share certificates while hiding personal details.
                </td>
              </tr>
              <tr className="hover:bg-[#F8FAFC] transition-colors">
                <td className="py-4 px-6 font-medium text-[#0F172A] flex items-center space-x-3">
                  <div className="w-7 h-7 rounded-lg bg-[#E0F2FE] border border-[#BAE6FD] flex items-center justify-center text-[#0369A1] shrink-0">
                    <Briefcase className="w-4 h-4" />
                  </div>
                  <span>Job applicants</span>
                </td>
                <td className="py-4 px-6 text-[#475569]">
                  Share identity documents more safely with HR.
                </td>
              </tr>
              <tr className="hover:bg-[#F8FAFC] transition-colors">
                <td className="py-4 px-6 font-medium text-[#0F172A] flex items-center space-x-3">
                  <div className="w-7 h-7 rounded-lg bg-[#FEE2E2] border border-[#FECACA] flex items-center justify-center text-[#B91C1C] shrink-0">
                    <HeartPulse className="w-4 h-4" />
                  </div>
                  <span>Hospitals</span>
                </td>
                <td className="py-4 px-6 text-[#475569]">
                  Share patient documents with sensitive details masked.
                </td>
              </tr>
              <tr className="hover:bg-[#F8FAFC] transition-colors">
                <td className="py-4 px-6 font-medium text-[#0F172A] flex items-center space-x-3">
                  <div className="w-7 h-7 rounded-lg bg-[#FEF3C7] border border-[#FDE68A] flex items-center justify-center text-[#92400E] shrink-0">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <span>Small businesses</span>
                </td>
                <td className="py-4 px-6 text-[#475569]">
                  Share invoices and documents while protecting private information.
                </td>
              </tr>
              <tr className="hover:bg-[#F8FAFC] transition-colors">
                <td className="py-4 px-6 font-medium text-[#0F172A] flex items-center space-x-3">
                  <div className="w-7 h-7 rounded-lg bg-[#DCFCE7] border border-[#BBF7D0] flex items-center justify-center text-[#166534] shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <span>Employees</span>
                </td>
                <td className="py-4 px-6 text-[#475569]">
                  Share office documents with controlled access.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
