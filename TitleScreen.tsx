import React, { useEffect, useState } from 'react';

interface TitleScreenProps {
  hasSavedMatch: boolean;
  onStartNewGame: () => void;
  onContinueGame: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSavedMatch,
  onStartNewGame,
  onContinueGame,
  onOpenSettings,
}) => {
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT') return;
        e.preventDefault();
        onStartNewGame();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onStartNewGame]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2200);
  };

  const baseBtnClass =
    'py-3.5 px-6 rounded-xl bg-gradient-to-b from-[#2b2e31] to-[#1b1d1f] border border-white/15 border-b-black/60 shadow-[0_6px_14px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(255,255,255,0.12)] font-bold text-lg sm:text-xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 active:translate-y-[1px] active:shadow-[0_2px_6px_rgba(0,0,0,0.34)]';

  return (
    <main
      className="relative w-full h-full flex flex-col items-center justify-center px-6 py-8 overflow-hidden"
      style={{
        background:
          'radial-gradient(circle at 50% 35%, #37a143 0%, #2e8f39 68%, #22732b 100%)',
      }}
    >
      {/* Center Stack */}
      <div className="flex flex-col items-center w-full max-w-[300px] sm:max-w-[320px]">
        {/* Gold Crown Emblem matching reference */}
        <svg
          viewBox="0 0 120 84"
          className="w-28 h-20 sm:w-32 sm:h-22 mb-1 drop-shadow-[0_5px_12px_rgba(0,0,0,0.22)]"
          aria-hidden="true"
        >
          <path
            d="M12 68 L6 22 L36 42 L60 12 L84 42 L114 22 L108 68 Z"
            fill="#eac545"
          />
          <rect x="12" y="72" width="96" height="8" rx="3" fill="#d9b232" />
          <circle cx="6" cy="18" r="5" fill="#f7dc6f" />
          <circle cx="60" cy="8" r="6" fill="#f7dc6f" />
          <circle cx="114" cy="18" r="5" fill="#f7dc6f" />
          <path
            d="M60 36 L65 48 L77 53 L65 58 L60 70 L55 58 L43 53 L55 48 Z"
            fill="#f7ea94"
          />
        </svg>

        {/* HOKM Wordmark */}
        <div className="relative flex items-baseline justify-center mb-10 sm:mb-12" dir="ltr">
          <h1 className="font-display font-bold text-[50px] sm:text-[58px] tracking-[0.07em] text-white leading-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.2)]">
            HOKM
          </h1>
        </div>

        {/* 3 Upgraded Tactile Menu Buttons */}
        <div className="flex flex-col items-center gap-3.5 w-full">
          <button
            type="button"
            data-start="true"
            onClick={onStartNewGame}
            className={`${baseBtnClass} w-[206px] sm:w-[228px] text-white hover:from-[#34383b] hover:to-[#222528] cursor-pointer`}
          >
            شروع بازی
          </button>

          <button
            type="button"
            onClick={() => {
              if (hasSavedMatch) {
                onContinueGame();
              } else {
                showToast('بازی ذخیره‌شده‌ای وجود ندارد');
              }
            }}
            aria-disabled={!hasSavedMatch}
            className={`${baseBtnClass} w-[236px] sm:w-[260px] ${
              hasSavedMatch
                ? 'text-white hover:from-[#34383b] hover:to-[#222528] cursor-pointer'
                : 'text-white/45 cursor-pointer hover:from-[#2e3134] hover:to-[#1e2022]'
            }`}
          >
            ادامه بازی قبلی
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className={`${baseBtnClass} w-[220px] sm:w-[244px] text-white hover:from-[#34383b] hover:to-[#222528] cursor-pointer`}
          >
            تنظیمات بازی
          </button>
        </div>
      </div>

      {/* Transient Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-[#1c1e20]/95 text-white text-sm font-medium px-5 py-2.5 rounded-full shadow-lg border border-white/10 animate-card-in"
        >
          {toastMessage}
        </div>
      )}
    </main>
  );
};
