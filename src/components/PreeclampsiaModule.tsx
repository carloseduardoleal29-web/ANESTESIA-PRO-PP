import React from 'react';
import { ArrowLeft, Download, HeartHandshake } from 'lucide-react';
import { PreeclampsiaProtocolVisualizer } from './education/PreeclampsiaProtocolVisualizer';
import { downloadPreeclampsiaGuidePDF } from './education/preeclampsiaPdfGenerator';

interface PreeclampsiaModuleProps {
  onBack?: () => void;
}

export const PreeclampsiaModule: React.FC<PreeclampsiaModuleProps> = ({ onBack }) => {
  const handleDownloadPdf = () => {
    try {
      downloadPreeclampsiaGuidePDF();
    } catch (err) {
      console.error('Error exporting Preeclampsia PDF:', err);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5 animate-fadeIn pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-900/95 border border-rose-500/40 rounded-2xl p-3 sm:p-4 shadow-xl">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs font-bold transition-all cursor-pointer active:scale-95"
            >
              <ArrowLeft className="w-4 h-4 text-cyan-300" />
              <span>Inicio</span>
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-rose-300 font-black text-xs sm:text-sm truncate">
              <HeartHandshake className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="truncate">Protocolo Obstétrico &amp; Preeclampsia (MgSO₄)</span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium truncate">
              Módulo independiente • ACOG / FIGO / SOAP 2026
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdf}
          className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white text-xs font-black shadow-lg shadow-rose-600/25 transition-all cursor-pointer active:scale-95"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exportar PDF</span>
        </button>
      </div>

      <PreeclampsiaProtocolVisualizer onDownload={handleDownloadPdf} />
    </div>
  );
};
