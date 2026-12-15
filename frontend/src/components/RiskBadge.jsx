import React from 'react';
import { AlertTriangle, AlertCircle, ShieldCheck, CheckCircle } from 'lucide-react';

export default function RiskBadge({ level = 'NONE', size = 'sm' }) {
  const norm = (level || 'NONE').toUpperCase();

  const sizeClasses = size === 'lg' ? 'px-3 py-1.5 text-xs' : 'px-2.5 py-1 text-[11px]';

  if (norm === 'HIGH') {
    return (
      <span className={`inline-flex items-center rounded-full font-medium bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] ${sizeClasses}`}>
        <AlertTriangle className="w-3.5 h-3.5 mr-1 text-[#B91C1C]" />
        HIGH RISK (5m TTL)
      </span>
    );
  }

  if (norm === 'MEDIUM') {
    return (
      <span className={`inline-flex items-center rounded-full font-medium bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] ${sizeClasses}`}>
        <AlertCircle className="w-3.5 h-3.5 mr-1 text-[#92400E]" />
        MEDIUM RISK (10m TTL)
      </span>
    );
  }

  if (norm === 'LOW') {
    return (
      <span className={`inline-flex items-center rounded-full font-medium bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0] ${sizeClasses}`}>
        <ShieldCheck className="w-3.5 h-3.5 mr-1 text-[#166534]" />
        LOW RISK (15m TTL)
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center rounded-full font-medium bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0] ${sizeClasses}`}>
      <CheckCircle className="w-3.5 h-3.5 mr-1 text-[#475569]" />
      NO PII DETECTED
    </span>
  );
}
