import React, { useState } from 'react';
import { 
  Lock, Crown, Sparkles, ShieldCheck, KeyRound, ArrowRight, MessageCircle, 
  CheckCircle2, Calculator, ShieldAlert, Monitor, Brain, FileText, Stethoscope, AlertTriangle
} from 'lucide-react';
import { activateUserEliteWithCode, getStoredUserProfile } from '../lib/userRegistrationService';

interface EliteAccessGateProps {
  onClose?: () => void;
  onUnlocked?: () => void;
  moduleTitle?: string;
}

export const EliteAccessGate: React.FC<EliteAccessGateProps> = ({
  onClose,
  onUnlocked,
  moduleTitle = 'Módulo Élite PRO'
}) => {
  const [inputCode, setInputCode] = useState<string>('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeSuccess, setCodeSuccess] = useState<string | null>(null);
  const [userProfile] = useState(() => getStoredUserProfile());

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
      }, 1200);
    } else {
      setCodeError(result.message);
    }
  };

  const handleOpenPlanEliteModal = () => {
    window.dispatchEvent(new CustomEvent('anestesiapro_open_plan_elite_modal'));
  };

  const handleWhatsAppContact = () => {
    const doctorName = userProfile?.fullName || 'Colega Anestesiólogo';
    const msg = encodeURIComponent(
      `Hola Dr. Carlos Leal 👋. Soy el ${doctorName}. Deseo solicitar el desbloqueo/activación de mi Plan Élite PRO en AnestesiaPro para acceder a los módulos de Calculadoras Avanzadas, Crisis, Simulador y Tradución IA.`
    );
    window.open(`https://wa.me/584147226803?text=${msg}`, '_blank');
  };

  return (
    <div className="min-h-[75vh] w-full flex items-center justify-center p-3 sm:p-6 bg-slate-950 text-white rounded-3xl border border-amber-500/40 shadow-2xl relative overflow-hidden my-4 animate-fade-in">
      {/* Background glow ambient effects */}
      <div className="absolute top-0 right-0 -mt-10 -mr-10 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 -mb-10 -ml-10 w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-3xl w-full space-y-6 relative z-10 text-center">
        
        {/* Header Icon Badge */}
        <div className="inline-flex items-center justify-center p-4 bg-gradient-to-br from-amber-500/20 via-slate-900 to-amber-950/60 rounded-3xl border-2 border-amber-400 shadow-xl ring-4 ring-amber-400/20 mx-auto">
          <div className="relative">
            <Crown className="w-12 h-12 text-amber-400 animate-pulse" />
            <Lock className="w-6 h-6 text-rose-400 absolute -bottom-1 -right-1 bg-slate-950 rounded-full p-0.5 border border-rose-500" />
          </div>
        </div>

        {/* Title & Badge */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 bg-amber-400/20 text-amber-300 border border-amber-400/40 text-xs font-black px-3.5 py-1 rounded-full uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <span>ACCESO EXCLUSIVO ÉLITE PRO</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            {moduleTitle} Bloqueado
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto leading-relaxed font-medium">
            Este módulo clínico de alta precisión requiere la <strong className="text-amber-300">Activación del Plan Élite PRO</strong> otorgada por el <strong className="text-white">Dr. Carlos Leal (Autor)</strong>.
          </p>
        </div>

        {/* What's Included in Plan Élite Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-inner">
          <div className="flex items-start gap-2.5">
            <Calculator className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-extrabold text-amber-300">Calculadoras Médicas Avanzadas</h4>
              <p className="text-[11px] text-slate-400">TIVA / TCI, infusiones vasoactivas en µg/kg/min, MABL/sangre, pediatría y conversor.</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-extrabold text-rose-300">Crisis Intraoperatorias & Checklists</h4>
              <p className="text-[11px] text-slate-400">Algoritmos interactivos de paro en quirófano, HM, LAST, anafilaxia y laringoespasmo.</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Monitor className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-extrabold text-cyan-300">Simulador con Monitor Quirúrgico</h4>
              <p className="text-[11px] text-slate-400">Casos clínicos complejos con trazados ECG, SpO2 y Capnografía en tiempo real.</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Brain className="w-5 h-5 text-purple-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-extrabold text-purple-300">Traductor & Resumen IA</h4>
              <p className="text-[11px] text-slate-400">Análisis crítico e IA fiel para artículos de PubMed, NEJM y BJA.</p>
            </div>
          </div>
        </div>

        {/* Input Activation Code Form */}
        <form onSubmit={handleApplyCode} className="bg-slate-900 border border-amber-500/40 rounded-2xl p-4 sm:p-5 space-y-3">
          <label htmlFor="activation-code-input" className="block text-xs font-black text-amber-300 flex items-center justify-center gap-1.5">
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>¿Tienes una Licencia o Código de Activación?</span>
          </label>
          <div className="flex flex-col sm:flex-row gap-2 max-w-md mx-auto">
            <input
              id="activation-code-input"
              type="text"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              placeholder="Ingresa tu Código o PIN (ej: 2534)"
              className="flex-1 bg-slate-950 border border-slate-700 text-white placeholder-slate-500 px-4 py-2.5 rounded-xl text-xs font-mono font-bold focus:border-amber-400 focus:outline-none uppercase tracking-wider text-center sm:text-left"
            />
            <button
              type="submit"
              className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs px-5 py-2.5 rounded-xl shadow-lg transition-all active:scale-95 cursor-pointer shrink-0 flex items-center justify-center gap-1.5"
            >
              <span>Desbloquear</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Quick One-Tap Author Unlock for Dr. Carlos Leal */}
          <div className="pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                const res = activateUserEliteWithCode('2534');
                setCodeSuccess(res.message);
                setTimeout(() => {
                  if (onUnlocked) onUnlocked();
                }, 400);
              }}
              className="w-full max-w-md mx-auto bg-gradient-to-r from-amber-500/20 to-amber-600/20 hover:from-amber-500/30 hover:to-amber-600/30 text-amber-300 border border-amber-400/50 hover:border-amber-400 font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span>¿Eres el Dr. Carlos Leal? Desbloquear con PIN Autor (2534)</span>
            </button>
          </div>

          {codeError && (
            <p className="text-xs font-bold text-rose-400 flex items-center justify-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{codeError}</span>
            </p>
          )}

          {codeSuccess && (
            <p className="text-xs font-bold text-emerald-400 flex items-center justify-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              <span>{codeSuccess}</span>
            </p>
          )}
        </form>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleWhatsAppContact}
            className="w-full sm:w-auto bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs px-5 py-3 rounded-2xl shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
          >
            <MessageCircle className="w-4 h-4 fill-current" />
            <span>Solicitar Desbloqueo Directo al Dr. Carlos Leal</span>
          </button>

          <button
            type="button"
            onClick={handleOpenPlanEliteModal}
            className="w-full sm:w-auto bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 font-black text-xs px-5 py-3 rounded-2xl flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
          >
            <Crown className="w-4 h-4 text-amber-400" />
            <span>Ver Planes y Tarifas de Suscripción</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto bg-slate-900 hover:bg-slate-800 text-slate-400 font-bold text-xs px-4 py-3 rounded-2xl border border-slate-800 cursor-pointer"
            >
              Cerrar
            </button>
          )}
        </div>

        <p className="text-[11px] text-slate-500 italic">
          AnestesiaPro • Dr. Carlos Leal (Autor) • Control de Licencias y Plan Élite 2026
        </p>
      </div>
    </div>
  );
};
