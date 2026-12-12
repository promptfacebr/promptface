// Foto inteira, sem corte: a imagem principal usa object-contain e as
// bordas que sobram são preenchidas pela mesma foto desfocada ao fundo
// (efeito usado por Instagram/YouTube). No feed, a altura do quadro
// acompanha a proporção real da foto, limitada entre 4:5 (retrato) e
// 1.91:1 (paisagem) para o card não ficar gigante nem achatado — fotos
// 9:16 aparecem inteiras com bordas laterais desfocadas.
import { useEffect, useRef, useState } from 'react';
import { ImageWithFallback } from './ImageWithFallback';

const MIN_RATIO = 4 / 5;
const MAX_RATIO = 1.91;

export function BlurredContainImage({
  src,
  alt,
  fill = false,
  showSkeleton = false,
  loading,
  decoding,
  className = '',
  imageClassName = '',
}: {
  src: string;
  alt: string;
  /** true: ocupa todo o espaço do pai (modal/card fixo). false: quadro com proporção da foto (feed). */
  fill?: boolean;
  showSkeleton?: boolean;
  loading?: 'lazy' | 'eager';
  decoding?: 'async' | 'sync' | 'auto';
  className?: string;
  imageClassName?: string;
}) {
  const [ratio, setRatio] = useState<number | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const backdropRef = useRef<HTMLImageElement>(null);

  const backdropFailed = failedSrc === src;
  const backdropReady = !showSkeleton || loadedSrc === src;

  useEffect(() => {
    const el = backdropRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoadedSrc(src);
      setRatio(el.naturalWidth / el.naturalHeight);
    }
  }, [src, showSkeleton]);

  const clampedRatio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio ?? 1));

  return (
    <div
      className={`relative w-full overflow-hidden bg-slate-100 dark:bg-[#12121B] ${fill ? 'h-full' : ''} ${className}`}
      style={fill ? undefined : { aspectRatio: String(clampedRatio) }}
    >
      {/* Fundo: a mesma foto ampliada e desfocada preenche as bordas */}
      {!backdropFailed && src.trim() && (
        <img
          ref={backdropRef}
          src={src}
          alt=""
          aria-hidden="true"
          loading={loading}
          decoding={decoding}
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            setLoadedSrc(src);
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setRatio(img.naturalWidth / img.naturalHeight);
            }
          }}
          onError={() => setFailedSrc(src)}
          className={`absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-[0.65] transition-opacity duration-300 ${
            backdropReady ? 'opacity-75' : 'opacity-0'
          }`}
        />
      )}
      <ImageWithFallback
        src={src}
        alt={alt}
        showSkeleton={showSkeleton}
        loading={loading}
        decoding={decoding}
        referrerPolicy="no-referrer"
        onLoad={(e) => {
          setLoadedSrc(src);
          const img = e.currentTarget;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            setRatio(img.naturalWidth / img.naturalHeight);
          }
        }}
        onError={() => {
          setFailedSrc(src);
        }}
        className={`absolute inset-0 h-full w-full object-contain ${imageClassName}`.trim()}
      />
    </div>
  );
}
