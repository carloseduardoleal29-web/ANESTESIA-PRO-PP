import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles, UserCheck, ArrowRight, X, CheckCircle2, Eye, Bell, Zap, ShieldCheck
} from 'lucide-react';
import { isUserRegistered, detectInstallSource } from '../lib/userRegistrationService';
import { useTranslation } from '../lib/i18nService';

const PROMPT_DISMISS_TS_KEY = 'anestesiapro_prompt_dismissed_ts';
const PROMPT_DISMISS_TTL_MS = 24 * 60 * 60 * 1000;
const INVITE_COOLDOWN_MS = 4 * 60 * 1000;

export function FloatingRegistrationPrompt() {
  const { t } = useTranslation();
  const [registered, setRegistered] = useState<boolean>(true);
  const [isDismissed, setIsDismissed] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(true);
  const [isPlayStoreSource, setIsPlayStoreSource] = useState<boolean>(false);
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem('anestesiapro_preview_banner') === 'true';
  });
  const [showPulseAnimation, setShowPulseAnimation] = useState<boolean>(false);
  const [messageIdx, setMessageIdx] = useState<number>(0);
  const [nudgeToast, setNudgeToast] = useState<{ title: string; subtitle: string } | null>(null);

  const invitationMessages = [
    {
      badge: isPlayStoreSource ? t('floatPlayStoreBadge') : t('floatWelcomeBadge'),
      title: `🪪 ${t('floatMsg0Title')}`,
      subtitle: t('floatMsg0Desc')
    },
    {
      badge: t('navPreanestesia'),
      title: `📋 ${t('floatMsg1Title')}`,
      subtitle: t('floatMsg1Desc')
    },
    {
      badge: t('homeTagOffline'),
      title: `⚡ ${t('floatMsg2Title')}`,
      subtitle: t('floatMsg2Desc')
    },
    {
      badge: t('floatMsg3Title'),
      title: `🩺 ${t('floatMsg3Title')}`,
      subtitle: t('floatMsg3Desc')
    }
  ];

  const lastInviteAtRef = useRef<number>(0);
  const nudgeTimeoutRef = useRef<any>(null);

  const triggerNudgeToast = (rotateMsg: boolean = true) => {
    if (rotateMsg) {
      setMessageIdx((prev) => {
        const next = (prev + 1) % invitationMessages.length;
        const msg = invitationMessages[next];
        setNudgeToast({ title: msg.title, subtitle: msg.subtitle });
        return next;
      });
    } else {
      const msg = invitationMessages[messageIdx % invitationMessages.length];
      setNudgeToast({ title: msg.title, subtitle: msg.subtitle });
    }
    if (nudgeTimeoutRef.current) clearTimeout(nudgeTimeoutRef.current);
    nudgeTimeoutRef.current = setTimeout(() => {
      setNudgeToast(null);
    }, 8500);
  };

  useEffect(() => {
    setIsPlayStoreSource(detectInstallSource() === 'play_store');

    const wasDismissedRecently = () => {
      try {
        const ts = Number(localStorage.getItem(PROMPT_DISMISS_TS_KEY) || '0');
        return Boolean(ts && Date.now() - ts < PROMPT_DISMISS_TTL_MS);
      } catch {
        return false;
      }
    };

    let autoOpenTimer: any = null;

    const checkState = () => {
      const isReg = isUserRegistered();
      setRegistered(isReg);
      if (isReg && !isPreviewMode) {
        setNudgeToast(null);
      } else if (!isReg && !wasDismissedRecently() && (typeof window === 'undefined' || window.innerWidth >= 640)) {
        autoOpenTimer = setTimeout(() => {
          if (!isUserRegistered()) {
            setIsMinimized(false);
            setShowPulseAnimation(true);
            setTimeout(() => setShowPulseAnimation(false), 2500);
          }
        }, 2500);
      }
    };

    checkState();

    const handleProfileUpdate = () => {
      const isReg = isUserRegistered();
      setRegistered(isReg);
      if (isReg) {
        setNudgeToast(null);
      }
    };

    const handleNavigationInvite = () => {
      if (isUserRegistered()) return;
      const now = Date.now();
      if (now - lastInviteAtRef.current < INVITE_COOLDOWN_MS) return;
      lastInviteAtRef.current = now;
      triggerNudgeToast(true);
    };

    const handlePreviewBanner = () => {
      setIsPreviewMode(true);
      setIsMinimized(false);
      setIsDismissed(false);
      sessionStorage.setItem('anestesiapro_preview_banner', 'true');
      triggerNudgeToast(false);
    };

    const handleClosePreview = () => {
      setIsPreviewMode(false);
      setNudgeToast(null);
      sessionStorage.removeItem('anestesiapro_preview_banner');
      checkState();
    };

    window.addEventListener('anestesiapro_user_profile_updated', handleProfileUpdate);
    window.addEventListener('anestesiapro_user_navigation_invite', handleNavigationInvite);
    window.addEventListener('anestesiapro_preview_registration_banner', handlePreviewBanner);
    window.addEventListener('anestesiapro_close_preview_banner', handleClosePreview);

    return () => {
      if (autoOpenTimer) clearTimeout(autoOpenTimer);
      window.removeEventListener('anestesiapro_user_profile_updated', handleProfileUpdate);
      window.removeEventListener('anestesiapro_user_navigation_invite', handleNavigationInvite);
      window.removeEventListener('anestesiapro_preview_registration_banner', handlePreviewBanner);
      window.removeEventListener('anestesiapro_close_preview_banner', handleClosePreview);
      if (nudgeTimeoutRef.current) clearTimeout(nudgeTimeoutRef.current);
    };
  }, [isPreviewMode]);

  if ((registered && !isPreviewMode) || isDismissed) {
    return null;
  }

  const activeMessage = invitationMessages[messageIdx % invitationMessages.length];

  const handleOpenRegistration = () => {
    setNudgeToast(null);
    window.dispatchEvent(new CustomEvent('anestesiapro_open_user_registration'));
  };

  const handleOpenPrivacyPolicy = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent('anestesiapro_open_privacy_modal', { detail: { section: 'privacidad' } }));
  };

  const handleMinimize = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsMinimized(true);
    try {
      localStorage.setItem(PROMPT_DISMISS_TS_KEY, String(Date.now()));
    } catch {}
    sessionStorage.setItem('anestesiapro_prompt_dismissed', 'true');
  };

  const handleClosePreview = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsPreviewMode(false);
    setNudgeToast(null);
    sessionStorage.removeItem('anestesiapro_preview_banner');
  };

  return (
    <>
      {/* Constant Top Invitation Notification Toast while browsing */}
      {nudgeToast && (
        <div
          onClick={handleOpenRegistration}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleOpenRegistration(); }}
          className="fixed top-3 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-lg z-50 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-400 text-slate-950 rounded-2xl p-3 shadow-2xl shadow-amber-500/35 border-2 border-amber-200 flex items-center justify-between gap-3 cursor-pointer animate-fadeIn active:scale-[0.99]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-950 text-amber-300 flex items-center justify-center shrink-0 shadow">
              <Bell className="w-4 h-4 animate-bounce" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black leading-tight truncate">{nudgeToast.title}</p>
              <p className="text-[11px] font-bold text-slate-900 leading-tight line-clamp-2">{nudgeToast.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="bg-slate-950 text-amber-300 text-[11px] font-black px-2.5 py-1.5 rounded-xl flex items-center gap-1 shadow">
              <Zap className="w-3 h-3 fill-amber-300" />
              <span>{t('floatRegisterBtn')}</span>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setNudgeToast(null);
              }}
              className="p-1 rounded-lg hover:bg-black/15 text-slate-900 cursor-pointer"
              title="Ocultar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Minimized state: Glowing, animated floating button */}
      {isMinimized ? (
        <aside aria-label="Aviso de registro y carnet digital" className="fixed bottom-[76px] right-3 md:bottom-6 md:right-6 pb-[env(safe-area-inset-bottom)] z-30">
          <button
            onClick={() => {
              setIsMinimized(false);
              handleOpenRegistration();
            }}
            className="group relative min-h-[38px] sm:min-h-[44px] flex items-center gap-1.5 sm:gap-2 bg-gradient-to-r from-slate-950 via-cyan-950 to-blue-950 text-cyan-200 border-2 border-amber-400 hover:border-amber-300 px-3 py-1.5 sm:px-4 sm:py-2.5 rounded-full shadow-2xl shadow-amber-500/30 cursor-pointer active:scale-95 transition-all text-[11px] sm:text-xs font-black ring-2 ring-amber-400/40"
            title={t('floatRegisterBtn')}
          >
            <span className="absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-amber-300/30 to-transparent transform -skew-x-12 animate-shimmer-slide pointer-events-none rounded-full"></span>

            <span className="relative flex h-2 w-2 sm:h-2.5 sm:w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 sm:h-2.5 sm:w-2.5 bg-amber-300"></span>
            </span>

            <span className="text-sm sm:text-base leading-none">🪪</span>
            <span className="font-black tracking-tight text-white group-hover:text-amber-300 flex items-center gap-1">
              <span>{t('floatRegisterBtn')}</span>
            </span>
            <span className="bg-amber-400 text-slate-950 text-[9px] sm:text-[10px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-tighter shadow-sm">
              GRATIS
            </span>

            {isPreviewMode && (
              <span className="bg-cyan-500 text-slate-950 text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase">
                PREVIEW
              </span>
            )}
          </button>
        </aside>
      ) : (
        /* Expanded banner card: Play Store compliant & non-blocking */
        <aside aria-label="Aviso de registro y carnet digital" className={`fixed bottom-[76px] left-3 right-3 md:left-auto md:right-6 md:bottom-6 pb-[env(safe-area-inset-bottom)] z-30 md:max-w-md animate-fade-in ${showPulseAnimation ? 'ring-4 ring-amber-400 animate-pulse rounded-3xl' : ''}`}>
          <div className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-[#0a192f] to-indigo-950 border-2 border-cyan-400/80 rounded-3xl p-4 sm:p-5 shadow-2xl shadow-cyan-950/90 ring-1 ring-cyan-500/50 backdrop-blur-xl">
            <div className="absolute top-0 right-0 -mt-8 -mr-8 w-36 h-36 bg-cyan-500/20 rounded-full blur-2xl pointer-events-none"></div>
            <div className="absolute bottom-0 left-0 -mb-8 -ml-8 w-36 h-36 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none"></div>

            {isPreviewMode && (
              <div className="bg-amber-500/20 border border-amber-400/40 -mx-4 -mt-4 mb-3 px-3.5 py-1.5 flex items-center justify-between text-[10px] font-black text-amber-300 rounded-t-2xl">
                <span className="flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
                  <span>MODO VISTA PREVIA DR. CARLOS LEAL</span>
                </span>
                <button
                  onClick={handleClosePreview}
                  className="text-amber-200 hover:text-white bg-slate-900/80 px-2 py-0.5 rounded border border-amber-400/40 cursor-pointer"
                >
                  Cerrar ✕
                </button>
              </div>
            )}

            <button
              onClick={handleMinimize}
              className="absolute top-3 right-3 text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800/80 transition-colors cursor-pointer border border-slate-700/50"
              title="Minimizar temporalmente"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3.5">
              <div className="relative shrink-0">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-cyan-500 p-0.5 shadow-lg shadow-amber-500/30">
                  <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center text-2xl">
                    🪪
                  </div>
                </div>
                <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-slate-950 flex items-center justify-center">
                  <CheckCircle2 className="w-3 h-3 text-slate-950 stroke-[3]" />
                </span>
              </div>

              <div className="flex-1 pr-4 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                  <span className="text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-300 border border-amber-400/50 px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                    <Sparkles className="w-2.5 h-2.5 text-amber-400 fill-amber-400" /> {activeMessage.badge}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-300 flex items-center gap-0.5">
                    ⚡ 15 seg
                  </span>
                </div>

                <h4 className="text-sm sm:text-base font-black text-white leading-tight">
                  {activeMessage.title}
                </h4>

                <p className="text-[11px] text-slate-300 leading-snug mt-1">
                  {activeMessage.subtitle}
                </p>

                <div className="mt-2.5 space-y-1 bg-slate-950/70 p-2.5 rounded-xl border border-cyan-500/30 text-[11px] text-slate-200">
                  <div className="flex items-center gap-2">
                    <span className="text-cyan-400 text-xs">✓</span>
                    <span><strong>Solo 2 datos:</strong> Nombre + WhatsApp o Correo.</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-cyan-400 text-xs">✓</span>
                    <span><strong>Carnet QR & PDFs:</strong> Membretes automáticos y firma digital.</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-emerald-400 text-xs">★</span>
                    <span><strong>100% Gratuito:</strong> Sin contraseñas ni cobros.</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 mt-3">
                  <button
                    onClick={handleOpenRegistration}
                    className="relative overflow-hidden min-h-[44px] flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-xs sm:text-sm py-2.5 px-4 rounded-xl shadow-xl shadow-amber-500/25 transition-all cursor-pointer active:scale-95 animate-glow-pulse border border-amber-300"
                  >
                    <span className="absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-white/40 to-transparent transform -skew-x-12 animate-shimmer-slide pointer-events-none"></span>
                    <UserCheck className="w-4 h-4 text-slate-950 shrink-0" />
                    <span>{t('floatRegisterBtn')}</span>
                    <ArrowRight className="w-4 h-4 text-slate-950 shrink-0" />
                  </button>

                  <button
                    onClick={handleMinimize}
                    className="min-h-[44px] text-[11px] font-bold text-slate-400 hover:text-slate-200 px-3 py-2 rounded-xl hover:bg-slate-800/80 transition-colors cursor-pointer border border-slate-800 shrink-0"
                    title={t('floatLaterBtn')}
                  >
                    {t('floatLaterBtn')}
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={handleOpenPrivacyPolicy}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-cyan-300 underline underline-offset-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    <span>{t('floatPrivacyLink')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </aside>
      )}
    </>
  );
}
