import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Music, Pause, Settings, Volume2, VolumeX } from 'lucide-react';
import type {
  Card,
  GameSettings,
  HandResult,
  PlayerSeat,
  RoundPhase,
  SavedMatchState,
  Suit,
  TrickCard,
} from '../game/types';
import {
  chooseBotCard,
  chooseBotHokm,
  createDeck,
  dealHandBatches,
  detectTrickVoids,
  evaluateHandEnd,
  generateHakemDealSequence,
  getLegalCards,
  getNextSeat,
  getTeamForSeat,
  getTrickWinner,
  shuffleDeck,
  sortHand,
  SUIT_NAMES_FA,
  TARGET_MATCH_SCORE,
} from '../game/hokmEngine';
import { pickThreePlayerNames } from '../game/persianNames';
import { getSpeedMultipliers, saveMatchState, clearSavedMatch } from '../utils/storage';
import { soundFx } from '../utils/soundFx';
import { CarpetSurface } from './CarpetSurface';
import { ConfettiBurst } from './ConfettiBurst';
import { PlayingCard, SuitGlyph } from './PlayingCard';

interface GameTableProps {
  settings: GameSettings;
  initialSavedMatch: SavedMatchState | null;
  onExitToMenu: () => void;
  onOpenSettings: () => void;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface FlyingDealCard {
  id: string;
  targetSeat: PlayerSeat;
  card?: Card;
  faceDown: boolean;
}

const DEAL_TARGET_OFFSETS: Record<
  PlayerSeat,
  { x: number; y: number; rotate: number }
> = {
  bottom: { x: 0, y: 195, rotate: 0 },
  right: { x: 145, y: -10, rotate: 90 },
  top: { x: 0, y: -195, rotate: 180 },
  left: { x: -145, y: -10, rotate: -90 },
};

const CrownBadge: React.FC<{ className?: string }> = React.memo(({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 20" className={`fill-amber-400 shrink-0 drop-shadow ${className}`} aria-label="حاکم">
    <path d="M2 16L1 5L7.5 10L12 2L16.5 10L23 5L22 16H2ZM3 18H21V20H3V18Z" />
  </svg>
));

const TrickPileStacks: React.FC<{
  count: number;
  cardBackId: string;
  align: 'left' | 'right';
}> = React.memo(({ count, cardBackId, align }) => {
  if (count <= 0) return null;
  return (
    <div
      className={`flex items-center gap-1 flex-wrap max-w-[140px] ${
        align === 'left' ? 'justify-start' : 'justify-end'
      }`}
      aria-label={`${count} دست برده`}
      data-testid={`trick-stacks-${align}`}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <motion.div
          key={idx}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 24 }}
          className="relative w-5 h-7 sm:w-6 sm:h-8 rounded-[3px] shadow-md"
        >
          <div className="absolute inset-0 translate-x-[1.5px] -translate-y-[1.5px] opacity-80">
            <PlayingCard faceDown cardBackId={cardBackId} size="xs" className="!w-5 !h-7 sm:!w-6 sm:!h-8" />
          </div>
          <PlayingCard faceDown cardBackId={cardBackId} size="xs" className="!w-5 !h-7 sm:!w-6 sm:!h-8 relative z-10" />
        </motion.div>
      ))}
    </div>
  );
});

