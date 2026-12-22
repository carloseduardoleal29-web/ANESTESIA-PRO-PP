import React, { useState, useEffect } from 'react';
import { TabType } from './types';
import { Header } from './components/Header';
import { Navbar } from './components/Navbar';
import { HomeModule } from './components/HomeModule';
import { PreanesthesiaModule } from './components/PreanesthesiaModule';
import { AirwayModule } from './components/AirwayModule';
import { ScalesModule } from './components/ScalesModule';
import { CalculatorModule } from './components/CalculatorModule';
import { VademecumModule } from './components/VademecumModule';
import { EducationModule } from './components/EducationModule';
import { ShockIndexModule } from './components/ShockIndexModule';
import { PreeclampsiaModule } from './components/PreeclampsiaModule';
import { OfflineIndicator } from './components/OfflinePWAControls';
import { GlobalNotificationBanner } from './components/GlobalNotificationBanner';
import { ViewportFramingAssistant } from './components/ViewportFramingAssistant';
import { AnimatedBanner } from './components/AnimatedBanner';
import { forceAppUpdate, isStaticHostingEnvironment } from './registerServiceWorker';
import { syncEducationResourcesWithServer } from './lib/educationStorage';
import { recordSectionVisit, syncGlobalVisit } from './lib/statsService';
import { reportDeviceInstallBeacon } from './lib/installTrackingService';
import { lockViewportFraming } from './lib/viewportManager';
import { RefreshCw, Sparkles, X, Crown, Palette, Edit3, ShieldAlert, Brain, Calculator, FileText, Monitor, Smartphone } from 'lucide-react';
import { DeveloperFooter } from './components/DeveloperFooter';
import { DeveloperModal } from './components/DeveloperModal';
import { ContactModal } from './components/ContactModal';
import { ShareModal } from './components/ShareModal';
import { FloatingRegistrationPrompt } from './components/FloatingRegistrationPrompt';
import { UserRegistrationModal } from './components/UserRegistrationModal';
import { PlanEliteModal } from './components/PlanEliteModal';
import { EliteLabModule } from './components/EliteLabModule';
import { MedicalArticleTranslator } from './components/MedicalArticleTranslator';
import { OperatingRoomCrisisModule } from './components/crisis/OperatingRoomCrisisModule';
import { MedicalCalculatorsEliteModule } from './components/calculators/MedicalCalculatorsEliteModule';
import { ElitePreanesthesiaModule } from './components/preanesthesia/ElitePreanesthesiaModule';
import { ThemeSelectorModal } from './components/ThemeSelectorModal';
import { AdminBillingEditorModal } from './components/AdminBillingEditorModal';
import { ModuleShortcutModal } from './components/ModuleShortcutModal';
import { PrivacyAndLegalModal } from './components/PrivacyAndLegalModal';
import { AppThemeMode, getActiveTheme, THEME_OPTIONS } from './lib/themeService';
import { requestPushPermissionAndSubscribe } from './lib/pushNotificationService';
import { isUserEliteActive, isUserRegistered, autoRestoreRegistrationAsync, flushPendingProfileSync, refreshUserEliteStatusFromCloud } from './lib/userRegistrationService';
import { EliteAccessGate } from './components/EliteAccessGate';
import { ModuleErrorBoundary } from './components/ErrorBoundary';
import { useTranslation } from './lib/i18nService';
import { WelcomeSplash } from './components/WelcomeSplash';
import { MobileBottomNav } from './components/MobileBottomNav';

