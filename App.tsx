import { useCallback, useEffect, useState } from 'react';
import type { GameSettings, SavedMatchState } from './game/types';
import {
  clearSavedMatch,
  loadSavedMatch,
  loadSettings,
  saveSettings,
} from './utils/storage';
import { soundFx } from './utils/soundFx';
import { TitleScreen } from './components/TitleScreen';
import { SettingsModal } from './components/SettingsModal';
import { GameTable } from './components/GameTable';

type Screen = 'title' | 'game';

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [savedMatch, setSavedMatch] = useState<SavedMatchState | null>(() =>
    loadSavedMatch()
  );
  const [screen, setScreen] = useState<Screen>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'game' : 'title';
  });
  const [activeMatchSeed, setActiveMatchSeed] = useState<SavedMatchState | null>(null);
  const [gameKey, setGameKey] = useState<number>(1);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    soundFx.setMusicEnabled(settings.musicEnabled);
    soundFx.setSfxEnabled(settings.sfxEnabled);
  }, [settings.musicEnabled, settings.sfxEnabled]);

  useEffect(() => {
    if (screen === 'title') {
      document.body.dataset.state = 'title';
      setSavedMatch(loadSavedMatch());
    }
  }, [screen]);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    soundFx.setMusicEnabled(next.musicEnabled);
    soundFx.setSfxEnabled(next.sfxEnabled);
  }, []);

  const handleStartNewGame = useCallback(() => {
    clearSavedMatch();
    setSavedMatch(null);
    setActiveMatchSeed(null);
    setGameKey((k) => k + 1);
    setScreen('game');
  }, []);

  const handleContinueGame = useCallback(() => {
    const latest = loadSavedMatch();
    if (!latest) return;
    setActiveMatchSeed(latest);
    setGameKey((k) => k + 1);
    setScreen('game');
  }, []);

  const handleExitToMenu = useCallback(() => {
    setSavedMatch(loadSavedMatch());
    setScreen('title');
  }, []);

  const handleToggleMusic = useCallback(() => {
    handleUpdateSettings({
      ...settings,
      musicEnabled: !settings.musicEnabled,
    });
  }, [settings, handleUpdateSettings]);

  const handleToggleSfx = useCallback(() => {
    handleUpdateSettings({
      ...settings,
      sfxEnabled: !settings.sfxEnabled,
    });
  }, [settings, handleUpdateSettings]);

  return (
    <div className="w-full h-dvh overflow-hidden">
      {screen === 'title' ? (
        <TitleScreen
          hasSavedMatch={Boolean(savedMatch)}
          onStartNewGame={handleStartNewGame}
          onContinueGame={handleContinueGame}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      ) : (
        <GameTable
          key={gameKey}
          settings={settings}
          initialSavedMatch={activeMatchSeed}
          onExitToMenu={handleExitToMenu}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleMusic={handleToggleMusic}
          onToggleSfx={handleToggleSfx}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
