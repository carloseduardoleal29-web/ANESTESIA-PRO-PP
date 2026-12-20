import React, { useState } from 'react';
import { EducationalResource } from '../../types';
import { ChevronLeft, ChevronRight, Layers, Eye, Sparkles, Maximize2 } from 'lucide-react';
import { resolveAssetUrl } from '../../lib/logoData';
import { isEphemeralUploadUrl, isRenderableImageUrl } from '../../lib/educationStorage';
import { isStaticHostingEnvironment } from '../../registerServiceWorker';

interface CarouselCardPreviewProps {
  resource: EducationalResource;
  onOpen: () => void;
  onHydrateNeeded?: (resource: EducationalResource) => void;
}

export const CarouselCardPreview: React.FC<CarouselCardPreviewProps> = ({ resource, onOpen, onHydrateNeeded }) => {
  const images = React.useMemo(() => {
    if (resource.photoDeleted) return [];
    const isStatic = isStaticHostingEnvironment();
    const list: string[] = [];
    const count = Math.max(
      Array.isArray(resource.images) ? resource.images.length : 0,
      Array.isArray(resource.imagesData) ? resource.imagesData.length : 0
    );
    if (count > 0) {
      for (let i = 0; i < count; i++) {
        const dataUrl = resource.imagesData?.[i];
        const normalUrl = resource.images?.[i];
        const hasInlineData = typeof dataUrl === 'string' && dataUrl.startsWith('data:image/');
        const isDeadEphemeral = isStatic && isEphemeralUploadUrl(normalUrl);
        if (hasInlineData && (isStatic || !normalUrl || isEphemeralUploadUrl(normalUrl))) {
          list.push(dataUrl);
        } else if (isRenderableImageUrl(normalUrl) && !isDeadEphemeral) {
          list.push(resolveAssetUrl(normalUrl));
        } else if (hasInlineData) {
          list.push(dataUrl);
        } else if (i === 0 && isRenderableImageUrl(resource.cloudImageData)) {
          list.push(resolveAssetUrl(resource.cloudImageData));
        }
      }
      if (list.length > 0) return list;
    }
    if (isRenderableImageUrl(resource.cloudImageData)) {
      return [resolveAssetUrl(resource.cloudImageData)];
    }
    if (resource.fileDataUrl && resource.fileDataUrl.startsWith('data:image/')) {
      return [resource.fileDataUrl];
    }
    if (isRenderableImageUrl(resource.url) && !(isStatic && isEphemeralUploadUrl(resource.url))) {
      return [resolveAssetUrl(resource.url)];
    }
    return [];
  }, [resource.id, resource.photoDeleted, resource.updatedAt, resource.url, resource.fileDataUrl, resource.cloudImageData, resource.images, resource.imagesData]);
  
  const [currentIndex, setCurrentIndex] = useState(0);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [brokenSlides, setBrokenSlides] = useState<Record<number, boolean>>({});
  const hydrationRequestedRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    setCurrentIndex(0);
    setBrokenSlides({});
  }, [resource.id, images.length]);

  React.useEffect(() => {
    const needsFullCarousel = Boolean(
      !resource.photoDeleted &&
      (resource.isCarousel || resource.hasCarouselSlides) &&
      (images.length === 0 || (resource.hasCarouselSlides && images.length <= 1))
    );
    if (
      needsFullCarousel &&
      onHydrateNeeded &&
      hydrationRequestedRef.current !== resource.id
    ) {
      hydrationRequestedRef.current = resource.id;
      onHydrateNeeded(resource);
    }
  }, [images.length, resource.id, resource.photoDeleted, resource.isCarousel, resource.hasCarouselSlides, onHydrateNeeded]);

  if (images.length === 0) {
    if (!resource.photoDeleted && (resource.isCarousel || resource.hasCarouselSlides)) {
      const slideCount = resource.imageCaptions?.length || 0;
      return (
        <div
          onClick={onOpen}
          className="rounded-2xl overflow-hidden border border-indigo-500/40 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-4 cursor-pointer shadow-md hover:border-cyan-400 transition-all flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center shrink-0 text-rose-300">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-wider text-rose-300 block">
                Álbum Clínico {slideCount > 0 ? `• ${slideCount} Láminas HD` : ''}
              </span>
              <p className="text-xs font-bold text-white truncate">{resource.title}</p>
            </div>
          </div>
          <span className="shrink-0 text-[11px] font-black text-cyan-300 bg-cyan-950/90 border border-cyan-500/40 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5" />
            <span>Abrir</span>
          </span>
        </div>
      );
    }
    return null;
  }

  const total = images.length;
  const safeIndex = Math.min(currentIndex, total - 1);
  const currentImg = images[safeIndex] || images[0];
  const isCurrentBroken = Boolean(brokenSlides[safeIndex]);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : total - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev < total - 1 ? prev + 1 : 0));
  };

  const handleThumbClick = (e: React.MouseEvent, index: number) => {
    e.stopPropagation();
    setCurrentIndex(index);
  };

  return (
    <div 
      className="rounded-2xl overflow-hidden border border-rose-500/30 bg-slate-950 relative group/carousel shadow-md hover:border-rose-400 transition-all select-none"
      onClick={onOpen}
    >
      {/* Main Image Viewport - Designed specifically so plates/slides are viewed 100% complete without cropping */}
      <div className="relative aspect-[4/3] sm:aspect-[16/10] min-h-[220px] max-h-[360px] w-full overflow-hidden bg-slate-950 flex items-center justify-center cursor-pointer">
        {/* Ambient blurred backdrop for letterboxed plates */}
        {currentImg && !isCurrentBroken && (
          <img
            src={currentImg}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-30 scale-110 pointer-events-none select-none"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        )}

        {isCurrentBroken ? (
          <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 py-4 space-y-2 bg-gradient-to-br from-slate-900 via-indigo-950/80 to-slate-900 w-full h-full">
            <Layers className="w-8 h-8 text-cyan-400" />
            <p className="text-xs font-bold text-white line-clamp-2">{resource.title}</p>
            <p className="text-[11px] text-cyan-200/90 font-medium">
              Lámina {safeIndex + 1} de {total} • Toca para abrir en el visor clínico
            </p>
          </div>
        ) : (
          <img 
            key={`${resource.id}-${safeIndex}`}
            src={currentImg} 
            alt={`Lámina ${safeIndex + 1} - ${resource.title}`} 
            className={`relative z-10 w-full h-full ${fitMode === 'contain' ? 'object-contain p-1.5 drop-shadow-lg' : 'object-cover'} transition-transform duration-300 group-hover/carousel:scale-[1.01]`} 
            loading="eager"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const imgEl = e.currentTarget;
              if (!imgEl.dataset.fbTried) {
                imgEl.dataset.fbTried = '1';
                const dataFb = (resource.imagesData && resource.imagesData[safeIndex] && resource.imagesData[safeIndex].startsWith('data:'))
                  ? resource.imagesData[safeIndex]
                  : ((resource.cloudImageData && resource.cloudImageData.startsWith('data:image/'))
                      ? resource.cloudImageData
                      : ((resource.fileDataUrl && resource.fileDataUrl.startsWith('data:image/')) ? resource.fileDataUrl : null));
                if (dataFb && imgEl.src !== dataFb) {
                  imgEl.src = dataFb;
                  return;
                }
              }
              setBrokenSlides(prev => ({ ...prev, [safeIndex]: true }));
              if (onHydrateNeeded && hydrationRequestedRef.current !== resource.id) {
                hydrationRequestedRef.current = resource.id;
                onHydrateNeeded(resource);
              }
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-black/30 pointer-events-none z-10" />

        {/* Top-Right: Fit Mode Toggle (Doctor preference: Placa Entera vs Llenar) */}
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-20">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFitMode(prev => prev === 'contain' ? 'cover' : 'contain');
            }}
            className="bg-slate-950/85 hover:bg-slate-900 text-cyan-300 text-[10px] font-bold px-2 py-1 rounded-lg border border-cyan-500/40 backdrop-blur-md shadow flex items-center gap-1 cursor-pointer transition-all active:scale-95"
            title={fitMode === 'contain' ? "Viendo placa ENTERA sin recortar. Toca para cambiar a llenar recuadro." : "Llenando recuadro. Toca para ver placa ENTERA sin recortar."}
          >
            <Maximize2 className="w-3 h-3 text-cyan-400" />
            <span>{fitMode === 'contain' ? 'Placa Entera' : 'Llenar'}</span>
          </button>

          <div className="bg-slate-950/90 backdrop-blur-md text-white text-[10px] font-black px-2.5 py-1 rounded-lg border border-white/20 shadow flex items-center gap-1 pointer-events-none">
            <Layers className="w-3 h-3 text-rose-400" />
            <span>{safeIndex + 1} / {total}</span>
          </div>
        </div>

        {/* Top-Left Badge: Album Tag */}
        <div className="absolute top-2.5 left-2.5 bg-gradient-to-r from-pink-600 to-rose-600 text-white text-[9px] font-black uppercase px-2 py-0.5 rounded shadow z-20 flex items-center gap-1 pointer-events-none">
          <Sparkles className="w-2.5 h-2.5 text-amber-300" />
          <span>Álbum Clínico</span>
        </div>

        {/* Left Arrow Button (Direct card navigation) */}
        {total > 1 && (
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Foto anterior"
            className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/85 hover:bg-slate-900 text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-lg transition-all active:scale-90 z-20 cursor-pointer"
            title="Foto anterior"
          >
            <ChevronLeft className="w-5 h-5 text-white" />
          </button>
        )}

        {/* Right Arrow Button (Direct card navigation) */}
        {total > 1 && (
          <button
            type="button"
            onClick={handleNext}
            aria-label="Foto siguiente"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/85 hover:bg-slate-900 text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-lg transition-all active:scale-90 z-20 cursor-pointer"
            title="Foto siguiente"
          >
            <ChevronRight className="w-5 h-5 text-white" />
          </button>
        )}

        {/* Bottom Slide Dots */}
        {total > 1 && (
          <div className="absolute bottom-2 inset-x-0 flex justify-center items-center gap-1 z-20 pointer-events-none">
            {images.slice(0, 10).map((_, idx) => (
              <span 
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === safeIndex ? 'w-4 bg-rose-400 shadow-sm shadow-rose-400/80' : 'w-1.5 bg-white/50'
                }`}
              />
            ))}
            {total > 10 && (
              <span className="text-[8px] text-white/80 font-bold ml-1">+{total - 10}</span>
            )}
          </div>
        )}
      </div>

      {/* Mini bottom slide strip & Open button */}
      <div className="p-2.5 bg-slate-900/95 border-t border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 no-scrollbar max-w-[70%]">
          {images.map((imgUrl, i) => (
            <button
              key={i}
              type="button"
              onClick={(e) => handleThumbClick(e, i)}
              className={`w-7 h-7 rounded-md overflow-hidden border shrink-0 transition-all cursor-pointer bg-slate-800 flex items-center justify-center ${
                i === safeIndex 
                  ? 'border-rose-400 ring-2 ring-rose-400/50 scale-105' 
                  : 'border-slate-700 opacity-60 hover:opacity-100'
              }`}
              title={`Ver foto ${i + 1}`}
            >
              {brokenSlides[i] ? (
                <span className="text-[9px] font-black text-slate-400">{i + 1}</span>
              ) : (
                <img
                  src={imgUrl}
                  alt={`Miniatura ${i + 1}`}
                  className="w-full h-full object-cover"
                  onError={() => setBrokenSlides(prev => ({ ...prev, [i]: true }))}
                />
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          className="text-[11px] font-black text-cyan-300 hover:text-white bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 px-3 py-1.5 rounded-lg shrink-0 flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95"
          title="Abrir placa en pantalla completa y alta definición"
        >
          <Eye className="w-3.5 h-3.5 text-cyan-400" />
          <span>Ver Placa Completa</span>
        </button>
      </div>
    </div>
  );
};
