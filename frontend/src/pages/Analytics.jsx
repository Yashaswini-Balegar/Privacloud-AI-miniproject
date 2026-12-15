import React, { useState, useEffect } from 'react';
import { BarChart3, ShieldCheck, Eye, Download, Clock, AlertTriangle, CheckCircle, Shield } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { api } from '../services/api';

export default function Analytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getAnalyticsSummary()
      .then(res => setData(res.summary))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center text-xs text-[#475569]">
        Loading privacy analytics...
      </div>
    );
  }

  // Risk Distribution Data for Pie Chart
  const riskData = [
    { name: 'Clean (None)', value: data?.risk_distribution?.NONE || 0, color: '#0369A1' },
    { name: 'Low Risk', value: data?.risk_distribution?.LOW || 0, color: '#0F766E' },
    { name: 'Medium Risk', value: data?.risk_distribution?.MEDIUM || 0, color: '#B45309' },
    { name: 'High Risk', value: data?.risk_distribution?.HIGH || 0, color: '#B91C1C' },
  ].filter(d => d.value > 0);

  // If no files yet, show empty placeholder slice
  const displayRiskData = riskData.length > 0 ? riskData : [
    { name: 'No Scans Yet', value: 1, color: '#CBD5E1' }
  ];

  // PII Frequency Data for Bar Chart
  const piiData = [
    { category: 'Aadhaar (40pts)', count: data?.pii_counts?.aadhaar || 0, fill: '#B91C1C' },
    { category: 'PAN (30pts)', count: data?.pii_counts?.pan || 0, fill: '#B45309' },
    { category: 'Phone (10pts)', count: data?.pii_counts?.phone || 0, fill: '#0369A1' },
    { category: 'Email (10pts)', count: data?.pii_counts?.email || 0, fill: '#0F766E' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      {/* Title */}
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight flex items-center space-x-2">
          <BarChart3 className="w-6 h-6 text-[#0F766E]" />
          <span>Privacy & Share Analytics</span>
        </h1>
        <p className="text-xs text-[#475569] mt-1">
          Aggregated scan metadata and access telemetry. Zero raw sensitive data is stored or logged.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="cyber-panel rounded-2xl p-5">
          <span className="text-[#475569] text-xs font-medium block">Total Scanned Files</span>
          <div className="text-2xl font-bold text-[#0F172A] mt-1">{data?.total_scans || 0}</div>
          <span className="text-[11px] text-[#475569]">Across {data?.total_files || 0} stored documents</span>
        </div>

        <div className="cyber-panel rounded-2xl p-5">
          <span className="text-[#475569] text-xs font-medium block">Average Risk Score</span>
          <div className="text-2xl font-bold text-[#0F766E] mt-1">
            {data?.average_risk_score || 0} <span className="text-sm text-[#475569]">/ 100</span>
          </div>
          <span className="text-[11px] text-[#475569]">Weighted sensitivity metric</span>
        </div>

        <div className="cyber-panel rounded-2xl p-5">
          <span className="text-[#475569] text-xs font-medium block">Active Share Links</span>
          <div className="text-2xl font-bold text-[#0F766E] mt-1">
            {data?.shares?.active || 0}
          </div>
          <span className="text-[11px] text-[#475569]">Currently awaiting claim</span>
        </div>

        <div className="cyber-panel rounded-2xl p-5">
          <span className="text-[#475569] text-xs font-medium block">Masked Downloads</span>
          <div className="text-2xl font-bold text-[#0369A1] mt-1">
            {data?.shares?.used || 0}
          </div>
          <span className="text-[11px] text-[#475569]">Protected image copies fetched</span>
        </div>

      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Risk Level Distribution (Pie) */}
        <div className="cyber-panel rounded-2xl p-6">
          <h2 className="text-sm font-bold text-[#0F172A] mb-1">Document Sensitivity Distribution</h2>
          <p className="text-xs text-[#475569] mb-4">Categorization by computed risk score (High/Med/Low)</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={displayRiskData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  innerRadius={50}
                  paddingAngle={4}
                >
                  {displayRiskData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#E2E8F0', borderRadius: '0.75rem', fontSize: '12px', color: '#0F172A' }}
                  itemStyle={{ color: '#0F172A' }}
                  labelStyle={{ color: '#475569' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Detected PII Distribution (Bar) */}
        <div className="cyber-panel rounded-2xl p-6">
          <h2 className="text-sm font-bold text-[#0F172A] mb-1">Detected Sensitive Elements Breakdown</h2>
          <p className="text-xs text-[#475569] mb-4">Total count of detected PII occurrences across all documents</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={piiData}>
                <XAxis dataKey="category" stroke="#475569" fontSize={11} />
                <YAxis stroke="#475569" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#E2E8F0', borderRadius: '0.75rem', fontSize: '12px', color: '#0F172A' }}
                  itemStyle={{ color: '#0F172A' }}
                  labelStyle={{ color: '#475569' }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} fill="#0F766E" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

      {/* Sharing Lifecycles & Security Compliance Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Link Status Card */}
        <div className="cyber-panel rounded-2xl p-6">
          <h3 className="text-sm font-bold text-[#0F172A] mb-3">Share Link Lifecycle</h3>
          <div className="space-y-3 text-xs">
            <div className="flex justify-between items-center py-2 border-b border-[#E2E8F0]">
              <span className="text-[#475569]">Total Links Generated:</span>
              <span className="font-bold text-[#0F172A]">{data?.shares?.total || 0}</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-[#E2E8F0]">
              <span className="text-[#475569]">Active Links:</span>
              <span className="font-bold text-[#166534]">{data?.shares?.active || 0}</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-[#E2E8F0]">
              <span className="text-[#475569]">Expired Links (HTTP 410):</span>
              <span className="font-bold text-[#92400E]">{data?.shares?.expired || 0}</span>
            </div>
            <div className="flex justify-between items-center py-2">
              <span className="text-[#475569]">Revoked Links:</span>
              <span className="font-bold text-[#B91C1C]">{data?.shares?.revoked || 0}</span>
            </div>
          </div>
        </div>

        {/* Privacy Architecture Card */}
        <div className="lg:col-span-2 cyber-panel rounded-2xl p-6">
          <div className="flex items-center space-x-2 text-[#0F766E] mb-2">
            <ShieldCheck className="w-5 h-5" />
            <h3 className="text-sm font-bold text-[#0F172A]">Privacy-Safe Storage Architecture</h3>
          </div>
          <p className="text-xs text-[#475569] leading-relaxed mb-4">
            PrivaCloud AI runs OCR on the backend. The uploaded original remains in the owner's private storage, while scan records store detection counts and risk details instead of extracted OCR text.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
              <div className="font-semibold text-[#0F766E] mb-1">OCR Result Minimization</div>
              <p className="text-[#475569] text-[11px]">
                Extracted OCR text is used during scanning and is not saved. The file record stores detection counts and risk metadata.
              </p>
            </div>
            <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
              <div className="font-semibold text-[#0F766E] mb-1">Server-Enforced Expiration</div>
              <p className="text-[#475569] text-[11px]">
                Tokens are validated on the backend against server clocks. Expired tokens yield HTTP 410 with zero data.
              </p>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}
