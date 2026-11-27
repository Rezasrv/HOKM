import type { GameSettings, GameSpeed, SavedMatchState } from '../game/types';

const SETTINGS_KEY = 'hokm_settings_v2';
const SAVED_MATCH_KEY = 'hokm_saved_match_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  speed: 4,
  musicEnabled: true,
  sfxEnabled: true,
  cardBackId: 'midnight-kaleidoscope',
  carpetId: 'kashan-royal',
};

export const SPEED_LABELS: Record<GameSpeed, string> = {
  1: 'خیلی آهسته',
  2: 'آهسته',
  3: 'متوسط',
  4: 'سریع',
  5: 'خیلی سریع',
};

export function getSpeedMultipliers(speed: GameSpeed): {
  dealDelay: number;
  botTurnDelay: number;
  trickHoldDelay: number;
} {
  switch (speed) {
    case 1:
      return { dealDelay: 250, botTurnDelay: 950, trickHoldDelay: 1500 };
    case 2:
      return { dealDelay: 185, botTurnDelay: 720, trickHoldDelay: 1150 };
    case 3:
      return { dealDelay: 130, botTurnDelay: 520, trickHoldDelay: 900 };
    case 4:
      return { dealDelay: 90, botTurnDelay: 360, trickHoldDelay: 680 };
    case 5:
      return { dealDelay: 55, botTurnDelay: 220, trickHoldDelay: 460 };
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings> & {
      soundEnabled?: boolean;
    };
    return {
      speed:
        parsed.speed && parsed.speed >= 1 && parsed.speed <= 5
          ? (parsed.speed as GameSpeed)
          : DEFAULT_SETTINGS.speed,
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean'
          ? parsed.musicEnabled
          : typeof parsed.soundEnabled === 'boolean'
            ? parsed.soundEnabled
            : DEFAULT_SETTINGS.musicEnabled,
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean'
          ? parsed.sfxEnabled
          : typeof parsed.soundEnabled === 'boolean'
            ? parsed.soundEnabled
            : DEFAULT_SETTINGS.sfxEnabled,
      cardBackId: parsed.cardBackId || DEFAULT_SETTINGS.cardBackId,
      carpetId: parsed.carpetId || DEFAULT_SETTINGS.carpetId,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSavedMatch(): SavedMatchState | null {
  try {
    const raw = localStorage.getItem(SAVED_MATCH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedMatchState;
    if (!parsed || typeof parsed.usScore !== 'number' || !parsed.hands) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveMatchState(state: SavedMatchState): void {
  try {
    localStorage.setItem(SAVED_MATCH_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearSavedMatch(): void {
  try {
    localStorage.removeItem(SAVED_MATCH_KEY);
  } catch {
    // Ignore
  }
}
