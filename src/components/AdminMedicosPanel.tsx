import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Users, Search, ShieldCheck, RefreshCw, X, FileSpreadsheet, FileJson,
  Globe, Mail, Phone, Calendar, Smartphone, Trash2, CheckCircle2,
  Stethoscope, Building2, Sparkles, Star, Eye, Zap, Bell, Crown,
  Cloud, MessageCircle, ChevronDown, SlidersHorizontal, CreditCard, Upload
} from 'lucide-react';
import {
  RegisteredUser,
  RegistrationStatsSummary,
  getCachedRealRegisteredUsers,
  getRegisteredUsersList,
  loadMoreRegisteredUsersPage,
  runClientDeepCloudRescue,
  updateAdminUserElitePlan,
  deleteAdminUser,
  exportUsersToCSV,
  exportUsersToJSON,
  importUsersFromJsonBackup,
  getWelcomeWhatsAppUrl,
  normalizePhoneForWhatsApp,
  isCarlosAdminUser
} from '../lib/userRegistrationService';
import {
  AppInstallSummary,
  fetchAppInstallSummary,
  getCachedAppInstallSummary
} from '../lib/installTrackingService';
import { resolveAppUrl } from '../lib/statsService';
import { isStaticHostingEnvironment } from '../registerServiceWorker';
import { DigitalCredentialModal } from './DigitalCredentialModal';
import { saveCloudNotification } from '../lib/cloudEducationService';
import {
  requestPushPermissionAndSubscribe,
  triggerTestPushNotification,
  sendWelcomePushFromAdmin,
  getNotificationPermission
} from '../lib/pushNotificationService';

interface AdminMedicosPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

type SegmentFilter = 'all' | 'real_colleagues' | 'play_store' | 'web' | 'pwa' | 'whatsapp' | 'elite' | 'standard';

type OriginKind = 'play_store' | 'pwa' | 'web';

function getDoctorOrigin(m: RegisteredUser): OriginKind {
  if (m.installSource === 'play_store') return 'play_store';
  if (m.installSource === 'pwa' || m.isInstalledPWA) return 'pwa';
  return 'web';
}

function getDoctorDeviceLabel(m: RegisteredUser): string {
  const plat = (m.platform || '').toLowerCase();
  const dev = (m.device || '').toLowerCase();
  if (plat === 'android' || dev.includes('android')) return 'Android';
  if (plat === 'ios' || dev.includes('iphone') || dev.includes('ipad') || dev.includes('ios')) return 'iOS';
  if (plat === 'pc' || dev.includes('pc') || dev.includes('windows') || dev.includes('mac')) return 'PC';
  return '';
}

function renderOriginBadge(m: RegisteredUser) {
  const origin = getDoctorOrigin(m);
  const device = getDoctorDeviceLabel(m);
  if (origin === 'play_store') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.62rem] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 whitespace-nowrap">
        <Smartphone className="w-3 h-3" />
        Play Store{device ? ` • ${device}` : ''}
      </span>
    );
  }
  if (origin === 'pwa') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.62rem] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-400/40 whitespace-nowrap">
        <Smartphone className="w-3 h-3" />
        App PWA{device ? ` • ${device}` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.62rem] font-bold bg-slate-800 text-slate-300 border border-slate-700 whitespace-nowrap">
      <Globe className="w-3 h-3 text-sky-400" />
      Web{device ? ` • ${device}` : ''}
    </span>
  );
}

