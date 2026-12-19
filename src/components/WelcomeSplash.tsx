import React, { useEffect, useRef, useState } from 'react';

const WELCOME_SESSION_KEY = 'ap_welcome_played_v2';

export const WelcomeSplash: React.FC = () => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') || params.get('shortcut_module') || params.get('privacidad') === '1') {
        return false;
      }
      return sessionStorage.getItem(WELCOME_SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });

  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);

  const dismiss = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    try {
      sessionStorage.setItem(WELCOME_SESSION_KEY, '1');
    } catch {}
    window.setTimeout(() => {
      setVisible(false);
    }, 280);
  };

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(WELCOME_SESSION_KEY, '1');
    } catch {}
    const timer = window.setTimeout(() => {
      dismiss();
    }, 1450);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      onClick={dismiss}
      role="status"
      aria-label="Iniciando AnestesiaPro"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 select-none cursor-pointer transition-all duration-300 ${
        closing ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      } bg-[radial-gradient(circle_at_50%_40%,#0b253d_0%,#020617_72%)]`}
    >
      {/* Subtle Expanding Pulse Ring */}
      <div className="relative flex items-center justify-center mb-5">
        <div className="absolute w-24 h-24 rounded-full border border-cyan-400/50 animate-welcome-ring pointer-events-none" />
        <div className="relative w-20 h-20 rounded-3xl bg-slate-900/95 border border-cyan-400/50 shadow-[0_0_40px_rgba(34,211,238,0.28)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 72 48" className="w-14 h-10 overflow-visible" fill="none" aria-hidden="true">
            <path
              d="M2 26 H17 L23 8 L32 42 L41 16 L47 26 H70"
              stroke="#22d3ee"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-welcome-ecg drop-shadow-[0_0_8px_rgba(34,211,238,0.85)]"
            />
          </svg>
        </div>
      </div>

      {/* Brand Wordmark */}
      <div className="text-center space-y-1.5">
        <div className="inline-flex items-center gap-2">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Anestesia<span className="text-cyan-300">Pro</span>
          </h2>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-400/40">
            v2.5
          </span>
        </div>
        <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] text-cyan-200/80">
          Dr. Carlos Leal &bull; Suite Quirúrgica
        </p>
      </div>
    </div>
  );
};
