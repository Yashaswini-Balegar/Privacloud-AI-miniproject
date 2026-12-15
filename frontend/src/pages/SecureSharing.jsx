import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Share2, 
  Mail, 
  Clock, 
  ShieldCheck, 
  Copy, 
  Check, 
  AlertTriangle, 
  Trash2, 
  ExternalLink,
  Ban,
  Send,
  Loader2,
  Lock,
  Sparkles,
  KeyRound,
  FileCheck2
} from 'lucide-react';
import { api } from '../services/api';
import RiskBadge from '../components/RiskBadge';

export default function SecureSharing({ files = [] }) {
  const [searchParams] = useSearchParams();
  const fileIdParam = searchParams.get('file');

  const [selectedFileId, setSelectedFileId] = useState(fileIdParam || (files[0]?.id || ''));
  const [recipientEmail, setRecipientEmail] = useState('');
  const [shares, setShares] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sharesLoading, setSharesLoading] = useState(true);
  const [createdShare, setCreatedShare] = useState(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (fileIdParam) {
      setSelectedFileId(fileIdParam);
    } else if (files.length > 0 && !selectedFileId) {
      setSelectedFileId(files[0].id);
    }
  }, [fileIdParam, files]);

  useEffect(() => {
    loadShares();
  }, []);

  const loadShares = async () => {
    try {
      setSharesLoading(true);
      const res = await api.getShares();
      setShares(res.shares || []);
    } catch (e) {
      console.error(e);
    } finally {
      setSharesLoading(false);
    }
  };

  const handleCreateShare = async (e) => {
    e.preventDefault();
    if (!selectedFileId || !recipientEmail) return;

    try {
      setLoading(true);
      setError(null);
      setCreatedShare(null);
      const res = await api.createShare(selectedFileId, recipientEmail);
      setCreatedShare(res.share);
      setRecipientEmail('');
      await loadShares();
    } catch (err) {
      setError(err.message || 'Failed to create secure share link');
    } finally {
      setLoading(false);
    }
  };

  const handleRevoke = async (shareId) => {
    if (!window.confirm('Are you sure you want to revoke this share link immediately? The recipient will lose access.')) return;
    try {
      await api.revokeShare(shareId);
      await loadShares();
    } catch (err) {
      alert(err.message);
    }
  };

  const copyToClipboard = (url) => {
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const currentFile = files.find(f => f.id === selectedFileId);
  const riskLevel = currentFile?.risk_level || 'LOW';
  const ttlMinutes = riskLevel === 'HIGH' ? 5 : riskLevel === 'MEDIUM' ? 10 : 15;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      
      {/* Page Header */}
      <div className="pb-2 border-b border-[#E2E8F0]">
        <div className="flex items-center space-x-2">
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
            EPHEMERAL EXCHANGE
          </span>
          <span className="text-[#475569] text-xs">• Zero-Trust Protocol</span>
        </div>
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight flex items-center space-x-2.5 mt-1">
          <Share2 className="w-6 h-6 text-[#0F766E]" />
          <span>Secure One-to-One File Sharing</span>
        </h1>
        <p className="text-xs text-[#475569] mt-1">
          Issue cryptographically signed one-time sharing links with mandatory recipient email validation, 6-digit dynamic OTP verification, and atomic self-destruct after first download.
        </p>
      </div>

      {/* 2-Column Split: Share Creator (5 cols) & Active Shares Table (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: Share Generation Card */}
        <div className="lg:col-span-5 space-y-4">
          
          <div className="cyber-panel-elevated rounded-2xl p-6 space-y-5">
            <div className="flex items-center space-x-2 pb-3 border-b border-[#E2E8F0]">
              <Lock className="w-4 h-4 text-[#0F766E]" />
              <h2 className="text-sm font-bold text-[#0F172A] tracking-tight">
                Create One-Time Share
              </h2>
            </div>

            {error && (
              <div className="p-3 bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] text-xs rounded-xl flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleCreateShare} className="space-y-4">
              
              {/* File Selection */}
              <div className="space-y-1.5">
                <label className="text-xs font-mono text-[#475569] font-semibold">
                  SELECT VAULT DOCUMENT:
                </label>
                {files.length === 0 ? (
                  <p className="text-xs text-[#475569] p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                    No files available in vault.
                  </p>
                ) : (
                  <select
                    value={selectedFileId}
                    onChange={(e) => setSelectedFileId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 font-mono"
                  >
                    {files.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.filename} ({f.risk_level})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Recipient Email Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-mono text-[#475569] font-semibold flex items-center justify-between">
                  <span>AUTHORIZED RECIPIENT EMAIL:</span>
                  <span className="text-[10px] text-[#0F766E] font-normal">Single Recipient Only</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="receiver@company.com"
                    className="w-full pl-9 pr-4 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 font-medium"
                  />
                </div>
              </div>

              {/* Dynamic Risk TTL Summary */}
              {currentFile && (
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#475569] font-mono text-[11px]">Enforced Expiration:</span>
                    <span className="font-mono text-[#0F766E] font-bold">{ttlMinutes} Minutes TTL</span>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#475569] font-mono">Document Risk:</span>
                    <RiskBadge level={riskLevel} size="sm" />
                  </div>

                  <div className="pt-2 border-t border-[#E2E8F0] text-[10px] text-[#475569] font-mono flex items-center space-x-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#0369A1]" />
                    <span>Countdown starts when token is generated.</span>
                  </div>
                </div>
              )}

              {/* Submit CTA Button */}
              <button
                type="submit"
                disabled={loading || !selectedFileId || !recipientEmail}
                className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center space-x-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:ring-offset-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Provisioning Cryptographic Share...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 text-white" />
                    <span>Generate Secure Share Link</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Success Banner if Share Created */}
          {createdShare && (
            <div className="cyber-panel rounded-2xl p-5 border-[#BBF7D0] space-y-3">
              <div className="flex items-center space-x-2 text-[#166534] text-xs font-mono font-bold">
                <Check className="w-4 h-4" />
                <span>EPHEMERAL SHARE LINK GENERATED</span>
              </div>

              <div className="p-2.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] font-mono text-[11px] text-[#0F172A] break-all select-all flex items-center justify-between gap-2">
                <span className="truncate">{createdShare.share_url}</span>
                <button
                  onClick={() => copyToClipboard(createdShare.share_url)}
                  className="px-2.5 py-1 rounded bg-[#0F766E] hover:bg-[#115E59] text-white text-[10px] font-bold shrink-0 inline-flex items-center space-x-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]"
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="text-[10px] text-[#475569] font-mono space-y-1">
                <p>• Authorized: <strong>{createdShare.authorized_email}</strong></p>
                <p>• Expiration: <strong>{new Date(createdShare.expires_at).toLocaleTimeString()}</strong> ({ttlMinutes}m)</p>
                <p className="text-[#0F766E]">• Recipient must enter email and verify 6-digit OTP to claim.</p>
              </div>
            </div>
          )}

        </div>

        {/* Right Column: Active Shares & Transfers Audit Table */}
        <div className="lg:col-span-7 cyber-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] tracking-tight flex items-center space-x-2">
                <Clock className="w-4 h-4 text-[#0F766E]" />
                <span>Active Ephemeral Transfers</span>
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Real-time lifecycle of all provisioned one-time download links
              </p>
            </div>

            <button
              onClick={loadShares}
              className="p-1.5 rounded-lg bg-white hover:bg-[#F1F5F9] text-[#475569] text-xs inline-flex items-center space-x-1 border border-[#E2E8F0] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]"
            >
              <span>Refresh</span>
            </button>
          </div>

          {shares.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#475569] font-mono space-y-2">
              <Share2 className="w-8 h-8 mx-auto text-[#64748B]" />
              <p>No active or historical transfers found.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {shares.map((share) => {
                const isExpired = new Date(share.expires_at) < new Date();
                const isTerminal = ['USED', 'REVOKED', 'EXPIRED'].includes(share.status);
                const status = isTerminal ? share.status : isExpired ? 'EXPIRED' : (share.status || 'ACTIVE');
                const canRevoke = !isTerminal && !isExpired;
                const displayFilename = share.files?.filename || share.file_name || 'Document';
                const isOtpVerified = Boolean(share.verified_at || share.otp_verified || share.status === 'VERIFIED' || share.status === 'USED');

                return (
                  <div key={share.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-bold text-[#0F172A] truncate max-w-xs">
                          {displayFilename}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold ${
                          !isTerminal && !isExpired ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]' :
                          status === 'USED' ? 'bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0]' :
                          status === 'REVOKED' ? 'bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]' :
                          'bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]'
                        }`}>
                          {status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#475569] font-mono">
                        <span className="text-[#0F172A]">To: {share.authorized_email}</span>
                        <span>•</span>
                        <span>Expires: {new Date(share.expires_at).toLocaleTimeString()}</span>
                        {isOtpVerified && (
                          <span className="text-[#166534] font-bold">✓ OTP Verified</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0 self-end sm:self-center">
                      {canRevoke && (
                        <button
                          onClick={() => handleRevoke(share.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#FEE2E2] hover:bg-[#FECACA] text-[#B91C1C] text-[11px] font-medium border border-[#FECACA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>

      </div>

    </div>
  );
}
