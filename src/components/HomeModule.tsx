import React, { useState, useEffect } from 'react';
import { TabType } from '../types';
import { 
  FileText, Wind, BarChart2, Calculator, BookOpen, GraduationCap, 
  Sparkles, ArrowRight, ShieldCheck, Stethoscope, Instagram, Activity, 
  Zap, Flame, Clock, CheckCircle2, ChevronRight, BookMarked, Brain, 
  Film, Compass, Play, LifeBuoy, Droplet, HeartHandshake, Syringe, 
  Pill, Layers, Trophy, Download, Eye, User, Star, Award, Crown, 
  ShieldAlert, Monitor, Lock, Unlock, Check, DollarSign
} from 'lucide-react';
import { LOGO_SHIELD_BASE64, LOGO_FALLBACK_SVG, resolveAssetUrl } from '../lib/logoData';
import { getCanonicalAppOrigin, getGlobalStats, getModuleVisits } from '../lib/statsService';
import { getStoredUserProfile, isUserEliteActive, RegisteredUser } from '../lib/userRegistrationService';
import { HomeNotificationBanner } from './HomeNotificationBanner';
import { AnimatedEliteBanner } from './AnimatedEliteBanner';
import { WhatsAppShareBanner } from './WhatsAppShareBanner';
import { useTranslation } from '../lib/i18nService';

interface HomeModuleProps {
  setActiveTab: (tab: TabType) => void;
  onSelectEducationResource?: (resourceId: string) => void;
}

