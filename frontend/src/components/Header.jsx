import React, { useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Search, Plus, ShieldCheck, Command } from 'lucide-react';

export default function Header({ onSearch, searchQuery }) {
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleChange = (val) => {
    if (onSearch) onSearch(val);
    if (val && location.pathname !== '/files') {
      navigate('/files');
    }
  };

  return (
    <header className="h-16 border-b border-[#115E59] bg-[#0F766E] px-6 flex items-center justify-between sticky top-0 z-20">
      
      {/* Search Input Bar with Keyboard shortcut */}
      <div className="relative max-w-md w-full">
        <Search className="w-4 h-4 text-[#475569] absolute left-3.5 top-3" />
        <input
          ref={inputRef}
          type="text"
          value={searchQuery || ''}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="Search encrypted files, risk levels, tags..."
          className="w-full pl-9 pr-12 py-2 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#0F172A] placeholder-[#475569] focus:outline-none focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/25 transition-colors font-normal"
        />
        <div className="absolute right-3 top-2.5 flex items-center space-x-0.5 px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-[10px] text-[#475569]">
          <Command className="w-2.5 h-2.5 mr-0.5" />
          <span>K</span>
        </div>
      </div>

      {/* Header Actions */}
      <div className="flex items-center space-x-3">
        {/* Security Enclave Shield Status */}
        <div className="hidden md:inline-flex items-center px-3 py-1.5 rounded-xl bg-[#115E59] border border-white/20 text-xs text-white font-normal space-x-2">
          <ShieldCheck className="w-4 h-4 text-[#CCFBF1]" />
          <span className="text-[11px] tracking-wide">Zero-Plaintext Enclave</span>
        </div>

        {/* Quick Upload CTA Button */}
        <Link
          to="/upload"
          className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-white hover:bg-[#F0FDFA] text-[#0F766E] font-medium text-xs transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4 text-[#0F766E]" />
          <span>Upload & Scan</span>
        </Link>
      </div>

    </header>
  );
}
