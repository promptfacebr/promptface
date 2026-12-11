// Foto inteira, sem corte: a imagem principal usa object-contain e as
// bordas que sobram são preenchidas pela mesma foto desfocada ao fundo
// (efeito usado por Instagram/YouTube). No feed, a altura do quadro
// acompanha a proporção real da foto, limitada entre 4:5 (retrato) e
// 1.91:1 (paisagem) para o card não ficar gigante nem achatado — fotos
// 9:16 aparecem inteiras com bordas laterais desfocadas.
import { useState } from 'react';
import { ImageWithFallback } from './ImageWithFallback';

const MIN_RATIO = 4 / 5;
const MAX_RATIO = 1.91;

export function BlurredContainImage({
  src,
  alt,
  fill = false,
  className = '',
}: {
  src: string;
  alt: string;
  /** true: ocupa todo o espaço do pai (modal). false: quadro com proporção da foto (feed). */
  fill?: boolean;
  className?: string;
}) {
  const [ratio, setRatio] = useState<number | null>(null);
  const clampedRatio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio ?? 1));

  return (
    <div
      className={`relative w-full overflow-hidden bg-slate-950 ${fill ? 'h-full' : ''} ${className}`}
      style={fill ? undefined : { aspectRatio: String(clampedRatio) }}
    >
      {/* Fundo: a mesma foto ampliada e desfocada preenche as bordas */}
      <img
        src={src}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-2xl brightness-[0.65]"
      />
      <ImageWithFallback
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onLoad={(e) => {
          const img = e.currentTarget;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            setRatio(img.naturalWidth / img.naturalHeight);
          }
        }}
        className="absolute inset-0 h-full w-full object-contain"
      />
    </div>
  );
}
