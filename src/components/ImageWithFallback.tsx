import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, ImageOff } from 'lucide-react';
import { resolveImageRenderMode } from '../shared/imageLoaderState';

interface ImageWithFallbackProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  className?: string;
  wrapperClassName?: string;
  showSkeleton?: boolean;
}

export function ImageWithFallback({
  src,
  alt,
  className = '',
  wrapperClassName = 'w-full h-full',
  showSkeleton = false,
  onError,
  onLoad,
  ...rest
}: ImageWithFallbackProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(!showSkeleton);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setFailed(false);
    if (!showSkeleton) {
      setLoaded(true);
      return;
    }
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src, showSkeleton]);

  const mode = resolveImageRenderMode({
    src,
    failed,
    loaded,
    showSkeleton,
  });

  if (mode === 'fallback') {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-600 border border-slate-200 dark:bg-[#14141D] dark:text-[#A1A1AA] dark:border-white/10 ${className}`}
      >
        <ImageOff className="w-6 h-6 mb-2 text-violet-600/80 dark:text-[#A855F7]/80" aria-hidden="true" />
        <span className="text-xs text-center px-4 line-clamp-2">{alt}</span>
      </div>
    );
  }

  if (!showSkeleton) {
    return (
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onLoad={(e) => {
          setLoaded(true);
          onLoad?.(e);
        }}
        onError={(e) => {
          setFailed(true);
          onError?.(e);
        }}
        className={className}
        {...rest}
      />
    );
  }

  const isLoading = mode === 'loading';

  return (
    <div className={`relative overflow-hidden ${wrapperClassName}`.trim()}>
      {isLoading && (
        <div
          aria-hidden="true"
          data-testid="image-skeleton-loader"
          className="absolute inset-0 bg-slate-100 dark:bg-[#14141D]"
        >
          <div className="w-full h-full skeleton-violet flex items-center justify-center">
            <ImageIcon
              className="h-6 w-6 text-slate-400/70 dark:text-white/15"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </div>
        </div>
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onLoad={(e) => {
          setLoaded(true);
          onLoad?.(e);
        }}
        onError={(e) => {
          setFailed(true);
          setLoaded(true);
          onError?.(e);
        }}
        className={`${className} transition-opacity duration-300 ${
          isLoading ? 'opacity-0' : 'opacity-100'
        }`}
        {...rest}
      />
    </div>
  );
}
