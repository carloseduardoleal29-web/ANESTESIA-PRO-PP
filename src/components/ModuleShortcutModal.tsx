import React, { useState, useEffect } from 'react';
import { 
  Smartphone, Sparkles, Check, Copy, ExternalLink, QrCode, 
  ArrowRight, X, Eye, Info, CheckCircle2, MessageCircle,
  HelpCircle, Compass, Share
} from 'lucide-react';
import { SHORT_APP_URL } from '../lib/statsService';
import { useTranslation } from '../lib/i18nService';

interface ModuleShortcutModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialModuleKey?: string;
}

export interface ModuleShortcutItem {
  key: string;
  title: string;
  shortTitle: string;
  description: string;
  badge: string;
  tab: string;
  themeColor: string;
  accentColor: string;
  borderClass: string;
  bgGradient: string;
  iconPath: string;
  svgPath: string;
  targetParams: string;
  featured?: boolean;
}

export const MODULE_SHORTCUTS: ModuleShortcutItem[] = [
  {
    key: 'preanesthesia',
    title: 'Evaluación Preanestésica',
    shortTitle: 'Preanestesia',
    description: 'Consulta preoperatoria con predictores clínicos, escala EGRI e informe oficial en PDF.',
    badge: 'DESTACADO',
    tab: 'preanestesia',
    themeColor: '#0891b2',
    accentColor: '#06b6d4',
    borderClass: 'border-cyan-500/60',
    bgGradient: 'from-cyan-950 via-slate-900 to-cyan-950',
    iconPath: '/icons/shortcut-preanesthesia-192.png',
    svgPath: '/icons/shortcut-preanesthesia.svg',
    targetParams: 'tab=preanestesia',
    featured: true
  },
  {
    key: 'calc',
    title: 'Calculadora de Inducción Anestésica',
    shortTitle: 'Inducción Anestésica',
    description: 'Dosificación rápida de hipnóticos, opioides, relajantes neuromusculares y reversión por peso.',
    badge: 'CALC',
    tab: 'calculadora',
    themeColor: '#059669',
    accentColor: '#10b981',
    borderClass: 'border-emerald-500/50',
    bgGradient: 'from-emerald-950 via-slate-900 to-emerald-950',
    iconPath: '/icons/shortcut-calc-192.png',
    svgPath: '/icons/shortcut-calc.svg',
    targetParams: 'tab=calculadora'
  },
  {
    key: 'airway',
    title: 'Vía Aérea & Secuencia Rápida',
    shortTitle: 'Vía Aérea',
    description: 'Mallampati, Cormack, Patil, EGRI, algoritmo ISR y rescate de vía aérea.',
    badge: 'VÍA AÉREA',
    tab: 'viaAerea',
    themeColor: '#4f46e5',
    accentColor: '#818cf8',
    borderClass: 'border-indigo-500/50',
    bgGradient: 'from-indigo-950 via-slate-900 to-indigo-950',
    iconPath: '/icons/shortcut-airway-192.png',
    svgPath: '/icons/shortcut-airway.svg',
    targetParams: 'tab=viaAerea'
  },
  {
    key: 'vademecum',
    title: 'Vademécum Anestésico',
    shortTitle: 'Vademécum Anestésico',
    description: 'Dosis, latencia, vida media, reversores específicos y límites tóxicos.',
    badge: 'FARMACOLOGÍA',
    tab: 'vademecum',
    themeColor: '#0d9488',
    accentColor: '#14b8a6',
    borderClass: 'border-teal-500/50',
    bgGradient: 'from-teal-950 via-slate-900 to-teal-950',
    iconPath: '/icons/shortcut-vademecum-192.png',
    svgPath: '/icons/shortcut-vademecum.svg',
    targetParams: 'tab=vademecum'
  },
  {
    key: 'preeclampsia',
    title: 'Preeclampsia & Eclampsia',
    shortTitle: 'Preeclampsia',
    description: 'Calculadora ACOG/FIGO 2026, esquema Zuspan MgSO4 y semáforo de plaquetas.',
    badge: 'ACOG / FIGO',
    tab: 'educacion',
    themeColor: '#e11d48',
    accentColor: '#f43f5e',
    borderClass: 'border-rose-500/50',
    bgGradient: 'from-rose-950 via-slate-900 to-rose-950',
    iconPath: '/icons/shortcut-preeclampsia-192.png',
    svgPath: '/icons/shortcut-preeclampsia.svg',
    targetParams: 'tab=educacion&recurso=preeclampsia&subtab=calculadora'
  },
  {
    key: 'shock',
    title: 'Índice de Shock & Reanimación',
    shortTitle: 'Shock 1:1:1',
    description: 'Estratificación de choque hemorrágico (IS/MSI) y protocolo PTM 1:1:1.',
    badge: 'SHOCK 1:1:1',
    tab: 'indiceShock',
    themeColor: '#d97706',
    accentColor: '#f59e0b',
    borderClass: 'border-amber-500/50',
    bgGradient: 'from-amber-950 via-slate-900 to-amber-950',
    iconPath: '/icons/shortcut-shock-192.png',
    svgPath: '/icons/shortcut-shock.svg',
    targetParams: 'tab=indiceShock'
  }
];

