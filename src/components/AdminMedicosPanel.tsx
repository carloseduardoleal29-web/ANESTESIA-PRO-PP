import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, Search, ShieldCheck, RefreshCw, X, FileSpreadsheet, FileJson,
  Globe, Mail, Phone, Calendar, Smartphone, Trash2, CheckCircle2,
  Stethoscope, Building2, Sparkles, Star, Eye, Zap, Bell, Crown,
  AlertTriangle, Cloud, MessageCircle, ChevronDown, Clock
} from 'lucide-react';
import {
  RegisteredUser,
  RegistrationStatsSummary,
  getRegisteredUsersList,
  loadMoreRegisteredUsersPage,
  runClientDeepCloudRescue,
  updateAdminUserElitePlan,
  deleteAdminUser,
  exportUsersToCSV,
  exportUsersToJSON,
  getWelcomeWhatsAppUrl,
  isCarlosAdminUser
} from '../lib/userRegistrationService';
import { resolveAppUrl } from '../lib/statsService';
import { DigitalCredentialModal } from './DigitalCredentialModal';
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

type SegmentFilter = 'all' | 'play_store' | 'active_7d' | 'elite' | 'standard';

export const AdminMedicosPanel: React.FC<AdminMedicosPanelProps> = ({ isOpen, onClose }) => {
  const [medicos, setMedicos] = useState<RegisteredUser[]>([]);
  const [statsSummary, setStatsSummary] = useState<RegistrationStatsSummary | null>(null);
  const [lastDocSnapshot, setLastDocSnapshot] = useState<any>(null);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(true);
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);
  const [isDeepScanning, setIsDeepScanning] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [segmentFilter, setSegmentFilter] = useState<SegmentFilter>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncSuccessMessage, setSyncSuccessMessage] = useState<string | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);

  const [selectedDoctorForCarnet, setSelectedDoctorForCarnet] = useState<RegisteredUser | null>(null);
  const [pushStatus, setPushStatus] = useState<NotificationPermission>(() => getNotificationPermission());
  const [isActivatingPush, setIsActivatingPush] = useState<boolean>(false);
  const [isSendingTestPush, setIsSendingTestPush] = useState<boolean>(false);
  const [sendingWelcomeId, setSendingWelcomeId] = useState<string | null>(null);

  // Elite Plan editor modal state
  const [editingPlanDoctor, setEditingPlanDoctor] = useState<RegisteredUser | null>(null);
  const [planTypeInput, setPlanTypeInput] = useState<'1m' | '3m' | '6m' | '1y' | 'lifetime' | 'standard'>('3m');
  const [planNotesInput, setPlanNotesInput] = useState<string>('');
  const [savingPlan, setSavingPlan] = useState<boolean>(false);

  // Inline 2-step delete confirmation state (no window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadAndSyncDoctors = async (showToast: boolean = false, forceCloud: boolean = false) => {
    setIsSyncingCloud(true);
    setErrorMsg(null);
    if (showToast) {
      setSyncSuccessMessage('Conectando con Cloud Firestore y validando médicos registrados...');
    }
    const startTime = Date.now();
    try {
      const safeTimeoutMs = forceCloud ? 10500 : 6000;
      const fetchPromise = getRegisteredUsersList('2534', forceCloud, 100);
      const timeoutPromise = new Promise<any>((resolve) =>
        setTimeout(() => resolve({ success: false, users: medicos, isTimeout: true }), safeTimeoutMs)
      );
      const res = await Promise.race([fetchPromise, timeoutPromise]);

      const nowStr = new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLastSyncTime(nowStr);

      if (res.success && Array.isArray(res.users)) {
        setMedicos(res.users);
        if (res.stats) setStatsSummary(res.stats);
        setLastDocSnapshot(res.lastDocSnapshot || null);
        setHasMore(Boolean(res.hasMore));
        if (showToast) {
          const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
          const statusLabel = res.stats?.cloudStatus === 'cloud'
            ? 'Nube Cloud Firestore'
            : res.stats?.cloudStatus === 'quota_limited'
              ? 'Respaldo Local (Cuota Firebase)'
              : 'Caché del Servidor';
          setSyncSuccessMessage(`Directorio actualizado (${elapsed}s • ${statusLabel}): ${res.users.length} perfiles verificados.`);
          setTimeout(() => setSyncSuccessMessage(null), 7500);
        }
      } else if (res.isTimeout) {
        setErrorMsg('La nube tardó demasiado en responder. Mostrando los registros disponibles en memoria.');
        setSyncSuccessMessage(null);
      }
    } catch (err: any) {
      setErrorMsg('Aviso de conexión: ' + (err?.message || 'Error consultando la nube'));
      setSyncSuccessMessage(null);
    } finally {
      setLoading(false);
      setIsSyncingCloud(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    loadAndSyncDoctors(false, false);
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
      setErrorMsg('No se pudieron cargar más páginas: ' + (err?.message || 'error'));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleDeepRescue = async () => {
    setIsDeepScanning(true);
    setErrorMsg(null);
    setSyncSuccessMessage('Escaneando colecciones de Firestore, eventos y respaldos para rescatar registros...');
    try {
      const data = await runClientDeepCloudRescue('2534', medicos.length);
      const nowStr = new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLastSyncTime(nowStr);

      if (data.success && Array.isArray(data.users) && data.users.length > 0) {
        setMedicos(data.users);
        setSyncSuccessMessage(data.message);
        setTimeout(() => setSyncSuccessMessage(null), 9000);
      } else {
        setErrorMsg('No se encontraron registros adicionales durante el escaneo en la nube.');
        setSyncSuccessMessage(null);
      }
    } catch (err: any) {
      setErrorMsg('Error al conectar con el rescate en nube: ' + (err?.message || 'Verifica tu conexión'));
      setSyncSuccessMessage(null);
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
    setErrorMsg(null);
    try {
      const res = await requestPushPermissionAndSubscribe({
        email: 'carloseduardoleal29@gmail.com',
        name: 'Dr. Carlos Eduardo Leal'
      });
      const perm = getNotificationPermission();
      setPushStatus(perm);

      if (res.success || perm === 'granted') {
        setSyncSuccessMessage('Alertas Web Push vinculadas a este dispositivo para nuevos registros.');
        setTimeout(() => setSyncSuccessMessage(null), 8000);
        await triggerTestPushNotification(
          'AnestesiaPro | Dr. Carlos Leal',
          'Dispositivo vinculado. Recibirás alertas cuando un colega se registre.'
        );
      } else {
        setErrorMsg(res.message || 'Permiso de notificaciones no concedido.');
      }
    } catch (err: any) {
      setErrorMsg('Error al activar notificaciones: ' + (err?.message || 'Error desconocido'));
    } finally {
      setIsActivatingPush(false);
    }
  };

  const handleSendTestPush = async () => {
    setIsSendingTestPush(true);
    setErrorMsg(null);
    try {
      const res = await fetch(resolveAppUrl('/api/admin/send-test-alert'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-author-pin': '2534'
        }
      });
      const data = await res.json();
      await triggerTestPushNotification(
        'Prueba de Alerta AnestesiaPro',
        'Dr. Carlos Leal: canal de alertas en tiempo real operativo.'
      );
      if (data.success) {
        setSyncSuccessMessage(`Alerta de prueba despachada (${data.message || 'OK'}).`);
        setTimeout(() => setSyncSuccessMessage(null), 8000);
      } else {
        setErrorMsg(data.error || 'Aviso al enviar alerta de prueba');
      }
    } catch (err: any) {
      setErrorMsg('Error al enviar prueba: ' + (err?.message || 'Error de conexión'));
    } finally {
      setIsSendingTestPush(false);
    }
  };

  const handleSendWelcomePush = async (doctor: RegisteredUser) => {
    const key = doctor.id || doctor.email || doctor.fullName;
    setSendingWelcomeId(key);
    setErrorMsg(null);
    try {
      const res = await sendWelcomePushFromAdmin({
        id: doctor.id,
        email: doctor.email,
        fullName: doctor.fullName,
        specialty: doctor.specialty,
        pin: '2534'
      });
      if (res.success) {
        setSyncSuccessMessage(res.message);
        setTimeout(() => setSyncSuccessMessage(null), 8000);
      } else {
        setErrorMsg(res.message);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error enviando Push de bienvenida');
    } finally {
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
    setErrorMsg(null);

    const now = new Date();
    let expiresAt = 'Plan Estándar Gratuito';
    let status: 'active' | 'inactive' = 'active';

    if (planTypeInput === 'standard') {
      status = 'inactive';
      expiresAt = 'Plan Estándar Gratuito';
    } else if (planTypeInput === 'lifetime') {
      expiresAt = 'Vitalicio (Autorizado por Dr. Carlos Leal)';
    } else if (planTypeInput === '1m') {
      const d = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      expiresAt = d.toISOString();
    } else if (planTypeInput === '3m') {
      const d = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
      expiresAt = d.toISOString();
    } else if (planTypeInput === '6m') {
      const d = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);
      expiresAt = d.toISOString();
    } else {
      const d = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      expiresAt = d.toISOString();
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
        setSyncSuccessMessage(
          status === 'active'
            ? `Plan Élite (${planTypeInput.toUpperCase()}) activado para ${editingPlanDoctor.fullName}. Se desbloqueará automáticamente cuando el colega abra la app o pulse "Verificar mi Licencia".`
            : `Perfil de ${editingPlanDoctor.fullName} actualizado a Plan Estándar.`
        );
        setTimeout(() => setSyncSuccessMessage(null), 7000);
        setEditingPlanDoctor(null);
      } else {
        setErrorMsg(res.error || 'No se pudo actualizar el plan en la nube.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error guardando plan');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleConfirmDelete = async (doctor: RegisteredUser) => {
    setDeletingId(doctor.id);
    setErrorMsg(null);
    try {
      const ok = await deleteAdminUser(doctor.id, '2534');
      if (ok) {
        setMedicos((prev) => prev.filter((m) => m.id !== doctor.id));
        setConfirmDeleteId(null);
        setSyncSuccessMessage(`Registro de ${doctor.fullName} eliminado del directorio.`);
        setTimeout(() => setSyncSuccessMessage(null), 6000);
      } else {
        setErrorMsg('No se pudo eliminar el registro en este momento.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al eliminar registro');
    } finally {
      setDeletingId(null);
    }
  };

  const computedStats = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const realDoctors = medicos.filter((m) => !isCarlosAdminUser(m)).length;
    const active7d = medicos.filter((m) => {
      const ts = new Date(m.lastActiveAt || m.registeredAt || 0).getTime();
      return ts >= sevenDaysAgo;
    }).length;
    const playStore = medicos.filter(
      (m) =>
        m.installSource === 'play_store' ||
        (m.platform === 'android' && m.isInstalledPWA) ||
        (m.device || '').toLowerCase().includes('play store')
    ).length;
    const eliteCount = medicos.filter((m) => !isCarlosAdminUser(m) && m.elitePlan?.status === 'active').length;
    const countries = new Set(medicos.map((m) => m.country).filter(Boolean)).size;
    const doctorsWithEmail = medicos.filter(
      (m) => !isCarlosAdminUser(m) && m.email && !m.email.endsWith('@anestesiapro.app')
    ).length;

    return {
      total: Math.max(medicos.length, statsSummary?.totalUsers || 0),
      realDoctors,
      active7d,
      playStore,
      eliteCount,
      countries,
      doctorsWithEmail
    };
  }, [medicos, statsSummary]);

  const filteredMedicos = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

    return medicos.filter((m) => {
      if (segmentFilter === 'play_store') {
        const isPS =
          m.installSource === 'play_store' ||
          m.platform === 'android' ||
          (m.device || '').toLowerCase().includes('android');
        if (!isPS) return false;
      } else if (segmentFilter === 'active_7d') {
        const ts = new Date(m.lastActiveAt || m.registeredAt || 0).getTime();
        if (ts < sevenDaysAgo) return false;
      } else if (segmentFilter === 'elite') {
        if (m.elitePlan?.status !== 'active') return false;
      } else if (segmentFilter === 'standard') {
        if (m.elitePlan?.status === 'active' || isCarlosAdminUser(m)) return false;
      }

      if (!q) return true;
      return (
        (m.fullName && m.fullName.toLowerCase().includes(q)) ||
        (m.idNumber && m.idNumber.toLowerCase().includes(q)) ||
        (m.email && m.email.toLowerCase().includes(q)) ||
        (m.country && m.country.toLowerCase().includes(q)) ||
        (m.phone && m.phone.toLowerCase().includes(q)) ||
        (m.specialty && m.specialty.toLowerCase().includes(q)) ||
        (m.workplace && m.workplace.toLowerCase().includes(q)) ||
        (m.installSource && m.installSource.toLowerCase().includes(q))
      );
    });
  }, [medicos, searchQuery, segmentFilter]);

  if (!isOpen) return null;

  const cloudStatus = statsSummary?.cloudStatus || 'local_cache';
  const cloudBadge =
    cloudStatus === 'cloud'
      ? { label: 'En Vivo • Cloud Firestore', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' }
      : cloudStatus === 'quota_limited'
        ? { label: 'Respaldo Local Sincronizado', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40' }
        : cloudStatus === 'server_cache'
          ? { label: 'Caché del Servidor', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40' }
          : { label: 'Respaldo Local', cls: 'bg-slate-700/60 text-slate-300 border-slate-600' };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex flex-col p-2 sm:p-4 md:p-6 overflow-y-auto animate-fadeIn">
      <div className="max-w-7xl mx-auto w-full bg-slate-900 border border-cyan-500/40 rounded-3xl shadow-2xl flex flex-col overflow-hidden my-auto min-h-[85vh]">

        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-950 p-4 sm:p-6 border-b border-cyan-500/30 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 text-cyan-400 border border-cyan-400/40 flex items-center justify-center shrink-0 shadow-lg">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-2xl font-black text-white flex items-center gap-2 flex-wrap">
                <span>CRM Directorio Médico • AnestesiaPro</span>
                <span className={`text-[10px] border px-2.5 py-0.5 rounded-full font-mono uppercase inline-flex items-center gap-1 ${cloudBadge.cls}`}>
                  <Cloud className="w-3 h-3" />
                  {cloudBadge.label}
                </span>
              </h2>
              <p className="text-xs text-slate-300">
                Usuarios reales registrados desde Play Store, PWA y Web • Gestión de Planes Élite y Carnet Digital.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handlePreviewBanner}
              className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs px-3 py-2.5 rounded-xl shadow-lg transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 border border-amber-300"
              title="Probar el banner flotante que ven los colegas nuevos al descargar la app"
            >
              <Eye className="w-4 h-4 text-slate-950" />
              <span>Probar Banner</span>
            </button>

            <button
              onClick={handleDeepRescue}
              disabled={isDeepScanning}
              className="bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white font-black text-xs px-3 py-2.5 rounded-xl shadow-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95 border border-purple-400/50"
              title="Buscar médicos en colecciones legadas, eventos y suscripciones push"
            >
              <Zap className={`w-4 h-4 text-amber-300 ${isDeepScanning ? 'animate-spin' : ''}`} />
              <span>{isDeepScanning ? 'Escaneando...' : 'Rescate Profundo'}</span>
            </button>

            <button
              onClick={() => loadAndSyncDoctors(true, true)}
              disabled={isSyncingCloud}
              className="bg-cyan-600 hover:bg-cyan-500 text-white font-extrabold text-xs px-3 py-2.5 rounded-xl shadow-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95 border border-cyan-400/40"
              title="Forzar consulta directa a Google Cloud Firestore"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncingCloud ? 'animate-spin' : ''}`} />
              <span>{isSyncingCloud ? 'Sincronizando...' : 'Sincronizar Nube'}</span>
            </button>

            <button
              onClick={() => filteredMedicos.length > 0 && exportUsersToCSV(filteredMedicos)}
              disabled={filteredMedicos.length === 0}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs px-3 py-2.5 rounded-xl shadow-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95 border border-emerald-400/40"
              title="Exportar directorio a CSV / Excel"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>CSV</span>
            </button>

            <button
              onClick={() => filteredMedicos.length > 0 && exportUsersToJSON(filteredMedicos)}
              disabled={filteredMedicos.length === 0}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs px-3 py-2.5 rounded-xl shadow transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 border border-slate-700"
              title="Exportar respaldo JSON completo"
            >
              <FileJson className="w-4 h-4 text-cyan-400" />
              <span>JSON</span>
            </button>

            <button
              onClick={onClose}
              className="p-2.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors cursor-pointer border border-slate-700"
              title="Cerrar panel"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sync feedback / Quota banner */}
        {(syncSuccessMessage || isSyncingCloud || isDeepScanning) && (
          <div className={`${
            (isSyncingCloud || isDeepScanning) && !syncSuccessMessage
              ? 'bg-cyan-950/95 border-cyan-500/50 text-cyan-200'
              : 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
          } border-b px-6 py-2.5 text-xs font-bold flex items-center justify-between gap-3 animate-fadeIn`}>
            <div className="flex items-center gap-2.5">
              {(isSyncingCloud || isDeepScanning) ? (
                <RefreshCw className="w-4 h-4 text-cyan-400 shrink-0 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>{syncSuccessMessage || 'Consultando registros reales en la nube...'}</span>
            </div>
            {lastSyncTime && (
              <span className="text-[10px] text-cyan-300 font-mono bg-slate-900/90 px-2.5 py-0.5 rounded border border-cyan-800 shrink-0">
                {lastSyncTime}
              </span>
            )}
          </div>
        )}

        {cloudStatus === 'quota_limited' && (
          <div className="bg-slate-800/90 border-b border-cyan-500/30 text-slate-200 px-6 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>Mostrando el directorio médico consolidado desde el servidor y respaldo local. La sincronización en vivo con la nube se reanudará automáticamente al restablecerse el límite diario de lecturas.</span>
            </div>
            <button
              onClick={() => loadAndSyncDoctors(true, true)}
              disabled={isSyncingCloud}
              className="px-3 py-1 rounded-lg bg-cyan-600/80 hover:bg-cyan-500 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50 shrink-0"
            >
              Reintentar Nube
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="bg-rose-950/90 border-b border-rose-500/50 text-rose-200 px-6 py-2.5 text-xs font-bold flex items-center justify-between gap-3">
            <span>⚠️ {errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} className="text-rose-300 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Web Push Alert Bar */}
        <div className="bg-gradient-to-r from-cyan-950/60 via-slate-900 to-indigo-950/60 border-b border-cyan-500/20 px-4 py-3 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              pushStatus === 'granted'
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-400/40'
                : 'bg-cyan-500/20 text-cyan-400 border-cyan-400/40'
            }`}>
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs sm:text-sm font-bold text-white">Alertas de Nuevos Registros (Play Store & Web)</h3>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold uppercase ${
                  pushStatus === 'granted'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                }`}>
                  {pushStatus === 'granted' ? 'Push Activo' : 'Pendiente Vincular'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Recibe aviso instantáneo cuando un médico descargue la app desde Google Play y active su Carnet.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleActivatePush}
              disabled={isActivatingPush}
              className="px-3.5 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs rounded-xl cursor-pointer transition-all"
            >
              {isActivatingPush ? 'Activando...' : pushStatus === 'granted' ? 'Re-vincular Push' : 'Activar Alertas'}
            </button>
            <button
              onClick={handleSendTestPush}
              disabled={isSendingTestPush}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40 font-bold text-xs rounded-xl cursor-pointer flex items-center gap-1"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isSendingTestPush ? 'animate-spin' : ''}`} />
              <span>{isSendingTestPush ? 'Enviando...' : 'Probar'}</span>
            </button>
          </div>
        </div>

        {/* Standalone Explanatory Doctor Registration & CRM Banner */}
        <div className="mx-4 mt-4 bg-gradient-to-r from-slate-900 via-indigo-950/80 to-slate-900 border border-cyan-500/40 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-white">
                Resumen del Directorio y Registro de Médicos (AnestesiaPro)
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Este panel centraliza el registro en tiempo real de especialistas desde Google Play Store, PWA y Web en <span className="font-bold text-cyan-300">{computedStats.countries} países</span> (Venezuela, Colombia, México, etc.), permitiéndote verificar correos y teléfonos profesionales.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-slate-800/80 text-xs">
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2.5">
              <Users className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Colegas Registrados</span>
                <span className="font-black text-white text-sm">{computedStats.realDoctors} especialistas activos</span>
              </div>
            </div>
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-cyan-400 shrink-0" />
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Correos Electrónicos</span>
                <span className="font-black text-cyan-300 text-sm">{computedStats.doctorsWithEmail} con correo verificado</span>
              </div>
            </div>
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2.5">
              <Globe className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Expansión Internacional</span>
                <span className="font-black text-amber-300 text-sm">{computedStats.countries} Países conectados</span>
              </div>
            </div>
          </div>
        </div>

        {/* 5 Real Telemetry KPIs + Segment Filters + Search */}
        <div className="p-4 bg-slate-950/60 border-b border-slate-800 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <div className="bg-slate-900 border border-cyan-500/30 px-3.5 py-2.5 rounded-2xl flex items-center gap-2.5">
              <Users className="w-5 h-5 text-cyan-400 shrink-0" />
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Nube</span>
                <span className="text-base font-black text-cyan-300 font-mono">{computedStats.total}</span>
              </div>
            </div>

            <div className="bg-slate-900 border border-emerald-500/30 px-3.5 py-2.5 rounded-2xl flex items-center gap-2.5">
              <Stethoscope className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Colegas Reales</span>
                <span className="text-base font-black text-emerald-300 font-mono">{computedStats.realDoctors}</span>
              </div>
            </div>

            <div className="bg-slate-900 border border-indigo-500/30 px-3.5 py-2.5 rounded-2xl flex items-center gap-2.5">
              <Clock className="w-5 h-5 text-indigo-400 shrink-0" />
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Activos 7d</span>
                <span className="text-base font-black text-indigo-300 font-mono">{computedStats.active7d}</span>
              </div>
            </div>

            <div className="bg-slate-900 border border-sky-500/30 px-3.5 py-2.5 rounded-2xl flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-sky-400 shrink-0" />
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Play Store / App</span>
                <span className="text-base font-black text-sky-300 font-mono">{computedStats.playStore}</span>
              </div>
            </div>

            <div className="bg-slate-900 border border-amber-500/30 px-3.5 py-2.5 rounded-2xl flex items-center gap-2.5 col-span-2 sm:col-span-1">
              <Crown className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Plan Élite ({computedStats.countries} países)</span>
                <span className="text-base font-black text-amber-300 font-mono">{computedStats.eliteCount}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: 'all', label: `Todos (${medicos.length})` },
                { id: 'play_store', label: 'Android / Play Store' },
                { id: 'active_7d', label: 'Activos 7 días' },
                { id: 'elite', label: 'Plan Élite' },
                { id: 'standard', label: 'Estándar' }
              ] as { id: SegmentFilter; label: string }[]).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSegmentFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition-all border ${
                    segmentFilter === f.id
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow'
                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nombre, cédula, correo, país o especialidad..."
                className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>
        </div>

        {/* Directory Table */}
        <div className="flex-1 overflow-x-auto p-3 sm:p-5 bg-slate-950">
          {loading ? (
            <div className="py-20 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-cyan-400 animate-spin mx-auto" />
              <p className="text-xs text-slate-400 font-medium">Cargando médicos registrados desde Cloud Firestore...</p>
            </div>
          ) : filteredMedicos.length === 0 ? (
            <div className="py-16 text-center space-y-3 max-w-lg mx-auto bg-slate-900/50 border border-slate-800 rounded-2xl p-6">
              <Users className="w-12 h-12 text-slate-500 mx-auto" />
              <h3 className="text-sm font-bold text-slate-200">
                {searchQuery || segmentFilter !== 'all'
                  ? 'Sin resultados para este filtro'
                  : 'Aún no hay colegas registrados en la nube'}
              </h3>
              <p className="text-xs text-slate-400">
                {searchQuery || segmentFilter !== 'all'
                  ? 'Prueba limpiar el filtro o término de búsqueda.'
                  : 'Cuando los médicos descarguen la app en Google Play y activen su Carnet Digital, aparecerán aquí en tiempo real.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-3">#</th>
                    <th className="py-3 px-3">Médico / Origen</th>
                    <th className="py-3 px-3">Cédula / Matrícula</th>
                    <th className="py-3 px-3">Especialidad & Centro</th>
                    <th className="py-3 px-3">Contacto</th>
                    <th className="py-3 px-3">País & Dispositivo</th>
                    <th className="py-3 px-3">Plan</th>
                    <th className="py-3 px-3">Registro / Actividad</th>
                    <th className="py-3 px-3 text-center">Acciones CRM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {filteredMedicos.map((m, idx) => {
                    const isCarlos = isCarlosAdminUser(m);
                    const isElite = m.elitePlan?.status === 'active';
                    const isPlayStore = m.installSource === 'play_store';
                    const isPWA = m.installSource === 'pwa' || m.isInstalledPWA;
                    const langCode = (m.appLanguage || 'es').toUpperCase();

                    return (
                      <tr key={m.id || idx} className="hover:bg-slate-900/60 transition-colors">
                        <td className="py-3.5 px-3 font-mono text-slate-500">{idx + 1}</td>

                        {/* Name + Badges */}
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-xs shrink-0 border ${
                              isCarlos
                                ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                                : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                            }`}>
                              {(m.fullName || 'M').charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold text-white block truncate max-w-[185px] leading-tight">
                                {m.fullName}
                              </span>
                              <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                {isCarlos ? (
                                  <span className="text-[9px] font-black text-amber-400 uppercase">★ Autor & Admin</span>
                                ) : isPlayStore ? (
                                  <span className="text-[9px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-1.5 rounded">Play Store</span>
                                ) : isPWA ? (
                                  <span className="text-[9px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/40 px-1.5 rounded">App PWA</span>
                                ) : (
                                  <span className="text-[9px] font-bold bg-slate-800 text-slate-400 border border-slate-700 px-1.5 rounded">Web</span>
                                )}
                                <span className="text-[9px] font-mono bg-slate-800 text-slate-300 px-1 rounded border border-slate-700">{langCode}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* ID / License */}
                        <td className="py-3.5 px-3 font-mono text-cyan-300 font-bold whitespace-nowrap">
                          <span className="bg-slate-900 px-2 py-1 rounded-md border border-slate-700 block w-fit">
                            {m.idNumber || 'Sin cédula'}
                          </span>
                          {m.medicalLicenseNumber && (
                            <span className="text-[10px] text-slate-400 block mt-0.5">{m.medicalLicenseNumber}</span>
                          )}
                        </td>

                        {/* Specialty & Workplace */}
                        <td className="py-3.5 px-3 max-w-[200px]">
                          <p className="text-slate-200 font-semibold truncate leading-tight flex items-center gap-1">
                            <Stethoscope className="w-3 h-3 text-cyan-400 shrink-0" />
                            <span>{m.specialty || 'Anestesiología'}</span>
                          </p>
                          {m.workplace && (
                            <p className="text-[10px] text-slate-400 truncate flex items-center gap-1 mt-0.5">
                              <Building2 className="w-2.5 h-2.5 text-slate-500 shrink-0" />
                              <span>{m.workplace}</span>
                            </p>
                          )}
                        </td>

                        {/* Contact */}
                        <td className="py-3.5 px-3 space-y-1 whitespace-nowrap">
                          {m.email && !m.email.endsWith('@anestesiapro.app') && (
                            <a href={`mailto:${m.email}`} className="text-cyan-300 hover:underline flex items-center gap-1 font-mono text-[11px]">
                              <Mail className="w-3 h-3 text-cyan-400 shrink-0" />
                              <span className="truncate max-w-[145px]">{m.email}</span>
                            </a>
                          )}
                          {m.phone && (
                            <a
                              href={`https://wa.me/${m.phone.replace(/\D/g, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 font-mono text-[11px]"
                            >
                              <Phone className="w-3 h-3 text-emerald-400 shrink-0" />
                              <span>{m.phone}</span>
                            </a>
                          )}
                          {(!m.email || m.email.endsWith('@anestesiapro.app')) && !m.phone && (
                            <span className="text-[10px] text-slate-500 italic">Registro rápido</span>
                          )}
                        </td>

                        {/* Country & Device */}
                        <td className="py-3.5 px-3 whitespace-nowrap space-y-1">
                          <span className="bg-slate-900 border border-slate-700 px-2 py-0.5 rounded-lg text-slate-300 font-medium flex items-center gap-1.5 w-fit text-[11px]">
                            <Globe className="w-3 h-3 text-cyan-400 shrink-0" />
                            {m.country || 'Venezuela'}
                          </span>
                          <span className="text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                            <Smartphone className="w-3 h-3 text-indigo-400 shrink-0" />
                            <span className="truncate max-w-[140px]">{m.device || 'Dispositivo Web'}</span>
                          </span>
                        </td>

                        {/* Plan */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {isCarlos ? (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase border flex items-center gap-1 w-fit bg-amber-500/20 text-amber-300 border-amber-400/50">
                              <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                              <span>Fundador</span>
                            </span>
                          ) : isElite ? (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase border flex items-center gap-1 w-fit bg-amber-500/15 text-amber-300 border-amber-400/40">
                              <Crown className="w-3 h-3 text-amber-400" />
                              <span>Élite ({m.elitePlan?.planType || 'PRO'})</span>
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border flex items-center gap-1 w-fit bg-slate-800 text-slate-300 border-slate-700">
                              <ShieldCheck className="w-3 h-3 text-cyan-400" />
                              <span>Estándar</span>
                            </span>
                          )}
                        </td>

                        {/* Dates */}
                        <td className="py-3.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                          <div className="space-y-0.5 text-[11px]">
                            <div className="flex items-center gap-1 text-amber-200 font-bold">
                              <Calendar className="w-3 h-3 text-amber-400 shrink-0" />
                              <span>
                                {m.registeredAt
                                  ? new Date(m.registeredAt).toLocaleDateString('es-VE', {
                                      timeZone: 'America/Caracas',
                                      day: '2-digit',
                                      month: '2-digit',
                                      year: 'numeric'
                                    })
                                  : 'Previo'}
                              </span>
                            </div>
                            {m.lastActiveAt && (
                              <span className="text-[10px] text-slate-400 block pl-4">
                                Act: {new Date(m.lastActiveAt).toLocaleDateString('es-VE', {
                                  timeZone: 'America/Caracas',
                                  day: '2-digit',
                                  month: '2-digit'
                                })}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {confirmDeleteId === m.id ? (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => handleConfirmDelete(m)}
                                disabled={deletingId === m.id}
                                className="bg-rose-600 hover:bg-rose-500 text-white font-black text-[10px] px-2.5 py-1 rounded-lg cursor-pointer"
                              >
                                {deletingId === m.id ? 'Borrando...' : 'Confirmar'}
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold text-[10px] px-2 py-1 rounded-lg cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => setSelectedDoctorForCarnet(m)}
                                className="bg-cyan-600 hover:bg-cyan-500 text-white font-black text-[10px] px-2 py-1.5 rounded-lg cursor-pointer"
                                title="Ver Carnet QR"
                              >
                                🪪 Carnet
                              </button>
                              {!isCarlos && (
                                <>
                                  <button
                                    onClick={() => openPlanEditor(m)}
                                    className="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-400/40 font-black text-[10px] px-2 py-1.5 rounded-lg cursor-pointer flex items-center gap-1"
                                    title="Activar o editar Plan Élite"
                                  >
                                    <Crown className="w-3 h-3" />
                                    <span>Plan</span>
                                  </button>
                                  <a
                                    href={getWelcomeWhatsAppUrl(m)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="bg-emerald-600/90 hover:bg-emerald-500 text-white font-bold text-[10px] px-2 py-1.5 rounded-lg inline-flex items-center gap-1"
                                    title="Enviar bienvenida por WhatsApp"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                  </a>
                                  <button
                                    onClick={() => handleSendWelcomePush(m)}
                                    disabled={sendingWelcomeId === (m.id || m.email || m.fullName)}
                                    className="bg-indigo-600/80 hover:bg-indigo-500 text-white font-bold text-[10px] px-2 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                                    title="Enviar Push de bienvenida"
                                  >
                                    <Bell className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteId(m.id)}
                                    className="bg-rose-950/60 hover:bg-rose-700 text-rose-300 hover:text-white border border-rose-500/30 p-1.5 rounded-lg cursor-pointer"
                                    title="Eliminar registro"
                                  >
                                    <Trash2 className="w-3 h-3" />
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

              {hasMore && (
                <div className="flex justify-center pt-2">
                  <button
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40 font-bold text-xs rounded-xl cursor-pointer flex items-center gap-2 disabled:opacity-50"
                  >
                    <ChevronDown className={`w-4 h-4 ${loadingMore ? 'animate-bounce' : ''}`} />
                    <span>{loadingMore ? 'Cargando más colegas...' : 'Cargar más médicos desde la nube'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <span>Mostrando {filteredMedicos.length} de {computedStats.total} registros consolidados.</span>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl transition-colors cursor-pointer"
          >
            Cerrar Panel
          </button>
        </div>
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
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-400/50 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-black text-white">Gestionar Plan Élite</h3>
              </div>
              <button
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

            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-300 uppercase">Tipo de Suscripción</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: '1m', label: 'Mensual (1 Mes)' },
                  { id: '3m', label: 'Trimestral (3 Meses)' },
                  { id: '6m', label: 'Semestral (6 Meses)' },
                  { id: '1y', label: 'Anual (1 Año)' },
                  { id: 'lifetime', label: 'Élite Vitalicio' },
                  { id: 'standard', label: 'Plan Estándar' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPlanTypeInput(opt.id as any)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                      planTypeInput === opt.id
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-300 uppercase">Notas del Administrador (Opcional)</label>
              <input
                type="text"
                value={planNotesInput}
                onChange={(e) => setPlanNotesInput(e.target.value)}
                placeholder="Ej. Pago móvil verificado / Cortesía docente"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingPlanDoctor(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveElitePlan}
                disabled={savingPlan}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {savingPlan ? 'Guardando...' : 'Guardar Plan en Nube'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
