import { useState } from 'react';
import { Frame } from 'lucide-react';

interface OrderArtworkProps {
  src?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<OrderArtworkProps['size']>, string> = {
  sm: 'w-11 h-11 rounded-lg',
  md: 'w-14 h-14 rounded-lg',
  lg: 'w-20 h-20 rounded-xl',
};

export function OrderArtwork({ src, alt, size = 'md' }: OrderArtworkProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  if (showImage) {
    return (
      <div className={`${SIZE_CLASSES[size]} shrink-0 overflow-hidden border border-slate-200 bg-slate-100`}>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          onError={() => setFailedSrc(src ?? null)}
        />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} shrink-0 flex items-center justify-center border border-slate-200/80 bg-[#F1F5F7] text-slate-400`}
      aria-label={`بدون تصویر برای ${alt}`}
    >
      <Frame className={size === 'lg' ? 'w-7 h-7 stroke-[1.5]' : 'w-5 h-5 stroke-[1.5]'} aria-hidden="true" />
    </div>
  );
}
