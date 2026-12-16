import React, { useState } from 'react';
import {
  ShieldCheck,
  Stethoscope,
  Trash2,
  X,
  Lock,
  FileText,
  Mail,
  AlertTriangle,
  CheckCircle2,
  Database
} from 'lucide-react';
import { clearStoredUserProfile } from '../lib/userRegistrationService';
import { useTranslation } from '../lib/i18nService';

interface PrivacyAndLegalModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: 'privacidad' | 'legal' | 'datos';
}

export const PrivacyAndLegalModal: React.FC<PrivacyAndLegalModalProps> = ({
  isOpen,
  onClose,
  initialSection = 'privacidad'
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'privacidad' | 'legal' | 'datos'>(initialSection);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedSuccess, setClearedSuccess] = useState(false);

  if (!isOpen) return null;

  const handleClearLocalData = () => {
    try {
      clearStoredUserProfile();
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('anestesiapro_')) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      sessionStorage.clear();
      setClearedSuccess(true);
      setConfirmClear(false);
      window.dispatchEvent(new CustomEvent('anestesiapro_user_profile_updated', { detail: null }));
    } catch {
      setClearedSuccess(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
    >
      <div className="w-full max-w-3xl bg-slate-900 border border-cyan-500/40 rounded-3xl shadow-2xl overflow-hidden my-auto text-slate-100 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-cyan-950/60 to-slate-950 border-b border-slate-800 p-4 sm:p-5 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-cyan-300" />
            </div>
            <div>
              <h2 id="privacy-modal-title" className="text-lg sm:text-xl font-black text-white leading-tight">
                {t('privModalTitle')}
              </h2>
              <p className="text-xs text-cyan-300 font-medium mt-0.5">
                AnestesiaPro &bull; Dr. Carlos Eduardo Leal (C.E. LEAL studio)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 cursor-pointer shrink-0"
            aria-label={t('privCloseBtn')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-navigation */}
        <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-slate-800 flex flex-wrap gap-2 bg-slate-950/60 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('privacidad')}
            className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'privacidad'
                ? 'bg-cyan-500 text-slate-950 font-black'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{t('privTabPrivacy')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('legal')}
            className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'legal'
                ? 'bg-amber-400 text-slate-950 font-black'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5" />
            <span>{t('privTabLegal')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('datos')}
            className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'datos'
                ? 'bg-rose-500 text-white font-black'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>{t('privTabData')}</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-sm text-slate-200 leading-relaxed flex-1">
          {activeTab === 'privacidad' && (
            <div className="space-y-4">
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-2">
                <h3 className="text-base font-black text-cyan-300 flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  <span>{t('privSec1Title')}</span>
                </h3>
                <p>{t('privSec1Body')}</p>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-2">
                <h3 className="text-base font-black text-cyan-300">
                  {t('privSec2Title')}
                </h3>
                <ul className="list-disc pl-5 space-y-1.5 text-slate-300">
                  <li>{t('privSec2Item1')}</li>
                  <li>{t('privSec2Item2')}</li>
                  <li>{t('privSec2Item3')}</li>
                </ul>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-2">
                <h3 className="text-base font-black text-cyan-300">
                  {t('privSec3Title')}
                </h3>
                <p className="text-slate-300">{t('privSec3Body')}</p>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-1.5">
                <h3 className="text-base font-black text-cyan-300">{t('privSec4Title')}</h3>
                <p className="text-slate-300">
                  {t('privSec4Body')}{' '}
                  <a
                    href="mailto:carloseduardoleal29@gmail.com?subject=Privacidad%20AnestesiaPro"
                    className="text-cyan-300 underline font-bold"
                  >
                    carloseduardoleal29@gmail.com
                  </a>
                  .
                </p>
              </div>
            </div>
          )}

          {activeTab === 'legal' && (
            <div className="space-y-4">
              <div className="bg-amber-950/30 border border-amber-500/40 rounded-2xl p-4 space-y-2">
                <h3 className="text-base font-black text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  <span>{t('legalTitle')}</span>
                </h3>
                <p className="text-slate-200">{t('legalIntro')}</p>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-2 text-slate-300">
                <h4 className="font-black text-white">{t('legalDisclaimerTitle')}</h4>
                <p>{t('legalDisclaimerP1')}</p>
                <p>{t('legalDisclaimerP2')}</p>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-1.5 text-slate-300">
                <h4 className="font-black text-white">{t('legalIpTitle')}</h4>
                <p>
                  &copy; 2026 AnestesiaPro &bull; Dr. Carlos Eduardo Leal (C.E. LEAL studio).
                </p>
              </div>
            </div>
          )}

          {activeTab === 'datos' && (
            <div className="space-y-4">
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-2">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-rose-400" />
                  <span>{t('dataDelTitle')}</span>
                </h3>
                <p className="text-slate-300">{t('dataDelDesc')}</p>

                {clearedSuccess ? (
                  <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 flex items-center gap-2 font-bold text-xs sm:text-sm">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>{t('dataDelDone')}</span>
                  </div>
                ) : !confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/50 font-bold text-xs sm:text-sm cursor-pointer transition-all"
                  >
                    {t('dataDelBtn')}
                  </button>
                ) : (
                  <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/50 space-y-3">
                    <p className="text-xs sm:text-sm font-bold text-rose-200">
                      {t('dataDelConfirm')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleClearLocalData}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs cursor-pointer"
                      >
                        {t('dataDelYes')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                      >
                        {t('dataDelCancel')}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-2">
                <h4 className="font-black text-white flex items-center gap-2">
                  <Mail className="w-4 h-4 text-cyan-400" />
                  <span>{t('dataCloudTitle')}</span>
                </h4>
                <p className="text-slate-300">{t('dataCloudDesc')}</p>
                <a
                  href="mailto:carloseduardoleal29@gmail.com?subject=Solicitud%20de%20Eliminacion%20de%20Datos%20-%20AnestesiaPro"
                  className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 font-bold text-xs sm:text-sm"
                >
                  <Mail className="w-4 h-4" />
                  <span>{t('dataCloudBtn')}</span>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-950 border-t border-slate-800 p-4 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-sm cursor-pointer transition-all"
          >
            {t('privCloseBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};
