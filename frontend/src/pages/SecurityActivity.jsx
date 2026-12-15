import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Search,
  Upload,
  Scan,
  FileCheck,
  Share2,
  KeyRound,
  CheckCircle2,
  XCircle,
  Download,
  Clock,
  AlertTriangle,
  Ban,
  RefreshCw,
  Lock,
  Trash2,
  Archive,
  RotateCcw,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  LogIn,
  UserPlus,
  CheckSquare,
  Square,
  X
} from 'lucide-react';
import { api } from '../services/api';

export default function SecurityActivity() {
  // Dual-Layer Mode: 'personal' (Layer 1) | 'protected' (Layer 2)
  const [layer, setLayer] = useState('personal');
  const [personalView, setPersonalView] = useState('active'); // 'active' | 'archived'

  const [events, setEvents] = useState([]);
  const [counts, setCounts] = useState({ active: 0, archived: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  // Preserved filters & search
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Multi-select for Layer 1 bulk actions
  const [selectedIds, setSelectedIds] = useState([]);

  // Confirmation modal state: { type: 'deleteOne'|'deleteBulk'|'clearHistory', eventId?, count?, scope? }
  const [confirmModal, setConfirmModal] = useState(null);

  useEffect(() => {
    setSelectedIds([]);
    loadEvents();
  }, [layer, personalView, categoryFilter, statusFilter]);

  const loadEvents = async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (categoryFilter !== 'ALL') params.append('category', categoryFilter);
      if (statusFilter !== 'ALL') params.append('event_status', statusFilter);

      if (layer === 'personal') {
        params.append('archived', personalView === 'archived' ? 'true' : 'false');
        const res = await api.getPersonalActivity(params.toString());
        setEvents(res.activities || []);
        setCounts(res.counts || { active: 0, archived: 0, total: 0 });
      } else {
        const res = await api.getProtectedAuditTrail(params.toString());
        setEvents(res.events || []);
      }
    } catch (e) {
      console.error(e);
      setError(e.message || 'Failed to load audit records.');
    } finally {
      setLoading(false);
    }
  };

  const showTempNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const filteredEvents = events.filter((e) => {
    if (search) {
      const s = search.toLowerCase();
      const matchType = (e.event_type || '').toLowerCase().includes(s);
      const matchCat = (e.event_category || '').toLowerCase().includes(s);
      const matchStatus = (e.event_status || '').toLowerCase().includes(s);
      const matchMeta = JSON.stringify(e.safe_metadata || {}).toLowerCase().includes(s);
      if (!matchType && !matchCat && !matchStatus && !matchMeta) return false;
    }
    return true;
  });

  const allVisibleSelected =
    filteredEvents.length > 0 && filteredEvents.every((e) => selectedIds.includes(e.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredEvents.map((e) => e.id));
    }
  };

  // Layer 1 Actions
  const handleArchiveOne = async (id) => {
    try {
      setActionLoading(true);
      await api.archivePersonalEvent(id);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      showTempNotice('Event archived to your Archived History.');
      await loadEvents();
    } catch (err) {
      setError(err.message || 'Failed to archive event.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRestoreOne = async (id) => {
    try {
      setActionLoading(true);
      await api.restorePersonalEvent(id);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      showTempNotice('Event restored to your Active Personal History.');
      await loadEvents();
    } catch (err) {
      setError(err.message || 'Failed to restore event.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkArchive = async () => {
    if (selectedIds.length === 0) return;
    try {
      setActionLoading(true);
      const res = await api.bulkArchivePersonalEvents(selectedIds);
      setSelectedIds([]);
      showTempNotice(res.message || 'Selected events archived.');
      await loadEvents();
    } catch (err) {
      setError(err.message || 'Failed to archive selected events.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkRestore = async () => {
    if (selectedIds.length === 0) return;
    try {
      setActionLoading(true);
      const res = await api.bulkRestorePersonalEvents(selectedIds);
      setSelectedIds([]);
      showTempNotice(res.message || 'Selected events restored.');
      await loadEvents();
    } catch (err) {
      setError(err.message || 'Failed to restore selected events.');
    } finally {
      setActionLoading(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmModal) return;
    try {
      setActionLoading(true);
      setError(null);

      if (confirmModal.type === 'deleteOne') {
        const res = await api.deletePersonalEvent(confirmModal.eventId);
        setSelectedIds((prev) => prev.filter((x) => x !== confirmModal.eventId));
        showTempNotice(res.message || 'Personal activity event deleted.');
      } else if (confirmModal.type === 'deleteBulk') {
        const res = await api.bulkDeletePersonalEvents(selectedIds);
        setSelectedIds([]);
        showTempNotice(res.message || 'Selected personal activity events deleted.');
      } else if (confirmModal.type === 'clearHistory') {
        const res = await api.clearPersonalHistory(confirmModal.scope || 'all');
        setSelectedIds([]);
        showTempNotice(res.message || 'Personal activity history cleared.');
      }

      setConfirmModal(null);
      await loadEvents();
    } catch (err) {
      setError(err.message || 'Action failed.');
      setConfirmModal(null);
    } finally {
      setActionLoading(false);
    }
  };

  const handleExport = async (format) => {
    try {
      setActionLoading(true);
      setError(null);
      const params = new URLSearchParams();
      params.append('format', format);
      params.append('archived', personalView === 'archived' ? 'true' : 'false');
      if (categoryFilter !== 'ALL') params.append('category', categoryFilter);
      if (statusFilter !== 'ALL') params.append('event_status', statusFilter);
      if (search) params.append('search', search);

      const blob = await api.exportPersonalActivity(params.toString());
      const stamp = new Date().toISOString().slice(0, 10);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `privacloud-activity-${personalView}-${stamp}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      showTempNotice(`Exported your ${personalView} activity history as ${format.toUpperCase()}.`);
    } catch (err) {
      setError(err.message || `Failed to export ${format.toUpperCase()} report.`);
    } finally {
      setActionLoading(false);
    }
  };

  const getEventIcon = (type) => {
    switch (type) {
      case 'FILE_UPLOAD': return <Upload className="w-4 h-4 text-[#0369A1]" />;
      case 'FILE_DELETE': return <Trash2 className="w-4 h-4 text-[#B91C1C]" />;
      case 'SCAN_COMPLETED': return <Scan className="w-4 h-4 text-[#0F766E]" />;
      case 'MASK_CREATED': return <FileCheck className="w-4 h-4 text-[#166534]" />;
      case 'SHARE_CREATED': return <Share2 className="w-4 h-4 text-[#0369A1]" />;
      case 'SHARE_REVOKED': return <Ban className="w-4 h-4 text-[#B91C1C]" />;
      case 'OTP_REQUESTED': return <KeyRound className="w-4 h-4 text-[#92400E]" />;
      case 'OTP_VERIFIED': return <CheckCircle2 className="w-4 h-4 text-[#166534]" />;
      case 'OTP_REJECTED': return <XCircle className="w-4 h-4 text-[#B91C1C]" />;
      case 'DOWNLOAD_COMPLETED': return <Download className="w-4 h-4 text-[#0369A1]" />;
      case 'ACCESS_DENIED': return <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />;
      case 'LINK_EXPIRED': return <Clock className="w-4 h-4 text-[#475569]" />;
      case 'AUTH_LOGIN': return <LogIn className="w-4 h-4 text-[#0F766E]" />;
      case 'AUTH_SIGNUP': return <UserPlus className="w-4 h-4 text-[#166534]" />;
      case 'AUTH_FAILURE': return <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />;
      case 'PASSWORD_RESET_REQUESTED': return <KeyRound className="w-4 h-4 text-[#92400E]" />;
      case 'PASSWORD_RESET_COMPLETED':
      case 'PASSWORD_CHANGED': return <Lock className="w-4 h-4 text-[#166534]" />;
      case 'PASSWORD_RESET_FAILED':
      case 'PASSWORD_CHANGE_FAILED': return <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />;
      case 'AUDIT_EVENT_ARCHIVED': return <Archive className="w-4 h-4 text-[#92400E]" />;
      case 'AUDIT_EVENT_RESTORED': return <RotateCcw className="w-4 h-4 text-[#0F766E]" />;
      case 'AUDIT_EVENT_DELETED':
      case 'AUDIT_HISTORY_CLEARED': return <ShieldAlert className="w-4 h-4 text-[#B91C1C]" />;
      case 'AUDIT_EXPORTED': return <FileSpreadsheet className="w-4 h-4 text-[#0369A1]" />;
      default: return <ShieldAlert className="w-4 h-4 text-[#475569]" />;
    }
  };

  const categoryTabs = layer === 'personal'
    ? [
        { id: 'ALL', label: 'All Events' },
        { id: 'UPLOADS', label: 'Uploads' },
        { id: 'SCANS', label: 'Scans' },
        { id: 'SHARES', label: 'Shares' },
        { id: 'AUTH', label: 'Auth' }
      ]
    : [
        { id: 'ALL', label: 'All Events' },
        { id: 'UPLOADS', label: 'Uploads' },
        { id: 'SCANS', label: 'Scans' },
        { id: 'SHARES', label: 'Shares' },
        { id: 'AUTH', label: 'Auth' },
        { id: 'ADMIN', label: 'Audit Actions' }
      ];

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">

      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#E2E8F0]">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
              DUAL-LAYER AUDIT
            </span>
            <span className="text-[#475569] text-xs">
              • {layer === 'personal' ? 'Layer 1: Personal Activity History' : 'Layer 2: Protected Security Audit Trail'}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight flex items-center space-x-2.5 mt-1">
            <ShieldAlert className="w-6 h-6 text-[#0F766E]" />
            <span>Security Activity & Audit Trail</span>
          </h1>
          <p className="text-xs text-[#475569] mt-1">
            Manage your personal activity timeline (archive, restore, delete, clear, export) while security-critical evidence remains preserved in the immutable audit layer.
          </p>
        </div>

        <button
          onClick={loadEvents}
          disabled={loading}
          className="inline-flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors self-start md:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Audit Stream</span>
        </button>
      </div>

      {/* Dual-Layer Switcher & Layer 1 Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Layer 1 / Layer 2 Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-[#F1F5F9] border border-[#E2E8F0] p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setLayer('personal')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold transition-colors ${
                layer === 'personal'
                  ? 'bg-[#0F766E] text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A] hover:bg-white'
              }`}
            >
              Personal Activity History
            </button>
            <button
              type="button"
              onClick={() => setLayer('protected')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center space-x-1.5 transition-colors ${
                layer === 'protected'
                  ? 'bg-[#0F766E] text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A] hover:bg-white'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Protected Security Trail</span>
            </button>
          </div>

          {layer === 'personal' && (
            <div className="inline-flex items-center bg-white border border-[#E2E8F0] p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setPersonalView('active')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  personalView === 'active'
                    ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Active ({counts.active})
              </button>
              <button
                type="button"
                onClick={() => setPersonalView('archived')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors inline-flex items-center space-x-1 ${
                  personalView === 'archived'
                    ? 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Archive className="w-3 h-3" />
                <span>Archived ({counts.archived})</span>
              </button>
            </div>
          )}
        </div>

        {/* Layer 1 Export & Clear Controls */}
        {layer === 'personal' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExport('csv')}
              disabled={actionLoading}
              className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-medium transition-colors disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => handleExport('pdf')}
              disabled={actionLoading}
              className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-medium transition-colors disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5 text-[#0369A1]" />
              <span>Export PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmModal({ type: 'clearHistory', scope: 'all', count: counts.total })}
              disabled={actionLoading || counts.total === 0}
              className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-[#FEE2E2] hover:bg-[#FECACA] border border-[#FECACA] text-[#B91C1C] text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear My History</span>
            </button>
          </div>
        )}
      </div>

      {/* Layer 2 Read-Only Security Notice */}
      {layer === 'protected' && (
        <div className="p-4 rounded-2xl bg-[#F0FDFA] border border-[#CCFBF1] flex items-start space-x-3 text-xs">
          <ShieldCheck className="w-5 h-5 text-[#0F766E] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold text-[#0F766E]">Protected Security Audit Trail (Immutable Layer 2)</p>
            <p className="text-[#475569] leading-relaxed">
              Security-critical records (authentication, OTP challenges, uploads, redactions, shares, downloads, and audit actions) are preserved here independently of your Personal Activity History. Deleting or clearing personal history never removes evidence from this protected layer.
            </p>
          </div>
        </div>
      )}

      {/* Feedback Alerts */}
      {error && (
        <div className="p-3.5 bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] text-xs rounded-xl flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-[#B91C1C] hover:text-[#7F1D1D]"><X className="w-4 h-4" /></button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 bg-[#DCFCE7] border border-[#BBF7D0] text-[#166534] text-xs rounded-xl flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-[#166534]"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Filter and Search Bar (Preserved + Status Filter) */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search event type, status, metadata..."
              className="w-full pl-9 pr-4 py-2 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 font-medium"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="px-3 py-2 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] focus:outline-none focus:border-[#0369A1]"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILURE">FAILURE</option>
            <option value="WARNING">WARNING</option>
            <option value="INFO">INFO</option>
          </select>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center space-x-1 bg-[#F1F5F9] border border-[#E2E8F0] p-1 rounded-xl text-xs font-mono self-end lg:self-auto overflow-x-auto max-w-full">
          {categoryTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] ${
                categoryFilter === tab.id
                  ? 'bg-[#0F766E] text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A] hover:bg-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bulk Selection Bar (Layer 1 only) */}
      {layer === 'personal' && filteredEvents.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white border border-[#E2E8F0] rounded-xl text-xs">
          <button
            type="button"
            onClick={toggleSelectAll}
            className="inline-flex items-center space-x-2 text-[#0F172A] font-medium hover:text-[#0F766E]"
          >
            {allVisibleSelected ? (
              <CheckSquare className="w-4 h-4 text-[#0F766E]" />
            ) : (
              <Square className="w-4 h-4 text-[#475569]" />
            )}
            <span>{allVisibleSelected ? 'Deselect All' : `Select All (${filteredEvents.length})`}</span>
          </button>

          {selectedIds.length > 0 && (
            <div className="flex items-center space-x-2">
              <span className="text-[#475569] font-mono">{selectedIds.length} selected</span>
              {personalView === 'active' ? (
                <button
                  type="button"
                  onClick={handleBulkArchive}
                  disabled={actionLoading}
                  className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border border-[#FDE68A] font-medium"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive Selected</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleBulkRestore}
                  disabled={actionLoading}
                  className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#0F766E] border border-[#CCFBF1] font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Selected</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setConfirmModal({ type: 'deleteBulk', count: selectedIds.length })}
                disabled={actionLoading}
                className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#FEE2E2] hover:bg-[#FECACA] text-[#B91C1C] border border-[#FECACA] font-medium"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Timeline Stream */}
      <div className="cyber-panel rounded-2xl p-6">
        {filteredEvents.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#475569] font-mono space-y-2">
            <ShieldAlert className="w-8 h-8 mx-auto text-[#64748B]" />
            <p>
              {layer === 'personal' && personalView === 'archived'
                ? 'No archived activity events found.'
                : 'No audit events match your current filter parameters.'}
            </p>
          </div>
        ) : (
          <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-[1px] before:bg-[#E2E8F0]">
            {filteredEvents.map((evt) => {
              const Icon = getEventIcon(evt.event_type);
              const meta = evt.safe_metadata || {};
              const isSelected = selectedIds.includes(evt.id);

              return (
                <div key={evt.id} className="relative group">
                  {/* Timeline Dot */}
                  <div className="absolute -left-6 top-1 w-4 h-4 rounded-full bg-white border-2 border-[#0F766E] flex items-center justify-center">
                    <span className="w-1 h-1 rounded-full bg-[#0F766E]" />
                  </div>

                  {/* Event Card */}
                  <div className={`cyber-panel cyber-card-interactive rounded-xl p-4 space-y-2 ${isSelected ? 'border-[#0F766E] bg-[#F0FDFA]/40' : ''}`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        {layer === 'personal' && (
                          <button
                            type="button"
                            onClick={() => toggleSelect(evt.id)}
                            aria-label={`Select ${evt.event_type}`}
                            className="text-[#475569] hover:text-[#0F766E]"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-[#0F766E]" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        )}
                        {Icon}
                        <span className="font-bold font-mono text-[#0F172A] tracking-tight">
                          {evt.event_type}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[9px] font-mono bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]">
                          {evt.event_category || 'SECURITY'}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold ${
                          evt.event_status === 'SUCCESS' ? 'bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0]' :
                          evt.event_status === 'FAILURE' || evt.event_status === 'DENIED' || evt.event_status === 'REJECTED' ? 'bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]' :
                          evt.event_status === 'WARNING' ? 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]' :
                          'bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]'
                        }`}>
                          {evt.event_status}
                        </span>
                      </div>

                      <div className="flex items-center space-x-2 self-end sm:self-center">
                        <span className="text-[10px] text-[#475569] font-mono">
                          {new Date(evt.created_at).toLocaleString()}
                        </span>

                        {layer === 'personal' ? (
                          <div className="flex items-center space-x-1">
                            {personalView === 'active' ? (
                              <button
                                type="button"
                                onClick={() => handleArchiveOne(evt.id)}
                                disabled={actionLoading}
                                title="Archive event"
                                className="p-1.5 rounded-lg text-[#475569] hover:text-[#92400E] hover:bg-[#FEF3C7] transition-colors"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRestoreOne(evt.id)}
                                disabled={actionLoading}
                                title="Restore event"
                                className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setConfirmModal({ type: 'deleteOne', eventId: evt.id, eventType: evt.event_type })}
                              disabled={actionLoading}
                              title="Delete from personal history"
                              className="p-1.5 rounded-lg text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1] text-[9px] font-mono font-semibold">
                            <Lock className="w-2.5 h-2.5" />
                            <span>IMMUTABLE</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Metadata Chips */}
                    {Object.keys(meta).length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1 font-mono text-[10px]">
                        {Object.entries(meta).map(([key, val]) => (
                          <span
                            key={key}
                            className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A]"
                          >
                            <span className="text-[#475569]">{key}:</span> {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation Modal for Delete / Clear Actions */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/50">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start space-x-3">
              <div className="p-2.5 bg-[#FEE2E2] text-[#B91C1C] rounded-xl border border-[#FECACA] shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {confirmModal.type === 'clearHistory'
                    ? 'Clear Personal Activity History?'
                    : confirmModal.type === 'deleteBulk'
                    ? `Delete ${confirmModal.count} Selected Event(s)?`
                    : 'Delete Personal Activity Event?'}
                </h3>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                  {confirmModal.type === 'clearHistory'
                    ? 'This will remove all events from your Layer 1 Personal Activity History (both active and archived). Other users are unaffected, and your Layer 2 Protected Security Audit Trail will remain preserved.'
                    : `This removes ${confirmModal.type === 'deleteBulk' ? `${confirmModal.count} selected event(s)` : `the "${confirmModal.eventType}" event`} from your Layer 1 Personal Activity History. Layer 2 Protected Security Audit evidence remains intact.`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedAction}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold disabled:opacity-50"
              >
                {actionLoading ? 'Processing...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