export const GameTable: React.FC<GameTableProps> = ({
  settings,
  initialSavedMatch,
  onExitToMenu,
  onOpenSettings,
  onToggleMusic,
  onToggleSfx,
}) => {
  const [playerNames, setPlayerNames] = useState<Record<PlayerSeat, string>>(() => {
    if (initialSavedMatch?.playerNames) {
      return initialSavedMatch.playerNames;
    }
    const picked = pickThreePlayerNames();
    return {
      bottom: 'شما',
      top: picked.top,
      right: picked.right,
      left: picked.left,
    };
  });

  const [usScore, setUsScore] = useState<number>(initialSavedMatch?.usScore ?? 0);
  const [themScore, setThemScore] = useState<number>(initialSavedMatch?.themScore ?? 0);
  const [handNumber, setHandNumber] = useState<number>(initialSavedMatch?.handNumber ?? 1);
  const [hakem, setHakem] = useState<PlayerSeat>(initialSavedMatch?.hakem ?? 'bottom');
  const [hokm, setHokm] = useState<Suit | null>(initialSavedMatch?.hokm ?? null);
  const [phase, setPhase] = useState<RoundPhase>(
    initialSavedMatch?.phase ?? 'DEALING_HAKEM'
  );
  const [currentTurn, setCurrentTurn] = useState<PlayerSeat>(
    initialSavedMatch?.currentTurn ?? 'bottom'
  );
  const [hands, setHands] = useState<Record<PlayerSeat, Card[]>>(
    initialSavedMatch?.hands ?? { bottom: [], right: [], top: [], left: [] }
  );
  const [currentTrick, setCurrentTrick] = useState<TrickCard[]>(
    initialSavedMatch?.currentTrick ?? []
  );
  const [playedCards, setPlayedCards] = useState<Card[]>(
    initialSavedMatch?.playedCards ?? []
  );
  const [usTricks, setUsTricks] = useState<number>(initialSavedMatch?.usTricks ?? 0);
  const [themTricks, setThemTricks] = useState<number>(
    initialSavedMatch?.themTricks ?? 0
  );
  const [voidSuits, setVoidSuits] = useState<Record<PlayerSeat, Suit[]>>({
    bottom: [],
    right: [],
    top: [],
    left: [],
  });
  const [hakemRevealCards, setHakemRevealCards] = useState<
    Partial<Record<PlayerSeat, Card>>
  >({});
  const [flyingDealCards, setFlyingDealCards] = useState<FlyingDealCard[]>([]);
  const [handResult, setHandResult] = useState<HandResult | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [winningTrickSeat, setWinningTrickSeat] = useState<PlayerSeat | null>(null);
  const [confettiTrigger, setConfettiTrigger] = useState(0);
  const [confettiMode, setConfettiMode] = useState<'trick' | 'celebration'>('trick');

  const deckRef = useRef<Card[]>([]);
  const dealtBatchesRef = useRef<ReturnType<typeof dealHandBatches> | null>(null);
  const timerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const flyTimersRef = useRef<Set<number>>(new Set());
  const humanPlayLockRef = useRef(false);
  const isMountedRef = useRef(true);

  const clearAllTransientTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    flyTimersRef.current.forEach((tid) => window.clearTimeout(tid));
    flyTimersRef.current.clear();
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearAllTransientTimers();
    };
  }, [clearAllTransientTimers]);

  const clearScheduledTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const speeds = useMemo(() => getSpeedMultipliers(settings.speed), [settings.speed]);

  // Ambient soundtrack lifecycle (independent from card SFX)
  useEffect(() => {
    if (settings.musicEnabled && !isPaused && phase !== 'MATCH_COMPLETE') {
      soundFx.startMusic();
    } else {
      soundFx.stopMusic();
    }
    return () => {
      soundFx.stopMusic();
    };
  }, [settings.musicEnabled, isPaused, phase]);

  useEffect(() => {
    const unlock = () => {
      soundFx.unlock(settings.musicEnabled && !isPaused && phase !== 'MATCH_COMPLETE');
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [settings.musicEnabled, isPaused, phase]);

  // Sync document.body.dataset.state
  useEffect(() => {
    if (isPaused) {
      document.body.dataset.state = 'paused';
    } else if (phase === 'MATCH_COMPLETE') {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [isPaused, phase]);

  // Escape key toggles pause
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (phase !== 'MATCH_COMPLETE' && phase !== 'HAND_COMPLETE') {
          setIsPaused((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  // Persist active match state
  useEffect(() => {
    if (
      phase === 'PLAYING_TRICK' ||
      phase === 'CHOOSING_HOKM' ||
      phase === 'TRICK_COMPLETE'
    ) {
      saveMatchState({
        version: 1,
        savedAt: Date.now(),
        targetScore: TARGET_MATCH_SCORE,
        usScore,
        themScore,
        handNumber,
        hakem,
        hokm,
        phase: phase === 'TRICK_COMPLETE' ? 'PLAYING_TRICK' : phase,
        currentTurn,
        playerNames,
        hands,
        currentTrick: phase === 'TRICK_COMPLETE' ? [] : currentTrick,
        playedCards,
        usTricks,
        themTricks,
        lastTrickWinner: null,
      });
    }
  }, [
    usScore,
    themScore,
    handNumber,
    hakem,
    hokm,
    phase,
    currentTurn,
    playerNames,
    hands,
    currentTrick,
    playedCards,
    usTricks,
    themTricks,
  ]);

  const showNotice = useCallback((msg: string) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setStatusNotice(msg);
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      if (isMountedRef.current) {
        setStatusNotice((prev) => (prev === msg ? null : prev));
      }
    }, 1800);
  }, []);

  const triggerParticles = useCallback((mode: 'trick' | 'celebration') => {
    setConfettiMode(mode);
    setConfettiTrigger((k) => k + 1);
  }, []);

  const spawnFlyingDeal = useCallback(
    (targetSeat: PlayerSeat, faceDown: boolean, card?: Card) => {
      const id = `deal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setFlyingDealCards((prev) => [...prev.slice(-4), { id, targetSeat, faceDown, card }]);
      const tid = window.setTimeout(() => {
        flyTimersRef.current.delete(tid);
        if (isMountedRef.current) {
          setFlyingDealCards((prev) => prev.filter((item) => item.id !== id));
        }
      }, 260);
      flyTimersRef.current.add(tid);
    },
    []
  );

  const startDealing5 = useCallback(
    (handHakem: PlayerSeat) => {
      clearScheduledTimer();
      setFlyingDealCards([]);
      const shuffled = shuffleDeck(createDeck());
      deckRef.current = shuffled;
      const batches = dealHandBatches(shuffled, handHakem);
      dealtBatchesRef.current = batches;

      setHakem(handHakem);
      setHokm(null);
      setHands({ bottom: [], right: [], top: [], left: [] });
      setCurrentTrick([]);
      setPlayedCards([]);
      setVoidSuits({ bottom: [], right: [], top: [], left: [] });
      setUsTricks(0);
      setThemTricks(0);
      setHandResult(null);
      setWinningTrickSeat(null);
      setPhase('DEALING_5');

      const order: PlayerSeat[] = [
        handHakem,
        getNextSeat(handHakem),
        getNextSeat(getNextSeat(handHakem)),
        getNextSeat(getNextSeat(getNextSeat(handHakem))),
      ];

      let batchIdx = 0;
      const dealNextSeat = () => {
        if (!isMountedRef.current) return;
        if (batchIdx >= order.length) {
          setHands((prev) => ({
            ...prev,
            bottom: sortHand(prev.bottom),
          }));
          setPhase('CHOOSING_HOKM');
          return;
        }
        const seat = order[batchIdx];
        soundFx.playDeal();
        spawnFlyingDeal(seat, true);
        setHands((prev) => ({
          ...prev,
          [seat]: batches.firstFive[seat],
        }));
        batchIdx++;
        timerRef.current = window.setTimeout(
          dealNextSeat,
          Math.max(150, speeds.dealDelay * 1.65)
        );
      };

      timerRef.current = window.setTimeout(dealNextSeat, 180);
    },
    [clearScheduledTimer, speeds.dealDelay, spawnFlyingDeal]
  );

  const startHakemDeal = useCallback(() => {
    clearScheduledTimer();
    setFlyingDealCards([]);
    const shuffled = shuffleDeck(createDeck());
    const { steps, hakemSeat } = generateHakemDealSequence(shuffled);

    setHakemRevealCards({});
    setHands({ bottom: [], right: [], top: [], left: [] });
    setCurrentTrick([]);
    setPlayedCards([]);
    setVoidSuits({ bottom: [], right: [], top: [], left: [] });
    setUsTricks(0);
    setThemTricks(0);
    setHokm(null);
    setHandResult(null);
    setWinningTrickSeat(null);
    setPhase('DEALING_HAKEM');

    let stepIdx = 0;
    const runStep = () => {
      if (!isMountedRef.current) return;
      if (stepIdx >= steps.length) {
        setHakem(hakemSeat);
        setPhase('HAKEM_FOUND');
        soundFx.playTrumpSelected();

        timerRef.current = window.setTimeout(() => {
          if (!isMountedRef.current) return;
          setHakemRevealCards({});
          startDealing5(hakemSeat);
        }, Math.max(700, speeds.trickHoldDelay));
        return;
      }

      const step = steps[stepIdx];
      soundFx.playDeal();
      spawnFlyingDeal(step.seat, false, step.card);
      setHakemRevealCards((prev) => ({
        ...prev,
        [step.seat]: step.card,
      }));
      stepIdx++;
      timerRef.current = window.setTimeout(runStep, Math.max(190, speeds.dealDelay * 2.1));
    };

    timerRef.current = window.setTimeout(runStep, 240);
  }, [
    clearScheduledTimer,
    speeds.dealDelay,
    speeds.trickHoldDelay,
    spawnFlyingDeal,
    startDealing5,
  ]);

  // Initial deal unless resuming
  useEffect(() => {
    if (!initialSavedMatch) {
      startHakemDeal();
    }
    return () => clearScheduledTimer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConfirmHokm = useCallback(
    (chosenSuit: Suit) => {
      clearScheduledTimer();
      setHokm(chosenSuit);
      soundFx.playTrumpSelected();
      setPhase('DEALING_8');

      const order: PlayerSeat[] = [
        hakem,
        getNextSeat(hakem),
        getNextSeat(getNextSeat(hakem)),
        getNextSeat(getNextSeat(getNextSeat(hakem))),
      ];

      let batches = dealtBatchesRef.current;
      if (!batches) {
        // Resumed during CHOOSING_HOKM: preserve existing 5-card hands and deal remaining 32 cards
        const usedIds = new Set<string>([
          ...hands.bottom.map((c) => c.id),
          ...hands.right.map((c) => c.id),
          ...hands.top.map((c) => c.id),
          ...hands.left.map((c) => c.id),
        ]);
        const remaining = shuffleDeck(createDeck().filter((c) => !usedIds.has(c.id)));
        const nextFour: Record<PlayerSeat, Card[]> = {
          bottom: [],
          right: [],
          top: [],
          left: [],
        };
        const lastFour: Record<PlayerSeat, Card[]> = {
          bottom: [],
          right: [],
          top: [],
          left: [],
        };
        let rIdx = 0;
        for (const s of order) {
          nextFour[s] = remaining.slice(rIdx, rIdx + 4);
          rIdx += 4;
        }
        for (const s of order) {
          lastFour[s] = remaining.slice(rIdx, rIdx + 4);
          rIdx += 4;
        }
        batches = {
          firstFive: {
            bottom: [...hands.bottom],
            right: [...hands.right],
            top: [...hands.top],
            left: [...hands.left],
          },
          nextFour,
          lastFour,
          fullHands: {
            bottom: sortHand([...hands.bottom, ...nextFour.bottom, ...lastFour.bottom]),
            right: sortHand([...hands.right, ...nextFour.right, ...lastFour.right]),
            top: sortHand([...hands.top, ...nextFour.top, ...lastFour.top]),
            left: sortHand([...hands.left, ...nextFour.left, ...lastFour.left]),
          },
        };
      }

      let idx = 0;
      const dealWave1 = () => {
        if (!isMountedRef.current) return;
        if (idx >= order.length) {
          let idx2 = 0;
          const dealWave2 = () => {
            if (!isMountedRef.current) return;
            if (idx2 >= order.length) {
              setHands({
                bottom: sortHand(batches!.fullHands.bottom),
                right: batches!.fullHands.right,
                top: batches!.fullHands.top,
                left: batches!.fullHands.left,
              });
              setCurrentTurn(hakem);
              setPhase('PLAYING_TRICK');
              return;
            }
            const seat = order[idx2];
            soundFx.playDeal();
            spawnFlyingDeal(seat, true);
            setHands((prev) => ({
              ...prev,
              [seat]: [...prev[seat], ...batches!.lastFour[seat]],
            }));
            idx2++;
            timerRef.current = window.setTimeout(
              dealWave2,
              Math.max(120, speeds.dealDelay * 1.4)
            );
          };
          timerRef.current = window.setTimeout(dealWave2, 140);
          return;
        }
        const seat = order[idx];
        soundFx.playDeal();
        spawnFlyingDeal(seat, true);
        setHands((prev) => ({
          ...prev,
          [seat]: [...prev[seat], ...batches!.nextFour[seat]],
        }));
        idx++;
        timerRef.current = window.setTimeout(
          dealWave1,
          Math.max(120, speeds.dealDelay * 1.4)
        );
      };

      timerRef.current = window.setTimeout(dealWave1, 180);
    },
    [clearScheduledTimer, hakem, hands, speeds.dealDelay, spawnFlyingDeal]
  );

  // Bot chooses Hokm
  useEffect(() => {
    if (isPaused || phase !== 'CHOOSING_HOKM') return;
    if (hakem === 'bottom') return;

    const tid = window.setTimeout(() => {
      const fiveCards = hands[hakem];
      const chosenSuit = chooseBotHokm(fiveCards);
      handleConfirmHokm(chosenSuit);
    }, Math.max(480, speeds.botTurnDelay * 1.15));

    return () => window.clearTimeout(tid);
  }, [phase, hakem, isPaused, hands, speeds.botTurnDelay, handleConfirmHokm]);

  // Play a card
  const playCardToTrick = useCallback(
    (seat: PlayerSeat, card: Card) => {
      soundFx.playCardSnap();

      const nextTrick: TrickCard[] = [...currentTrick, { seat, card }];
      const nextHands: Record<PlayerSeat, Card[]> = {
        ...hands,
        [seat]: hands[seat].filter((c) => c.id !== card.id),
      };
      const nextPlayed = [...playedCards, card];

      // Update observed suit voids immediately for smarter Bot AI
      const newlyObservedVoids = detectTrickVoids(nextTrick);
      if (newlyObservedVoids.length > 0) {
        setVoidSuits((prev) => {
          let changed = false;
          const updated = { ...prev };
          for (const v of newlyObservedVoids) {
            if (!updated[v.seat].includes(v.suit)) {
              updated[v.seat] = [...updated[v.seat], v.suit];
              changed = true;
            }
          }
          return changed ? updated : prev;
        });
      }

      setHands(nextHands);
      setCurrentTrick(nextTrick);
      setPlayedCards(nextPlayed);

      if (nextTrick.length < 4) {
        setCurrentTurn(getNextSeat(seat));
        return;
      }

      const winner = getTrickWinner(nextTrick, hokm);
      const winnerSeat = winner ? winner.seat : seat;
      setWinningTrickSeat(winnerSeat);
      setPhase('TRICK_COMPLETE');

      timerRef.current = window.setTimeout(() => {
        if (!isMountedRef.current) return;
        const winnerTeam = getTeamForSeat(winnerSeat);
        const newUsTricks = winnerTeam === 'us' ? usTricks + 1 : usTricks;
        const newThemTricks = winnerTeam === 'them' ? themTricks + 1 : themTricks;

        soundFx.playTrickWin(winnerTeam === 'us');
        triggerParticles('trick');
        setUsTricks(newUsTricks);
        setThemTricks(newThemTricks);
        setCurrentTrick([]);
        setWinningTrickSeat(null);

        const result = evaluateHandEnd(newUsTricks, newThemTricks, hakem);
        if (result) {
          const nextUsScore =
            result.winnerTeam === 'us' ? usScore + result.pointsAwarded : usScore;
          const nextThemScore =
            result.winnerTeam === 'them' ? themScore + result.pointsAwarded : themScore;

          setUsScore(nextUsScore);
          setThemScore(nextThemScore);
          setHandResult(result);
          soundFx.playRoundComplete(result.winnerTeam === 'us');

          if (result.winnerTeam === 'us') {
            triggerParticles('celebration');
          }

          if (
            nextUsScore >= TARGET_MATCH_SCORE ||
            nextThemScore >= TARGET_MATCH_SCORE
          ) {
            clearSavedMatch();
            setPhase('MATCH_COMPLETE');
          } else {
            setPhase('HAND_COMPLETE');
          }
        } else {
          setCurrentTurn(winnerSeat);
          setPhase('PLAYING_TRICK');
        }
      }, speeds.trickHoldDelay);
    },
    [
      currentTrick,
      hands,
      playedCards,
      hokm,
      usTricks,
      themTricks,
      hakem,
      usScore,
      themScore,
      speeds.trickHoldDelay,
      triggerParticles,
    ]
  );

  // Bot turn driver
  useEffect(() => {
    if (isPaused || phase !== 'PLAYING_TRICK') return;
    if (currentTurn === 'bottom' || !hokm) return;

    const botHand = hands[currentTurn];
    if (!botHand || botHand.length === 0) return;

    const tid = window.setTimeout(() => {
      const chosen = chooseBotCard(
        botHand,
        currentTrick,
        hokm,
        currentTurn,
        playedCards,
        voidSuits
      );
      playCardToTrick(currentTurn, chosen);
    }, speeds.botTurnDelay);

    return () => window.clearTimeout(tid);
  }, [
    isPaused,
    phase,
    currentTurn,
    hokm,
    hands,
    currentTrick,
    playedCards,
    voidSuits,
    speeds.botTurnDelay,
    playCardToTrick,
  ]);

  const ledSuit = currentTrick.length > 0 ? currentTrick[0].card.suit : null;
  const isHumanTurn =
    !isPaused && phase === 'PLAYING_TRICK' && currentTurn === 'bottom';

  // Release synchronous play lock whenever turn/phase resets back to human
  useEffect(() => {
    if (isHumanTurn) {
      humanPlayLockRef.current = false;
    }
  }, [isHumanTurn, currentTrick.length]);

  const legalIds = useMemo(() => {
    if (!isHumanTurn) return new Set<string>();
    return new Set(getLegalCards(hands.bottom, ledSuit).map((c) => c.id));
  }, [isHumanTurn, hands.bottom, ledSuit]);

  const handleHumanCardClick = useCallback(
    (card: Card) => {
      if (!isHumanTurn || humanPlayLockRef.current) return;
      if (currentTrick.some((tc) => tc.seat === 'bottom')) return;
      if (!legalIds.has(card.id)) {
        soundFx.playInvalidTap();
        showNotice(`باید خال ${SUIT_NAMES_FA[ledSuit!]} را بازی کنید`);
        return;
      }
      humanPlayLockRef.current = true;
      playCardToTrick('bottom', card);
    },
    [isHumanTurn, currentTrick, legalIds, ledSuit, playCardToTrick, showNotice]
  );

  const handleNextHand = () => {
    if (!handResult) return;
    setHandNumber((n) => n + 1);
    startDealing5(handResult.nextHakem);
  };

  const handleRestartMatch = () => {
    clearAllTransientTimers();
    clearSavedMatch();
    const picked = pickThreePlayerNames();
    setPlayerNames({
      bottom: 'شما',
      top: picked.top,
      right: picked.right,
      left: picked.left,
    });
    setUsScore(0);
    setThemScore(0);
    setHandNumber(1);
    setIsPaused(false);
    startHakemDeal();
  };

  const bottomStatusText = useMemo(() => {
    if (statusNotice) return statusNotice;
    switch (phase) {
      case 'DEALING_HAKEM':
        return 'تعیین حاکم';
      case 'HAKEM_FOUND':
        return `حاکم : ${playerNames[hakem]}`;
      case 'DEALING_5':
        return 'در حال پخش کارت‌ها...';
      case 'CHOOSING_HOKM':
        return hakem === 'bottom'
          ? 'حکم را انتخاب کنید'
          : `انتخاب حکم توسط ${playerNames[hakem]}...`;
      case 'DEALING_8':
        return 'تکمیل دست بازیکنان...';
      case 'PLAYING_TRICK':
        return `نوبت : ${playerNames[currentTurn]}`;
      case 'TRICK_COMPLETE':
        return winningTrickSeat
          ? `برنده دست : ${playerNames[winningTrickSeat]}`
          : '';
      default:
        return '';
    }
  }, [statusNotice, phase, hakem, currentTurn, winningTrickSeat, playerNames]);

  const trickCardBySeat = useMemo(() => {
    const map: Partial<Record<PlayerSeat, Card>> = {};
    for (const tc of currentTrick) {
      map[tc.seat] = tc.card;
    }
    return map;
  }, [currentTrick]);

  return (
    <div className="relative w-full h-dvh flex flex-col bg-[#121714] overflow-hidden">
      {/* Top Score & Partner Bar matching reference video */}
      <header className="relative z-30 w-full bg-[#18191b]/95 border-b border-white/10 px-3 sm:px-6 h-12 sm:h-13 flex items-center justify-between shrink-0">
        {/* Right in RTL: Opponent Score */}
        <div className="flex items-center gap-2" data-testid="them-score">
          <span className="text-xs sm:text-sm font-semibold text-white/95 whitespace-nowrap">
            امتیاز حریف
          </span>
          <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-md bg-white/10 border border-white/10 text-amber-300 font-display font-bold text-sm tabular-nums">
            {themScore}
          </span>
        </div>

        {/* Center: Dynamic Partner Name + Crown if Hakem */}
        <div className="flex items-center gap-1.5" data-testid="partner-name">
          {hakem === 'top' && <CrownBadge className="w-4 h-4" />}
          <span className="text-sm sm:text-base font-bold text-white whitespace-nowrap">
            {playerNames.top}
          </span>
        </div>

        {/* Left in RTL: Our Score + Separate Music, SFX, and Pause Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <div className="flex items-center gap-1.5" data-testid="us-score">
            <span className="text-xs sm:text-sm font-semibold text-white/95 whitespace-nowrap">
              امتیاز ما
            </span>
            <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-md bg-white/10 border border-white/10 text-emerald-300 font-display font-bold text-sm tabular-nums">
              {usScore}
            </span>
          </div>

          <div className="flex items-center gap-1 border-r border-white/15 pr-1.5 sm:pr-2 mr-0.5">
            <button
              type="button"
              onClick={onToggleMusic}
              aria-label={settings.musicEnabled ? 'قطع موسیقی' : 'وصل موسیقی'}
              title={settings.musicEnabled ? 'قطع موسیقی' : 'وصل موسیقی'}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-white/85 transition-all active:scale-95 cursor-pointer"
            >
              <Music
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                  settings.musicEnabled ? 'text-emerald-400' : 'text-white/40'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={onToggleSfx}
              aria-label={settings.sfxEnabled ? 'قطع صدای کارت' : 'وصل صدای کارت'}
              title={settings.sfxEnabled ? 'قطع صدای کارت' : 'وصل صدای کارت'}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-white/85 transition-all active:scale-95 cursor-pointer"
            >
              {settings.sfxEnabled ? (
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white/90" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsPaused(true)}
              aria-label="توقف و منو"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-white/85 transition-all active:scale-95 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Carpet Table Stage */}
      <main className="relative flex-1 w-full flex items-center justify-center overflow-hidden bg-[#0c140f]">
        <div className="relative w-full max-w-[780px] h-full shadow-[0_0_70px_rgba(0,0,0,0.88)] overflow-hidden">
          {/* 8K Photorealistic Persian Carpet */}
          <CarpetSurface
            presetId={settings.carpetId}
            className="absolute inset-0 w-full h-full"
          />

          {/* Celebration & Trick Win Particle Canvas */}
          <ConfettiBurst triggerKey={confettiTrigger} mode={confettiMode} />

          {/* Top Partner Hand (lightweight CSS transform fan for 60fps rendering) */}
          <div className="absolute top-1.5 left-1/2 -translate-x-1/2 z-10 flex items-center justify-center pointer-events-none">
            <div className="flex items-center justify-center" dir="ltr">
              {hands.top.map((c, idx) => {
                const offset = idx - (hands.top.length - 1) / 2;
                return (
                  <div
                    key={c.id}
                    className="transition-transform duration-200 ease-out"
                    style={{
                      marginLeft: idx === 0 ? 0 : '-24px',
                      transform: `translateY(${-Math.pow(offset, 2) * 0.22}px) rotate(${-offset * 0.95}deg)`,
                    }}
                  >
                    <PlayingCard
                      faceDown
                      cardBackId={settings.cardBackId}
                      size="xs"
                      className="!w-8 !h-11 sm:!w-10 sm:!h-14"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Hokm Trump Badge */}
          {hokm && (
            <motion.div
              initial={{ opacity: 0, scale: 0.85, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              data-testid="hokm-badge"
              className="absolute top-14 sm:top-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-[#161719]/90 text-white px-3.5 py-1.5 rounded-xl border border-white/15 shadow-lg"
            >
              <span className="text-xs sm:text-sm font-bold">حکم :</span>
              <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-gradient-to-b from-white to-neutral-100 shadow-xs border border-neutral-300">
                <SuitGlyph suit={hokm} realistic className="w-4 h-4" />
              </span>
            </motion.div>
          )}

          {/* Right Opponent */}
          <div
            data-testid="right-player"
            className="absolute right-1.5 sm:right-2.5 top-[41%] -translate-y-1/2 z-10 flex flex-row-reverse items-center gap-1 pointer-events-none"
          >
            <div className="flex flex-col items-center justify-center gap-1.5">
              {hakem === 'right' && <CrownBadge className="w-4 h-4 rotate-90" />}
              <span
                className={`text-xs sm:text-sm font-bold px-1.5 py-0.5 rounded bg-black/60 text-white [writing-mode:vertical-rl] ${
                  currentTurn === 'right' && phase === 'PLAYING_TRICK'
                    ? 'ring-1 ring-amber-400 text-amber-300'
                    : ''
                }`}
              >
                {playerNames.right}
              </span>
            </div>
            <div className="flex flex-col items-center">
              {hands.right.map((c, idx) => (
                <div
                  key={c.id}
                  className="transition-transform duration-200 ease-out"
                  style={{
                    marginTop: idx === 0 ? 0 : '-30px',
                  }}
                >
                  <PlayingCard
                    faceDown
                    cardBackId={settings.cardBackId}
                    size="xs"
                    className="!w-7 !h-10 sm:!w-9 sm:!h-12 rotate-90"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Left Opponent */}
          <div
            data-testid="left-player"
            className="absolute left-1.5 sm:left-2.5 top-[41%] -translate-y-1/2 z-10 flex items-center gap-1 pointer-events-none"
          >
            <div className="flex flex-col items-center justify-center gap-1.5">
              {hakem === 'left' && <CrownBadge className="w-4 h-4 -rotate-90" />}
              <span
                className={`text-xs sm:text-sm font-bold px-1.5 py-0.5 rounded bg-black/60 text-white [writing-mode:vertical-rl] rotate-180 ${
                  currentTurn === 'left' && phase === 'PLAYING_TRICK'
                    ? 'ring-1 ring-amber-400 text-amber-300'
                    : ''
                }`}
              >
                {playerNames.left}
              </span>
            </div>
            <div className="flex flex-col items-center">
              {hands.left.map((c, idx) => (
                <div
                  key={c.id}
                  className="transition-transform duration-200 ease-out"
                  style={{
                    marginTop: idx === 0 ? 0 : '-30px',
                  }}
                >
                  <PlayingCard
                    faceDown
                    cardBackId={settings.cardBackId}
                    size="xs"
                    className="!w-7 !h-10 sm:!w-9 sm:!h-12 -rotate-90"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Won Tricks Stacks (Strictly matching miniature stacks in video) */}
          <div className="absolute bottom-[132px] sm:bottom-[158px] left-3 sm:left-5 z-10 pointer-events-none">
            <TrickPileStacks
              count={usTricks}
              cardBackId={settings.cardBackId}
              align="left"
            />
          </div>
          <div className="absolute top-14 right-3 sm:right-5 z-10 pointer-events-none">
            <TrickPileStacks
              count={themTricks}
              cardBackId={settings.cardBackId}
              align="right"
            />
          </div>

          {/* Center Play Zone (Deck + Flying Deal Cards + Hakem Reveal + Trick) */}
          <div
            data-testid="trick-zone"
            className="absolute left-1/2 top-[43%] -translate-x-1/2 -translate-y-1/2 w-[235px] h-[255px] sm:w-[300px] sm:h-[310px] z-20 pointer-events-none"
          >
            {(phase === 'DEALING_HAKEM' ||
              phase === 'HAKEM_FOUND' ||
              phase === 'DEALING_5' ||
              phase === 'DEALING_8') && (
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                <PlayingCard
                  faceDown
                  cardBackId={settings.cardBackId}
                  size="md"
                  className="shadow-2xl"
                />
              </div>
            )}

            {/* Framer Motion Flying Cards Dealing from Center Deck */}
            <AnimatePresence>
              {flyingDealCards.map((item) => {
                const target = DEAL_TARGET_OFFSETS[item.targetSeat];
                return (
                  <motion.div
                    key={item.id}
                    initial={{ x: 0, y: 0, scale: 0.72, rotate: -8, opacity: 0.95 }}
                    animate={{
                      x: target.x,
                      y: target.y,
                      scale: 0.9,
                      rotate: target.rotate,
                      opacity: 0.15,
                    }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-40"
                  >
                    <PlayingCard
                      faceDown={item.faceDown}
                      card={item.card}
                      cardBackId={settings.cardBackId}
                      size="sm"
                    />
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {/* Hakem Deal Reveal Cards */}
            {(phase === 'DEALING_HAKEM' || phase === 'HAKEM_FOUND') && (
              <>
                {hakemRevealCards.top && (
                  <motion.div
                    key={`hk_top_${hakemRevealCards.top.id}`}
                    initial={{ scale: 0.65, opacity: 0, y: 36 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    className="absolute top-0 left-1/2 -translate-x-1/2"
                  >
                    <PlayingCard card={hakemRevealCards.top} size="sm" />
                  </motion.div>
                )}
                {hakemRevealCards.right && (
                  <motion.div
                    key={`hk_right_${hakemRevealCards.right.id}`}
                    initial={{ scale: 0.65, opacity: 0, x: -36 }}
                    animate={{ scale: 1, opacity: 1, x: 0 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    className="absolute right-0 top-1/2 -translate-y-1/2"
                  >
                    <PlayingCard card={hakemRevealCards.right} size="sm" />
                  </motion.div>
                )}
                {hakemRevealCards.bottom && (
                  <motion.div
                    key={`hk_bottom_${hakemRevealCards.bottom.id}`}
                    initial={{ scale: 0.65, opacity: 0, y: -36 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    className="absolute bottom-0 left-1/2 -translate-x-1/2"
                  >
                    <PlayingCard card={hakemRevealCards.bottom} size="sm" />
                  </motion.div>
                )}
                {hakemRevealCards.left && (
                  <motion.div
                    key={`hk_left_${hakemRevealCards.left.id}`}
                    initial={{ scale: 0.65, opacity: 0, x: 36 }}
                    animate={{ scale: 1, opacity: 1, x: 0 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    className="absolute left-0 top-1/2 -translate-y-1/2"
                  >
                    <PlayingCard card={hakemRevealCards.left} size="sm" />
                  </motion.div>
                )}
              </>
            )}

            {/* Active 4-Seat Trick Cards */}
            {(phase === 'PLAYING_TRICK' || phase === 'TRICK_COMPLETE') && (
              <>
                {trickCardBySeat.top && (
                  <motion.div
                    key={`tr_top_${trickCardBySeat.top.id}`}
                    initial={{ y: -55, scale: 0.78, opacity: 0 }}
                    animate={{
                      y: 0,
                      scale: winningTrickSeat === 'top' ? 1.07 : 1,
                      opacity: 1,
                    }}
                    transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                    className={`absolute top-2 left-1/2 -translate-x-1/2 ${
                      winningTrickSeat === 'top' ? 'ring-2 ring-amber-400 rounded-lg z-30' : 'z-10'
                    }`}
                  >
                    <PlayingCard card={trickCardBySeat.top} size="md" />
                  </motion.div>
                )}
                {trickCardBySeat.left && (
                  <motion.div
                    key={`tr_left_${trickCardBySeat.left.id}`}
                    initial={{ x: -55, scale: 0.78, opacity: 0 }}
                    animate={{
                      x: 0,
                      scale: winningTrickSeat === 'left' ? 1.07 : 1,
                      opacity: 1,
                    }}
                    transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                    className={`absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 ${
                      winningTrickSeat === 'left' ? 'ring-2 ring-amber-400 rounded-lg z-30' : 'z-10'
                    }`}
                  >
                    <PlayingCard card={trickCardBySeat.left} size="md" />
                  </motion.div>
                )}
                {trickCardBySeat.right && (
                  <motion.div
                    key={`tr_right_${trickCardBySeat.right.id}`}
                    initial={{ x: 55, scale: 0.78, opacity: 0 }}
                    animate={{
                      x: 0,
                      scale: winningTrickSeat === 'right' ? 1.07 : 1,
                      opacity: 1,
                    }}
                    transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                    className={`absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 ${
                      winningTrickSeat === 'right' ? 'ring-2 ring-amber-400 rounded-lg z-30' : 'z-10'
                    }`}
                  >
                    <PlayingCard card={trickCardBySeat.right} size="md" />
                  </motion.div>
                )}
                {trickCardBySeat.bottom && (
                  <motion.div
                    key={`tr_bottom_${trickCardBySeat.bottom.id}`}
                    initial={{ y: 55, scale: 0.82, opacity: 0 }}
                    animate={{
                      y: 0,
                      scale: winningTrickSeat === 'bottom' ? 1.07 : 1,
                      opacity: 1,
                    }}
                    transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                    className={`absolute bottom-2 left-1/2 -translate-x-1/2 ${
                      winningTrickSeat === 'bottom' ? 'ring-2 ring-amber-400 rounded-lg z-30' : 'z-20'
                    }`}
                  >
                    <PlayingCard card={trickCardBySeat.bottom} size="md" />
                  </motion.div>
                )}
              </>
            )}
          </div>

          {/* Realistic Physical Playing-Card Suit Picker when Human is Hakem */}
          {phase === 'CHOOSING_HOKM' && hakem === 'bottom' && !isPaused && (
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 z-30 bg-[#17191c]/95 border border-amber-400/45 rounded-2xl p-4 sm:p-5 shadow-[0_18px_45px_rgba(0,0,0,0.65)] w-[290px] sm:w-[340px] text-center"
              role="dialog"
              aria-label="انتخاب حکم"
            >
              <div className="flex items-center justify-center gap-2 mb-3.5">
                <CrownBadge className="w-5 h-5" />
                <h2 className="text-base sm:text-lg font-bold text-white">
                  شما حاکم هستید! حکم را انتخاب کنید
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {(['spades', 'hearts', 'diamonds', 'clubs'] as Suit[]).map((suit) => {
                  const isRed = suit === 'hearts' || suit === 'diamonds';
                  return (
                    <button
                      key={suit}
                      type="button"
                      onClick={() => handleConfirmHokm(suit)}
                      data-testid={`choose-hokm-${suit}`}
                      className="group relative flex flex-col items-center justify-center gap-1.5 py-3.5 px-3 rounded-xl bg-gradient-to-b from-[#ffffff] via-[#fcfaf4] to-[#ede9de] border border-neutral-300 border-b-neutral-400 shadow-[0_5px_12px_rgba(0,0,0,0.35),inset_0_1px_0_#ffffff] hover:-translate-y-0.5 active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      <SuitGlyph
                        suit={suit}
                        realistic
                        className="w-9 h-9 sm:w-10 sm:h-10 transition-transform group-hover:scale-105"
                      />
                      <span
                        className={`font-bold text-sm sm:text-base ${
                          isRed ? 'text-[#991b1b]' : 'text-[#0f172a]'
                        }`}
                      >
                        {SUIT_NAMES_FA[suit]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Bottom Status Toast / Turn Pill */}
          {bottomStatusText && (
            <div
              data-testid="turn-status"
              className="absolute bottom-[118px] sm:bottom-[146px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-[#161719]/92 text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-full shadow-lg border border-white/15 whitespace-nowrap"
            >
              {hakem === 'bottom' && phase === 'PLAYING_TRICK' && (
                <CrownBadge className="w-3.5 h-3.5" />
              )}
              <span>{bottomStatusText}</span>
            </div>
          )}

          {/* Human Player Hand — Edge-Safe Arched Fan on Both Mobile (390px) & Desktop */}
          <div className="absolute bottom-3 sm:bottom-3.5 left-0 right-0 z-20 flex flex-col items-center justify-end px-4 pt-5">
            <div
              dir="ltr"
              data-testid="player-hand"
              className="flex items-end justify-center max-w-full"
            >
              {hands.bottom.map((card, idx) => {
                const playable = isHumanTurn && legalIds.has(card.id);
                const dimmed = isHumanTurn && !playable;
                const total = hands.bottom.length;
                const offset = idx - (total - 1) / 2;
                const rotateDeg = offset * (total > 8 ? 1.15 : 1.75);
                const arcY =
                  Math.pow(offset, 2) * (total > 8 ? 0.36 : 0.6) + (playable ? -7 : 0);

                const overlap =
                  total > 9
                    ? 'ml-[-25px] sm:ml-[-22px] md:ml-[-18px]'
                    : 'ml-[-14px] sm:ml-[-10px]';

                return (
                  <motion.div
                    key={card.id}
                    initial={{ opacity: 0, y: -55, scale: 0.8 }}
                    animate={{
                      opacity: 1,
                      y: arcY,
                      rotate: rotateDeg,
                      scale: 1,
                    }}
                    transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                    className={idx === 0 ? '' : overlap}
                    style={{
                      zIndex: idx + 1,
                      transformOrigin: 'bottom center',
                    }}
                  >
                    <PlayingCard
                      card={card}
                      size="hand"
                      playable={playable}
                      dimmed={dimmed}
                      onCardSelect={handleHumanCardClick}
                    />
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {/* Pause Modal */}
      {isPaused && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="توقف بازی"
        >
          <div className="w-full max-w-[330px] bg-[#1e2124] border border-white/15 rounded-2xl p-6 text-center shadow-2xl animate-card-in">
            <h2 className="text-xl font-bold text-white mb-5">توقف بازی</h2>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setIsPaused(false)}
                className="w-full py-3 rounded-xl bg-gradient-to-b from-[#35a142] to-[#288032] border border-emerald-400/30 shadow-md text-white font-bold text-base cursor-pointer transition-all active:translate-y-[1px]"
              >
                ادامه بازی
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPaused(false);
                  onOpenSettings();
                }}
                className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-bold text-base flex items-center justify-center gap-2 cursor-pointer transition-all active:translate-y-[1px]"
              >
                <Settings className="w-4 h-4" />
                <span>تنظیمات</span>
              </button>
              <button
                type="button"
                onClick={handleRestartMatch}
                className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-bold text-base cursor-pointer transition-all active:translate-y-[1px]"
              >
                شروع مجدد دست
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="w-full py-3 rounded-xl bg-gradient-to-b from-rose-600 to-rose-700 border border-rose-400/30 shadow-md text-white font-bold text-base cursor-pointer transition-all active:translate-y-[1px]"
              >
                خروج به منوی اصلی
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hand Complete / Match Complete Modal */}
      {(phase === 'HAND_COMPLETE' || phase === 'MATCH_COMPLETE') && handResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={phase === 'MATCH_COMPLETE' ? 'پایان مسابقه' : 'پایان دست'}
        >
          <div className="w-full max-w-[345px] bg-[#1e2124] border border-white/15 rounded-2xl p-6 text-center shadow-2xl animate-card-in">
            <div className="flex justify-center mb-3">
              <CrownBadge className="w-10 h-10" />
            </div>

            <h2 className="text-2xl font-extrabold text-white mb-1">
              {phase === 'MATCH_COMPLETE'
                ? usScore >= TARGET_MATCH_SCORE
                  ? 'شما برنده بازی شدید!'
                  : 'حریف برنده بازی شد'
                : handResult.winnerTeam === 'us'
                  ? 'این دست را بردید!'
                  : 'این دست را باختید'}
            </h2>

            {(handResult.isKot || handResult.isHakemKot) && (
              <p className="text-amber-400 font-bold text-sm mb-3">
                {handResult.isHakemKot
                  ? 'حاکم کُت! (+۳ امتیاز)'
                  : 'کُت! (+۲ امتیاز)'}
              </p>
            )}

            <div className="grid grid-cols-2 gap-3 my-4 bg-black/30 rounded-xl p-3.5 border border-white/10">
              <div>
                <div className="text-xs text-white/65 mb-1">
                  تیم ما (شما و {playerNames.top})
                </div>
                <div className="text-2xl font-display font-bold text-emerald-400 tabular-nums">
                  {usScore}
                </div>
                <div className="text-xs text-white/75 tabular-nums">
                  {handResult.usTricks} دست در این دور
                </div>
              </div>
              <div>
                <div className="text-xs text-white/65 mb-1">
                  حریف ({playerNames.right} و {playerNames.left})
                </div>
                <div className="text-2xl font-display font-bold text-rose-400 tabular-nums">
                  {themScore}
                </div>
                <div className="text-xs text-white/75 tabular-nums">
                  {handResult.themTricks} دست در این دور
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 mt-4">
              {phase === 'HAND_COMPLETE' ? (
                <button
                  type="button"
                  onClick={handleNextHand}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-b from-[#35a142] to-[#288032] border border-emerald-400/30 shadow-md text-white font-bold text-base cursor-pointer transition-all active:translate-y-[1px]"
                >
                  شروع دست {handNumber + 1}
                </button>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  onClick={handleRestartMatch}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-b from-[#35a142] to-[#288032] border border-emerald-400/30 shadow-md text-white font-bold text-base cursor-pointer transition-all active:translate-y-[1px]"
                >
                  بازی جدید
                </button>
              )}
              <button
                type="button"
                onClick={onExitToMenu}
                className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-bold text-sm cursor-pointer transition-all active:translate-y-[1px]"
              >
                بازگشت به منوی اصلی
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
