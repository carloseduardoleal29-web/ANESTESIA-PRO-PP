import React, { useState, useEffect } from 'react';
import {
  Crown,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  Calculator,
  X,
  FileText,
  Activity,
  Brain,
  ShieldAlert,
  KeyRound,
  Mail,
  Building2,
  AlertTriangle,
  RefreshCw,
  UserCheck,
  MessageCircle,
  Calendar
} from 'lucide-react';
import {
  activateUserEliteWithCode,
  getStoredUserProfile,
  isUserEliteActive,
  refreshUserEliteStatusFromCloud,
  RegisteredUser
} from '../lib/userRegistrationService';
import { useTranslation } from '../lib/i18nService';

interface PlanEliteModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultPlan?: '3m' | '6m' | '1y';
}

export const PlanEliteModal: React.FC<PlanEliteModalProps> = ({
  isOpen,
  onClose,
  defaultPlan = '3m'
}) => {
  const { t } = useTranslation();
  const [userProfile, setUserProfile] = useState<RegisteredUser | null>(() => getStoredUserProfile());
  const [selectedPlan, setSelectedPlan] = useState<'1m' | '3m' | '1y'>(
    defaultPlan === '6m' ? '3m' : (defaultPlan === '1y' ? '1y' : '3m')
  );
  const [licenseCode, setLicenseCode] = useState<string>('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeSuccess, setCodeSuccess] = useState<string | null>(null);
  const [checkingCloud, setCheckingCloud] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      const stored = getStoredUserProfile();
      setUserProfile(stored);
      setCodeError(null);
      setCodeSuccess(null);

      // Silently verify latest license status when opening modal if user is registered and not yet Elite
      if (stored && stored.fullName && !isUserEliteActive(stored)) {
        refreshUserEliteStatusFromCloud(true).then((res) => {
          if (res.user) setUserProfile(res.user);
          if (res.isElite) setCodeSuccess(res.message);
        }).catch(() => {});
      }
    }
  }, [isOpen]);

  useEffect(() => {
    const onProfileUpdated = () => {
      setUserProfile(getStoredUserProfile());
    };
    window.addEventListener('anestesiapro_user_profile_updated', onProfileUpdated);
    return () => window.removeEventListener('anestesiapro_user_profile_updated', onProfileUpdated);
  }, []);

  if (!isOpen) return null;

  const isElite = isUserEliteActive(userProfile);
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
      } else {
        setCodeError(res.message);
      }
    } finally {
      setCheckingCloud(false);
    }
  };

  const handleOpenRegistration = () => {
    onClose();
    window.dispatchEvent(new CustomEvent('anestesiapro_open_user_registration'));
  };

  const handleActivateLicense = (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    setCodeSuccess(null);

    const res = activateUserEliteWithCode(licenseCode);
    if (res.success) {
      setCodeSuccess(res.message);
      setUserProfile(getStoredUserProfile());
      setLicenseCode('');
    } else {
      setCodeError(res.message);
    }
  };

  const planDetailsMap = {
    '1m': {
      title: 'Plan Mensual',
      duration: '1 Mes (30 días)',
      tag: 'Acceso Flexible',
      desc: 'Ideal para rotaciones clínicas, guardias intensivas o evaluación completa de la Suite Élite.'
    },
    '3m': {
      title: 'Plan Trimestral',
      duration: '3 Meses (90 días)',
      tag: 'Más Elegido',
      desc: 'Cobertura continua para residentes y especialistas con soporte clínico prioritario.'
    },
    '1y': {
      title: 'Plan Anual',
      duration: '1 Año (365 días)',
      tag: 'Mejor Cobertura',
      desc: 'Acceso anual completo a calculadoras TIVA, monitor, crisis y futuras actualizaciones.'
    }
  };

  const chosenPlanLabel = `${planDetailsMap[selectedPlan].title} (${planDetailsMap[selectedPlan].duration})`;

  const whatsappRequestHref = `https://wa.me/584243291438?text=${encodeURIComponent(
    isRegistered
      ? `Hola Dr. Carlos Leal, deseo activar el *${chosenPlanLabel}* de AnestesiaPro.\n\n👤 *Mis datos registrados:*\n• Nombre: ${userProfile?.fullName}\n• Cédula / ID: ${userProfile?.idNumber || 'Pendiente'}\n• Correo: ${userProfile?.email || 'Pendiente'}\n• Institución: ${userProfile?.workplace || 'N/A'}\n\nQuedo atento a las indicaciones para activar mi licencia.`
      : `Hola Dr. Carlos Leal, deseo información para activar el *${chosenPlanLabel}* de AnestesiaPro.`
  )}`;

  const supportMailHref = isRegistered
    ? `mailto:carloseduardoleal29@gmail.com?subject=${encodeURIComponent(
        `Solicitud ${chosenPlanLabel} AnestesiaPro - ${userProfile?.fullName}`
      )}&body=${encodeURIComponent(
        `Estimado Dr. Carlos Leal,\n\nSolicito información para activar el ${chosenPlanLabel} en mi cuenta registrada:\n• Nombre: ${userProfile?.fullName}\n• Cédula / ID: ${userProfile?.idNumber || 'N/A'}\n• Correo: ${userProfile?.email || 'N/A'}\n• Institución: ${userProfile?.workplace || 'N/A'}\n\nSaludos.`
      )}`
    : `mailto:carloseduardoleal29@gmail.com?subject=${encodeURIComponent(`Informacion ${chosenPlanLabel} AnestesiaPro`)}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="elite-license-title"
    >
      <div className="relative w-full max-w-4xl bg-slate-900 border-2 border-amber-500/60 rounded-3xl shadow-2xl overflow-hidden my-auto text-slate-100 flex flex-col max-h-[92vh]">
        {/* TOP HEADER */}
        <div className="bg-gradient-to-r from-amber-950 via-slate-900 to-amber-950 border-b border-amber-500/40 p-4 sm:p-6 relative shrink-0">
          <div className="absolute top-0 right-0 p-6 opacity-10 pointer-events-none">
            <Crown className="w-28 h-28 text-amber-300" />
          </div>

          <div className="flex items-start justify-between gap-3 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-400 via-yellow-300 to-amber-500 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-amber-500/30 shrink-0">
                <Crown className="w-7 h-7 text-slate-950 fill-current" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 font-black text-[10px] px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-sm">
                    {t('eliteSuiteBadge')}
                  </span>
                  <span className="text-xs text-amber-300 font-bold bg-amber-950/80 px-2.5 py-0.5 rounded-full border border-amber-500/40">
                    {t('eliteEditionTag')}
                  </span>
                </div>
                <h2 id="elite-license-title" className="text-xl sm:text-2xl font-black text-white mt-1 tracking-tight">
                  {t('eliteModalTitlePrefix')} <span className="text-amber-400">{t('eliteModalTitleAccent')}</span> &bull; AnestesiaPro
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-0.5 font-medium">
                  {t('eliteModalSubtitle')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer shrink-0 border border-slate-700"
              aria-label={t('eliteCloseBtn')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* BODY */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {/* STATUS OR CLOUD VERIFICATION + LICENSE BOX */}
          {isElite ? (
            <div className="bg-emerald-950/40 border-2 border-emerald-500/50 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-center sm:text-left">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-7 h-7 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-black text-emerald-300">
                    {t('eliteActiveTitle')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-200 mt-0.5">
                    {t('eliteActiveDesc')}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* SELECTABLE MEMBERSHIP PLANS: MENSUAL, TRIMESTRAL, ANUAL */}
              <div className="bg-slate-950/90 border-2 border-amber-500/50 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 shrink-0">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-black text-amber-300">
                      Elige tu Plan Élite y Actívalo en 3 Pasos
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      1) Regístrate gratis con tu correo y cédula &bull; 2) Selecciona tu plan (Mensual, Trimestral o Anual) y escríbenos por WhatsApp o Correo &bull; 3) Una vez habilitado, pulsa <strong>«Verificar mi Licencia»</strong>.
                    </p>
                  </div>
                </div>

                {/* 3 PLAN CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(['1m', '3m', '1y'] as const).map((planKey) => {
                    const item = planDetailsMap[planKey];
                    const isSelected = selectedPlan === planKey;
                    return (
                      <button
                        key={planKey}
                        type="button"
                        onClick={() => setSelectedPlan(planKey)}
                        className={`text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'bg-amber-950/50 border-amber-400 shadow-lg shadow-amber-950/60'
                            : 'bg-slate-900/90 border-slate-700/80 hover:border-amber-500/50'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                              isSelected ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-amber-300'
                            }`}>
                              {item.tag}
                            </span>
                            {isSelected && <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />}
                          </div>
                          <h4 className="text-sm font-black text-white pt-0.5">{item.title}</h4>
                          <p className="text-xs font-bold text-amber-300">{item.duration}</p>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-snug">
                          {item.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* STEP 1 & STEP 2 ACTIONS */}
                {!isRegistered ? (
                  <div className="bg-slate-900 border border-cyan-500/40 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs sm:text-sm text-slate-200">
                      <p className="font-bold text-cyan-300">Paso 1: Crea tu Carnet Médico Gratuito</p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Regístrate primero con tu nombre, cédula y correo para vincular tu plan Élite a tu perfil.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleOpenRegistration}
                        className="min-h-[44px] bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <span>Registrarme Gratis</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <a
                        href={whatsappRequestHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-all flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Solicitar por WhatsApp</span>
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-900 border border-slate-700 rounded-xl p-3.5 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <span className="text-[11px] uppercase tracking-wider font-bold text-slate-400 block">
                          Cuenta Vinculada &bull; Plan Elegido: <span className="text-amber-300">{planDetailsMap[selectedPlan].title}</span>
                        </span>
                        <p className="font-black text-white text-sm">{userProfile?.fullName}</p>
                        <p className="text-slate-300 font-mono text-[11px]">
                          {userProfile?.idNumber || 'Sin cédula'} &bull; {userProfile?.email}
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row flex-wrap gap-2 shrink-0">
                        <a
                          href={whatsappRequestHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow transition-all flex items-center justify-center gap-2"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>Solicitar por WhatsApp</span>
                        </a>

                        <button
                          type="button"
                          onClick={handleVerifyCloudLicense}
                          disabled={checkingCloud}
                          className="min-h-[44px] bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 font-black text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-lg transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                        >
                          <RefreshCw className={`w-4 h-4 ${checkingCloud ? 'animate-spin' : ''}`} />
                          <span>{checkingCloud ? 'Verificando...' : 'Verificar mi Licencia'}</span>
                        </button>

                        <a
                          href={supportMailHref}
                          className="min-h-[44px] bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-all flex items-center justify-center gap-2"
                        >
                          <Mail className="w-4 h-4" />
                          <span>Correo</span>
                        </a>
                      </div>
                    </div>
                  </div>
                )}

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

                {/* AUTHOR PIN / CODE FORM */}
                <form onSubmit={handleActivateLicense} className="pt-2 border-t border-slate-800 flex flex-col sm:flex-row gap-2">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 shrink-0">
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span className="font-semibold">PIN de Autor / Credencial:</span>
                  </div>
                  <input
                    type="text"
                    value={licenseCode}
                    onChange={(e) => {
                      setLicenseCode(e.target.value);
                      setCodeError(null);
                    }}
                    placeholder={t('eliteCodePlaceholder')}
                    className="flex-1 min-h-[40px] bg-slate-900 border border-slate-700 text-white placeholder-slate-500 px-3 py-2 rounded-xl text-xs font-mono font-bold focus:border-amber-400 focus:outline-none uppercase tracking-wider"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 font-bold text-xs px-4 py-2 rounded-xl transition-all cursor-pointer shrink-0 flex items-center justify-center gap-1.5"
                  >
                    <span>{t('eliteActivateBtn')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* INCLUDED ÉLITE CLINICAL MODULES */}
          <div className="space-y-3">
            <h3 className="text-sm font-black uppercase tracking-wider text-amber-400 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>{t('eliteIncludedHeading')}</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs sm:text-sm">
              <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-amber-400 font-bold">
                  <Calculator className="w-4 h-4 shrink-0" />
                  <span>{t('cardEliteCalcTitle')}</span>
                </div>
                <p className="text-slate-300 leading-relaxed text-xs">
                  {t('cardEliteCalcDesc')}
                </p>
              </div>

              <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-rose-400 font-bold">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{t('cardCrisisTitle')}</span>
                </div>
                <p className="text-slate-300 leading-relaxed text-xs">
                  {t('cardCrisisDesc')}
                </p>
              </div>

              <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-cyan-400 font-bold">
                  <Activity className="w-4 h-4 shrink-0" />
                  <span>{t('cardSimTitle')}</span>
                </div>
                <p className="text-slate-300 leading-relaxed text-xs">
                  {t('cardSimDesc')}
                </p>
              </div>

              <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-emerald-400 font-bold">
                  <Brain className="w-4 h-4 shrink-0" />
                  <span>{t('cardTransTitle')}</span>
                </div>
                <p className="text-slate-300 leading-relaxed text-xs">
                  {t('cardTransDesc')}
                </p>
              </div>

              <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 space-y-1.5 sm:col-span-2 lg:col-span-2">
                <div className="flex items-center gap-2 text-indigo-400 font-bold">
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>{t('cardElitePreTitle')}</span>
                </div>
                <p className="text-slate-300 leading-relaxed text-xs">
                  {t('cardElitePreDesc')}
                </p>
              </div>
            </div>
          </div>

          {/* INSTITUTIONAL INFO */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 flex items-start gap-3">
            <Building2 className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-slate-300 space-y-1 leading-relaxed">
              <p className="font-bold text-white">C.E. LEAL studio</p>
              <p>
                {t('homeDirectContactDesc')}
              </p>
            </div>
          </div>
        </div>

        {/* FOOTER */}
        <div className="bg-slate-950 border-t border-amber-500/30 p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-300 text-center sm:text-left flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>C.E. LEAL studio &bull; Dr. Carlos Leal</span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <a
              href="mailto:carloseduardoleal29@gmail.com?subject=Informacion%20Licencia%20Institucional%20AnestesiaPro"
              className="min-h-[44px] flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Mail className="w-4 h-4" />
              <span>{t('eliteSupportBtn')}</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm transition-colors cursor-pointer"
            >
              {t('eliteCloseBtn')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
