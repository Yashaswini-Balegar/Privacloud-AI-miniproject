import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  UploadCloud, 
  FileImage, 
  AlertTriangle, 
  CheckCircle2, 
  ScanEye, 
  ArrowRight, 
  Loader2, 
  ShieldCheck, 
  X,
  FileCheck2,
  HardDrive,
  Lock,
  Layers,
  Sparkles,
  Eye,
  Share2,
  Info,
  ShieldAlert
} from 'lucide-react';
import { api } from '../services/api';
import RiskBadge from '../components/RiskBadge';
import AuthenticatedImage from '../components/AuthenticatedImage';

export default function UploadScan({ onUploadComplete, quota, files = [] }) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [scanStep, setScanStep] = useState(''); // 'uploading' | 'preprocessing' | 'ocr' | 'redacting' | 'completed'
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const [scanResult, setScanResult] = useState(null);

  const navigate = useNavigate();

  const totalStoredBytes = quota?.used_bytes !== undefined ? quota.used_bytes : files.reduce((acc, f) => acc + (f.size_bytes || 0), 0);
  const usedBytes = totalStoredBytes;
  const maxBytes = quota?.total_bytes || (10 * 1024 * 1024 * 1024); // 10 GB

  const formatBytes = (bytes) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  const usedFormatted = formatBytes(totalStoredBytes);
  const totalFormatted = formatBytes(maxBytes);
  const percentUsed = Math.min(100, (totalStoredBytes / maxBytes) * 100).toFixed(1);
  const remainingFormatted = formatBytes(Math.max(0, maxBytes - totalStoredBytes));

  const validateAndSelectFile = (file) => {
    setError(null);
    setScanResult(null);

    // 1. Strict validation: JPG, JPEG, PNG only
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    const validExtensions = /\.(jpe?g|png)$/i;

    if (!validTypes.includes(file.type.toLowerCase()) && !validExtensions.test(file.name)) {
      setError('Unsupported File Format: Only JPG, JPEG, and PNG images are accepted. PDF documents are strictly rejected to eliminate hidden vector text risks.');
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }

    // 2. Strict 25 MB limit
    if (file.size > 25 * 1024 * 1024) {
      setError(`File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds the 25.0 MB maximum allowed limit.`);
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }

    // 3. Strict 10 GB user quota
    if (usedBytes + file.size > maxBytes) {
      setError(`Storage Limit Exceeded: Uploading this file would exceed your ${totalFormatted} vault quota.`);
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }

    setSelectedFile(file);

    // Generate local preview
    const reader = new FileReader();
    reader.onload = () => setPreviewUrl(reader.result);
    reader.readAsDataURL(file);
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSelectFile(e.dataTransfer.files[0]);
    }
  };

  const handleUploadAndScan = async () => {
    if (!selectedFile) return;

    try {
      setUploading(true);
      setError(null);
      setProgress(15);
      setScanStep('uploading');

      // Upload file to encrypted vault
      const formData = new FormData();
      formData.append('file', selectedFile);
      const uploadRes = await api.uploadFile(formData);
      const uploadedFile = uploadRes.file;

      setProgress(45);
      setScanStep('ocr');

      // Execute OCR and automatic redaction
      const scanRes = await api.scanFile(uploadedFile.id);

      setProgress(100);
      setScanStep('completed');
      setScanResult({
        file: scanRes.file,
        scan: scanRes.scan
      });
      if (onUploadComplete) onUploadComplete();

    } catch (err) {
      console.error(err);
      setError(err.message || 'Scanning pipeline failed. Please ensure the image is clear and valid.');
    } finally {
      setUploading(false);
    }
  };

  const resetSelection = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setScanResult(null);
    setError(null);
    setProgress(0);
    setScanStep('');
  };

  const d = scanResult?.file?.detected_info || {};
  const aadhaarCount = d.aadhaar ?? d.aadhaar_count ?? d.count_aadhaar ?? 0;
  const panCount = d.pan ?? d.pan_count ?? d.count_pan ?? 0;
  const phoneCount = d.phone ?? d.phone_count ?? d.count_phone ?? 0;
  const emailCount = d.email ?? d.email_count ?? d.count_email ?? 0;
  const totalPii = aadhaarCount + panCount + phoneCount + emailCount;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      
      {/* Workspace Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#E2E8F0]">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
              PIPELINE INGESTION
            </span>
            <span className="text-[#475569] text-xs">• Air-Gapped Scanning</span>
          </div>
          <h1 className="text-2xl font-semibold text-[#0F766E] tracking-tight flex items-center space-x-2.5 mt-1">
            <UploadCloud className="w-6 h-6 text-[#0F766E]" />
            <span>Document Upload & Privacy Engine</span>
          </h1>
          <p className="text-xs text-[#475569] mt-1 max-w-2xl">
            Ingest identity documents (Aadhaar, PAN, utility records) into your encrypted vault. Our automated Tesseract.js OCR and Sharp engine extracts coordinates, applies strict risk classification, and permanently bakes opaque masks over detected PII.
          </p>
        </div>

        {/* Compact Quota & Format Ribbon */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <div className="px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] flex items-center space-x-1.5 text-[#0F172A]">
            <span className="w-2 h-2 rounded-full bg-[#0369A1]" />
            <span>JPG / PNG only</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] flex items-center space-x-1.5 text-[#0F172A]">
            <span className="w-2 h-2 rounded-full bg-[#0F766E]" />
            <span>Max: 25.0 MB</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] flex items-center space-x-2 text-[#0F766E]">
            <HardDrive className="w-3.5 h-3.5 text-[#0F766E]" />
            <span className="font-semibold">{usedFormatted} / {totalFormatted} Used</span>
            <span className="text-[10px] text-[#475569]">({remainingFormatted} Free)</span>
          </div>
        </div>
      </div>

      {/* Error Alert Notice */}
      {error && (
        <div className="p-4 bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] text-xs rounded-2xl flex items-start space-x-3 shadow-sm">
          <AlertTriangle className="w-5 h-5 shrink-0 text-[#B91C1C] mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold text-[#B91C1C]">Security Ingestion Notice</p>
            <p className="mt-0.5 text-[#7F1D1D] leading-relaxed">{error}</p>
          </div>
          <button onClick={() => setError(null)} className="text-[#B91C1C] hover:text-[#7F1D1D]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Balanced 2-Column Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* LEFT COLUMN: Ingestion Dropzone & Selection (5 or 6 cols) */}
        <div className="lg:col-span-6 space-y-4">
          
          {!selectedFile ? (
            /* Empty State Dropzone */
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              className={`cyber-panel rounded-2xl p-8 text-center transition-colors cursor-pointer relative group overflow-hidden border-2 border-dashed ${
                dragActive 
                  ? 'border-[#0369A1] bg-[#F0FDFA]'
                  : 'border-[#CBD5E1] hover:border-[#0F766E] hover:bg-[#F8FAFC]'
              }`}
            >
              <input
                type="file"
                id="file-upload-input"
                accept="image/jpeg,image/png,image/jpg"
                onClick={(e) => { e.target.value = null; }}
                onChange={(e) => e.target.files && e.target.files[0] && validateAndSelectFile(e.target.files[0])}
                className="hidden"
              />

              <label htmlFor="file-upload-input" className="cursor-pointer block space-y-4">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-[#F0FDFA] border border-[#CCFBF1] flex items-center justify-center">
                  <UploadCloud className="w-8 h-8 text-[#0F766E]" />
                </div>

                <div>
                  <h3 className="text-base font-semibold text-[#0F172A] tracking-tight">
                    Drag & Drop Document Image
                  </h3>
                  <p className="text-xs text-[#475569] mt-1 max-w-sm mx-auto">
                    Select a high-resolution identity photo or document scan. Images are streamed to secure memory and parsed locally.
                  </p>
                </div>

                <div className="pt-2">
                  <span className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-medium text-xs transition-colors">
                    <FileImage className="w-4 h-4 text-white" />
                    <span>Browse Local Files</span>
                  </span>
                </div>

                <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-center space-x-4 text-[10px] text-[#475569]">
                  <span className="flex items-center space-x-1">
                    <CheckCircle2 className="w-3 h-3 text-[#166534]" />
                    <span>JPG, JPEG, PNG</span>
                  </span>
                  <span>•</span>
                  <span>Up to 25 MB</span>
                  <span>•</span>
                  <span>Zero-Plaintext</span>
                </div>
              </label>
            </div>
          ) : (
            /* Selected File Preview & Ingestion Card */
            <div className="cyber-panel-elevated rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <span className="text-xs font-semibold text-[#0F766E] flex items-center space-x-1.5">
                  <FileCheck2 className="w-4 h-4 text-[#0F766E]" />
                  <span>DOCUMENT STAGED FOR INGESTION</span>
                </span>
                {!uploading && (
                  <button
                    onClick={resetSelection}
                    className="p-1 text-[#475569] hover:text-[#B91C1C] rounded-lg hover:bg-[#FEE2E2] transition-colors"
                    title="Deselect file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Thumbnail and Meta */}
              <div className="flex items-start space-x-4">
                <div className="w-24 h-24 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] overflow-hidden shrink-0 flex items-center justify-center p-1 relative">
                  {previewUrl ? (
                    <img src={previewUrl} alt="Preview" className="w-full h-full object-cover rounded-lg" />
                  ) : (
                    <FileImage className="w-8 h-8 text-[#475569]" />
                  )}
                  <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded text-[8px] font-medium bg-white text-[#0F766E] border border-[#E2E8F0]">
                    {selectedFile.type.split('/')[1]?.toUpperCase()}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-semibold text-[#0F172A] truncate" title={selectedFile.name}>
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-[#475569]">
                    {(selectedFile.size / 1024).toFixed(1)} KB • {selectedFile.type || 'image/jpeg'}
                  </p>
                  <div className="pt-2 flex items-center space-x-2 text-[10px] text-[#166534] font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Memory buffered • Isolated sandbox</span>
                  </div>
                </div>
              </div>

              {/* Progress Bar during Scanning */}
              {uploading && (
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#0F172A] flex items-center space-x-1.5">
                      <Loader2 className="w-3.5 h-3.5 text-[#0F766E] animate-spin" />
                      <span>
                        {scanStep === 'uploading' && 'Streaming file to private storage...'}
                        {scanStep === 'ocr' && 'Extracting text coordinates (Tesseract.js)...'}
                        {scanStep === 'redacting' && 'Baking opaque pixel masks (Sharp)...'}
                        {scanStep === 'completed' && 'DLP Scan complete!'}
                      </span>
                    </span>
                    <span className="text-[#0F766E] font-semibold">{progress}%</span>
                  </div>

                  <div className="w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0F766E] transition-all duration-300 rounded-full"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Execution CTA Buttons */}
              {!uploading && !scanResult && (
                <div className="pt-2 flex items-center space-x-3">
                  <button
                    onClick={handleUploadAndScan}
                    className="flex-1 inline-flex items-center justify-center space-x-2 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-medium text-xs transition-colors"
                  >
                    <ScanEye className="w-4 h-4 text-white" />
                    <span>Execute Privacy Scan & Redaction</span>
                  </button>

                  <button
                    onClick={resetSelection}
                    className="px-4 py-3 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] font-medium text-xs border border-[#E2E8F0] transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {scanResult && (
                <button
                  onClick={resetSelection}
                  className="w-full py-2.5 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] font-medium text-xs border border-[#E2E8F0] transition-colors"
                >
                  Upload Another Document
                </button>
              )}
            </div>
          )}

          {/* Compliance & Privacy Guarantees */}
          <div className="p-4 rounded-xl bg-white border border-[#E2E8F0] text-xs text-[#475569] space-y-2 shadow-sm">
            <div className="flex items-center space-x-1.5 text-[#0F172A] font-semibold text-[11px]">
              <Lock className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Zero-Plaintext Guarantee</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              Extracted sensitive credentials (Aadhaar, PAN, phone, email) exist only in volatile server memory during OCR processing. No plaintext values are ever saved to database tables or application logs.
            </p>
          </div>

          {/* Stored Vault Status & Inventory Card */}
          <div className="p-4 rounded-xl bg-white border border-[#E2E8F0] text-xs space-y-3.5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[#0F172A] font-semibold text-[11px] flex items-center space-x-1.5">
                <HardDrive className="w-3.5 h-3.5 text-[#0F766E]" />
                <span>Vault Storage Meter</span>
              </span>
              <span className="text-[#0F766E] font-semibold text-[11px]">
                {usedFormatted} / {totalFormatted} ({percentUsed}%)
              </span>
            </div>

            {/* Storage Progress Bar */}
            <div className="w-full bg-[#E2E8F0] h-2.5 rounded-full overflow-hidden">
              <div 
                className="h-full bg-[#0F766E] rounded-full transition-all duration-500"
                style={{ width: `${Math.max(2, parseFloat(percentUsed))}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#475569]">
              <span className="text-[#166534] font-medium">✓ {files.length} Documents in Vault</span>
              <Link to="/files" className="text-[#0369A1] hover:text-[#075985] font-medium transition-colors inline-flex items-center space-x-1">
                <span>View Drive</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            {files.length > 0 && (
              <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5">
                <span className="text-[10px] text-[#475569] uppercase tracking-wider block font-medium">Recent Stored Files:</span>
                {files.slice(0, 3).map((f) => (
                  <div key={f.id} className="flex items-center justify-between p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[11px]">
                    <span className="text-[#0F172A] truncate max-w-[170px]" title={f.filename}>{f.filename}</span>
                    <div className="flex items-center space-x-2 shrink-0">
                      <span className="text-[#475569] text-[10px]">{(f.size_bytes / 1024).toFixed(0)} KB</span>
                      <RiskBadge level={f.risk_level} size="sm" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* RIGHT COLUMN: Results OR Engine Specifications (6 or 7 cols) */}
        <div className="lg:col-span-6 space-y-4">
          
          {scanResult ? (
            /* Structured Scan Results Card (Reference 4) */
            <div className="cyber-panel-elevated rounded-2xl p-6 space-y-6">
              
              {/* Header with Risk Badge */}
              <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
                <div>
                  <span className="text-[10px] font-medium text-[#475569] uppercase tracking-wider">
                    DLP Security Assessment
                  </span>
                  <h3 className="text-base font-semibold text-[#0F172A] mt-0.5">
                    {scanResult.file.filename}
                  </h3>
                </div>
                <RiskBadge level={scanResult.file.risk_level} size="lg" />
              </div>

              {/* Storage Confirmation Banner */}
              <div className="p-3 bg-[#DCFCE7] border border-[#BBF7D0] rounded-xl flex items-center justify-between text-xs text-[#166534]">
                <div className="flex items-center space-x-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0" />
                  <span className="truncate"><strong>Stored in Vault:</strong> "{scanResult.file.filename}" is safely saved.</span>
                </div>
                <Link
                  to="/files"
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#F0FDFA] text-[#0F766E] border border-[#BBF7D0] text-[10px] font-medium transition-colors inline-flex items-center space-x-1 shrink-0 ml-2"
                >
                  <span>My Files ({files.length}) &rarr;</span>
                </Link>
              </div>

              {/* Detected Entity Counters */}
              <div>
                <p className="text-xs font-medium text-[#475569] mb-2.5 flex items-center justify-between">
                  <span>DETECTED SENSITIVE ENTITIES</span>
                  <span className="text-[#0F766E] font-semibold">{totalPii} Found</span>
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-center">
                    <p className="text-[10px] text-[#475569]">Aadhaar</p>
                    <p className={`text-base font-semibold mt-1 ${aadhaarCount > 0 ? 'text-[#B91C1C]' : 'text-[#475569]'}`}>
                      {aadhaarCount}
                    </p>
                    <span className="text-[9px] text-[#475569]">40 pts • High</span>
                  </div>

                  <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-center">
                    <p className="text-[10px] text-[#475569]">PAN Card</p>
                    <p className={`text-base font-semibold mt-1 ${panCount > 0 ? 'text-[#B91C1C]' : 'text-[#475569]'}`}>
                      {panCount}
                    </p>
                    <span className="text-[9px] text-[#475569]">30 pts • High</span>
                  </div>

                  <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-center">
                    <p className="text-[10px] text-[#475569]">Phone</p>
                    <p className={`text-base font-semibold mt-1 ${phoneCount > 0 ? 'text-[#92400E]' : 'text-[#475569]'}`}>
                      {phoneCount}
                    </p>
                    <span className="text-[9px] text-[#475569]">10 pts • Med</span>
                  </div>

                  <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-center">
                    <p className="text-[10px] text-[#475569]">Email</p>
                    <p className={`text-base font-semibold mt-1 ${emailCount > 0 ? 'text-[#166534]' : 'text-[#475569]'}`}>
                      {emailCount}
                    </p>
                    <span className="text-[9px] text-[#475569]">10 pts • Low</span>
                  </div>
                </div>
              </div>

              {/* Side-by-Side Dual Previews (Original vs Masked) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#0F172A] font-medium flex items-center space-x-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#0F766E]" />
                    <span>Redaction Visual Inspection</span>
                  </span>
                  <span className="text-[10px] text-[#166534] font-medium flex items-center space-x-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Permanent Pixel Burn</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* Original (Authenticated Owner Only) */}
                  <div className="p-2.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-[#475569]">
                      <span>Vault Original</span>
                      <span className="text-[#92400E] font-medium">Owner Only</span>
                    </div>
                    <div className="h-32 bg-white rounded-lg overflow-hidden flex items-center justify-center border border-[#E2E8F0]">
                      <AuthenticatedImage
                        fileId={scanResult.file.id}
                        variant="original"
                        localSrc={previewUrl}
                        alt="Vault Original Document" 
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>

                  {/* Redacted or Clean (Public Safe Copy) */}
                  <div className="p-2.5 bg-[#F0FDFA] rounded-xl border border-[#CCFBF1] space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-[#475569]">
                      <span>{scanResult.file.storage_path_masked ? 'Protected Masked Copy' : 'Verified Clean Copy'}</span>
                      <span className="text-[#166534] font-medium">
                        {scanResult.file.storage_path_masked ? 'Share Safe (Redacted)' : 'Share Safe (Clean)'}
                      </span>
                    </div>
                    <div className="h-32 bg-white rounded-lg overflow-hidden flex items-center justify-center border border-[#E2E8F0]">
                      <AuthenticatedImage
                        fileId={scanResult.file.id}
                        variant={scanResult.file.storage_path_masked ? 'masked' : 'original'}
                        localSrc={scanResult.file.storage_path_masked ? null : previewUrl}
                        fallbackSrc={previewUrl}
                        alt={scanResult.file.storage_path_masked ? "Protected Masked Copy" : "Verified Clean Copy"}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
                <Link
                  to={`/shares?file=${scanResult.file.id}`}
                  className="w-full sm:flex-1 inline-flex items-center justify-center space-x-2 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-medium text-xs transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Create 1-to-1 Secure Share</span>
                </Link>

                <Link
                  to={`/privacy-analysis?file=${scanResult.file.id}`}
                  className="w-full sm:w-auto px-4 py-3 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] font-medium text-xs border border-[#E2E8F0] inline-flex items-center justify-center space-x-1.5 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5 text-[#0369A1]" />
                  <span>Full DLP Review</span>
                </Link>
              </div>

            </div>
          ) : (
            /* Idle State: Privacy Engine Architecture Specifications */
            <div className="cyber-panel rounded-2xl p-6 space-y-5">
              <div className="flex items-center space-x-2 pb-3 border-b border-[#E2E8F0]">
                <ShieldAlert className="w-4 h-4 text-[#0F766E]" />
                <h3 className="text-sm font-semibold text-[#0F766E] tracking-tight">
                  Automated Security Engine Protocol
                </h3>
              </div>

              {/* Detection Specs */}
              <div className="space-y-3">
                <p className="text-xs text-[#475569] leading-relaxed">
                  PrivaCloud AI applies automated OCR pattern discovery and deterministic regular expression scanning to reduce document credential exposure:
                </p>

                <div className="space-y-2">
                  <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] flex items-start space-x-3">
                    <span className="w-2 h-2 rounded-full bg-[#B91C1C] mt-1.5 shrink-0" />
                    <div className="text-xs">
                      <p className="font-semibold text-[#0F172A]">Aadhaar & PAN Identification</p>
                      <p className="text-[#475569] text-[11px] mt-0.5">
                        Detects 12-digit triple sequence (`w1 w2 w3`) and 10-character alphanumeric PAN (`[A-Z]{5}\d{4}[A-Z]`). Immediately sets <strong>HIGH RISK</strong> with a strict <strong>5-minute TTL</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] flex items-start space-x-3">
                    <span className="w-2 h-2 rounded-full bg-[#92400E] mt-1.5 shrink-0" />
                    <div className="text-xs">
                      <p className="font-semibold text-[#0F172A]">Phone & Contact Info</p>
                      <p className="text-[#475569] text-[11px] mt-0.5">
                        Matches 10-digit Indian mobile patterns. Assigns <strong>MEDIUM RISK</strong> with a <strong>10-minute TTL</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] flex items-start space-x-3">
                    <span className="w-2 h-2 rounded-full bg-[#166534] mt-1.5 shrink-0" />
                    <div className="text-xs">
                      <p className="font-semibold text-[#0F172A]">Email Address Neutralization</p>
                      <p className="text-[#475569] text-[11px] mt-0.5">
                        Matches RFC-compliant email strings. Assigns <strong>LOW RISK</strong> with a <strong>15-minute TTL</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Zero-Trust Processing Pipeline & Enclave Highlights */}
              <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#0F172A] font-medium flex items-center space-x-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" />
                    <span>Zero-Trust Processing Pipeline</span>
                  </span>
                  <span className="text-[10px] text-[#166534] font-medium">End-to-End Enclave</span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
                    <p className="text-[10px] text-[#0369A1] font-semibold">01. INGEST</p>
                    <p className="text-[10px] text-[#475569] mt-0.5">RAM Buffering</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
                    <p className="text-[10px] text-[#0F766E] font-semibold">02. OCR SCAN</p>
                    <p className="text-[10px] text-[#475569] mt-0.5">Regex DLP</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
                    <p className="text-[10px] text-[#166534] font-semibold">03. SHARE</p>
                    <p className="text-[10px] text-[#475569] mt-0.5">OTP + 1-Time Use</p>
                  </div>
                </div>

                <div className="pt-1 flex items-center justify-between text-[11px] text-[#475569]">
                  <span>Atomic Link Invalidation: <strong className="text-[#0F172A]">HTTP 410</strong></span>
                  <span className="text-[#0369A1] font-medium">Strict Cryptographic TTL</span>
                </div>
              </div>

            </div>
          )}

        </div>

      </div>

    </div>
  );
}