export default function App() {
  const { t } = useTranslation();
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateRegistration, setUpdateRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [showDeveloperModal, setShowDeveloperModal] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showRegistrationModal, setShowRegistrationModal] = useState(false);
  const [registrationEditMode, setRegistrationEditMode] = useState(false);
  const [showPlanEliteModal, setShowPlanEliteModal] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showAdminBillingModal, setShowAdminBillingModal] = useState(false);
  const [showModuleShortcutModal, setShowModuleShortcutModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const p = new URLSearchParams(window.location.search);
    return (
      window.location.pathname === '/privacidad' ||
      p.get('tab') === 'privacidad' ||
      p.get('privacidad') === '1'
    );
  });
  const [privacyModalSection, setPrivacyModalSection] = useState<'privacidad' | 'legal' | 'datos'>('privacidad');
  const [initialShortcutKey, setInitialShortcutKey] = useState<string>('preanesthesia');
  const [activeShortcutNotice, setActiveShortcutNotice] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      return p.get('shortcut_module');
    }
    return null;
  });
  const [eliteAccessVersion, setEliteAccessVersion] = useState(0);
  const [activeTheme, setActiveTheme] = useState<AppThemeMode>(() => {
    try {
      return typeof getActiveTheme === 'function' ? getActiveTheme() : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [eliteLabTab, setEliteLabTab] = useState<'simulador' | 'traductor' | 'crisis' | 'preanestesia' | 'calculadoras' | null>(null);

  useEffect(() => {
    const handleEliteUnlocked = () => {
      setEliteAccessVersion(v => v + 1);
    };
    const handleProfileUpdated = () => {
      setEliteAccessVersion(v => v + 1);
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        requestPushPermissionAndSubscribe(undefined, { silent: true }).catch(() => {});
      }
    };
    window.addEventListener('anestesiapro_elite_unlocked', handleEliteUnlocked);
    window.addEventListener('anestesiapro_user_profile_updated', handleProfileUpdated);
    return () => {
      window.removeEventListener('anestesiapro_elite_unlocked', handleEliteUnlocked);
      window.removeEventListener('anestesiapro_user_profile_updated', handleProfileUpdated);
    };
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const customEvent = e as CustomEvent<{ registration: ServiceWorkerRegistration }>;
      setUpdateAvailable(true);
      if (customEvent.detail?.registration) {
        setUpdateRegistration(customEvent.detail.registration);
      }
    };
    window.addEventListener('anestesiapro-update-available', handler);
    return () => window.removeEventListener('anestesiapro-update-available', handler);
  }, []);

  useEffect(() => {
    const handleOpenRegistration = (e: Event) => {
      const customEvent = e as CustomEvent<{ editMode?: boolean }>;
      setRegistrationEditMode(customEvent.detail?.editMode || false);
      setShowRegistrationModal(true);
    };

    const handleOpenPlanElite = () => {
      setShowPlanEliteModal(true);
    };

    const handleOpenEliteLab = (e: any) => {
      setEliteLabTab(e.detail?.tab || 'simulador');
    };

    const handleOpenTranslator = () => {
      setEliteLabTab('traductor');
    };

    const handleOpenCrisis = () => {
      setEliteLabTab('crisis');
    };

    const handleOpenCalculadorasAvanzadas = (e?: any) => {
      setEliteLabTab('calculadoras');
      const targetCalc = e?.detail?.calc || e?.detail?.key;
      if (targetCalc) {
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('anestesiapro_set_calculator_key', { detail: { key: targetCalc } }));
        }, 50);
      }
    };

    const handleOpenPreanestesiaElite = () => {
      setEliteLabTab('preanestesia');
    };

    const handleOpenTheme = () => {
      setShowThemeModal(true);
    };

    const handleOpenAdminBilling = () => {
      setShowAdminBillingModal(true);
    };

    const handleThemeUpdated = (e: any) => {
      if (e.detail) {
        setActiveTheme(e.detail);
      }
    };

    const handleOpenShortcutModal = (e: any) => {
      setInitialShortcutKey(e?.detail?.key || 'preanesthesia');
      setShowModuleShortcutModal(true);
    };

    const handleOpenPrivacyModal = (e: any) => {
      const sec = e?.detail?.section;
      if (sec === 'privacidad' || sec === 'legal' || sec === 'datos') {
        setPrivacyModalSection(sec);
      } else {
        setPrivacyModalSection('privacidad');
      }
      setShowPrivacyModal(true);
    };

    window.addEventListener('anestesiapro_open_user_registration', handleOpenRegistration);
    window.addEventListener('anestesiapro_open_registration_modal', handleOpenRegistration);
    window.addEventListener('anestesiapro_open_plan_elite_modal', handleOpenPlanElite);
    window.addEventListener('anestesiapro_open_elite_lab', handleOpenEliteLab);
    window.addEventListener('anestesiapro_open_translator', handleOpenTranslator);
    window.addEventListener('anestesiapro_open_crisis_modal', handleOpenCrisis);
    window.addEventListener('anestesiapro_open_calculadoras_avanzadas', handleOpenCalculadorasAvanzadas);
    window.addEventListener('anestesiapro_open_preanestesia_elite', handleOpenPreanestesiaElite);
    window.addEventListener('anestesiapro_open_theme_modal', handleOpenTheme);
    window.addEventListener('anestesiapro_open_admin_billing_modal', handleOpenAdminBilling);
    window.addEventListener('anestesiapro_theme_updated', handleThemeUpdated);
    window.addEventListener('anestesiapro_open_module_shortcuts', handleOpenShortcutModal);
    window.addEventListener('anestesiapro_open_privacy_modal', handleOpenPrivacyModal);

    return () => {
      window.removeEventListener('anestesiapro_open_user_registration', handleOpenRegistration);
      window.removeEventListener('anestesiapro_open_registration_modal', handleOpenRegistration);
      window.removeEventListener('anestesiapro_open_plan_elite_modal', handleOpenPlanElite);
      window.removeEventListener('anestesiapro_open_elite_lab', handleOpenEliteLab);
      window.removeEventListener('anestesiapro_open_translator', handleOpenTranslator);
      window.removeEventListener('anestesiapro_open_crisis_modal', handleOpenCrisis);
      window.removeEventListener('anestesiapro_open_calculadoras_avanzadas', handleOpenCalculadorasAvanzadas);
      window.removeEventListener('anestesiapro_open_preanestesia_elite', handleOpenPreanestesiaElite);
      window.removeEventListener('anestesiapro_open_theme_modal', handleOpenTheme);
      window.removeEventListener('anestesiapro_open_admin_billing_modal', handleOpenAdminBilling);
      window.removeEventListener('anestesiapro_theme_updated', handleThemeUpdated);
      window.removeEventListener('anestesiapro_open_module_shortcuts', handleOpenShortcutModal);
      window.removeEventListener('anestesiapro_open_privacy_modal', handleOpenPrivacyModal);
    };
  }, []);

  // Dynamic Head & Web App Manifest updater for module-specific home screen shortcuts
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    
    // Auto open shortcut laboratory if requested via dev / author query
    if (
      params.get('test_shortcuts') === 'true' || 
      params.get('carlos') === 'shortcuts' ||
      params.get('carlos') === 'movil' ||
      params.get('shortcuts') === 'true' ||
      params.get('acceso') === 'movil' ||
      params.get('accesos') === 'true' ||
      params.get('accesos') === '1'
    ) {
      setShowModuleShortcutModal(true);
    }

    const shortcutMod = params.get('shortcut_module');
    if (!shortcutMod) return;

    const modKey = shortcutMod.toLowerCase();
    const manifestUrl = `/api/manifest-module/${modKey}`;
    const iconUrl = `/icons/shortcut-${modKey}-192.png`;

    // 1. Update or create Manifest Link
    let manifestLink = document.querySelector('link[rel="manifest"]') as HTMLLinkElement;
    if (manifestLink) {
      manifestLink.href = manifestUrl;
    } else {
      manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      manifestLink.href = manifestUrl;
      document.head.appendChild(manifestLink);
    }

    // 2. Update or create Apple Touch Icon
    let touchIcon = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement;
    if (touchIcon) {
      touchIcon.href = iconUrl;
    } else {
      touchIcon = document.createElement('link');
      touchIcon.rel = 'apple-touch-icon';
      touchIcon.href = iconUrl;
      document.head.appendChild(touchIcon);
    }

    // 3. Update Apple Web App Title
    const titleMap: Record<string, string> = {
      calc: 'Calculadora de Inducción Anestésica',
      calculadoras: 'Calculadora de Inducción Anestésica',
      airway: 'Vía Aérea',
      viaaerea: 'Vía Aérea',
      preanesthesia: 'Preanestesia',
      preanestesia: 'Preanestesia',
      preeclampsia: 'Preeclampsia',
      vademecum: 'Vademécum Anestésico',
      shock: 'Shock 1:1:1',
      indiceshock: 'Shock 1:1:1'
    };
    const modShortTitle = titleMap[modKey] || 'AnestesiaPro';

    let metaTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]') as HTMLMetaElement;
    if (metaTitle) {
      metaTitle.content = modShortTitle;
    } else {
      metaTitle = document.createElement('meta');
      metaTitle.name = 'apple-mobile-web-app-title';
      metaTitle.content = modShortTitle;
      document.head.appendChild(metaTitle);
    }

    document.title = `${modShortTitle} - AnestesiaPro`;
  }, []);

  const handleApplyUpdate = async () => {
    setIsUpdating(true);
    if (updateRegistration && updateRegistration.waiting) {
      updateRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      await forceAppUpdate();
    }
  };

  const [activeTab, setActiveTab] = useState<TabType>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const recurso = params.get('recurso');
      if (recurso) {
        if (recurso === 'preeclampsia' || recurso.toLowerCase().includes('preeclampsia')) {
          return 'preeclampsia';
        }
        return 'educacion';
      }
      const tab = params.get('tab') as TabType;
      if (tab && ['inicio', 'preanestesia', 'viaAerea', 'escalas', 'calculadora', 'vademecum', 'educacion', 'indiceShock', 'preeclampsia'].includes(tab)) {
        return tab;
      }
    }
    return 'inicio';
  });

  const [selectedEducationId, setSelectedEducationId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const recurso = params.get('recurso');
      if (recurso) {
        if (recurso === 'preeclampsia' || recurso.toLowerCase().includes('preeclampsia')) {
          return null;
        }
        if (recurso === 'emotive' || recurso.includes('emotive')) {
          return 'res-protocolo-emotive-hemorragia-posparto-2026';
        }
        return recurso;
      }
    }
    return null;
  });

  const isPreeclampsiaRouteId = (id?: string | null) =>
    Boolean(id && (id === 'preeclampsia' || id === 'res-preeclampsia-eclampsia-enfoque-anestesiologico' || id.toLowerCase().includes('preeclampsia')));

  const handleOpenResourceOrModule = (id: string) => {
    if (isPreeclampsiaRouteId(id)) {
      setSelectedEducationId(null);
      setActiveTab('preeclampsia');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setSelectedEducationId(id);
    setActiveTab('educacion');
  };

  // Sync global visit & auto-restore/sync any locally saved doctor registration on initial startup
  useEffect(() => {
    syncGlobalVisit().catch(() => {});
    autoRestoreRegistrationAsync().catch(() => {});
    reportDeviceInstallBeacon().catch(() => {});
  }, []);

  // Track visits to active main sections & nudge unregistered users as they explore
  useEffect(() => {
    if (activeTab) {
      recordSectionVisit(activeTab);
      if (activeTab !== 'inicio' && !isUserRegistered()) {
        window.dispatchEvent(new CustomEvent('anestesiapro_user_navigation_invite', { detail: { tab: activeTab } }));
      }
    }
  }, [activeTab]);

  // Track visits to Élite submodules & nudge unregistered users
  useEffect(() => {
    if (eliteLabTab) {
      const eliteKeyMap: Record<string, string> = {
        simulador: 'simulador',
        traductor: 'traductor',
        crisis: 'crisis',
        calculadoras: 'calculadoras_avanzadas',
        preanestesia: 'preanestesia_elite'
      };
      recordSectionVisit(eliteKeyMap[eliteLabTab] || eliteLabTab);
      if (!isUserRegistered()) {
        window.dispatchEvent(new CustomEvent('anestesiapro_user_navigation_invite', { detail: { eliteLabTab } }));
      }
    }
  }, [eliteLabTab]);

  // Global background sync using lightweight /api/education/version check (~150 bytes)
  useEffect(() => {
    let lastGlobalSync = 0;
    let lastEliteRefresh = 0;
    let lastKnownServerVersion: number | string | null = null;
    let lastKnownServerCount: number | null = null;

    const runFullSync = (force: boolean = false) => {
      const now = Date.now();
      if (!force && now - lastGlobalSync < 60000) return;
      lastGlobalSync = now;
      try {
        const isAdmin = localStorage.getItem('anestesiapro_admin_mode') === 'true' ||
                        sessionStorage.getItem('anestesiapro_author_session') === 'true';
        syncEducationResourcesWithServer(isAdmin, force).catch(() => {});
      } catch {}
    };

    const checkVersionAndSyncIfNeeded = async () => {
      if (isStaticHostingEnvironment()) return;
      const now = Date.now();
      if (now - lastGlobalSync < 45000) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      try {
        const res = await fetch(`/api/education/version?t=${now}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const ver = data?.version;
        const cnt = data?.count;
        if (lastKnownServerVersion !== ver || lastKnownServerCount !== cnt) {
          lastKnownServerVersion = ver;
          lastKnownServerCount = cnt;
          runFullSync(false);
        }
      } catch {}
    };

    // Delay initial background sync slightly so UI mounts & responds instantaneously
    const bootTimer = setTimeout(() => {
      runFullSync(false);
    }, 900);

    const interval = setInterval(() => {
      checkVersionAndSyncIfNeeded();
    }, 180000); // Check tiny version endpoint every 3 minutes

    const onFocusOrOnline = () => {
      checkVersionAndSyncIfNeeded();
      flushPendingProfileSync().catch(() => {});
      const now = Date.now();
      if (now - lastEliteRefresh > 5 * 60 * 1000 && isUserRegistered() && !isUserEliteActive()) {
        lastEliteRefresh = now;
        refreshUserEliteStatusFromCloud(false).catch(() => {});
      }
    };
    const onNewPublish = () => runFullSync(true);

    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);
    window.addEventListener('anestesiapro_new_resource_published', onNewPublish);

    return () => {
      clearTimeout(bootTimer);
      clearInterval(interval);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
      window.removeEventListener('anestesiapro_new_resource_published', onNewPublish);
    };
  }, []);

  // Auto-register or refresh WebPush subscription on device launch
  useEffect(() => {
    const autoSyncPushSubscription = async () => {
      try {
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          await requestPushPermissionAndSubscribe(undefined, { silent: true });
        }
      } catch (e) {
        console.warn('[Push AutoSync] Notice:', e);
      }
    };
    autoSyncPushSubscription();
  }, []);

  // Auto-frame lock viewport on load and screen resize
  useEffect(() => {
    lockViewportFraming();
    window.addEventListener('resize', lockViewportFraming, { passive: true });
    window.addEventListener('orientationchange', lockViewportFraming, { passive: true });
    return () => {
      window.removeEventListener('resize', lockViewportFraming);
      window.removeEventListener('orientationchange', lockViewportFraming);
    };
  }, []);

  const currentThemeObj = (THEME_OPTIONS && Array.isArray(THEME_OPTIONS) && THEME_OPTIONS.find(t => t.id === activeTheme)) || (THEME_OPTIONS && THEME_OPTIONS[0]) || { id: 'dark', name: 'Oscuro', bgClasses: 'bg-slate-950 text-slate-100', primaryColor: '#06b6d4' };

  return (
    <div className={`min-h-screen min-h-[100dvh] w-full max-w-full overflow-x-clip ${currentThemeObj.bgClasses} flex flex-col font-sans selection:bg-cyan-500 selection:text-slate-950 antialiased transition-colors duration-300`}>
      {/* Mobile Viewport & Auto-Framing Assistant */}
      <ViewportFramingAssistant />

      {/* Top Header */}
      <Header 
        setActiveTab={setActiveTab} 
        onSelectEducationResource={handleOpenResourceOrModule} 
      />

      <AnimatedBanner onOpenDeveloperModal={() => setShowDeveloperModal(true)} />

      {/* PWA Update Banner */}
      {updateAvailable && (
        <div className="bg-gradient-to-r from-cyan-600 via-teal-600 to-emerald-600 text-slate-950 px-4 py-2.5 shadow-xl flex items-center justify-between gap-3 text-xs font-semibold z-40 border-b border-cyan-400/40 animate-in slide-in-from-top duration-300">
          <div className="flex items-center gap-2 max-w-2xl">
            <span className="p-1 rounded-full bg-slate-950/20 text-slate-950 shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <span>
              <strong>{t('updateBannerTitle')}</strong> {t('updateBannerDesc')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleApplyUpdate}
              disabled={isUpdating}
              className="min-h-[40px] bg-slate-950 hover:bg-slate-900 text-white font-bold px-3.5 py-1.5 rounded-lg shadow-md transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
              <span>{isUpdating ? t('updateBannerUpdating') : t('updateBannerAction')}</span>
            </button>
            <button
              onClick={() => setUpdateAvailable(false)}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center hover:bg-black/10 rounded-md text-slate-900 transition-colors cursor-pointer"
              title="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Navigation Bar - Sticky at top */}
      <Navbar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Global Clinical Update & Notification Banner */}
      <GlobalNotificationBanner
        onOpenResource={handleOpenResourceOrModule}
        onNavigateToEducation={() => {
          setActiveTab('educacion');
        }}
      />

      {/* Main Content Area - Total Fault Isolation with ModuleErrorBoundary */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-2.5 py-2.5 sm:px-4 sm:py-4 md:p-6 pb-24 md:pb-12 min-w-0 overflow-x-clip">
        {activeTab === 'inicio' && (
          <ModuleErrorBoundary moduleName="Panel Principal">
            <HomeModule 
              setActiveTab={setActiveTab} 
              onSelectEducationResource={handleOpenResourceOrModule} 
            />
          </ModuleErrorBoundary>
        )}
        {activeTab === 'preanestesia' && (
          <ModuleErrorBoundary moduleName="Evaluación Preanestésica">
            <PreanesthesiaModule />
          </ModuleErrorBoundary>
        )}
        {activeTab === 'viaAerea' && (
          <ModuleErrorBoundary moduleName="Vía Aérea Difícil (VORTEX)">
            <AirwayModule />
          </ModuleErrorBoundary>
        )}
        {activeTab === 'escalas' && (
          <ModuleErrorBoundary moduleName="Escalas Anestésicas">
            <ScalesModule />
          </ModuleErrorBoundary>
        )}
        {activeTab === 'indiceShock' && (
          <ModuleErrorBoundary moduleName="Índice de Shock">
            <ShockIndexModule />
          </ModuleErrorBoundary>
        )}
        {activeTab === 'calculadora' && (
          <ModuleErrorBoundary moduleName="Calculadoras Clínicas">
            <CalculatorModule />
          </ModuleErrorBoundary>
        )}
        {activeTab === 'vademecum' && (
          <ModuleErrorBoundary moduleName="Vademécum Anestésico">
            <VademecumModule />
          </ModuleErrorBoundary>
        )}
        {activeTab === 'preeclampsia' && (
          <ModuleErrorBoundary moduleName="Protocolo Obstétrico & Preeclampsia">
            <PreeclampsiaModule onBack={() => setActiveTab('inicio')} />
          </ModuleErrorBoundary>
        )}
        {activeTab === 'educacion' && (
          <ModuleErrorBoundary moduleName="Educación Médica Continua">
            <EducationModule 
              initialResourceId={selectedEducationId} 
              onClearInitialResource={() => setSelectedEducationId(null)} 
            />
          </ModuleErrorBoundary>
        )}
      </main>

      {/* Developer & Clinical Author Showcase Footer */}
      <DeveloperFooter 
        onOpenDeveloperModal={() => setShowDeveloperModal(true)}
        onOpenContactModal={() => setShowContactModal(true)}
        onOpenShareModal={() => setShowShareModal(true)}
        onOpenPrivacyModal={(sec = 'privacidad') => {
          setPrivacyModalSection(sec);
          setShowPrivacyModal(true);
        }}
      />

      {/* Developer Showcase Profile Modal */}
      <DeveloperModal
        isOpen={showDeveloperModal}
        onClose={() => setShowDeveloperModal(false)}
        onOpenContact={() => setShowContactModal(true)}
        onOpenShare={() => setShowShareModal(true)}
      />

      {/* Contact Direct Modal */}
      {showContactModal && (
        <ContactModal
          isOpen={showContactModal}
          onClose={() => setShowContactModal(false)}
        />
      )}

      {/* Share Modal */}
      {showShareModal && (
        <ShareModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          shareData={{
            title: 'AnestesiaPro • Suite Clínica para Anestesiólogos',
            description: 'Suite médica creada por el Dr. Carlos Leal (C.E. LEAL studio). Evaluación preanestésica con informe en PDF, predicción de vía aérea, calculadoras farmacológicas y protocolos.',
            url: typeof window !== 'undefined' ? window.location.origin : 'https://anestesiapro.lat'
          }}
        />
      )}

      {/* Non-blocking Floating Registration Banner & Carnet Activator */}
      <FloatingRegistrationPrompt />

      {/* User Registration & Digital Carnet Modal */}
      {showRegistrationModal && (
        <UserRegistrationModal
          isOpen={showRegistrationModal}
          initialEditMode={registrationEditMode}
          onClose={() => setShowRegistrationModal(false)}
        />
      )}

      {/* Plan Élite Official Modal */}
      {showPlanEliteModal && (
        <PlanEliteModal
          isOpen={showPlanEliteModal}
          onClose={() => setShowPlanEliteModal(false)}
        />
      )}

      {/* Theme Selector Modal */}
      {showThemeModal && (
        <ThemeSelectorModal
          isOpen={showThemeModal}
          onClose={() => setShowThemeModal(false)}
          activeTheme={activeTheme}
          onSelectTheme={(t) => setActiveTheme(t)}
        />
      )}

      {/* Admin Billing Details Editor Modal (Dr. Carlos Leal) */}
      {showAdminBillingModal && (
        <AdminBillingEditorModal
          isOpen={showAdminBillingModal}
          onClose={() => setShowAdminBillingModal(false)}
        />
      )}

      {/* Private Module Shortcut & Home Screen Laboratory (Dr. Carlos Leal) */}
      {showModuleShortcutModal && (
        <ModuleShortcutModal
          isOpen={showModuleShortcutModal}
          initialModuleKey={initialShortcutKey}
          onClose={() => setShowModuleShortcutModal(false)}
        />
      )}

      {/* Privacy Policy, Medical Disclaimer & Data Deletion Modal */}
      {showPrivacyModal && (
        <PrivacyAndLegalModal
          isOpen={showPrivacyModal}
          initialSection={privacyModalSection}
          onClose={() => setShowPrivacyModal(false)}
        />
      )}

      {/* Standalone Fullscreen Modal View for Élite Modules (NO extra administrative ribbons/headers) */}
      {eliteLabTab && (
        <div className="fixed inset-0 z-50 bg-slate-950 overflow-y-auto">
          {/* DEDICATED CLEAN HEADER FOR EACH SPECIFIC ÉLITE MODULE */}
          <div className="sticky top-0 z-50 bg-slate-900 border-b border-amber-500/40 px-4 py-3 flex items-center justify-between text-white shadow-xl">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/40 shrink-0">
                <Crown className="w-4 h-4 fill-current text-amber-300" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 px-2 py-0.2 rounded font-mono">
                    {t('eliteModuleBadge')}
                  </span>
                </div>
                <h3 className="font-extrabold text-xs sm:text-sm text-white">
                  {
                    eliteLabTab === 'simulador' ? t('eliteTitleSimulador') :
                    eliteLabTab === 'traductor' ? t('eliteTitleTraductor') :
                    eliteLabTab === 'crisis' ? t('eliteTitleCrisis') :
                    eliteLabTab === 'calculadoras' ? t('eliteTitleCalculadoras') :
                    eliteLabTab === 'preanestesia' ? t('eliteTitlePreanestesia') : t('eliteModuleBadge')
                  }
                </h3>
              </div>
            </div>
            
            <button
              onClick={() => setEliteLabTab(null)}
              className="min-h-[40px] px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-black rounded-xl border border-slate-700 cursor-pointer transition-all hover:text-white shrink-0 active:scale-95"
            >
              {t('eliteBackToMenu')}
            </button>
          </div>

          {/* STANDALONE COMPONENT RENDER FOR EACH SPECIFIC MODULE */}
          <div className="p-3 sm:p-5 max-w-6xl mx-auto">
            {!isUserEliteActive() ? (
              <EliteAccessGate 
                onClose={() => setEliteLabTab(null)} 
                onUnlocked={() => setEliteAccessVersion(v => v + 1)}
                moduleTitle={
                  eliteLabTab === 'simulador' ? t('cardSimTitle') :
                  eliteLabTab === 'traductor' ? t('cardTransTitle') :
                  eliteLabTab === 'crisis' ? t('cardCrisisTitle') :
                  eliteLabTab === 'calculadoras' ? t('cardEliteCalcTitle') :
                  t('cardElitePreTitle')
                }
              />
            ) : (
              <ModuleErrorBoundary
                key={`${eliteLabTab}-${eliteAccessVersion}`}
                moduleName={
                  eliteLabTab === 'simulador' ? t('cardSimTitle') :
                  eliteLabTab === 'traductor' ? t('cardTransTitle') :
                  eliteLabTab === 'crisis' ? t('cardCrisisTitle') :
                  eliteLabTab === 'calculadoras' ? t('cardEliteCalcTitle') :
                  t('cardElitePreTitle')
                }
              >
                {eliteLabTab === 'simulador' && <EliteLabModule initialTab="simulador" />}
                {eliteLabTab === 'traductor' && <MedicalArticleTranslator />}
                {eliteLabTab === 'crisis' && <OperatingRoomCrisisModule />}
                {eliteLabTab === 'calculadoras' && <MedicalCalculatorsEliteModule />}
                {eliteLabTab === 'preanestesia' && <ElitePreanesthesiaModule />}
              </ModuleErrorBoundary>
            )}
          </div>
        </div>
      )}

      {/* Banner flotante de instalación rápida cuando se accede por URL de acceso directo */}
      {activeShortcutNotice && (
        <div className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-6 sm:max-w-md z-40 bg-slate-900/95 backdrop-blur-md border border-cyan-500/70 text-white rounded-2xl p-3 shadow-2xl flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 shrink-0">
              <Smartphone className="w-5 h-5 text-cyan-300 animate-pulse" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black text-cyan-200 truncate">
                {t('shortcutBannerPrefix')} {activeShortcutNotice === 'preanesthesia' ? t('navPreanestesia') : activeShortcutNotice}
              </p>
              <p className="text-[11px] text-slate-300 leading-tight">
                {t('shortcutBannerDesc')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => {
                setInitialShortcutKey(activeShortcutNotice);
                setShowModuleShortcutModal(true);
              }}
              className="min-h-[40px] px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black rounded-lg transition-all cursor-pointer shadow"
            >
              {t('shortcutBannerGuide')}
            </button>
            <button
              onClick={() => setActiveShortcutNotice(null)}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-all cursor-pointer"
              title="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Native Mobile Bottom Navigation Bar (< md only) */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenShare={() => setShowShareModal(true)}
        onOpenDeveloper={() => setShowDeveloperModal(true)}
        onOpenPrivacy={(sec = 'privacidad') => {
          setPrivacyModalSection(sec);
          setShowPrivacyModal(true);
        }}
      />

      {/* Persistent Offline & Quirófano Status Indicator */}
      <OfflineIndicator />

      {/* Ultra-short animated ECG welcome entrance (once per session) */}
      <WelcomeSplash />
    </div>
  );
}