export const AdminMedicosPanel: React.FC<AdminMedicosPanelProps> = ({ isOpen, onClose }) => {
  const [medicos, setMedicos] = useState<RegisteredUser[]>(() => getCachedRealRegisteredUsers());
  const [installSummary, setInstallSummary] = useState<AppInstallSummary | null>(() => getCachedAppInstallSummary());
  const [activeView, setActiveView] = useState<'doctors' | 'installs'>('doctors');
  const [statsSummary, setStatsSummary] = useState<RegistrationStatsSummary | null>(null);
  const [lastDocSnapshot, setLastDocSnapshot] = useState<any>(null);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);

  const [initialFetching, setInitialFetching] = useState<boolean>(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);
  const [isDeepScanning, setIsDeepScanning] = useState<boolean>(false);
  const [showTools, setShowTools] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [segmentFilter, setSegmentFilter] = useState<SegmentFilter>('all');
  const [countryFilter, setCountryFilter] = useState<string>('all');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);

  const [selectedDoctorForCarnet, setSelectedDoctorForCarnet] = useState<RegisteredUser | null>(null);
  const [pushStatus, setPushStatus] = useState<NotificationPermission>(() => getNotificationPermission());
  const [isActivatingPush, setIsActivatingPush] = useState<boolean>(false);
  const [isSendingTestPush, setIsSendingTestPush] = useState<boolean>(false);
  const [sendingWelcomeId, setSendingWelcomeId] = useState<string | null>(null);

  // Direct Push / WhatsApp message composer state
  const [messageDoctor, setMessageDoctor] = useState<RegisteredUser | null>(null);
  const [messageTitle, setMessageTitle] = useState<string>('');
  const [messageBody, setMessageBody] = useState<string>('');
  const [sendingMessage, setSendingMessage] = useState<boolean>(false);

  // Elite Plan editor modal state
  const [editingPlanDoctor, setEditingPlanDoctor] = useState<RegisteredUser | null>(null);
  const [planTypeInput, setPlanTypeInput] = useState<'1m' | '3m' | '6m' | '1y' | 'lifetime' | 'standard'>('3m');
  const [planNotesInput, setPlanNotesInput] = useState<string>('');
  const [savingPlan, setSavingPlan] = useState<boolean>(false);

  // Inline 2-step delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const showToast = (type: 'ok' | 'err', text: string, ms = 6000) => {
    setFeedback({ type, text });
    if (ms > 0) {
      window.setTimeout(() => {
        setFeedback((curr) => (curr?.text === text ? null : curr));
      }, ms);
    }
  };

  const loadAndSyncDoctors = async (showNotice: boolean = false, forceCloud: boolean = false) => {
    setIsSyncingCloud(true);
    try {
      const [res, installsRes] = await Promise.all([
        Promise.race([
          getRegisteredUsersList('2534', forceCloud, 100),
          new Promise<any>((resolve) =>
            setTimeout(() => resolve({ success: false, isTimeout: true }), forceCloud ? 10500 : 6500)
          )
        ]),
        fetchAppInstallSummary(forceCloud).catch(() => null)
      ]);

      if (installsRes) setInstallSummary(installsRes);
      setLastSyncTime(new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }));

      if (res.success && Array.isArray(res.users)) {
        setMedicos(res.users);
        if (res.stats) setStatsSummary(res.stats);
        setLastDocSnapshot(res.lastDocSnapshot || null);
        setHasMore(Boolean(res.hasMore));
        if (showNotice) {
          const colleagues = res.users.filter((u: RegisteredUser) => !isCarlosAdminUser(u)).length;
          const psCount = installsRes?.totalPlayStore ?? installSummary?.totalPlayStore ?? 0;
          showToast(
            'ok',
            `Sincronizado: ${res.users.length} registrados (${colleagues} colegas)${psCount > 0 ? ` • ${psCount} inst. Play Store` : ''}.`
          );
        }
      } else if (res.isTimeout) {
        showToast('err', 'La nube tardó en responder. Se muestran los registros reales cargados.');
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Error consultando la nube.');
    } finally {
      setInitialFetching(false);
      setIsSyncingCloud(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const cached = getCachedRealRegisteredUsers();
    if (cached.length > 0) setMedicos(cached);
    setInitialFetching(cached.length <= 1);
    loadAndSyncDoctors(false, cached.length <= 1);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (messageDoctor) {
          setMessageDoctor(null);
        } else if (editingPlanDoctor) {
          setEditingPlanDoctor(null);
        } else if (selectedDoctorForCarnet) {
          setSelectedDoctorForCarnet(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const handleLoadMore = async () => {
    if (!lastDocSnapshot || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await loadMoreRegisteredUsersPage(medicos, lastDocSnapshot, 100);
      setMedicos(res.users);
      setStatsSummary(res.stats);
      setLastDocSnapshot(res.lastDocSnapshot);
      setHasMore(res.hasMore);
    } catch (err: any) {
      showToast('err', 'No se pudieron cargar más registros: ' + (err?.message || 'error'));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleDeepRescue = async () => {
    setIsDeepScanning(true);
    try {
      const data = await runClientDeepCloudRescue('2534', medicos.length);
      setLastSyncTime(new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }));
      if (data.success && Array.isArray(data.users) && data.users.length > 0) {
        setMedicos(data.users);
        showToast('ok', data.message || `Rescate completado: ${data.users.length} perfiles reales.`);
      } else {
        showToast('err', 'No se encontraron registros reales adicionales.');
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Error ejecutando el rescate en la nube.');
    } finally {
      setIsDeepScanning(false);
    }
  };

  const handlePreviewBanner = () => {
    onClose();
    sessionStorage.setItem('anestesiapro_preview_banner', 'true');
    window.dispatchEvent(new CustomEvent('anestesiapro_preview_registration_banner'));
  };

  const handleActivatePush = async () => {
    setIsActivatingPush(true);
    try {
      const res = await requestPushPermissionAndSubscribe({
        email: 'carloseduardoleal29@gmail.com',
        name: 'Dr. Carlos Eduardo Leal'
      });
      const perm = getNotificationPermission();
      setPushStatus(perm);
      if (res.success || perm === 'granted') {
        showToast('ok', 'Alertas Push activadas en este dispositivo.');
        await triggerTestPushNotification(
          'AnestesiaPro | Dr. Carlos Leal',
          'Recibirás aviso cuando un colega se registre.'
        );
      } else {
        showToast('err', res.message || 'Permiso de notificaciones no concedido.');
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Error activando notificaciones.');
    } finally {
      setIsActivatingPush(false);
    }
  };

  const handleSendTestPush = async () => {
    setIsSendingTestPush(true);
    try {
      await triggerTestPushNotification(
        'Prueba de Alerta AnestesiaPro',
        'Canal de alertas en tiempo real operativo.'
      );
      if (!isStaticHostingEnvironment()) {
        const res = await fetch(resolveAppUrl('/api/admin/send-test-alert'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-author-pin': '2534' }
        });
        const data = await res.json().catch(() => null);
        if (data?.success) {
          showToast('ok', `Alerta de prueba enviada (${data.message || 'OK'}).`);
          return;
        }
      }
      showToast('ok', 'Notificación local de prueba enviada.');
    } catch (err: any) {
      showToast('err', err?.message || 'Error enviando prueba.');
    } finally {
      setIsSendingTestPush(false);
    }
  };

  const openMessageComposer = (doctor: RegisteredUser) => {
    setMessageDoctor(doctor);
    setMessageTitle(`Mensaje de AnestesiaPro — Dr(a). ${doctor.fullName}`);
    setMessageBody(
      `Estimado(a) Dr(a). ${doctor.fullName}, gracias por formar parte de AnestesiaPro. Tu Carnet Digital está activo y tienes acceso a Preanestesia, Vía Aérea, Calculadoras y Educación Continua.`
    );
  };

  const handleSendDirectPush = async () => {
    if (!messageDoctor) return;
    const key = messageDoctor.id || messageDoctor.email || messageDoctor.fullName;
    setSendingMessage(true);
    setSendingWelcomeId(key);
    try {
      const title = messageTitle.trim() || `Mensaje de AnestesiaPro`;
      const body = messageBody.trim() || `Hola Dr(a). ${messageDoctor.fullName}, tienes un nuevo aviso en AnestesiaPro.`;
      let serverOk = false;

      if (!isStaticHostingEnvironment()) {
        const res = await sendWelcomePushFromAdmin({
          id: messageDoctor.id,
          email: messageDoctor.email,
          fullName: messageDoctor.fullName,
          specialty: messageDoctor.specialty,
          pin: '2534'
        });
        serverOk = res.success;
      }

      const cloudOk = await saveCloudNotification({
        id: `notif-doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        message: body,
        date: new Date().toISOString().split('T')[0],
        badge: 'DIRECTO',
        author: 'Dr. Carlos Eduardo Leal',
        isPushBroadcast: false
      });

      if (serverOk || cloudOk) {
        showToast('ok', `Push enviado para ${messageDoctor.fullName}.`);
        setMessageDoctor(null);
      } else {
        showToast('err', 'No se pudo entregar el Push en este momento.');
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Error enviando Push.');
    } finally {
      setSendingMessage(false);
      setSendingWelcomeId(null);
    }
  };

  const openPlanEditor = (doctor: RegisteredUser) => {
    setEditingPlanDoctor(doctor);
    const currentType = doctor.elitePlan?.status === 'active'
      ? ((doctor.elitePlan?.planType as '1m' | '3m' | '6m' | '1y' | 'lifetime') || '3m')
      : '3m';
    setPlanTypeInput(currentType);
    setPlanNotesInput(doctor.elitePlan?.adminNotes || '');
  };

  const handleSaveElitePlan = async () => {
    if (!editingPlanDoctor) return;
    setSavingPlan(true);

    const now = new Date();
    let expiresAt = 'Plan Estándar Gratuito';
    let status: 'active' | 'inactive' = 'active';

    if (planTypeInput === 'standard') {
      status = 'inactive';
    } else if (planTypeInput === 'lifetime') {
      expiresAt = 'Vitalicio (Autorizado por Dr. Carlos Leal)';
    } else {
      const days = planTypeInput === '1m' ? 30 : planTypeInput === '3m' ? 90 : planTypeInput === '6m' ? 180 : 365;
      expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
    }

    const updatedPlan = {
      status,
      planType: planTypeInput,
      activatedAt: status === 'active' ? now.toISOString() : editingPlanDoctor.elitePlan?.activatedAt,
      expiresAt,
      activatedBy: 'Dr. Carlos Eduardo Leal',
      adminNotes: planNotesInput.trim() || undefined
    };

    try {
      const res = await updateAdminUserElitePlan(editingPlanDoctor.id, updatedPlan, '2534', editingPlanDoctor);
      if (res.success) {
        setMedicos((prev) =>
          prev.map((m) =>
            m.id === editingPlanDoctor.id
              ? { ...m, elitePlan: { ...(m.elitePlan || {}), ...updatedPlan } }
              : m
          )
        );
        showToast(
          'ok',
          status === 'active'
            ? `Plan Élite (${planTypeInput.toUpperCase()}) activado para ${editingPlanDoctor.fullName}.`
            : `${editingPlanDoctor.fullName} actualizado a Plan Estándar.`
        );
        setEditingPlanDoctor(null);
      } else {
        showToast('err', res.error || 'No se pudo actualizar el plan en la nube.');
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Error guardando el plan.');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleConfirmDelete = async (doctor: RegisteredUser) => {
    setDeletingId(doctor.id);
    try {
      const ok = await deleteAdminUser(doctor.id, '2534');
      if (ok) {
        setMedicos((prev) => prev.filter((m) => m.id !== doctor.id));
        setConfirmDeleteId(null);
        showToast('ok', `Registro de ${doctor.fullName} eliminado.`);
      } else {
        showToast('err', 'No se pudo eliminar el registro.');
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Error al eliminar registro.');
    } finally {
      setDeletingId(null);
    }
  };

  const computedStats = useMemo(() => {
    const colleagues = medicos.filter((m) => !isCarlosAdminUser(m)).length;
    const elite = medicos.filter((m) => !isCarlosAdminUser(m) && m.elitePlan?.status === 'active').length;
    const playStore = medicos.filter((m) => getDoctorOrigin(m) === 'play_store').length;
    const pwa = medicos.filter((m) => getDoctorOrigin(m) === 'pwa').length;
    const web = medicos.filter((m) => getDoctorOrigin(m) === 'web').length;
    const withWhatsApp = medicos.filter((m) => Boolean(normalizePhoneForWhatsApp(m.phone, m.country))).length;
    const withEmail = medicos.filter((m) => !isCarlosAdminUser(m) && m.email && !m.email.endsWith('@anestesiapro.app')).length;

    const countryMap = new Map<string, number>();
    medicos.forEach((m) => {
      const c = (m.country || 'Sin país').trim();
      countryMap.set(c, (countryMap.get(c) || 0) + 1);
    });
    const countryBreakdown = Array.from(countryMap.entries())
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => b.count - a.count || a.country.localeCompare(b.country));

    return {
      total: medicos.length,
      colleagues,
      elite,
      playStore,
      pwa,
      web,
      withWhatsApp,
      withEmail,
      countries: countryBreakdown.length,
      countryBreakdown
    };
  }, [medicos]);

  const filteredMedicos = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return medicos.filter((m) => {
      if (countryFilter !== 'all' && (m.country || 'Sin país').trim() !== countryFilter) return false;
      if (segmentFilter === 'real_colleagues' && isCarlosAdminUser(m)) return false;
      if (segmentFilter === 'elite' && m.elitePlan?.status !== 'active') return false;
      if (segmentFilter === 'standard' && (m.elitePlan?.status === 'active' || isCarlosAdminUser(m))) return false;
      if (segmentFilter === 'play_store' && getDoctorOrigin(m) !== 'play_store') return false;
      if (segmentFilter === 'pwa' && getDoctorOrigin(m) !== 'pwa') return false;
      if (segmentFilter === 'web' && getDoctorOrigin(m) !== 'web') return false;
      if (segmentFilter === 'whatsapp' && !normalizePhoneForWhatsApp(m.phone, m.country)) return false;

      if (!q) return true;
      return (
        (m.fullName && m.fullName.toLowerCase().includes(q)) ||
        (m.idNumber && m.idNumber.toLowerCase().includes(q)) ||
        (m.email && m.email.toLowerCase().includes(q)) ||
        (m.country && m.country.toLowerCase().includes(q)) ||
        (m.phone && m.phone.toLowerCase().includes(q)) ||
        (m.specialty && m.specialty.toLowerCase().includes(q)) ||
        (m.workplace && m.workplace.toLowerCase().includes(q))
      );
    });
  }, [medicos, searchQuery, segmentFilter, countryFilter]);

  const formatDate = (raw?: string) => {
    if (!raw) return 'Sin fecha';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return 'Sin fecha';
    return d.toLocaleDateString('es-VE', {
      timeZone: 'America/Caracas',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const cloudStatus = statsSummary?.cloudStatus || 'local_cache';
  const cloudLabel =
    cloudStatus === 'cloud'
      ? 'Firestore en vivo'
      : cloudStatus === 'quota_limited'
        ? 'Respaldo local (cuota)'
        : cloudStatus === 'server_cache'
          ? 'Caché servidor'
          : 'Cargando nube';

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Médicos Registrados"
      className="fixed inset-0 z-[9999] bg-slate-950 text-white flex flex-col w-full h-[100dvh] overflow-hidden"
    >
      {/* Compact single-row top bar */}
      <div className="shrink-0 bg-slate-900 border-b border-slate-800 px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 pt-[max(0.625rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-black text-white truncate">
                Médicos Registrados
              </h2>
              <span className="hidden sm:inline-flex items-center gap-1 text-[0.65rem] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 whitespace-nowrap">
                <Cloud className="w-3 h-3" />
                {cloudLabel}
              </span>
            </div>
            <p className="text-[0.68rem] text-slate-400 truncate">
              {computedStats.colleagues} colegas registrados • {computedStats.total} con fundador
              {(installSummary?.totalPlayStore || 0) > 0 ? ` • ${installSummary!.totalPlayStore} Play Store` : ''}
              {lastSyncTime ? ` • ${lastSyncTime}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => loadAndSyncDoctors(true, true)}
            disabled={isSyncingCloud}
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Sincronizar con Cloud Firestore"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTools((v) => !v)}
            className={`h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              showTools
                ? 'bg-amber-400 text-slate-950 border-amber-300'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
            title="Alertas Push, Rescate y Vista previa"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Herramientas</span>
          </button>

          <button
            type="button"
            onClick={() => filteredMedicos.length > 0 && exportUsersToCSV(filteredMedicos)}
            disabled={filteredMedicos.length === 0}
            className="hidden sm:flex h-9 px-2.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-bold items-center gap-1 cursor-pointer disabled:opacity-40"
            title="Exportar CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">CSV</span>
          </button>

          <button
            type="button"
            onClick={() => filteredMedicos.length > 0 && exportUsersToJSON(filteredMedicos)}
            disabled={filteredMedicos.length === 0}
            className="hidden sm:flex h-9 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold items-center gap-1 cursor-pointer disabled:opacity-40"
            title="Exportar JSON"
          >
            <FileJson className="w-3.5 h-3.5 text-cyan-300" />
            <span className="hidden lg:inline">JSON</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white border border-slate-700 flex items-center justify-center cursor-pointer"
            title="Cerrar"
            aria-label="Cerrar panel de médicos"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Collapsible Tools Drawer (hidden by default so doctors list is 100% visible immediately) */}
      {showTools && (
        <div className="shrink-0 bg-slate-900/95 border-b border-cyan-500/30 px-3 sm:px-5 py-3 flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={handleActivatePush}
            disabled={isActivatingPush}
            className="px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{isActivatingPush ? 'Activando...' : pushStatus === 'granted' ? 'Re-vincular Push' : 'Activar Push'}</span>
          </button>
          <button
            type="button"
            onClick={handleSendTestPush}
            disabled={isSendingTestPush}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Probar Alerta</span>
          </button>
          <button
            type="button"
            onClick={handleDeepRescue}
            disabled={isDeepScanning}
            className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Zap className={`w-3.5 h-3.5 text-amber-300 ${isDeepScanning ? 'animate-spin' : ''}`} />
            <span>{isDeepScanning ? 'Buscando...' : 'Rescate en Nube'}</span>
          </button>
          <button
            type="button"
            onClick={handlePreviewBanner}
            className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Probar Banner de Registro</span>
          </button>
          <label
            htmlFor="admin-medicos-import-json"
            className="px-3 py-2 rounded-xl bg-emerald-900/70 hover:bg-emerald-800 text-emerald-200 border border-emerald-500/40 font-bold flex items-center gap-1.5 cursor-pointer"
            title="Importar respaldo JSON exportado desde la PC u otro dispositivo"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-300" />
            <span>Importar JSON</span>
            <input
              id="admin-medicos-import-json"
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  try {
                    const text = String(reader.result || '');
                    const res = importUsersFromJsonBackup(text);
                    setMedicos(res.users);
                    setStatsSummary(res.stats);
                    showToast('ok', `Respaldo importado: ${res.importedCount} perfiles cargados (${res.users.length} en total).`);
                  } catch (err: any) {
                    showToast('err', err?.message || 'Archivo JSON inválido.');
                  }
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => filteredMedicos.length > 0 && exportUsersToCSV(filteredMedicos)}
            className="sm:hidden px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => filteredMedicos.length > 0 && exportUsersToJSON(filteredMedicos)}
            className="sm:hidden px-3 py-2 rounded-xl bg-slate-800 text-slate-200 border border-slate-700 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5 text-cyan-300" />
            <span>JSON</span>
          </button>
        </div>
      )}

      {/* Optional inline toast feedback */}
      {feedback && (
        <div
          className={`shrink-0 px-3 sm:px-5 py-2 text-xs font-bold flex items-center justify-between gap-2 border-b ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/90 border-rose-500/40 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Compact Header Summary: Origin (Play Store vs Web/PWA), Countries & Search */}
      <div className="shrink-0 bg-slate-950 border-b border-slate-800 px-3 sm:px-5 py-2.5 space-y-2">
        {/* Row 1: Canal (Play Store / Web / App PWA) + WhatsApp + Countries KPIs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {([
            { id: 'all', label: 'Todos', count: computedStats.total, accent: 'border-cyan-400 bg-cyan-400 text-slate-950', idle: 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800', icon: Users },
            { id: 'play_store', label: 'Play Store', count: computedStats.playStore, accent: 'border-emerald-400 bg-emerald-500 text-slate-950', idle: 'border-emerald-500/35 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-950/60', icon: Smartphone },
            { id: 'web', label: 'Web', count: computedStats.web, accent: 'border-sky-400 bg-sky-400 text-slate-950', idle: 'border-sky-500/35 bg-sky-950/35 text-sky-200 hover:bg-sky-950/60', icon: Globe },
            ...(computedStats.pwa > 0
              ? [{ id: 'pwa' as SegmentFilter, label: 'App PWA', count: computedStats.pwa, accent: 'border-indigo-400 bg-indigo-400 text-slate-950', idle: 'border-indigo-500/35 bg-indigo-950/35 text-indigo-200 hover:bg-indigo-950/60', icon: Smartphone }]
              : []),
            { id: 'whatsapp', label: 'Con WhatsApp', count: computedStats.withWhatsApp, accent: 'border-emerald-300 bg-emerald-400 text-slate-950', idle: 'border-slate-700 bg-slate-900 text-emerald-300 hover:bg-slate-800', icon: MessageCircle },
            { id: 'real_colleagues', label: 'Colegas', count: computedStats.colleagues, accent: 'border-amber-300 bg-amber-400 text-slate-950', idle: 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800', icon: Stethoscope },
            { id: 'elite', label: 'Élite', count: computedStats.elite, accent: 'border-amber-300 bg-amber-400 text-slate-950', idle: 'border-slate-700 bg-slate-900 text-amber-300 hover:bg-slate-800', icon: Crown }
          ] as Array<{ id: SegmentFilter; label: string; count: number; accent: string; idle: string; icon: React.ComponentType<{ className?: string }> }>).map((item) => {
            const Icon = item.icon;
            const active = segmentFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView('doctors');
                  setSegmentFilter(item.id);
                }}
                className={`shrink-0 px-2.5 py-1.5 rounded-xl border text-[0.7rem] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  activeView === 'doctors' && active ? item.accent : item.idle
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
                <span className={`px-1.5 py-0.2 rounded-md text-[0.65rem] font-black ${
                  activeView === 'doctors' && active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-white'
                }`}>
                  {item.count}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setActiveView('installs')}
            className={`shrink-0 px-2.5 py-1.5 rounded-xl border text-[0.7rem] font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              activeView === 'installs'
                ? 'border-teal-300 bg-teal-400 text-slate-950'
                : 'border-teal-500/45 bg-teal-950/45 text-teal-200 hover:bg-teal-900/60'
            }`}
            title="Ver instalaciones de Play Store y App PWA aunque no hayan completado el registro"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>Instalaciones App</span>
            <span className={`px-1.5 py-0.2 rounded-md text-[0.65rem] font-black ${
              activeView === 'installs' ? 'bg-slate-950/20 text-slate-950' : 'bg-teal-900/90 text-teal-100'
            }`}>
              {installSummary?.totalDevices ?? 0}
            </span>
          </button>
        </div>

        {/* Row 2: País filter pills + Search bar */}
        <div className="flex flex-col md:flex-row md:items-center gap-2">
          <div className="relative flex-1 md:max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar médico, cédula, país, correo o WhatsApp..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-8 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="shrink-0 text-[0.66rem] font-bold text-slate-400 flex items-center gap-1 pr-0.5">
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              País:
            </span>
            <button
              type="button"
              onClick={() => setCountryFilter('all')}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-[0.68rem] font-bold border cursor-pointer whitespace-nowrap ${
                countryFilter === 'all'
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
              }`}
            >
              Todos ({computedStats.countries})
            </button>
            {computedStats.countryBreakdown.map((c) => (
              <button
                key={c.country}
                type="button"
                onClick={() => setCountryFilter(countryFilter === c.country ? 'all' : c.country)}
                className={`shrink-0 px-2.5 py-1 rounded-lg text-[0.68rem] font-bold border cursor-pointer whitespace-nowrap ${
                  countryFilter === c.country
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800'
                }`}
              >
                {c.country} ({c.count})
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Scrollable Area — Doctors Directory OR Play Store / App Installations View */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-5 py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {activeView === 'installs' ? (
          <div className="space-y-4 max-w-5xl mx-auto">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
              <div className="rounded-2xl bg-emerald-950/40 border border-emerald-500/35 p-3.5 space-y-1">
                <span className="text-[0.66rem] uppercase font-bold text-emerald-300 block">Play Store</span>
                <p className="text-2xl font-black text-white tabular-nums">{installSummary?.totalPlayStore ?? 0}</p>
                <span className="text-[0.66rem] text-emerald-200/80 block">Dispositivos detectados</span>
              </div>
              <div className="rounded-2xl bg-cyan-950/40 border border-cyan-500/35 p-3.5 space-y-1">
                <span className="text-[0.66rem] uppercase font-bold text-cyan-300 block">App PWA</span>
                <p className="text-2xl font-black text-white tabular-nums">{installSummary?.totalPwa ?? 0}</p>
                <span className="text-[0.66rem] text-cyan-200/80 block">Instalados desde web</span>
              </div>
              <div className="rounded-2xl bg-amber-950/40 border border-amber-500/35 p-3.5 space-y-1">
                <span className="text-[0.66rem] uppercase font-bold text-amber-300 block">Sin registro aún</span>
                <p className="text-2xl font-black text-white tabular-nums">{installSummary?.unregisteredTotal ?? 0}</p>
                <span className="text-[0.66rem] text-amber-200/80 block">Abrieron sin llenar Carnet</span>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-700 p-3.5 space-y-1">
                <span className="text-[0.66rem] uppercase font-bold text-slate-300 block">Con registro</span>
                <p className="text-2xl font-black text-white tabular-nums">{installSummary?.registeredCount ?? 0}</p>
                <span className="text-[0.66rem] text-slate-400 block">Instalación vinculada</span>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 px-4 py-3 text-xs text-slate-300 leading-relaxed">
              Cada dispositivo que abre la app desde <strong className="text-emerald-300">Google Play Store</strong> o como <strong className="text-cyan-300">App instalada</strong> queda contado una sola vez en la nube, aunque el médico no complete su Carnet. Los testers que instalaron antes de esta actualización aparecerán automáticamente la próxima vez que abran la app.
            </div>

            {(!installSummary || installSummary.devices.length === 0) ? (
              <div className="py-12 text-center space-y-2 bg-slate-900/60 border border-slate-800 rounded-2xl p-6">
                <Smartphone className="w-9 h-9 text-teal-400 mx-auto" />
                <p className="text-sm font-bold text-white">Aún no hay instalaciones reportadas desde esta versión.</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  En cuanto los testers de Play Store abran la app actualizada, aparecerán aquí uno por uno con su estado (registrado o sin registro aún).
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {installSummary.devices.map((dev) => {
                  const isPS = dev.source === 'play_store';
                  const platLabel = dev.platform === 'ios' ? 'iOS' : dev.platform === 'pc' ? 'PC' : 'Android';
                  const shortId = dev.deviceId.slice(-6).toUpperCase();
                  return (
                    <div
                      key={dev.deviceId}
                      className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.64rem] font-black border ${
                          isPS
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                            : 'bg-cyan-500/15 text-cyan-300 border-cyan-400/40'
                        }`}>
                          <Smartphone className="w-3 h-3" />
                          {isPS ? 'Play Store' : 'App PWA'} • {platLabel}
                        </span>
                        <span className={`text-[0.64rem] font-bold px-2 py-0.5 rounded-full border ${
                          dev.isRegistered
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}>
                          {dev.isRegistered ? 'Registrado' : 'Sin registro aún'}
                        </span>
                      </div>

                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-white truncate">
                          {dev.doctorName || `Dispositivo #${shortId}`}
                        </p>
                        <p className="text-[0.66rem] text-slate-400">
                          Primera apertura: {formatDate(dev.firstSeenAt)}
                        </p>
                        {dev.lastSeenAt && dev.lastSeenAt !== dev.firstSeenAt && (
                          <p className="text-[0.66rem] text-slate-500">
                            Última actividad: {formatDate(dev.lastSeenAt)}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : initialFetching && medicos.length <= 1 ? (
          <div className="py-16 text-center space-y-3">
            <RefreshCw className="w-7 h-7 text-cyan-400 animate-spin mx-auto" />
            <p className="text-xs text-slate-300 font-semibold">Consultando médicos reales en Cloud Firestore...</p>
          </div>
        ) : filteredMedicos.length === 0 ? (
          <div className="py-12 text-center space-y-2 max-w-md mx-auto bg-slate-900/70 border border-slate-800 rounded-2xl p-6">
            <Users className="w-10 h-10 text-slate-500 mx-auto" />
            <p className="text-sm font-bold text-slate-200">
              {searchQuery || segmentFilter !== 'all' || countryFilter !== 'all'
                ? 'No hay médicos que coincidan con este filtro.'
                : 'Aún no hay colegas registrados.'}
            </p>
            {(searchQuery || segmentFilter !== 'all' || countryFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSegmentFilter('all');
                  setCountryFilter('all');
                }}
                className="mt-2 px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Mostrar todos
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile / Tablet Card List (< lg) — all info readable with zero horizontal scroll */}
            <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredMedicos.map((m, idx) => {
                const isCarlos = isCarlosAdminUser(m);
                const isElite = m.elitePlan?.status === 'active';
                const realEmail = m.email && !m.email.endsWith('@anestesiapro.app') ? m.email : '';
                const waPhone = normalizePhoneForWhatsApp(m.phone, m.country);

                return (
                  <article
                    key={m.id || idx}
                    className={`rounded-2xl border p-3.5 space-y-3 ${
                      isCarlos
                        ? 'bg-amber-950/20 border-amber-500/40'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-sm shrink-0 border ${
                          isCarlos
                            ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                            : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                        }`}>
                          {(m.fullName || 'M').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-black text-white leading-tight break-words">
                            {m.fullName}
                          </h3>
                          <p className="text-[0.7rem] text-cyan-300 font-semibold leading-snug">
                            {m.specialty || 'Anestesiología'}
                          </p>
                        </div>
                      </div>
                      {isCarlos ? (
                        <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.62rem] font-black bg-amber-500/20 text-amber-300 border border-amber-400/40">
                          <Star className="w-3 h-3 fill-amber-400" /> Autor
                        </span>
                      ) : isElite ? (
                        <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.62rem] font-black bg-amber-500/15 text-amber-300 border border-amber-400/40">
                          <Crown className="w-3 h-3" /> Élite
                        </span>
                      ) : (
                        <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.62rem] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                          Estándar
                        </span>
                      )}
                    </div>

                    {/* País & Origen (Play Store / App PWA / Web) strip */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.65rem] font-bold bg-slate-800/90 text-white border border-slate-700">
                        <Globe className="w-3 h-3 text-cyan-400" />
                        {m.country || 'Sin país'}
                      </span>
                      {renderOriginBadge(m)}
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.62rem] font-mono text-amber-200 bg-slate-900 border border-slate-800 ml-auto">
                        <Calendar className="w-3 h-3 text-amber-400" />
                        {formatDate(m.registeredAt)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 text-xs text-slate-200 bg-slate-950/60 border border-slate-800/80 rounded-xl p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          Cédula:
                        </span>
                        <span className="font-mono font-bold text-white">{m.idNumber?.trim() || '—'}</span>
                      </div>
                      {m.workplace && (
                        <div className="flex items-start gap-1.5 text-slate-300">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span className="break-words">{m.workplace}</span>
                        </div>
                      )}
                      {realEmail && (
                        <a href={`mailto:${realEmail}`} className="flex items-center gap-1.5 text-cyan-300 hover:underline break-all">
                          <Mail className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          <span>{realEmail}</span>
                        </a>
                      )}
                      {waPhone ? (
                        <a
                          href={getWelcomeWhatsAppUrl(m)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-emerald-300 hover:underline font-mono"
                        >
                          <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>{m.phone}</span>
                        </a>
                      ) : (
                        <div className="flex items-center gap-1.5 text-slate-500 text-[0.7rem]">
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          <span>Sin número de WhatsApp</span>
                        </div>
                      )}
                    </div>

                    {confirmDeleteId === m.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(m)}
                          disabled={deletingId === m.id}
                          className="flex-1 py-2 rounded-xl bg-rose-600 text-white font-black text-xs cursor-pointer"
                        >
                          {deletingId === m.id ? 'Eliminando...' : 'Confirmar borrado'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 font-bold text-xs cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {waPhone && (
                          <a
                            href={getWelcomeWhatsAppUrl(m)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 min-w-[96px] py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => openMessageComposer(m)}
                          disabled={sendingWelcomeId === (m.id || m.email || m.fullName)}
                          className="flex-1 min-w-[78px] py-2 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                          title="Enviar notificación Push o redactar mensaje"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          <span>Push</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedDoctorForCarnet(m)}
                          className="py-2 px-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Carnet</span>
                        </button>
                        {!isCarlos && (
                          <>
                            <button
                              type="button"
                              onClick={() => openPlanEditor(m)}
                              className="py-2 px-2.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/40 font-bold text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <Crown className="w-3.5 h-3.5" />
                              <span>Plan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(m.id)}
                              className="p-2 rounded-xl bg-rose-950/70 text-rose-300 border border-rose-500/30 cursor-pointer"
                              title="Eliminar registro"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Desktop Full Sticky-Header Table (>= lg) */}
            <div className="hidden lg:block overflow-x-auto bg-slate-900/60 border border-slate-800 rounded-2xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-900 border-b border-slate-800 text-slate-400 font-bold uppercase tracking-wider text-[0.68rem]">
                  <tr>
                    <th className="py-3 px-3">#</th>
                    <th className="py-3 px-3">Médico</th>
                    <th className="py-3 px-3">Cédula / MPPS</th>
                    <th className="py-3 px-3">Especialidad y Centro</th>
                    <th className="py-3 px-3">Correo y Teléfono</th>
                    <th className="py-3 px-3">País y Registro</th>
                    <th className="py-3 px-3">Plan</th>
                    <th className="py-3 px-3 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-slate-200">
                  {filteredMedicos.map((m, idx) => {
                    const isCarlos = isCarlosAdminUser(m);
                    const isElite = m.elitePlan?.status === 'active';
                    const realEmail = m.email && !m.email.endsWith('@anestesiapro.app') ? m.email : '';
                    const waPhone = normalizePhoneForWhatsApp(m.phone, m.country);

                    return (
                      <tr key={m.id || idx} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-3 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-xs shrink-0 border ${
                              isCarlos
                                ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                                : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                            }`}>
                              {(m.fullName || 'M').charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <span className="font-bold text-white block leading-tight">{m.fullName}</span>
                              {renderOriginBadge(m)}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-cyan-300 whitespace-nowrap">
                          <span className="font-bold block">{m.idNumber?.trim() || '—'}</span>
                          {m.medicalLicenseNumber && (
                            <span className="text-[0.65rem] text-slate-400 block">{m.medicalLicenseNumber}</span>
                          )}
                        </td>
                        <td className="py-3 px-3 max-w-[260px]">
                          <p className="font-semibold text-slate-100 leading-snug flex items-center gap-1">
                            <Stethoscope className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                            <span>{m.specialty || 'Anestesiología'}</span>
                          </p>
                          {m.workplace && (
                            <p className="text-[0.68rem] text-slate-400 flex items-start gap-1 mt-0.5">
                              <Building2 className="w-3 h-3 text-slate-500 shrink-0 mt-0.5" />
                              <span>{m.workplace}</span>
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 space-y-1">
                          {realEmail && (
                            <a href={`mailto:${realEmail}`} className="text-cyan-300 hover:underline flex items-center gap-1 font-mono text-[0.72rem]">
                              <Mail className="w-3 h-3 shrink-0" />
                              <span>{realEmail}</span>
                            </a>
                          )}
                          {waPhone ? (
                            <a
                              href={getWelcomeWhatsAppUrl(m)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-300 hover:underline flex items-center gap-1 font-mono text-[0.72rem]"
                            >
                              <Phone className="w-3 h-3 shrink-0" />
                              <span>{m.phone}</span>
                            </a>
                          ) : (
                            <span className="text-[0.66rem] text-slate-500 block">Sin WhatsApp</span>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="text-white font-semibold flex items-center gap-1">
                            <Globe className="w-3 h-3 text-cyan-400" />
                            {m.country || 'Sin país'}
                          </span>
                          <span className="text-[0.68rem] text-amber-200 font-mono flex items-center gap-1 mt-0.5">
                            <Calendar className="w-3 h-3 text-amber-400" />
                            {formatDate(m.registeredAt)}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {isCarlos ? (
                            <span className="px-2 py-0.5 rounded-full text-[0.65rem] font-black bg-amber-500/20 text-amber-300 border border-amber-400/40 inline-flex items-center gap-1">
                              <Star className="w-3 h-3 fill-amber-400" /> Fundador
                            </span>
                          ) : isElite ? (
                            <span className="px-2 py-0.5 rounded-full text-[0.65rem] font-black bg-amber-500/15 text-amber-300 border border-amber-400/40 inline-flex items-center gap-1">
                              <Crown className="w-3 h-3" /> Élite ({m.elitePlan?.planType || 'PRO'})
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[0.65rem] font-bold bg-slate-800 text-slate-300 border border-slate-700 inline-flex items-center gap-1">
                              Estándar
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          {confirmDeleteId === m.id ? (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleConfirmDelete(m)}
                                disabled={deletingId === m.id}
                                className="bg-rose-600 hover:bg-rose-500 text-white font-black text-[0.68rem] px-2.5 py-1 rounded-lg cursor-pointer"
                              >
                                {deletingId === m.id ? '...' : 'Confirmar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="bg-slate-700 text-slate-200 font-bold text-[0.68rem] px-2 py-1 rounded-lg cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center gap-1">
                              {waPhone && (
                                <a
                                  href={getWelcomeWhatsAppUrl(m)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[0.68rem] px-2 py-1.5 rounded-lg inline-flex items-center gap-1"
                                  title="Enviar WhatsApp"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WA</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => openMessageComposer(m)}
                                disabled={sendingWelcomeId === (m.id || m.email || m.fullName)}
                                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[0.68rem] px-2 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                                title="Enviar Push o mensaje directo"
                              >
                                <Bell className="w-3.5 h-3.5" />
                                <span>Push</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedDoctorForCarnet(m)}
                                className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[0.68rem] px-2 py-1.5 rounded-lg cursor-pointer"
                              >
                                Carnet
                              </button>
                              {!isCarlos && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openPlanEditor(m)}
                                    className="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-400/40 font-bold text-[0.68rem] px-2 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Crown className="w-3 h-3" />
                                    <span>Plan</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(m.id)}
                                    className="bg-rose-950/70 hover:bg-rose-700 text-rose-300 hover:text-white border border-rose-500/30 p-1.5 rounded-lg cursor-pointer"
                                    title="Eliminar registro"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {hasMore && (
              <div className="flex justify-center pt-4">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40 font-bold text-xs rounded-xl cursor-pointer flex items-center gap-2 disabled:opacity-50"
                >
                  <ChevronDown className={`w-4 h-4 ${loadingMore ? 'animate-bounce' : ''}`} />
                  <span>{loadingMore ? 'Cargando...' : 'Cargar más médicos'}</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal: Carnet Digital */}
      {selectedDoctorForCarnet && (
        <DigitalCredentialModal
          user={selectedDoctorForCarnet}
          onClose={() => setSelectedDoctorForCarnet(null)}
        />
      )}

      {/* Modal: Edit Elite Plan */}
      {editingPlanDoctor && (
        <div className="fixed inset-0 z-[10000] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-400/50 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-black text-white">Gestionar Plan Élite</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlanDoctor(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs">
              <p className="font-bold text-white">{editingPlanDoctor.fullName}</p>
              <p className="text-slate-400">{editingPlanDoctor.email || editingPlanDoctor.phone || editingPlanDoctor.idNumber}</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { id: '1m', label: '1 Mes' },
                { id: '3m', label: '3 Meses' },
                { id: '6m', label: '6 Meses' },
                { id: '1y', label: '1 Año' },
                { id: 'lifetime', label: 'Vitalicio' },
                { id: 'standard', label: 'Estándar' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPlanTypeInput(opt.id as any)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                    planTypeInput === opt.id
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={planNotesInput}
              onChange={(e) => setPlanNotesInput(e.target.value)}
              placeholder="Notas (ej. Pago móvil verificado / Cortesía)"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPlanDoctor(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveElitePlan}
                disabled={savingPlan}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {savingPlan ? 'Guardando...' : 'Guardar en Nube'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Send Direct Push / WhatsApp Message */}
      {messageDoctor && (
        <div className="fixed inset-0 z-[10000] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-indigo-400/50 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="w-5 h-5 text-indigo-400 shrink-0" />
                <h3 className="text-sm font-black text-white truncate">Enviar Push / Mensaje</h3>
              </div>
              <button
                type="button"
                onClick={() => setMessageDoctor(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
              <p className="font-bold text-white">{messageDoctor.fullName}</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-300 inline-flex items-center gap-1">
                  <Globe className="w-3 h-3 text-cyan-400" />
                  {messageDoctor.country || 'Sin país'}
                </span>
                {renderOriginBadge(messageDoctor)}
              </div>
              {messageDoctor.phone && (
                <p className="text-emerald-300 font-mono">{messageDoctor.phone}</p>
              )}
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-[0.68rem] font-bold text-slate-400 mb-1">Título del Push</label>
                <input
                  type="text"
                  value={messageTitle}
                  onChange={(e) => setMessageTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                />
              </div>
              <div>
                <label className="block text-[0.68rem] font-bold text-slate-400 mb-1">Mensaje</label>
                <textarea
                  rows={4}
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400 resize-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMessageDoctor(null)}
                className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cerrar
              </button>
              {normalizePhoneForWhatsApp(messageDoctor.phone, messageDoctor.country) && (
                <a
                  href={getWelcomeWhatsAppUrl(messageDoctor, messageBody)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Abrir WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleSendDirectPush}
                disabled={sendingMessage}
                className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-black cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{sendingMessage ? 'Enviando...' : 'Enviar Push'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return createPortal(modalContent, document.body);
};