export const ModuleShortcutModal: React.FC<ModuleShortcutModalProps> = ({
  isOpen,
  onClose,
  initialModuleKey = 'preanesthesia'
}) => {
  const { t } = useTranslation();
  const [selectedKey, setSelectedKey] = useState<string>(initialModuleKey);
  const [copiedLink, setCopiedLink] = useState(false);
  const [platformView, setPlatformView] = useState<'android' | 'ios' | 'pc'>(() => {
    if (typeof navigator !== 'undefined') {
      const ua = navigator.userAgent.toLowerCase();
      if (/iphone|ipad|ipod/.test(ua)) return 'ios';
      if (!/android|iphone|ipad|ipod|mobile/.test(ua)) return 'pc';
    }
    return 'android';
  });
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    if (initialModuleKey) {
      setSelectedKey(initialModuleKey);
    }
  }, [initialModuleKey]);

  useEffect(() => {
    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  if (!isOpen) return null;

  const currentModule = MODULE_SHORTCUTS.find(m => m.key === selectedKey) || MODULE_SHORTCUTS[0];

  // Direct shortcut URL
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://anestesiapro.ai.studio';
  const directShortcutUrl = `${origin}/?${currentModule.targetParams}&shortcut_module=${currentModule.key}&source=direct_shortcut`;

  // QR Code URL for direct scanning with smartphone camera
  const qrCodeImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=8&data=${encodeURIComponent(directShortcutUrl)}`;

  // WhatsApp share link for self-sending or sharing with colleagues
  const whatsappShareUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(
    `📲 *Acceso Directo: ${currentModule.title}* — AnestesiaPro\n👨‍⚕️ Creado por el Dr. Carlos Leal para acceso inmediato en quirófano.\n\n👉 Abre este enlace en tu teléfono móvil para agregarlo a tu pantalla de inicio:\n${directShortcutUrl}`
  )}`;

  const handleCopyDirectLink = async () => {
    try {
      await navigator.clipboard.writeText(directShortcutUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {}
  };

  const handleOpenDirectMode = () => {
    window.open(directShortcutUrl, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-fadeIn">
      <div className="bg-slate-900 border border-cyan-500/40 rounded-3xl w-full max-w-4xl max-h-[94vh] overflow-y-auto text-white shadow-2xl flex flex-col">
        
        {/* HEADER */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/90 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-500/20 text-cyan-400 border border-cyan-500/30 shrink-0">
              <Smartphone className="w-6 h-6 text-cyan-300" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-black text-white">
                  {t('shortcutModalTitle')}
                </h3>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 uppercase tracking-wider">
                  {t('shortcutModalBadge')}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {t('shortcutModalDesc')}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer shrink-0"
            title="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BODY */}
        <div className="p-4 sm:p-6 space-y-6">

          {/* GUÍA RÁPIDA DESTACADA: PREANESTESIA */}
          <div className="p-4 bg-gradient-to-r from-cyan-950/70 via-slate-900 to-indigo-950/70 border border-cyan-500/50 rounded-2xl shadow-lg space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-cyan-500/20 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-cyan-500/20 rounded-lg text-cyan-300">
                  <Sparkles className="w-4 h-4 text-cyan-400 fill-current" />
                </span>
                <h4 className="text-sm font-black text-cyan-200">
                  Ejemplo Práctico: ¿Cómo colocar el acceso directo de Preanestesia en tu teléfono?
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedKey('preanesthesia')}
                className={`text-xs font-black px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                  selectedKey === 'preanesthesia'
                    ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                    : 'bg-slate-800 text-cyan-300 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {selectedKey === 'preanesthesia' ? '✓ Preanestesia Seleccionada' : 'Seleccionar Preanestesia'}
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Puedes crear un ícono exclusivo para la <strong>Evaluación Preanestésica</strong> en la pantalla de tu móvil. Cuando lo toques, entrará directamente al formulario e informes sin pasar por el menú principal. Sigue estos 3 sencillos pasos:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1 text-xs">
              <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-cyan-500/20 text-cyan-300 font-black text-xs flex items-center justify-center shrink-0">1</span>
                <div>
                  <p className="font-bold text-white">Abre el enlace en tu móvil</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Toca <strong>"Enviarme por WhatsApp"</strong> para abrirlo en tu celular, o escanea el código QR de abajo.
                  </p>
                </div>
              </div>

              <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-cyan-500/20 text-cyan-300 font-black text-xs flex items-center justify-center shrink-0">2</span>
                <div>
                  <p className="font-bold text-white">Toca el Menú del Navegador</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    En <strong>Android (Chrome)</strong>: menú <strong>(⋮)</strong> arriba a la derecha.<br/>
                    En <strong>iPhone (Safari)</strong>: botón Compartir <strong>(⎋)</strong> abajo.
                  </p>
                </div>
              </div>

              <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-300 font-black text-xs flex items-center justify-center shrink-0">3</span>
                <div>
                  <p className="font-bold text-white">"Agregar a Pantalla Principal"</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Pulsa esa opción. ¡Listo! Se creará el ícono con el logo de <strong>Preanestesia</strong> en tu pantalla de inicio.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 1. SELECCIÓN DE MÓDULO */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <label className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <span>1. Elige el módulo que prefieras:</span>
              </label>
              <span className="text-[11px] text-cyan-400 font-medium">
                Seleccionado: <strong>{currentModule.title}</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {MODULE_SHORTCUTS.map(item => {
                const isSelected = item.key === selectedKey;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedKey(item.key)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 relative ${
                      isSelected
                        ? `bg-slate-800/95 ${item.borderClass} ring-2 ring-cyan-400 shadow-xl scale-[1.02]`
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700 hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <img 
                        src={item.iconPath} 
                        alt={item.shortTitle} 
                        className="w-11 h-11 rounded-xl shadow-md border border-slate-700/60 object-contain bg-slate-950 p-0.5" 
                      />
                      <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border ${
                        isSelected 
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' 
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}>
                        {item.badge}
                      </span>
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-white flex items-center gap-1">
                        {item.shortTitle}
                        {isSelected && <Check className="w-3.5 h-3.5 text-cyan-400 inline" />}
                      </h4>
                      <p className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">{item.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. ACCIONES RÁPIDAS: WHATSAPP, ABRIR, COPIAR */}
          <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              2. Abre o comparte el enlace directo para tu celular:
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Botón WhatsApp */}
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer active:scale-95"
                title="Envíate este enlace por WhatsApp a ti mismo o a un colega para abrirlo en el móvil"
              >
                <MessageCircle className="w-4 h-4 fill-slate-950" />
                <span>💬 Enviarme por WhatsApp</span>
              </a>

              {/* Botón Abrir Directo */}
              <button
                type="button"
                onClick={handleOpenDirectMode}
                className="p-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer active:scale-95"
                title="Abrir este módulo en una pestaña nueva con el formato directo"
              >
                <ExternalLink className="w-4 h-4" />
                <span>📲 Abrir en Teléfono / PC</span>
              </button>

              {/* Botón Copiar Enlace */}
              <button
                type="button"
                onClick={handleCopyDirectLink}
                className="p-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-2 border border-slate-700 transition-all cursor-pointer active:scale-95"
                title="Copiar enlace directo al portapapeles"
              >
                {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copiedLink ? '¡Enlace Copiado!' : 'Copiar Enlace'}</span>
              </button>
            </div>
          </div>

          {/* 3. SIMULADOR & CÓDIGO QR & PASOS POR DISPOSITIVO */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
            
            {/* IZQUIERDA: VISTA PREVIA DEL ÍCONO EN MÓVIL */}
            <div className="lg:col-span-5 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 border border-slate-800 rounded-3xl p-4 flex flex-col items-center justify-center space-y-3.5">
              <div className="flex items-center justify-between w-full px-2 text-[11px] text-slate-400">
                <span className="font-bold flex items-center gap-1 text-cyan-400">
                  <Eye className="w-3.5 h-3.5" /> Ícono en tu celular:
                </span>
                <span className="text-[10px] text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
                  Independiente
                </span>
              </div>

              {/* Realistic Phone Frame */}
              <div className="w-56 h-72 bg-slate-950 rounded-[28px] border-4 border-slate-700 shadow-2xl p-4 flex flex-col justify-between relative overflow-hidden" style={{ backgroundImage: 'radial-gradient(circle at 50% 30%, #1e293b 0%, #090d16 100%)' }}>
                {/* Notch */}
                <div className="w-16 h-3 bg-black/80 rounded-full mx-auto border border-slate-800/60" />

                {/* Simulated Home Screen with Icon */}
                <div className="flex flex-col items-center justify-center space-y-2 py-3">
                  <div className="relative group">
                    <img 
                      src={currentModule.iconPath} 
                      alt={currentModule.shortTitle}
                      className="w-16 h-16 rounded-2xl shadow-2xl border-2 border-white/20 transform hover:scale-105 transition-all duration-300 bg-slate-950 object-contain p-0.5" 
                    />
                    <div className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-cyan-400 rounded-full border-2 border-slate-950 flex items-center justify-center shadow">
                      <Check className="w-2.5 h-2.5 text-slate-950 stroke-[3]" />
                    </div>
                  </div>

                  <span className="text-xs font-black text-white text-center drop-shadow-md tracking-tight">
                    {currentModule.shortTitle}
                  </span>
                  <span className="text-[9px] text-slate-300 font-bold bg-black/60 px-2 py-0.5 rounded-full border border-slate-700/60">
                    AnestesiaPro
                  </span>
                </div>

                {/* Bottom Dock simulation */}
                <div className="w-full bg-white/10 backdrop-blur-md rounded-2xl p-1.5 flex items-center justify-around border border-white/10">
                  <div className="w-6 h-6 rounded-xl bg-slate-800/80 border border-slate-700" />
                  <div className="w-6 h-6 rounded-xl bg-slate-800/80 border border-slate-700" />
                  <div className="w-6 h-6 rounded-xl bg-cyan-500/80 border border-cyan-400 flex items-center justify-center">
                    <Smartphone className="w-3.5 h-3.5 text-slate-950" />
                  </div>
                  <div className="w-6 h-6 rounded-xl bg-slate-800/80 border border-slate-700" />
                </div>
              </div>

              <p className="text-[11px] text-slate-300 text-center leading-tight">
                Al pulsar este ícono en tu teléfono entrarás <strong>directamente a {currentModule.shortTitle}</strong> sin pantallas intermedias.
              </p>
            </div>

            {/* DERECHA: QR CODE Y GUÍA PASO A PASO */}
            <div className="lg:col-span-7 space-y-4">
              
              {/* QR CODE SCAN */}
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 flex flex-col sm:flex-row items-center gap-4">
                <div className="p-2 bg-white rounded-2xl shrink-0 shadow-lg">
                  <img 
                    src={qrCodeImageUrl} 
                    alt={`Escanear QR para ${currentModule.title}`} 
                    className="w-24 h-24 sm:w-28 sm:h-28 object-contain"
                  />
                </div>
                <div className="space-y-1.5 text-center sm:text-left">
                  <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400 flex items-center justify-center sm:justify-start gap-1">
                    <QrCode className="w-3.5 h-3.5" /> ¿Estás en tu computadora?
                  </span>
                  <h5 className="text-xs sm:text-sm font-black text-white">
                    Apunta la cámara de tu celular a este código QR
                  </h5>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    Se abrirá la página con la configuración oficial del módulo <strong>{currentModule.title}</strong> para guardarlo de inmediato.
                  </p>
                </div>
              </div>

              {/* PASOS POR NAVEGADOR: TABS ANDROID / IPHONE */}
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-cyan-400" />
                    Pasos exactos según tu sistema:
                  </span>
                  <div className="flex items-center gap-1 bg-slate-800 p-0.5 rounded-xl border border-slate-700">
                    <button
                      type="button"
                      onClick={() => setPlatformView('android')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        platformView === 'android'
                          ? 'bg-cyan-500 text-slate-950 font-black shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      🤖 Android
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlatformView('ios')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        platformView === 'ios'
                          ? 'bg-cyan-500 text-slate-950 font-black shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      🍏 iPhone
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlatformView('pc')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        platformView === 'pc'
                          ? 'bg-cyan-500 text-slate-950 font-black shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      💻 PC / Laptop
                    </button>
                  </div>
                </div>

                {platformView === 'android' ? (
                  <div className="space-y-2 text-xs text-slate-200 animate-fadeIn">
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">1</span>
                      <p className="leading-snug">
                        Abre el enlace en <strong>Google Chrome</strong> en tu celular.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">2</span>
                      <p className="leading-snug">
                        Toca el botón de los <strong>tres puntos verticales (⋮)</strong> en la esquina superior derecha del navegador.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">3</span>
                      <p className="leading-snug">
                        Selecciona <strong>"Agregar a la pantalla principal"</strong> (o <strong>"Instalar aplicación"</strong>).
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">4</span>
                      <p className="leading-snug">
                        Toca <strong>"Agregar"</strong>. ¡Listo! Queda el ícono <strong>fijo en tu pantalla</strong> y al tocarlo entra directamente a <strong>{currentModule.shortTitle}</strong>.
                      </p>
                    </div>
                  </div>
                ) : platformView === 'ios' ? (
                  <div className="space-y-2 text-xs text-slate-200 animate-fadeIn">
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">1</span>
                      <p className="leading-snug">
                        Abre el enlace en el navegador <strong>Safari</strong> de tu iPhone o iPad.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">2</span>
                      <p className="leading-snug">
                        Toca el botón <strong>Compartir <Share className="w-3.5 h-3.5 inline text-cyan-400 mx-0.5" /></strong> (el ícono del cuadrado con la flecha hacia arriba en la barra inferior).
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">3</span>
                      <p className="leading-snug">
                        Desliza hacia abajo y toca <strong>"Agregar a la pantalla de inicio"</strong> (ícono ⊞).
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">4</span>
                      <p className="leading-snug">
                        Toca <strong>"Agregar"</strong> arriba a la derecha. Queda <strong>fijo en tu pantalla</strong> y al tocarlo entra directamente.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 text-xs text-slate-200 animate-fadeIn">
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">1</span>
                      <p className="leading-snug">
                        Abre el enlace en <strong>Google Chrome</strong> o <strong>Microsoft Edge</strong> en tu computadora.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">2</span>
                      <p className="leading-snug">
                        En la barra de direcciones (arriba a la derecha), haz clic en el ícono de <strong>monitor con flecha (Instalar)</strong> o ve al menú <strong>(⋮) &gt; Guardar y compartir &gt; Crear acceso directo...</strong>
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">3</span>
                      <p className="leading-snug">
                        Marca la casilla <strong>"Abrir como ventana"</strong> y haz clic en <strong>"Crear"</strong> o <strong>"Instalar"</strong>.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">4</span>
                      <p className="leading-snug">
                        ¡Listo! Se crea un <strong>ícono fijo en el Escritorio de Windows/Mac</strong> y en la <strong>Barra de Tareas</strong>. Al hacer doble clic, entra directo como programa independiente.
                      </p>
                    </div>
                  </div>
                )}
              </div>

            </div>
          </div>

        </div>

        {/* FOOTER */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-slate-300">
            Módulo actual: <strong className="text-cyan-400">{currentModule.title}</strong>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={handleCopyDirectLink}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer transition-all flex items-center gap-1.5"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copiado' : 'Copiar enlace'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-black text-xs cursor-pointer transition-all shadow-md"
            >
              {t('shortcutModalClose')}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
