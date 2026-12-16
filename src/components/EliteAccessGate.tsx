import React, { useState, useEffect } from 'react';
import {
  Lock,
  Crown,
  ShieldCheck,
  KeyRound,
  ArrowRight,
  CheckCircle2,
  Calculator,
  ShieldAlert,
  Monitor,
  Brain,
  AlertTriangle,
  Mail,
  RefreshCw,
  UserCheck,
  MessageCircle
} from 'lucide-react';
import {
  activateUserEliteWithCode,
  getStoredUserProfile,
  refreshUserEliteStatusFromCloud,
  RegisteredUser
} from '../lib/userRegistrationService';
import { useTranslation } from '../lib/i18nService';

interface EliteAccessGateProps {
  onClose?: () => void;
  onUnlocked?: () => void;
  moduleTitle?: string;
}

export const EliteAccessGate: React.FC<EliteAccessGateProps> = ({
  onClose,
  onUnlocked,
  moduleTitle = 'Elite PRO'
}) => {
  const { t } = useTranslation();
  const [userProfile, setUserProfile] = useState<RegisteredUser | null>(() => getStoredUserProfile());
  const [inputCode, setInputCode] = useState<string>('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeSuccess, setCodeSuccess] = useState<string | null>(null);
  const [checkingCloud, setCheckingCloud] = useState<boolean>(false);

  useEffect(() => {
    const onProfileUpdated = () => {
      setUserProfile(getStoredUserProfile());
    };
    window.addEventListener('anestesiapro_user_profile_updated', onProfileUpdated);
    return () => window.removeEventListener('anestesiapro_user_profile_updated', onProfileUpdated);
  }, []);

  const isRegistered = Boolean(userProfile && userProfile.fullName && userProfile.fullName.trim().length >= 3);

  const handleVerifyCloudLicense = async () => {
    setCheckingCloud(true);
    setCodeError(null);
    setCodeSuccess(null);
    try {
      const res = await refreshUserEliteStatusFromCloud(true);
      if (res.user) setUserProfile(res.user);
      if (res.isElite) {
        setCodeSuccess(res.message);
        setTimeout(() => {
          if (onUnlocked) onUnlocked();
        }, 700);
      } else {
        setCodeError(res.message);
      }
    } finally {
      setCheckingCloud(false);
    }
  };

  const handleApplyCode = (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    setCodeSuccess(null);

    const result = activateUserEliteWithCode(inputCode);
    if (result.success) {
      setCodeSuccess(result.message);
      setTimeout(() => {
        if (onUnlocked) onUnlocked();
        else window.location.reload();
      }, 900);
    } else {
      setCodeError(result.message);
    }
  };

  const handleOpenPlanEliteModal = () => {
    window.dispatchEvent(new CustomEvent('anestesiapro_open_plan_elite_modal'));
  };

  const handleOpenRegistration = () => {
    window.dispatchEvent(new CustomEvent('anestesiapro_open_user_registration'));
  };

  const whatsappRequestHref = `https://wa.me/584243291438?text=${encodeURIComponent(
    isRegistered
      ? `Hola Dr. Carlos Leal, deseo activar el Plan Élite (Mensual, Trimestral o Anual) para acceder a "${moduleTitle}" en AnestesiaPro.\n\n👤 *Mis datos:*\n• Nombre: ${userProfile?.fullName}\n• Cédula / ID: ${userProfile?.idNumber || 'Pendiente'}\n• Correo: ${userProfile?.email || 'Pendiente'}`
      : `Hola Dr. Carlos Leal, deseo información sobre los planes del Plan Élite (Mensual, Trimestral o Anual) para acceder a "${moduleTitle}" en AnestesiaPro.`
  )}`;

  const supportMailHref = isRegistered
    ? `mailto:carloseduardoleal29@gmail.com?subject=${encodeURIComponent(
        `Solicitud de Licencia Institucional AnestesiaPro - ${userProfile?.fullName}`
      )}&body=${encodeURIComponent(
        `Estimado Dr. Carlos Leal,\n\nSolicito información sobre los planes Élite (Mensual, Trimestral o Anual) para mi cuenta registrada:\n• Nombre: ${userProfile?.fullName}\n• Cédula / ID: ${userProfile?.idNumber || 'N/A'}\n• Correo: ${userProfile?.email || 'N/A'}\n\nSaludos.`
      )}`
    : 'mailto:carloseduardoleal29@gmail.com?subject=Planes%20Elite%20AnestesiaPro';

  return (
    <div className="min-h-[70vh] w-full flex items-center justify-center p-3 sm:p-6 bg-slate-950 text-white rounded-3xl border border-amber-500/40 shadow-2xl relative overflow-hidden my-3 animate-fade-in">
      <div className="absolute top-0 right-0 -mt-10 -mr-10 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 -mb-10 -ml-10 w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-3xl w-full space-y-5 relative z-10 text-center">
        {/* Header Icon Badge */}
        <div className="inline-flex items-center justify-center p-4 bg-gradient-to-br from-amber-500/20 via-slate-900 to-amber-950/60 rounded-3xl border-2 border-amber-400 shadow-xl ring-4 ring-amber-400/20 mx-auto">
          <div className="relative">
            <Crown className="w-11 h-11 text-amber-400" />
            <Lock className="w-5 h-5 text-rose-400 absolute -bottom-1 -right-1 bg-slate-950 rounded-full p-0.5 border border-rose-500" />
          </div>
        </div>

        {/* Title & Badge */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 bg-amber-400/20 text-amber-300 border border-amber-400/40 text-xs font-black px-3.5 py-1 rounded-full uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <span>{t('eliteGateBadge')}</span>
          </div>
          <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight">
            {moduleTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto leading-relaxed font-medium">
            {t('eliteGateDesc')}
          </p>
        </div>

        {/* What's Included Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-inner">
          <div className="flex items-start gap-2.5">
            <Calculator className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-amber-300">{t('cardEliteCalcTitle')}</h4>
              <p className="text-xs text-slate-300">{t('cardEliteCalcDesc')}</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-rose-300">{t('cardCrisisTitle')}</h4>
              <p className="text-xs text-slate-300">{t('cardCrisisDesc')}</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Monitor className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-cyan-300">{t('cardSimTitle')}</h4>
              <p className="text-xs text-slate-300">{t('cardSimDesc')}</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Brain className="w-5 h-5 text-purple-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-purple-300">{t('cardTransTitle')}</h4>
              <p className="text-xs text-slate-300">{t('cardTransDesc')}</p>
            </div>
          </div>
        </div>

        {/* Cloud License Verification & Registration Step */}
        <div className="bg-slate-900 border-2 border-amber-500/40 rounded-2xl p-4 sm:p-5 space-y-3 text-left">
          {!isRegistered ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <UserCheck className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs sm:text-sm font-black text-cyan-300">
                    Paso 1: Registra tu Carnet Médico Gratuito
                  </p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Crea tu perfil con nombre, cédula y correo para poder vincular y activar tu licencia institucional.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleOpenRegistration}
                className="min-h-[44px] bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow transition-all cursor-pointer shrink-0 flex items-center justify-center gap-1.5"
              >
                <span>Registrarme Gratis</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 block">
                  Cuenta Vinculada
                </span>
                <p className="text-sm font-black text-white">{userProfile?.fullName}</p>
                <p className="text-[11px] font-mono text-slate-300">
                  {userProfile?.idNumber || 'Sin cédula'} &bull; {userProfile?.email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleVerifyCloudLicense}
                disabled={checkingCloud}
                className="min-h-[44px] bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 font-black text-xs sm:text-sm px-5 py-2.5 rounded-xl shadow-lg transition-all active:scale-95 cursor-pointer disabled:opacity-60 shrink-0 flex items-center justify-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${checkingCloud ? 'animate-spin' : ''}`} />
                <span>{checkingCloud ? 'Verificando...' : 'Verificar mi Licencia'}</span>
              </button>
            </div>
          )}

          {/* Author PIN / Institutional Code */}
          <form onSubmit={handleApplyCode} className="pt-3 border-t border-slate-800 space-y-2.5">
            <label htmlFor="activation-code-input" className="block text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{t('eliteGateCodeLabel')}</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="activation-code-input"
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder={t('eliteGateCodePlaceholder')}
                className="flex-1 min-h-[42px] bg-slate-950 border border-slate-700 text-white placeholder-slate-500 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-mono font-bold focus:border-amber-400 focus:outline-none uppercase tracking-wider"
              />
              <button
                type="submit"
                className="min-h-[42px] bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 font-black text-xs sm:text-sm px-5 py-2 rounded-xl transition-all active:scale-95 cursor-pointer shrink-0 flex items-center justify-center gap-1.5"
              >
                <span>{t('eliteGateActivate')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {codeError && (
              <p className="text-xs sm:text-sm font-bold text-rose-400 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{codeError}</span>
              </p>
            )}

            {codeSuccess && (
              <p className="text-xs sm:text-sm font-bold text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{codeSuccess}</span>
              </p>
            )}
          </form>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleOpenPlanEliteModal}
            className="min-h-[44px] w-full sm:w-auto bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 font-black text-xs sm:text-sm px-5 py-3 rounded-2xl flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
          >
            <Crown className="w-4 h-4 text-amber-400" />
            <span>Ver Planes (Mensual / Trimestral / Anual)</span>
          </button>

          <a
            href={whatsappRequestHref}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm px-5 py-3 rounded-2xl flex items-center justify-center gap-2 transition-all shadow-lg"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Solicitar por WhatsApp</span>
          </a>

          <a
            href={supportMailHref}
            className="min-h-[44px] w-full sm:w-auto bg-cyan-950 hover:bg-cyan-900 text-cyan-200 border border-cyan-500/40 font-bold text-xs sm:text-sm px-5 py-3 rounded-2xl flex items-center justify-center gap-2 transition-all"
          >
            <Mail className="w-4 h-4" />
            <span>{t('eliteGateSupport')}</span>
          </a>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] w-full sm:w-auto bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs sm:text-sm px-5 py-3 rounded-2xl border border-slate-700 cursor-pointer"
            >
              {t('eliteGateBack')}
            </button>
          )}
        </div>

        <p className="text-xs text-slate-500 italic">
          AnestesiaPro &bull; Dr. Carlos Leal &bull; Suite Clínica 2026
        </p>
      </div>
    </div>
  );
};
