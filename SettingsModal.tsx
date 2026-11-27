import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import type { GameSettings, GameSpeed } from '../game/types';
import { SPEED_LABELS } from '../utils/storage';
import { CARD_BACK_PRESETS, CardBackArtwork } from './CardBackArtwork';
import { CARPET_PRESETS, CarpetSurface } from './CarpetSurface';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdateSettings,
  onClose,
}) => {
  const [subPicker, setSubPicker] = useState<'none' | 'cardBack' | 'carpet'>('none');
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  const handleDownloadBundle = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadStatus(null);
    try {
      const res = await fetch('/hokm-game-and-code.zip', {
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = 'hokm-game-and-code.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
      setDownloadStatus('فایل با موفقیت آماده و دانلود شد.');
    } catch {
      setDownloadStatus('خطا در دانلود فایل؛ لطفاً از دکمه دانلود بالای صفحه استفاده کنید.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSpeedChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value) as GameSpeed;
    onUpdateSettings({ ...settings, speed: val });
  };

  const handleToggleMusic = () => {
    onUpdateSettings({ ...settings, musicEnabled: !settings.musicEnabled });
  };

  const handleToggleSfx = () => {
    onUpdateSettings({ ...settings, sfxEnabled: !settings.sfxEnabled });
  };

  const handleSelectCardBack = (cardBackId: string) => {
    onUpdateSettings({ ...settings, cardBackId });
    setSubPicker('none');
  };

  const handleSelectCarpet = (carpetId: string) => {
    onUpdateSettings({ ...settings, carpetId });
    setSubPicker('none');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="تنظیمات بازی"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (subPicker !== 'none') {
            setSubPicker('none');
          } else {
            onClose();
          }
        }
      }}
    >
      {subPicker === 'none' && (
        <div className="w-full max-w-[390px] bg-[#fafafa] text-neutral-800 rounded-2xl shadow-2xl p-5 sm:p-6 animate-card-in">
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-neutral-500">تنظیمات بازی</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن تنظیمات"
              className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Speed Slider Card */}
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs p-4 mb-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-neutral-700">سرعت بازی</span>
              <span
                className="text-sm font-bold text-neutral-800"
                data-testid="speed-label"
              >
                {SPEED_LABELS[settings.speed]}
              </span>
            </div>
            <div dir="ltr" className="relative flex items-center">
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={settings.speed}
                onChange={handleSpeedChange}
                aria-label="سرعت بازی"
                className="w-full h-1.5 bg-emerald-200 rounded-lg appearance-none cursor-pointer accent-[#2e8f39]"
              />
            </div>
          </div>

          {/* Independent Audio Toggles */}
          <h3 className="text-sm font-bold text-neutral-500 mb-2.5">تنظیمات صدا</h3>
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs divide-y divide-neutral-100 mb-5 overflow-hidden">
            <div className="px-4 py-3.5 flex items-center justify-between">
              <span className="text-sm font-semibold text-neutral-700">
                پخش موسیقی بازی
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.musicEnabled}
                aria-label="پخش موسیقی بازی"
                onClick={handleToggleMusic}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                  settings.musicEnabled ? 'bg-[#2e8f39]' : 'bg-neutral-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    settings.musicEnabled ? '-translate-x-5' : '-translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between">
              <span className="text-sm font-semibold text-neutral-700">
                پخش افکت های صوتی کارت
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.sfxEnabled}
                aria-label="پخش افکت های صوتی کارت"
                onClick={handleToggleSfx}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                  settings.sfxEnabled ? 'bg-[#2e8f39]' : 'bg-neutral-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    settings.sfxEnabled ? '-translate-x-5' : '-translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Graphic Settings Section */}
          <h3 className="text-sm font-bold text-neutral-500 mb-2.5">تنظیمات گرافیکی</h3>
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs divide-y divide-neutral-100 overflow-hidden">
            <button
              type="button"
              onClick={() => setSubPicker('cardBack')}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <span className="text-sm font-semibold text-neutral-700">
                طرح پشت کارت ها
              </span>
              <div className="w-9 h-12 rounded border border-neutral-300 shadow-xs overflow-hidden shrink-0">
                <CardBackArtwork presetId={settings.cardBackId} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSubPicker('carpet')}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <span className="text-sm font-semibold text-neutral-700">
                طرح پس زمینه بازی
              </span>
              <div className="w-10 h-12 rounded border border-neutral-300 shadow-xs overflow-hidden shrink-0">
                <CarpetSurface presetId={settings.carpetId} isThumbnail />
              </div>
            </button>
          </div>

          {/* Download Source & Build Archive */}
          <div className="mt-4">
            <button
              type="button"
              onClick={handleDownloadBundle}
              disabled={isDownloading}
              data-testid="download-bundle-btn"
              className="w-full px-4 py-3 rounded-xl bg-gradient-to-b from-[#2e8f39] to-[#23722c] text-white font-bold text-sm shadow-sm hover:from-[#34a140] hover:to-[#288133] disabled:opacity-70 transition-all flex items-center justify-between cursor-pointer"
            >
              <span>
                {isDownloading
                  ? 'در حال آماده‌سازی فایل...'
                  : 'دانلود فایل بازی و کدهای منبع (ZIP)'}
              </span>
              <Download className="w-4 h-4 shrink-0" />
            </button>
            {downloadStatus && (
              <p className="mt-2 text-xs text-center font-medium text-neutral-600">
                {downloadStatus}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Card Back Gallery Modal */}
      {subPicker === 'cardBack' && (
        <div className="w-full max-w-[440px] max-h-[86dvh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-card-in">
          <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200 bg-neutral-50">
            <h2 className="text-base font-bold text-neutral-800">
              انتخاب طرح پشت کارت
            </h2>
            <button
              type="button"
              onClick={() => setSubPicker('none')}
              aria-label="بازگشت به تنظیمات"
              className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-600 hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-3 overflow-y-auto grid grid-cols-3 gap-2.5">
            {CARD_BACK_PRESETS.map((preset) => {
              const isSelected = settings.cardBackId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectCardBack(preset.id)}
                  aria-label={preset.name}
                  data-testid={`cardback-option-${preset.id}`}
                  className={`relative aspect-[5/7] rounded-lg overflow-hidden border-2 transition-transform hover:scale-[1.03] cursor-pointer ${
                    isSelected
                      ? 'border-[#2e8f39] ring-2 ring-[#2e8f39]/40'
                      : 'border-neutral-200'
                  }`}
                >
                  <CardBackArtwork presetId={preset.id} />
                  {isSelected && (
                    <span className="absolute bottom-1.5 left-1.5 bg-[#2e8f39] text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                      انتخاب‌شده
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Persian Carpet Gallery Modal */}
      {subPicker === 'carpet' && (
        <div className="w-full max-w-[460px] max-h-[86dvh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-card-in">
          <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200 bg-neutral-50">
            <h2 className="text-base font-bold text-neutral-800">
              انتخاب طرح فرش بازی
            </h2>
            <button
              type="button"
              onClick={() => setSubPicker('none')}
              aria-label="بازگشت به تنظیمات"
              className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-600 hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-3 overflow-y-auto grid grid-cols-3 gap-2.5">
            {CARPET_PRESETS.map((carpet) => {
              const isSelected = settings.carpetId === carpet.id;
              return (
                <button
                  key={carpet.id}
                  type="button"
                  onClick={() => handleSelectCarpet(carpet.id)}
                  aria-label={carpet.name}
                  data-testid={`carpet-option-${carpet.id}`}
                  className={`relative aspect-[5/8] rounded-lg overflow-hidden border-2 transition-transform hover:scale-[1.03] cursor-pointer ${
                    isSelected
                      ? 'border-[#2e8f39] ring-2 ring-[#2e8f39]/40'
                      : 'border-neutral-200'
                  }`}
                >
                  <CarpetSurface presetId={carpet.id} isThumbnail />
                  {isSelected && (
                    <span className="absolute bottom-1.5 left-1.5 bg-[#2e8f39] text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                      انتخاب‌شده
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
