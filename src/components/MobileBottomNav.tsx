import React, { useState } from 'react';
import {
  Home,
  FileText,
  Calculator,
  Wind,
  LayoutGrid,
  BarChart2,
  Activity,
  BookOpen,
  GraduationCap,
  X,
  Share2,
  RefreshCw,
  Palette,
  Smartphone,
  ShieldCheck,
  User,
  Crown,
  Sparkles,
  Download,
  HeartHandshake
} from 'lucide-react';
import { TabType } from '../types';
import { SUPPORTED_LANGUAGES, useTranslation } from '../lib/i18nService';
import { forceAppUpdate } from '../registerServiceWorker';

interface MobileBottomNavProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  onOpenShare: () => void;
  onOpenDeveloper: () => void;
  onOpenPrivacy: (section?: 'privacidad' | 'legal' | 'datos') => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  onOpenShare,
  onOpenDeveloper,
  onOpenPrivacy
}) => {
  const { lang, setLanguage, t } = useTranslation();
  const [moreOpen, setMoreOpen] = useState(false);

  const isMoreActive = ['escalas', 'indiceShock', 'preeclampsia', 'vademecum', 'educacion'].includes(activeTab);

  const primaryTabs: Array<{
    id: TabType;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'inicio', label: 'Inicio', icon: Home },
    { id: 'preanestesia', label: 'Preanest.', icon: FileText },
    { id: 'calculadora', label: lang === 'en' ? 'Induction Calc.' : lang === 'pt' ? 'Calc. Indução' : 'Calculadora de Inducción', icon: Calculator },
    { id: 'viaAerea', label: 'Vía Aérea', icon: Wind }
  ];

  const secondaryModules: Array<{
    id: TabType;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
    badge?: string;
  }> = [
    {
      id: 'escalas',
      label: t('navEscalas'),
      desc: 'ASA, Goldman, Apgar, Aldrete, Bromage',
      icon: BarChart2,
      accent: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
    },
    {
      id: 'indiceShock',
      label: t('navIndiceShock'),
      desc: 'Estratificación de choque y PTM 1:1:1',
      icon: Activity,
      accent: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
      badge: '1:1:1'
    },
    {
      id: 'preeclampsia',
      label: 'Preeclampsia (MgSO₄)',
      desc: 'Protocolo obstétrico, calculadora y Atlas HD',
      icon: HeartHandshake,
      accent: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
      badge: 'ACOG'
    },
    {
      id: 'vademecum',
      label: t('navVademecum'),
      desc: 'Fármacos, dosis y reversores offline',
      icon: BookOpen,
      accent: 'bg-purple-500/15 text-purple-300 border-purple-500/35'
    },
    {
      id: 'educacion',
      label: t('navEducacion'),
      desc: 'Guías, infografías HD y protocolos',
      icon: GraduationCap,
      accent: 'bg-pink-500/15 text-pink-300 border-pink-500/35',
      badge: 'PDF'
    }
  ];

  const handleSelectTab = (tab: TabType) => {
    setActiveTab(tab);
    setMoreOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {/* Native Mobile Bottom Tab Bar (< md only) */}
      <nav
        aria-label="Navegación principal móvil"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 backdrop-blur-xl border-t border-slate-800/90 shadow-[0_-10px_30px_rgba(0,0,0,0.55)] select-none pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-[62px] items-stretch">
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 px-0.5 transition-colors cursor-pointer active:scale-95 ${
                  active ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-b-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.85)]" />
                )}
                <span
                  className={`flex items-center justify-center w-8 h-6 rounded-full transition-colors ${
                    active ? 'bg-cyan-500/15' : 'bg-transparent'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] stroke-[2.2]" />
                </span>
                <span className="text-[0.52rem] sm:text-[0.6rem] font-bold leading-[1.05] tracking-tight text-center line-clamp-2 max-w-[78px]">
                  {tab.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`relative flex flex-col items-center justify-center gap-0.5 px-0.5 transition-colors cursor-pointer active:scale-95 ${
              isMoreActive || moreOpen ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-200'
            }`}
            aria-expanded={moreOpen}
            aria-label="Más módulos y herramientas"
          >
            {isMoreActive && (
              <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-b-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.85)]" />
            )}
            <span
              className={`flex items-center justify-center w-9 h-7 rounded-full transition-colors ${
                isMoreActive || moreOpen ? 'bg-cyan-500/15' : 'bg-transparent'
              }`}
            >
              <LayoutGrid className="w-[19px] h-[19px] stroke-[2.2]" />
            </span>
            <span className="text-[0.64rem] font-bold leading-none tracking-tight whitespace-nowrap">Más</span>
          </button>
        </div>
      </nav>

      {/* Native Slide-Up Bottom Sheet Menu (< md only) */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end animate-fadeIn"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full max-h-[86dvh] overflow-y-auto bg-slate-900 border-t border-cyan-500/40 rounded-t-3xl shadow-2xl px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sheet grab handle */}
            <div className="flex items-center justify-between">
              <div className="w-8" />
              <div className="w-10 h-1 rounded-full bg-slate-600/80" />
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer active:scale-95"
                aria-label="Cerrar menú"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 px-1">
                Más Módulos Clínicos
              </h3>
              <div className="grid grid-cols-1 gap-2 pt-1">
                {secondaryModules.map((mod) => {
                  const Icon = mod.icon;
                  const active = activeTab === mod.id;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => handleSelectTab(mod.id)}
                      className={`w-full flex items-center gap-3 p-3 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.99] ${
                        active
                          ? 'bg-cyan-950/60 border-cyan-400/70'
                          : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${mod.accent}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-white truncate">{mod.label}</span>
                          {mod.badge && (
                            <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700 uppercase">
                              {mod.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">{mod.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Suite Élite Shortcut */}
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                window.dispatchEvent(new CustomEvent('anestesiapro_open_plan_elite_modal'));
              }}
              className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-500/20 border border-amber-400/50 text-left cursor-pointer active:scale-[0.99]"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                  <Crown className="w-5 h-5 fill-current" />
                </span>
                <div>
                  <p className="text-xs font-black text-amber-300 uppercase tracking-wide">Plan Élite 2026</p>
                  <p className="text-[11px] text-slate-300">TIVA, Crisis, Simulador y Traductor</p>
                </div>
              </div>
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            </button>

            {/* Quick App Utilities */}
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 px-1">
                Herramientas y Cuenta
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    window.dispatchEvent(new CustomEvent('anestesiapro_open_user_registration'));
                  }}
                  className="flex flex-col items-center gap-1 p-2.5 rounded-2xl bg-slate-950/70 border border-slate-800 text-slate-200 cursor-pointer active:scale-95"
                >
                  <User className="w-4 h-4 text-amber-400" />
                  <span className="text-[11px] font-bold">Mi Perfil</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    window.dispatchEvent(new CustomEvent('anestesiapro_open_module_shortcuts', { detail: { key: 'preanesthesia' } }));
                  }}
                  className="flex flex-col items-center gap-1 p-2.5 rounded-2xl bg-slate-950/70 border border-slate-800 text-slate-200 cursor-pointer active:scale-95"
                >
                  <Smartphone className="w-4 h-4 text-emerald-400" />
                  <span className="text-[11px] font-bold">Accesos</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    window.dispatchEvent(new CustomEvent('anestesiapro_open_theme_modal'));
                  }}
                  className="flex flex-col items-center gap-1 p-2.5 rounded-2xl bg-slate-950/70 border border-slate-800 text-slate-200 cursor-pointer active:scale-95"
                >
                  <Palette className="w-4 h-4 text-cyan-400" />
                  <span className="text-[11px] font-bold">Temas</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenShare();
                  }}
                  className="flex flex-col items-center gap-1 p-2.5 rounded-2xl bg-slate-950/70 border border-slate-800 text-slate-200 cursor-pointer active:scale-95"
                >
                  <Share2 className="w-4 h-4 text-emerald-300" />
                  <span className="text-[11px] font-bold">Compartir</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    forceAppUpdate();
                  }}
                  className="flex flex-col items-center gap-1 p-2.5 rounded-2xl bg-slate-950/70 border border-slate-800 text-slate-200 cursor-pointer active:scale-95"
                >
                  <RefreshCw className="w-4 h-4 text-amber-300" />
                  <span className="text-[11px] font-bold">Actualizar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenDeveloper();
                  }}
                  className="flex flex-col items-center gap-1 p-2.5 rounded-2xl bg-slate-950/70 border border-slate-800 text-slate-200 cursor-pointer active:scale-95"
                >
                  <Download className="w-4 h-4 text-sky-400" />
                  <span className="text-[11px] font-bold">Autor</span>
                </button>
              </div>
            </div>

            {/* Language Segmented Selector */}
            <div className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-slate-950/70 border border-slate-800">
              <span className="text-xs font-bold text-slate-300 pl-1">Idioma</span>
              <div className="notranslate flex items-center gap-1 bg-slate-900 p-0.5 rounded-xl border border-slate-700">
                {SUPPORTED_LANGUAGES.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-black transition-colors cursor-pointer ${
                      lang === opt.code
                        ? 'bg-cyan-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.flag} {opt.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Compact Legal Links */}
            <div className="flex items-center justify-center gap-4 pt-1 text-[11px] text-slate-400">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenPrivacy('privacidad');
                }}
                className="flex items-center gap-1 text-cyan-300 font-bold cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Privacidad
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenPrivacy('legal');
                }}
                className="text-amber-300 font-bold cursor-pointer"
              >
                Aviso Legal
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenPrivacy('datos');
                }}
                className="text-slate-300 font-bold cursor-pointer"
              >
                Datos
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
