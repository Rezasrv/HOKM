import React, { useState } from 'react';

export interface CarpetPreset {
  id: string;
  name: string;
  imageSrc: string;
  fallbackBg: string;
  fallbackAccent: string;
}

export const CARPET_PRESETS: CarpetPreset[] = [
  {
    id: 'kashan-royal',
    name: 'فرش کاشان لاکی و سرمه‌ای',
    imageSrc: '/src/assets/images/carpet_kashan_royal_1795787534874.jpg',
    fallbackBg: '#0c1324',
    fallbackAccent: '#991b1b',
  },
  {
    id: 'isfahan-ivory',
    name: 'فرش اصفهان کرم و لاجورد',
    imageSrc: '/src/assets/images/carpet_isfahan_ivory_1795787535240.jpg',
    fallbackBg: '#f5ebd6',
    fallbackAccent: '#1e3a8a',
  },
  {
    id: 'tabriz-saffron',
    name: 'فرش تبریز طلایی',
    imageSrc: '/src/assets/images/carpet_tabriz_saffron_1795787536464.jpg',
    fallbackBg: '#d99b52',
    fallbackAccent: '#7c2d12',
  },
  {
    id: 'mashhad-crimson',
    name: 'فرش مشهد لاکی',
    imageSrc: '/src/assets/images/carpet_mashhad_crimson_1795787536976.jpg',
    fallbackBg: '#881337',
    fallbackAccent: '#0f172a',
  },
  {
    id: 'qom-obsidian',
    name: 'فرش ابریشم قم مشکی',
    imageSrc: '/src/assets/images/carpet_qom_black_1795787537164.jpg',
    fallbackBg: '#0e131d',
    fallbackAccent: '#b45309',
  },
  {
    id: 'naein-silver',
    name: 'فرش نائین نقره‌ای',
    imageSrc: '/src/assets/images/carpet_naein_silver_1795787538012.jpg',
    fallbackBg: '#e2e8f0',
    fallbackAccent: '#334155',
  },
];

export function getCarpetPreset(id: string): CarpetPreset {
  return CARPET_PRESETS.find((c) => c.id === id) || CARPET_PRESETS[0];
}

interface CarpetSurfaceProps {
  presetId: string;
  className?: string;
  isThumbnail?: boolean;
}

export const CarpetSurface: React.FC<CarpetSurfaceProps> = React.memo(({
  presetId,
  className = '',
  isThumbnail = false,
}) => {
  const carpet = getCarpetPreset(presetId);
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`relative w-full h-full overflow-hidden ${className}`}
      style={{ backgroundColor: carpet.fallbackBg }}
    >
      {!imgError ? (
        <img
          src={carpet.imageSrc}
          alt={carpet.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover object-center select-none pointer-events-none ${
            isThumbnail ? 'scale-[1.16]' : 'scale-[1.18]'
          }`}
        />
      ) : (
        <div
          className="w-full h-full flex items-center justify-center"
          style={{
            background: `radial-gradient(circle at center, ${carpet.fallbackAccent} 0%, ${carpet.fallbackBg} 70%)`,
          }}
        />
      )}

      {/* Subtle warm tabletop edge vignette for card readability */}
      {!isThumbnail && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(0,0,0,0.06) 45%, rgba(0,0,0,0.34) 100%)',
          }}
        />
      )}
    </div>
  );
});
