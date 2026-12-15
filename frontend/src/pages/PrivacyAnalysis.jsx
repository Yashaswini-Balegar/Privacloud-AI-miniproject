import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { 
  ScanEye, 
  ShieldCheck, 
  ShieldAlert, 
  Eye, 
  Share2, 
  Layers, 
  AlertTriangle, 
  CheckCircle, 
  Lock,
  RefreshCw,
  Sparkles,
  FileText,
  Info,
  Maximize2
} from 'lucide-react';
import { api } from '../services/api';
import RiskBadge from '../components/RiskBadge';
import AuthenticatedImage from '../components/AuthenticatedImage';

export default function PrivacyAnalysis({ files = [] }) {
  const [searchParams] = useSearchParams();
  const fileIdParam = searchParams.get('file');

  const [selectedFileId, setSelectedFileId] = useState(fileIdParam || (files[0]?.id || ''));
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('side-by-side'); // 'side-by-side' | 'original' | 'masked'

  useEffect(() => {
    if (fileIdParam) {
      setSelectedFileId(fileIdParam);
    } else if (files.length > 0 && !selectedFileId) {
      setSelectedFileId(files[0].id);
    }
  }, [fileIdParam, files]);

  useEffect(() => {
    if (selectedFileId) {
      loadFile(selectedFileId);
    }
  }, [selectedFileId]);

  const loadFile = async (id) => {
    try {
      setLoading(true);
      const res = await api.getFile(id);
      setFile(res.file);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const d = file?.detected_info || {};

  const aadhaarCount = d.aadhaar ?? d.aadhaar_count ?? d.count_aadhaar ?? 0;
  const panCount = d.pan ?? d.pan_count ?? d.count_pan ?? 0;
  const phoneCount = d.phone ?? d.phone_count ?? d.count_phone ?? 0;
  const emailCount = d.email ?? d.email_count ?? d.count_email ?? 0;

  const getRiskExplanation = (level) => {
    switch (level) {
      case 'HIGH':
        return 'Critical Indian Identity Credentials (Aadhaar number or PAN identifier) discovered in document text coordinates. Exposing these identifiers presents acute identity theft risk. Server strictly enforces a 5-minute link expiration.';
      case 'MEDIUM':
        return 'Personal contact numbers detected without primary identity documents. Assigned 10-minute link expiration.';
      case 'LOW':
        return 'Email address detected. Low-impact contact information assigned 15-minute link expiration.';
      default:
        return 'No sensitive Indian PII discovered by OCR and regular expression scanning engines. Clean document.';
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#E2E8F0]">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
              DLP REDACTION STUDIO
            </span>
            <span className="text-[#475569] text-xs">• Pixel-Level Verification</span>
          </div>
          <h1 className="text-2xl font-semibold text-[#0F766E] tracking-tight flex items-center space-x-2.5 mt-1">
            <ScanEye className="w-6 h-6 text-[#0F766E]" />
            <span>Privacy Analysis & DLP Redaction</span>
          </h1>
          <p className="text-xs text-[#475569] mt-1">
            Verify irreversible redaction. Compare original authenticated vault files against server-rendered masked copies before generating ephemeral shares.
          </p>
        </div>

        {/* Document Selector Dropdown */}
        {files.length > 0 && (
          <div className="flex items-center space-x-3 self-start md:self-auto">
            <span className="text-xs text-[#475569]">Document:</span>
            <select
              value={selectedFileId}
              onChange={(e) => setSelectedFileId(e.target.value)}
              className="px-3.5 py-2 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20"
            >
              {files.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.filename} ({f.risk_level})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {!file ? (
        <div className="cyber-panel rounded-2xl p-12 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0F172A]">No Document Selected</p>
          <p className="text-xs text-[#475569]">Please choose a file from your vault to inspect privacy redactions.</p>
        </div>
      ) : (
        <div className="space-y-6">
          
          {/* Top Status & Rationale Card */}
          <div className="cyber-panel-elevated rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10px] text-[#475569] uppercase tracking-wider font-medium">
                  CLASSIFICATION AUDIT
                </span>
                <h2 className="text-lg font-semibold text-[#0F172A]">{file.filename}</h2>
              </div>
              <RiskBadge level={file.risk_level} size="lg" />
            </div>

            <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] flex items-start space-x-3 text-xs">
              <Info className="w-4 h-4 text-[#0369A1] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-[#0F172A]">Policy Rationale</p>
                <p className="text-[#475569] leading-relaxed text-[11px]">{getRiskExplanation(file.risk_level)}</p>
              </div>
            </div>

            {/* Detected Entity Counters */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-center">
                <p className="text-[10px] text-[#475569]">Aadhaar (40 pts)</p>
                <p className={`text-base font-semibold mt-1 ${aadhaarCount > 0 ? 'text-[#B91C1C]' : 'text-[#475569]'}`}>
                  {aadhaarCount}
                </p>
              </div>

              <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-center">
                <p className="text-[10px] text-[#475569]">PAN Card (30 pts)</p>
                <p className={`text-base font-semibold mt-1 ${panCount > 0 ? 'text-[#B91C1C]' : 'text-[#475569]'}`}>
                  {panCount}
                </p>
              </div>

              <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-center">
                <p className="text-[10px] text-[#475569]">Phone (10 pts)</p>
                <p className={`text-base font-semibold mt-1 ${phoneCount > 0 ? 'text-[#92400E]' : 'text-[#475569]'}`}>
                  {phoneCount}
                </p>
              </div>

              <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-center">
                <p className="text-[10px] text-[#475569]">Email (10 pts)</p>
                <p className={`text-base font-semibold mt-1 ${emailCount > 0 ? 'text-[#166534]' : 'text-[#475569]'}`}>
                  {emailCount}
                </p>
              </div>
            </div>
          </div>

          {/* View Mode Toolbar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-1 bg-white border border-[#E2E8F0] p-1 rounded-xl text-xs">
              <button
                onClick={() => setViewMode('side-by-side')}
                className={`px-3 py-1.5 rounded-lg transition-colors font-medium ${
                  viewMode === 'side-by-side' ? 'bg-[#0F766E] text-white' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Side-by-Side Dual View
              </button>
              <button
                onClick={() => setViewMode('original')}
                className={`px-3 py-1.5 rounded-lg transition-colors font-medium ${
                  viewMode === 'original' ? 'bg-[#0F766E] text-white' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Vault Original Only
              </button>
              <button
                onClick={() => setViewMode('masked')}
                className={`px-3 py-1.5 rounded-lg transition-colors font-medium ${
                  viewMode === 'masked' ? 'bg-[#0F766E] text-white' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Masked Version Only
              </button>
            </div>

            <Link
              to={`/shares?file=${file.id}`}
              className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-medium text-xs transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share Masked Copy</span>
            </Link>
          </div>

          {/* Main Inspection Canvas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            
            {/* Left Canvas: Vault Original */}
            {(viewMode === 'side-by-side' || viewMode === 'original') && (
              <div className={`cyber-panel rounded-2xl p-5 space-y-3 ${viewMode === 'original' ? 'md:col-span-2' : ''}`}>
                <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                  <span className="text-xs font-semibold text-[#92400E] flex items-center space-x-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#92400E]" />
                    <span>AUTHENTICATED OWNER ORIGINAL (PRIVATE)</span>
                  </span>
                  <span className="text-[10px] text-[#475569]">Zero Public Exposure</span>
                </div>

                <div className="bg-[#F8FAFC] rounded-xl p-2 border border-[#E2E8F0] flex items-center justify-center min-h-[360px] max-h-[520px] overflow-hidden">
                  <AuthenticatedImage
                    fileId={file.id}
                    variant="original"
                    alt="Original Document"
                    className="max-h-[500px] w-full object-contain rounded-lg"
                  />
                </div>
              </div>
            )}

            {/* Right Canvas: Redacted Protected Image */}
            {(viewMode === 'side-by-side' || viewMode === 'masked') && (
              <div className={`cyber-panel rounded-2xl p-5 space-y-3 border-[#CCFBF1] ${viewMode === 'masked' ? 'md:col-span-2' : ''}`}>
                <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                  <span className="text-xs font-semibold text-[#166534] flex items-center space-x-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#166534]" />
                    <span>OPAQUE REDACTED COPY (SHARE-SAFE)</span>
                  </span>
                  <span className="text-[10px] text-[#0F766E] font-medium">Solid #000000 Pixel Burn</span>
                </div>

                <div className="bg-[#F8FAFC] rounded-xl p-2 border border-[#E2E8F0] flex items-center justify-center min-h-[360px] max-h-[520px] overflow-hidden">
                  {file.storage_path_masked ? (
                    <AuthenticatedImage
                      fileId={file.id}
                      variant="masked"
                      alt="Redacted Document"
                      className="max-h-[500px] w-full object-contain rounded-lg"
                    />
                  ) : (
                    <p className="text-xs text-[#475569]">No masked version required (Clean document).</p>
                  )}
                </div>
              </div>
            )}

          </div>

        </div>
      )}

    </div>
  );
}
