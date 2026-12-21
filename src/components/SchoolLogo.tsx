import React, { useState } from 'react';
import { safeImageSrc } from '../lib/formatters.ts';

const DEFAULT_CREST = '/assets/aistudio/Screenshot_2025-07-05_091823_bfdd41cb.png';

interface SchoolLogoProps {
  src?: string;
  alt?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<SchoolLogoProps['size']>, string> = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-24 w-24',
};

export const SchoolLogo: React.FC<SchoolLogoProps> = ({
  src,
  alt = "Logo SMP IT Lampung Qur'anic Boarding School",
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const resolved = safeImageSrc(src, DEFAULT_CREST);

  if (failed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} ${className} flex shrink-0 items-center justify-center rounded-xl border border-[#B88A2E]/40 bg-[#0B3F30] text-[#E8CF8A]`}
        aria-label={alt}
      >
        <svg viewBox="0 0 40 40" className="h-2/3 w-2/3" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M20 4L34 12V28L20 36L6 28V12L20 4Z" />
          <path d="M12 22C15 20.5 18 20.5 20 22C22 20.5 25 20.5 28 22V14C25 12.5 22 12.5 20 14C18 12.5 15 12.5 12 14V22Z" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} ${className} shrink-0 rounded-xl border border-[#E2E7E3] bg-white object-contain p-0.5`}
    />
  );
};
