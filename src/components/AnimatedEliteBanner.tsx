import React from 'react';
import { Crown, Sparkles, ArrowRight, MessageCircle } from 'lucide-react';
import { useTranslation } from '../lib/i18nService';
import { getStoredUserProfile } from '../lib/userRegistrationService';

interface Props {
  onOpenPlanElite: () => void;
  isEliteActive?: boolean;
}

export const AnimatedEliteBanner: React.FC<Props> = ({ onOpenPlanElite, isEliteActive }) => {
  const { t } = useTranslation();
  const profile = getStoredUserProfile();

  const waMessage = profile && profile.fullName
    ? `Hola Dr. Carlos Leal, deseo información y activación del Plan Élite en AnestesiaPro.\n\n• Nombre: ${profile.fullName}\n• Cédula / ID: ${profile.idNumber || 'Pendiente'}\n• Correo: ${profile.email || 'Pendiente'}\n• Plan de interés: (Mensual / Trimestral / Anual)`
    : `Hola Dr. Carlos Leal, deseo información sobre los planes del Plan Élite (Mensual, Trimestral o Anual) y cómo activarlo en AnestesiaPro.`;

  return (
    <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border-2 border-amber-400/80 p-3.5 sm:p-6 bg-gradient-to-r from-amber-950 via-[#1e1708] to-slate-950 text-white my-2 sm:my-3 group">
      
      {/* Animated Metallic Glow Halo */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-amber-400/20 via-yellow-500/10 to-transparent pointer-events-none" />
      <div className="absolute -top-24 -right-24 w-72 h-72 bg-amber-400/20 rounded-full blur-3xl pointer-events-none group-hover:bg-amber-400/30 transition-all duration-700" />

      <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3.5 sm:gap-5">
        
        <div className="flex items-start gap-3 sm:gap-4 min-w-0 w-full">
          <div className="relative shrink-0">
            <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-amber-400 via-yellow-300 to-amber-500 flex items-center justify-center text-slate-950 font-black shadow-xl shadow-amber-500/40 animate-vital-glow">
              <Crown className="w-5 h-5 sm:w-8 sm:h-8 text-slate-950 fill-current" />
            </div>
            <span className="absolute -bottom-1 -right-1 bg-slate-950 text-amber-300 p-1 rounded-full border border-amber-400 shadow-md">
              <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current" />
            </span>
          </div>

          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 font-black text-[9px] sm:text-[10px] px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-md flex items-center gap-1">
                <Crown className="w-3 h-3 fill-current" /> {t('eliteBannerBadge')}
              </span>
              <span className="text-[10px] sm:text-xs font-mono font-black text-amber-300 bg-amber-950/80 px-2.5 py-0.5 rounded-full border border-amber-500/40 max-w-full break-words">
                {isEliteActive ? t('eliteBannerActive') : t('eliteBannerLicense')}
              </span>
            </div>

            <h3 className="text-base sm:text-2xl font-black text-white tracking-tight leading-tight break-words">
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 font-black">
                {t('eliteBannerTitle')}
              </span>
            </h3>

            <p className="text-xs sm:text-sm text-amber-100/90 max-w-2xl font-medium leading-relaxed">
              {t('eliteBannerDesc')}
            </p>

            {!isEliteActive && (
              <div className="bg-slate-950/75 border border-amber-400/35 rounded-xl px-3 py-2 text-[11px] sm:text-xs text-amber-200 font-semibold leading-snug">
                {t('eliteBannerHowTo')}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {['🧮 TIVA / TCI', '🚨 Crisis', '🩺 Monitor', '🧠 AI', '📄 PDF'].map((tag, tIdx) => (
                <span key={tIdx} className="notranslate text-[10px] sm:text-xs font-extrabold bg-amber-950/80 text-amber-200 border border-amber-500/40 px-2 py-0.5 rounded-lg">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="shrink-0 w-full lg:w-auto flex flex-col sm:flex-row lg:flex-col gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenPlanElite}
            className="min-h-[44px] sm:min-h-[46px] w-full px-4 sm:px-6 py-2.5 sm:py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 hover:from-amber-300 hover:to-yellow-200 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xl shadow-amber-950/80 transition-all cursor-pointer active:scale-95 lg:group-hover:scale-[1.02]"
          >
            <Crown className="w-4 h-4 fill-current text-slate-950 shrink-0" />
            <span>{isEliteActive ? t('eliteBannerActiveBtn') : t('eliteBannerUnlockBtn')}</span>
            <ArrowRight className="w-4 h-4 text-slate-950 stroke-[3] shrink-0" />
          </button>

          <a
            href={`https://wa.me/584243291438?text=${encodeURIComponent(waMessage)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] sm:min-h-[44px] w-full px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 text-white shrink-0" />
            <span>{t('eliteBannerShareBtn')}</span>
          </a>
        </div>

      </div>
    </div>
  );
};