export const HomeModule: React.FC<HomeModuleProps> = ({ setActiveTab, onSelectEducationResource }) => {
  const { t } = useTranslation();
  const [currentUserProfile, setCurrentUserProfile] = useState<RegisteredUser | null>(() => getStoredUserProfile());
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const handleUserUpdate = (e: any) => {
      setCurrentUserProfile(e.detail || getStoredUserProfile());
    };
    window.addEventListener('anestesiapro_user_profile_updated', handleUserUpdate);
    return () => window.removeEventListener('anestesiapro_user_profile_updated', handleUserUpdate);
  }, []);

  const isEliteActive = isUserEliteActive(currentUserProfile);

  // Real-time Community Top Ranking Data (Compact)
  const [statsData, setStatsData] = useState<{
    topDownloads: { id: string; title: string; count: number; category: string; tab?: TabType; educationId?: string }[];
    topModules: { key: string; label: string; count: number; icon: string; tab: TabType }[];
  }>(() => {
    const visits = getModuleVisits();
    const modulesArr = Object.entries(visits).map(([key, val]) => ({
      key,
      label: val.label,
      count: val.count,
      icon: val.icon,
      tab: key as TabType
    })).sort((a, b) => b.count - a.count).slice(0, 3);

    return {
      topDownloads: [],
      topModules: modulesArr
    };
  });

  useEffect(() => {
    getGlobalStats().then((stats) => {
      const itemD = stats.itemDownloads || {};
      const downloadMap: Record<string, { title: string; category: string; tab?: TabType; educationId?: string }> = {
        'res-preeclampsia-eclampsia-enfoque-anestesiologico': { title: 'Guía & Atlas Preeclampsia 2026', category: 'Módulo Clínico', tab: 'preeclampsia' },
        'res-guia-eras-cesarea-2025': { title: 'Guía ERAS Cesárea 2025', category: 'PDF Oficial', tab: 'educacion', educationId: 'res-guia-eras-cesarea-2025' },
        'res-modulo-preanestesia-consultado': { title: 'Evaluación Preanestésica Oficial', category: 'Formulario', tab: 'preanestesia' },
        'res-protocolo-emotive-hemorragia-posparto-2026': { title: 'Protocolo E-MOTIVE (HPP)', category: 'PDF Guía', tab: 'educacion', educationId: 'res-protocolo-emotive-hemorragia-posparto-2026' },
        'res-evaluacion-preanestesica': { title: 'Ficha Preanestésica en PDF', category: 'PDF Paciente', tab: 'preanestesia' },
        'res-enfoque-vortex-via-aerea-dificil': { title: 'Enfoque VORTEX Vía Aérea', category: 'PDF Guía', tab: 'educacion', educationId: 'res-enfoque-vortex-via-aerea-dificil' },
        'res-fona-cricotiroidotomia': { title: 'Algoritmo eFONA / CICO', category: 'PDF Rescate', tab: 'viaAerea' },
        'res-calculadora-induccion': { title: 'Calculadora de Inducción Anestésica', category: 'Dosis Peso', tab: 'calculadora' },
        'res-indice-de-shock': { title: 'Índice de Shock & PAM', category: 'Calculadora', tab: 'indiceShock' },
      };

      const sortedDownloads = Object.entries(itemD)
        .filter(([k]) => downloadMap[k])
        .map(([k, count]) => ({
          id: k,
          title: downloadMap[k].title,
          category: downloadMap[k].category,
          tab: downloadMap[k].tab,
          educationId: downloadMap[k].educationId,
          count: Number(count) || 0
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);

      const visits = getModuleVisits();
      const modulesArr = Object.entries(visits).map(([key, val]) => ({
        key,
        label: val.label,
        count: val.count,
        icon: val.icon,
        tab: key as TabType
      })).sort((a, b) => b.count - a.count).slice(0, 3);

      setStatsData({
        topDownloads: sortedDownloads.length > 0 ? sortedDownloads : statsData.topDownloads,
        topModules: modulesArr
      });
    }).catch(() => {});
  }, []);

  // NOVEDADES ORDENADAS ESTRICTAMENTE DE LO MÁS NUEVO A LO MÁS VIEJO (Últimas 48 horas)
  const novedades = [
    {
      id: 'res-preeclampsia-eclampsia-enfoque-anestesiologico',
      type: 'education',
      title: '🧬 Protocolo Obstétrico y Atlas Visual: Preeclampsia, Eclampsia y Síndrome HELLP (ACOG / FIGO / SOAP 2026)',
      tag: '🔥 RECIÉN PUBLICADO • DESTACADO #1',
      date: 'Septiembre 2026 • ACOG / FIGO / SOAP',
      badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
      gradient: 'from-slate-900 via-rose-950 to-indigo-950 border-rose-500/50 hover:border-rose-400',
      iconColor: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white',
      image: resolveAssetUrl('images/preeclampsia_placenta_maternal_connection.svg'),
      desc: 'Compendio de alta complejidad obstétrica y anestésica: Fisiopatología celular en dos fases (sFlt-1/PlGF), neuroprotección NMDA con Sulfato de Magnesio (Zuspan/Pritchard), manejo escalonado de crisis hipertensiva en 15 min (Labetalol, Hidralazina, Nifedipino oral), restricción hídrica estricta (60-80 mL/h), umbrales de plaquetas para punción neuroaxial (≥70-80k) y Atlas Visual Interactivo con 8 Láminas Ultra-HD. Incluye Guía Oficial descargable en PDF de 5 páginas.',
      cta: 'Ver Protocolo, Atlas HD & PDF'
    }
  ];

  const handleNovedadClick = (item: { id: string; type: string }) => {
    if (item.id === 'res-preeclampsia-eclampsia-enfoque-anestesiologico' || item.id === 'preeclampsia') {
      setActiveTab('preeclampsia');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (item.type === 'tab') {
      setActiveTab(item.id as TabType);
    } else {
      if (onSelectEducationResource) {
        onSelectEducationResource(item.id);
      }
      setActiveTab('educacion');
    }
  };

  // MAIN MENU CARDS (STRICTLY 3 SUBMENUS PER ROW ON DESKTOP WITH STRIKING GOLD FRAMES)
  const cards = [
    {
      id: 'preanestesia_elite' as any,
      title: `1. ${t('cardElitePreTitle')}`,
      badge: `ÉLITE 👑 • ${t('cardPreBadge')}`,
      isElite: true,
      desc: t('cardPreDesc'),
      ctaLabel: t('cardPreCta'),
      icon: FileText,
      color: 'from-amber-400 via-yellow-400 to-amber-500',
      image: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?auto=format&fit=crop&w=800&q=80',
      customAction: 'preanestesia_elite'
    },
    {
      id: 'viaAerea' as TabType,
      title: `2. ${t('cardAirwayTitle')}`,
      badge: `VORTEX & DAS • ${t('cardAirwayBadge')}`,
      isElite: false,
      desc: t('cardAirwayDesc'),
      ctaLabel: t('cardAirwayCta'),
      icon: Wind,
      color: 'from-indigo-600 to-cyan-600',
      image: 'https://images.unsplash.com/photo-1551076805-e1869033e561?auto=format&fit=crop&w=800&q=80',
      tabId: 'viaAerea'
    },
    {
      id: 'escalas' as TabType,
      title: `3. ${t('cardScalesTitle')}`,
      badge: t('cardScalesBadge'),
      isElite: false,
      desc: t('cardScalesDesc'),
      ctaLabel: t('cardScalesCta'),
      icon: BarChart2,
      color: 'from-cyan-600 to-teal-600',
      image: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=800&q=80',
      tabId: 'escalas'
    },
    {
      id: 'calculadora' as TabType,
      title: `4. ${t('cardCalcTitle')}`,
      badge: `⚖️ ${t('cardCalcBadge')} (mg/kg)`,
      isElite: false,
      desc: t('cardCalcDesc'),
      ctaLabel: t('cardCalcCta'),
      icon: Syringe,
      color: 'from-amber-400 via-yellow-400 to-amber-500',
      image: 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=800&q=80',
      tabId: 'calculadora'
    },
    {
      id: 'indiceShock' as TabType,
      title: `5. ${t('cardShockTitle')}`,
      badge: `🚨 ${t('cardShockBadge')}`,
      isElite: false,
      desc: t('cardShockDesc'),
      ctaLabel: t('cardShockCta'),
      icon: Activity,
      color: 'from-rose-600 via-indigo-600 to-cyan-600',
      image: 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=800&q=80',
      tabId: 'indiceShock'
    },
    {
      id: 'calculadoras_avanzadas' as any,
      title: `6. ${t('cardEliteCalcTitle')}`,
      badge: `ÉLITE 👑 • TIVA / TCI (${t('cardEliteCalcBadge')})`,
      isElite: true,
      desc: t('cardEliteCalcDesc'),
      ctaLabel: t('cardEliteCalcCta'),
      icon: Calculator,
      color: 'from-amber-400 via-yellow-400 to-emerald-500',
      image: 'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=800&q=80',
      customAction: 'calculadoras_avanzadas'
    },
    {
      id: 'preeclampsia' as any,
      title: '7. Protocolo Obstétrico & Preeclampsia (MgSO4)',
      badge: 'ACOG / FIGO / E-MOTIVE 2026',
      isElite: false,
      desc: t('cardEduDesc'),
      ctaLabel: t('cardEduCta'),
      icon: HeartHandshake,
      color: 'from-rose-500 via-pink-600 to-indigo-600',
      image: resolveAssetUrl('images/preeclampsia_placenta_maternal_connection.svg'),
      customAction: 'preeclampsia'
    },
    {
      id: 'vademecum' as TabType,
      title: `8. ${t('cardVadTitle')}`,
      badge: t('cardVadBadge'),
      isElite: false,
      desc: t('cardVadDesc'),
      ctaLabel: t('cardVadCta'),
      icon: BookOpen,
      color: 'from-indigo-700 to-slate-800',
      image: 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=800&q=80',
      tabId: 'vademecum'
    },
    {
      id: 'educacion' as TabType,
      title: `9. ${t('cardEduTitle')}`,
      badge: `🧬 ${t('cardEduBadge')}`,
      isElite: false,
      desc: t('cardEduDesc'),
      ctaLabel: t('cardEduCta'),
      icon: GraduationCap,
      color: 'from-rose-600 via-indigo-600 to-cyan-600',
      image: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80',
      tabId: 'educacion'
    },
    {
      id: 'crisis' as any,
      title: `10. ${t('cardCrisisTitle')}`,
      badge: `ÉLITE 👑 • ${t('cardCrisisBadge')}`,
      isElite: true,
      desc: t('cardCrisisDesc'),
      ctaLabel: t('cardCrisisCta'),
      icon: ShieldAlert,
      color: 'from-amber-400 via-rose-600 to-red-600',
      image: 'https://images.unsplash.com/photo-1516574187841-cb9cc2ca948b?auto=format&fit=crop&w=800&q=80',
      customAction: 'crisis'
    },
    {
      id: 'simulador' as any,
      title: `11. ${t('cardSimTitle')}`,
      badge: `ÉLITE 👑 • ${t('cardSimBadge')}`,
      isElite: true,
      desc: t('cardSimDesc'),
      ctaLabel: t('cardSimCta'),
      icon: Monitor,
      color: 'from-amber-400 via-cyan-500 to-blue-600',
      image: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=800&q=80',
      customAction: 'simulador'
    },
    {
      id: 'traductor' as any,
      title: `12. ${t('cardTransTitle')}`,
      badge: `ÉLITE 👑 • ${t('cardTransBadge')}`,
      isElite: true,
      desc: t('cardTransDesc'),
      ctaLabel: t('cardTransCta'),
      icon: Brain,
      color: 'from-amber-400 via-purple-500 to-indigo-600',
      image: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=800&q=80',
      customAction: 'traductor'
    }
  ];

  const handleCardClick = (card: typeof cards[0]) => {

    if (card.customAction === 'simulador') {
      window.dispatchEvent(new CustomEvent('anestesiapro_open_elite_lab'));
    } else if (card.customAction === 'traductor') {
      window.dispatchEvent(new CustomEvent('anestesiapro_open_translator'));
    } else if (card.customAction === 'crisis') {
      window.dispatchEvent(new CustomEvent('anestesiapro_open_crisis_modal'));
    } else if (card.customAction === 'calculadoras_avanzadas') {
      window.dispatchEvent(new CustomEvent('anestesiapro_open_calculadoras_avanzadas'));
    } else if (card.customAction === 'preanestesia_elite') {
      window.dispatchEvent(new CustomEvent('anestesiapro_open_preanestesia_elite'));
    } else if (card.customAction === 'preeclampsia') {
      setActiveTab('preeclampsia');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (card.tabId) {
      setActiveTab(card.tabId as TabType);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-fadeIn pb-4 sm:pb-8">
      {/* BLINKING NOTIFICATION BANNER */}
      <HomeNotificationBanner
        onOpenResource={(resourceId) => {
          if (onSelectEducationResource) {
            onSelectEducationResource(resourceId);
          } else {
            setActiveTab('educacion');
          }
        }}
      />

      {/* Hero Header */}
      <div className="bg-gradient-to-br from-blue-900 via-indigo-900 to-slate-900 border border-blue-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 shadow-xl relative overflow-hidden text-white">
        <div className="absolute top-0 right-0 p-3 sm:p-8 opacity-10 pointer-events-none">
          <Stethoscope className="w-32 h-32 sm:w-64 sm:h-64 text-cyan-300" />
        </div>

        <div className="relative z-10 max-w-2xl space-y-2.5 sm:space-y-3">
          <div className="flex items-center gap-3">
            <div className="relative shrink-0 flex items-center justify-center">
              <div className="absolute -inset-1 sm:-inset-1.5 bg-gradient-to-r from-cyan-400 via-sky-300 to-blue-500 rounded-2xl opacity-60 blur-[4px] animate-vital-glow pointer-events-none" />
              <div className="relative p-1 sm:p-1.5 bg-white rounded-2xl border-2 border-cyan-300 shadow-xl overflow-hidden flex items-center justify-center animate-cardiac-logo shadow-cyan-500/40">
                <div className="absolute inset-0 w-[200%] h-full bg-gradient-to-r from-transparent via-cyan-100/60 to-transparent pointer-events-none animate-specular-sweep" />
                <img
                  src={LOGO_SHIELD_BASE64}
                  alt="AnestesiaPro Logo"
                  className="w-11 h-11 sm:w-16 sm:h-16 object-contain rounded-xl relative z-10"
                  onError={(e) => {
                    e.currentTarget.src = LOGO_FALLBACK_SVG;
                  }}
                />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 text-[10px] sm:text-xs font-black px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full uppercase tracking-wider flex items-center gap-1">
                  <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-cyan-300 shrink-0" />
                  <span className="truncate">{t('homeTagEvidence')}</span>
                </span>
                <span className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 text-[10px] sm:text-xs font-black px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full shadow-md flex items-center gap-1">
                  <Crown className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current text-slate-950 shrink-0" /> {t('homeTagElite')}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-white tracking-tight mt-1 break-words">
                Anestesia<span className="text-cyan-300">Pro</span> &bull; Suite
              </h2>
            </div>
          </div>

          <p className="text-xs md:text-sm text-blue-100/90 leading-relaxed font-medium">
            {t('homeHeroSubtitle')}
          </p>

          <div className="pt-1 sm:pt-2 flex flex-wrap gap-1.5 sm:gap-2 text-[11px] text-blue-100">
            <span className="flex items-center gap-1.5 bg-emerald-950/70 text-emerald-300 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl border border-emerald-700/60 font-bold shadow-sm">
              <Zap className="w-3.5 h-3.5 text-emerald-400 fill-current shrink-0" /> {t('homeTagOffline')}
            </span>
            <span className="flex items-center gap-1.5 bg-amber-950/70 text-amber-300 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl border border-amber-500/50 font-bold shadow-sm">
              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" /> {t('homeTagElite')}
            </span>
          </div>
        </div>
      </div>

      {/* REORGANIZED MAIN MENU GRID (2 PER ROW ON MOBILE / 3 PER ROW ON TABLET & DESKTOP) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-300">
            Menú Principal de Módulos Anestésicos
          </h3>
          <span className="text-[11px] sm:text-xs text-slate-400 font-medium whitespace-nowrap shrink-0">
            Toca para abrir
          </span>
        </div>

        {/* 2 COLUMNS ON MOBILE PORTRAIT, 3 COLUMNS ON SM+ / TABLET / DESKTOP */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4 lg:gap-6">
          {cards.map((card) => {
            const Icon = card.icon;
            const isLockedForUser = card.isElite && !isEliteActive;

            return (
              <div
                key={card.id}
                onClick={() => handleCardClick(card)}
                className={`group cursor-pointer rounded-xl sm:rounded-2xl overflow-hidden transition-all duration-200 shadow-lg hover:shadow-2xl flex flex-col justify-between relative min-w-0 ${
                  card.isElite
                    ? 'border-2 border-amber-400/90 ring-1 sm:ring-2 ring-amber-400/30 shadow-amber-950/50 bg-gradient-to-br from-slate-900 via-[#1e1708] to-slate-950 hover:border-amber-300 hover:ring-amber-300/50 sm:hover:scale-[1.02]'
                    : 'bg-slate-900/90 hover:bg-slate-800/90 border border-slate-700/80 hover:border-cyan-400/80 sm:hover:scale-[1.01]'
                }`}
              >
                {/* Image Header / Thumbnail */}
                <div className={`relative h-24 sm:h-32 md:h-36 w-full overflow-hidden bg-gradient-to-br ${card.color}`}>
                  {!failedImages[card.id] ? (
                    <img
                      src={card.image}
                      alt={card.title}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((prev) => ({ ...prev, [card.id]: true }))}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-85 group-hover:opacity-100"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-950/50">
                      <Icon className="w-10 h-10 sm:w-14 sm:h-14 text-white/35" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/45 to-transparent" />

                  {/* Badge & Lock Status over Image */}
                  <div className="absolute top-2 left-2 right-2 flex items-center justify-between z-10 gap-1.5">
                    <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1">
                      <div className={`p-1 sm:p-1.5 rounded-lg sm:rounded-xl text-slate-950 shadow-md bg-gradient-to-br ${card.color} shrink-0`}>
                        <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
                      </div>
                      <span className={`text-[9.5px] sm:text-[10.5px] font-black px-1.5 sm:px-2 py-0.5 rounded-md shadow-md backdrop-blur-md border truncate min-w-0 ${
                        card.isElite
                          ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 border-amber-300'
                          : 'bg-slate-900/90 text-slate-200 border-slate-700'
                      }`}>
                        {card.badge}
                      </span>
                    </div>

                    {isLockedForUser && (
                      <span className="p-1 sm:p-1.5 rounded-lg bg-slate-950/90 text-amber-400 border border-amber-500/60 shadow-md shrink-0" title="Requiere Licencia Élite">
                        <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Content */}
                <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between space-y-2 sm:space-y-2.5 min-w-0">
                  <div className="min-w-0">
                    <h4 className={`text-[13px] sm:text-sm md:text-[15px] font-black transition-colors leading-snug flex items-start justify-between gap-1 break-words ${
                      card.isElite
                        ? 'text-white group-hover:text-amber-300'
                        : 'text-white group-hover:text-cyan-300'
                    }`}>
                      <span className="min-w-0">{card.title}</span>
                      {card.isElite && (
                        <span title="Módulo Élite Exclusivo" className="shrink-0 mt-0.5">
                          <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 fill-amber-300/40" />
                        </span>
                      )}
                    </h4>
                    <p className="text-[11px] sm:text-xs text-slate-300/90 mt-1 leading-snug sm:leading-relaxed font-normal line-clamp-2 sm:line-clamp-3">
                      {card.desc}
                    </p>

                    {card.customAction === 'preanestesia_elite' && (
                      <div className="pt-2 flex flex-wrap gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setActiveTab('preanestesia')}
                          className="w-full px-2 py-1.5 rounded-lg bg-cyan-950/80 border border-cyan-400/50 hover:bg-cyan-900 text-[10px] sm:text-[11px] font-bold text-cyan-200 hover:text-white transition-all cursor-pointer flex items-center gap-1 text-left leading-tight shadow-sm"
                        >
                          <span>✍️ Preanestesia Básica (PDF)</span>
                        </button>
                      </div>
                    )}

                    {card.customAction === 'calculadoras_avanzadas' && (
                      <div className="pt-2 flex flex-wrap gap-1 sm:gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('anestesiapro_open_calculadoras_avanzadas', { detail: { calc: 'pediatric' } }))}
                          className="px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg bg-emerald-950/70 border border-emerald-500/50 hover:bg-emerald-900 text-[9.5px] sm:text-[10px] font-bold text-emerald-300 hover:text-white transition-all cursor-pointer flex items-center gap-0.5 shadow-sm"
                        >
                          <span>{isLockedForUser ? '🔒 ' : ''}👶 Pediatría</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('anestesiapro_open_calculadoras_avanzadas', { detail: { calc: 'mabl' } }))}
                          className="px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg bg-rose-950/70 border border-rose-500/50 hover:bg-rose-900 text-[9.5px] sm:text-[10px] font-bold text-rose-300 hover:text-white transition-all cursor-pointer flex items-center gap-0.5 shadow-sm"
                        >
                          <span>{isLockedForUser ? '🔒 ' : ''}🩸 MABL</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('anestesiapro_open_calculadoras_avanzadas', { detail: { calc: 'scales_hemo' } }))}
                          className="px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg bg-cyan-950/70 border border-cyan-500/50 hover:bg-cyan-900 text-[9.5px] sm:text-[10px] font-bold text-cyan-300 hover:text-white transition-all cursor-pointer flex items-center gap-0.5 shadow-sm"
                        >
                          <span>{isLockedForUser ? '🔒 ' : ''}🫁 Gasometría</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('anestesiapro_open_calculadoras_avanzadas', { detail: { calc: 'tiva' } }))}
                          className="px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg bg-indigo-950/70 border border-indigo-500/50 hover:bg-indigo-900 text-[9.5px] sm:text-[10px] font-bold text-indigo-300 hover:text-white transition-all cursor-pointer flex items-center gap-0.5 shadow-sm"
                        >
                          <span>{isLockedForUser ? '🔒 ' : ''}💉 TIVA</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('anestesiapro_open_calculadoras_avanzadas', { detail: { calc: 'infusions_direct' } }))}
                          className="px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg bg-amber-950/70 border border-amber-500/50 hover:bg-amber-900 text-[9.5px] sm:text-[10px] font-bold text-amber-300 hover:text-white transition-all cursor-pointer flex items-center gap-0.5 shadow-sm"
                        >
                          <span>{isLockedForUser ? '🔒 ' : ''}⚡ Vasoactivos</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-1.5 border-t border-slate-800/80 min-w-0">
                    <span className={`text-[10px] font-bold truncate min-w-0 ${isLockedForUser ? 'text-amber-300' : 'text-slate-400'}`}>
                      {card.isElite ? (
                        isLockedForUser ? (
                          <>
                            <span className="sm:hidden">🔒 Élite</span>
                            <span className="hidden sm:inline">🔒 {t('homeLockedEliteLabel')}</span>
                          </>
                        ) : (
                          <>
                            <span className="sm:hidden">👑 Élite</span>
                            <span className="hidden sm:inline">👑 {t('homeUnlockedEliteLabel')}</span>
                          </>
                        )
                      ) : (
                        <span className="hidden sm:inline">AnestesiaPro</span>
                      )}
                    </span>
                    <span className={`flex items-center gap-0.5 sm:gap-1 text-[11px] sm:text-xs font-extrabold transition-transform group-hover:translate-x-0.5 min-w-0 ml-auto ${
                      card.isElite ? 'text-amber-400 font-black' : 'text-cyan-400 font-extrabold'
                    }`}>
                      <span className="truncate">{card.ctaLabel || t('homeOpenAction')}</span>
                      <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ANIMATED GOLDEN BANNER FOR PLAN ÉLITE */}
        <div className="mt-4">
          <AnimatedEliteBanner 
            onOpenPlanElite={() => window.dispatchEvent(new CustomEvent('anestesiapro_open_plan_elite_modal'))}
            isEliteActive={isEliteActive}
          />
        </div>

        {/* TOP DESCARGAS & TOP MÓDULOS */}
        <div className="mt-4 bg-slate-900/95 border border-slate-800/90 hover:border-slate-700/80 rounded-2xl p-3 sm:p-3.5 shadow-md text-slate-200">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <span className="p-1 bg-amber-500/10 text-amber-400 rounded-lg border border-amber-500/30">
                <Trophy className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs font-black uppercase tracking-wider text-slate-200">
                {t('homeCommunityViewsTitle')}
              </span>
            </div>
            <span className="text-[10px] text-slate-400 bg-slate-950 px-2 py-0.5 rounded-md border border-slate-800 font-mono">
              En vivo
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            <div className="bg-slate-950/60 rounded-xl p-2 border border-slate-800/60 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-cyan-400 px-1 py-0.5">
                <span className="flex items-center gap-1.5">
                  <Download className="w-3 h-3 text-cyan-400" />
                  Top Archivos / Guías Más Descargadas
                </span>
              </div>
              <div className="space-y-0.5">
                {statsData.topDownloads.map((item, idx) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (item.tab === 'preeclampsia' || item.id === 'res-preeclampsia-eclampsia-enfoque-anestesiologico') {
                        setActiveTab('preeclampsia');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      } else if (item.educationId && onSelectEducationResource) {
                        onSelectEducationResource(item.educationId);
                        setActiveTab('educacion');
                      } else if (item.tab) {
                        setActiveTab(item.tab);
                      }
                    }}
                    className="w-full text-left flex items-center justify-between px-2 py-1 rounded-lg hover:bg-slate-800/70 transition-colors group cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 truncate pr-2">
                      <span className="text-xs shrink-0">
                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}
                      </span>
                      <span className="truncate text-slate-300 group-hover:text-cyan-300 text-[11px] font-medium">
                        {item.title}
                      </span>
                    </div>
                    <span className="shrink-0 text-[10px] font-semibold text-slate-400 bg-slate-900 px-1.5 py-0.2 rounded border border-slate-800">
                      {item.count} descargas
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-slate-950/60 rounded-xl p-2 border border-slate-800/60 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-400 px-1 py-0.5">
                <span className="flex items-center gap-1.5">
                  <Eye className="w-3 h-3 text-amber-400" />
                  Top Módulos Más Visitados
                </span>
              </div>
              <div className="space-y-0.5">
                {statsData.topModules.map((item, idx) => (
                  <button
                    key={item.key}
                    onClick={() => setActiveTab(item.tab)}
                    className="w-full text-left flex items-center justify-between px-2 py-1 rounded-lg hover:bg-slate-800/70 transition-colors group cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 truncate pr-2">
                      <span className="text-xs shrink-0">
                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}
                      </span>
                      <span className="truncate text-slate-300 group-hover:text-amber-300 text-[11px] font-medium">
                        {item.label}
                      </span>
                    </div>
                    <span className="shrink-0 text-[10px] font-semibold text-slate-400 bg-slate-900 px-1.5 py-0.2 rounded border border-slate-800">
                      {item.count} visitas
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* WHATSAPP RECOMMENDATION & BENEFITS BANNER */}
        <div className="mt-4">
          <WhatsAppShareBanner
            title="AnestesiaPro • Suite Clínica 2026"
            description="Plataforma médica unificada creada por el Dr. Carlos Leal: Evaluación preanestésica con informe PDF, Vía Aérea VORTEX, Calculadoras de inducción, Protocolo Preeclampsia E-MOTIVE y Simulador Virtual."
            shareText={`🩺 *AnestesiaPro • Suite de Quirófano 2026*
👨‍⚕️ Plataforma médica creada por el Dr. Carlos Leal para anestesiología y emergencias.

⚡ *Módulos y herramientas principales:*
• Evaluación preanestésica digital con informe médico oficial en PDF.
• 15 Calculadoras: Inducción por peso, TIVA, gasometría y dosis pediátricas.
• Protocolos críticos: Vía Aérea VORTEX, Hemorragia E-MOTIVE y Preeclampsia ACOG.
• Vademécum farmacológico completo (100% offline).

📲 Úsala gratis en quirófano o guardia:`}
            theme="amber"
          />
        </div>

        {/* Contacto Directo & Sugerencias Banner */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-cyan-500/30 rounded-3xl p-5 sm:p-6 shadow-xl text-white space-y-3 mt-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <div className="p-3 bg-cyan-500/10 text-cyan-400 rounded-2xl border border-cyan-500/30 shrink-0">
                <Sparkles className="w-6 h-6 text-cyan-300" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {t('homeDirectContactTitle')}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {t('homeDirectContactDesc')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 shrink-0">
              <a
                href="https://www.instagram.com/anestesiapro2026?igsh=MXNkOXAybjVycXppcw=="
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] bg-gradient-to-r from-purple-600 via-pink-600 to-amber-500 hover:from-purple-500 hover:via-pink-500 hover:to-amber-400 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all shadow-md flex items-center gap-1.5"
              >
                <Instagram className="w-4 h-4 text-white" />
                <span>Instagram @anestesiapro2026</span>
              </a>
              <a
                href="mailto:carloseduardoleal29@gmail.com?subject=Contacto%20AnestesiaPro"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-400/40 font-bold text-xs px-4 py-2.5 rounded-xl transition-all flex items-center gap-1.5"
              >
                <span>{t('homeWriteAuthor')}</span>
              </a>
            </div>
          </div>
        </div>
        {/* Aviso Médico Legal & Privacidad (Play Store Health Apps Compliance) */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs sm:text-sm text-slate-300">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-white">{t('homeDirectContactBadge')}:</strong> {t('homeColleaguePrompt')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('anestesiapro_open_privacy_modal', { detail: { section: 'privacidad' } }))}
              className="min-h-[40px] flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 font-bold text-xs cursor-pointer transition-colors"
            >
              {t('homePrivacyLink')}
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('anestesiapro_open_privacy_modal', { detail: { section: 'legal' } }))}
              className="min-h-[40px] flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-bold text-xs cursor-pointer transition-colors"
            >
              {t('homeLegalLink')}
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('anestesiapro_open_privacy_modal', { detail: { section: 'datos' } }))}
              className="min-h-[40px] flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-rose-500/30 font-bold text-xs cursor-pointer transition-colors"
            >
              {t('homeDeleteDataLink')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
