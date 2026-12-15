import React, { useState, useEffect } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { 
  Files, 
  Trash2, 
  Share2, 
  ScanEye, 
  Shield, 
  FileImage, 
  Search,
  Filter,
  LayoutGrid,
  List,
  UploadCloud,
  Eye,
  Calendar,
  HardDrive
} from 'lucide-react';
import { api } from '../services/api';
import RiskBadge from '../components/RiskBadge';
import AuthenticatedImage from '../components/AuthenticatedImage';

export default function MyFiles({ files = [], onRefresh }) {
  const outletCtx = useOutletContext() || {};
  const [filterRisk, setFilterRisk] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState(outletCtx.searchQuery || '');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'

  useEffect(() => {
    if (typeof outletCtx.searchQuery === 'string') {
      setSearchTerm(outletCtx.searchQuery);
    }
  }, [outletCtx.searchQuery]);

  const handleDelete = async (fileId) => {
    if (!window.confirm('Are you sure you want to delete this file and all its masked copies? This action is permanent.')) return;
    try {
      await api.deleteFile(fileId);
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err.message || 'Delete operation failed');
    }
  };

  const filteredFiles = files.filter(f => {
    if (filterRisk === 'HIGH' && f.risk_level !== 'HIGH') return false;
    if (filterRisk === 'MEDIUM' && f.risk_level !== 'MEDIUM') return false;
    if (filterRisk === 'LOW' && f.risk_level !== 'LOW') return false;
    if (filterRisk === 'CLEAN' && (f.risk_level && f.risk_level !== 'NONE')) return false;

    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const matchesName = (f.filename || '').toLowerCase().includes(q);
      const matchesRisk = (f.risk_level || '').toLowerCase().includes(q);
      if (!matchesName && !matchesRisk) return false;
    }
    return true;
  });

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#E2E8F0]">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD]">
              SECURE DRIVE
            </span>
            <span className="text-[#475569] text-xs">• Encrypted Tenant Isolation</span>
          </div>
          <h1 className="text-2xl font-semibold text-[#0F766E] tracking-tight flex items-center space-x-2.5 mt-1">
            <Files className="w-6 h-6 text-[#0F766E]" />
            <span>Vault Files & Cloud Drive</span>
          </h1>
          <p className="text-xs text-[#475569] mt-1">
            Private object storage. Pristine originals are sealed in your enclave; only server-masked versions are provisioned for external transfer.
          </p>
        </div>

        <Link
          to="/upload"
          className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-medium text-xs transition-colors shrink-0 self-start md:self-auto"
        >
          <UploadCloud className="w-4 h-4 text-white" />
          <span>Upload Document</span>
        </Link>
      </div>

      {/* Filter and View Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter files by name..."
            className="w-full pl-9 pr-4 py-2 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20"
          />
        </div>

        {/* Risk Filter Tabs & View Toggle */}
        <div className="flex items-center space-x-2 self-end sm:self-auto">
          <div className="flex items-center space-x-1 bg-white border border-[#E2E8F0] p-1 rounded-xl text-xs">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'HIGH', label: 'High' },
              { id: 'MEDIUM', label: 'Med' },
              { id: 'LOW', label: 'Low' },
              { id: 'CLEAN', label: 'Clean' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterRisk(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  filterRisk === tab.id
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center bg-white border border-[#E2E8F0] p-1 rounded-xl">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'grid' ? 'bg-[#F0FDFA] text-[#0F766E]' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
              title="Grid View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'list' ? 'bg-[#F0FDFA] text-[#0F766E]' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Files Display */}
      {filteredFiles.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] shadow-sm rounded-2xl p-12 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center">
            <Files className="w-8 h-8 text-[#475569]" />
          </div>
          <div className="max-w-sm mx-auto">
            <p className="text-base font-semibold text-[#0F172A]">No Matching Documents</p>
            <p className="text-xs text-[#475569] mt-1">
              {files.length === 0
                ? "Your encrypted vault has no uploaded files yet. Upload a JPG or PNG identity document to begin."
                : "No files match your current search and risk filters."}
            </p>
          </div>
          {files.length === 0 && (
            <Link
              to="/upload"
              className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-medium transition-colors"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Upload Document</span>
            </Link>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* Grid View */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredFiles.map((file) => {
            const d = file.detected_info || {};
            const aadhaar = d.aadhaar ?? d.aadhaar_count ?? d.count_aadhaar ?? 0;
            const pan = d.pan ?? d.pan_count ?? d.count_pan ?? 0;
            const phone = d.phone ?? d.phone_count ?? d.count_phone ?? 0;
            const email = d.email ?? d.email_count ?? d.count_email ?? 0;

            return (
              <div
                key={file.id}
                className="bg-white border border-[#E2E8F0] shadow-sm hover:border-[#CBD5E1] rounded-2xl overflow-hidden flex flex-col justify-between group transition-colors"
              >
                {/* Image Preview Canvas */}
                <div className="h-44 bg-[#F8FAFC] p-2 relative overflow-hidden border-b border-[#E2E8F0]">
                  <AuthenticatedImage
                    fileId={file.id}
                    variant={file.storage_path_masked ? 'masked' : 'original'}
                    alt={file.filename}
                    className="w-full h-full object-contain rounded-lg transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute top-3 left-3">
                    <RiskBadge level={file.risk_level} size="sm" />
                  </div>
                  <div className="absolute top-3 right-3 px-1.5 py-0.5 rounded text-[9px] font-medium bg-white text-[#0369A1] border border-[#E2E8F0]">
                    {file.mime_type?.split('/')[1]?.toUpperCase() || 'IMAGE'}
                  </div>
                </div>

                {/* File Details */}
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-xs font-semibold text-[#0F172A] truncate group-hover:text-[#0369A1] transition-colors" title={file.filename}>
                      {file.filename}
                    </h3>
                    <div className="flex items-center space-x-2 text-[10px] text-[#475569] mt-1">
                      <span>{(file.size_bytes / 1024).toFixed(0)} KB</span>
                      <span>•</span>
                      <span>{new Date(file.uploaded_at).toLocaleDateString()}</span>
                    </div>

                    {/* Detected PII Badges */}
                    <div className="flex flex-wrap gap-1 mt-2.5">
                      {aadhaar > 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]">
                          Aadhaar ({aadhaar})
                        </span>
                      )}
                      {pan > 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]">
                          PAN ({pan})
                        </span>
                      )}
                      {phone > 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                          Phone ({phone})
                        </span>
                      )}
                      {email > 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0]">
                          Email ({email})
                        </span>
                      )}
                      {aadhaar === 0 && pan === 0 && phone === 0 && email === 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] text-[#475569] bg-[#F1F5F9] border border-[#E2E8F0]">
                          Clean
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions Toolbar */}
                  <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between">
                    <div className="flex items-center space-x-1.5">
                      <Link
                        to={`/privacy-analysis?file=${file.id}`}
                        className="px-2.5 py-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-[11px] font-medium border border-[#E2E8F0] inline-flex items-center space-x-1 transition-colors"
                      >
                        <ScanEye className="w-3.5 h-3.5 text-[#0F766E]" />
                        <span>DLP</span>
                      </Link>

                      <Link
                        to={`/shares?file=${file.id}`}
                        className="px-2.5 py-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-[11px] font-medium border border-[#E2E8F0] inline-flex items-center space-x-1 transition-colors"
                      >
                        <Share2 className="w-3.5 h-3.5 text-[#0369A1]" />
                        <span>Share</span>
                      </Link>
                    </div>

                    <button
                      onClick={() => handleDelete(file.id)}
                      className="p-1.5 rounded-lg text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors"
                      title="Delete document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List View */
        <div className="bg-white rounded-2xl overflow-hidden border border-[#E2E8F0] shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] text-[10px] uppercase text-[#475569] border-b border-[#E2E8F0]">
              <tr>
                <th className="p-4 font-semibold">Document</th>
                <th className="p-4 font-semibold">Risk Classification</th>
                <th className="p-4 font-semibold">Detected PII</th>
                <th className="p-4 font-semibold">File Size</th>
                <th className="p-4 font-semibold">Ingestion Date</th>
                <th className="p-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredFiles.map((file) => (
                <tr key={file.id} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="p-4 flex items-center space-x-3">
                    <div className="w-9 h-9 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                      <AuthenticatedImage
                        fileId={file.id}
                        variant={file.storage_path_masked ? 'masked' : 'original'}
                        alt={file.filename}
                        className="w-full h-full object-cover rounded"
                      />
                    </div>
                    <span className="font-medium text-[#0F172A] truncate max-w-xs">{file.filename}</span>
                  </td>
                  <td className="p-4">
                    <RiskBadge level={file.risk_level} size="sm" />
                  </td>
                  <td className="p-4 text-[#475569] text-[11px]">
                    {Object.values(file.detected_info || {}).reduce((a, b) => a + (typeof b === 'number' ? b : 0), 0)} entities
                  </td>
                  <td className="p-4 text-[#475569] text-[11px]">
                    {(file.size_bytes / 1024).toFixed(0)} KB
                  </td>
                  <td className="p-4 text-[#475569] text-[11px]">
                    {new Date(file.uploaded_at).toLocaleDateString()}
                  </td>
                  <td className="p-4 text-right space-x-2">
                    <Link
                      to={`/privacy-analysis?file=${file.id}`}
                      className="inline-flex p-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F766E] border border-[#E2E8F0]"
                      title="Inspect DLP"
                    >
                      <ScanEye className="w-3.5 h-3.5" />
                    </Link>
                    <Link
                      to={`/shares?file=${file.id}`}
                      className="inline-flex p-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0369A1] border border-[#E2E8F0]"
                      title="Create Share"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </Link>
                    <button
                      onClick={() => handleDelete(file.id)}
                      className="p-1.5 rounded-lg text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEE2E2]"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

    </div>
  );
}
