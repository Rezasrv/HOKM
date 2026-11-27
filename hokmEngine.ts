import type {
  Card,
  HandResult,
  PlayerInfo,
  PlayerSeat,
  Rank,
  Suit,
  TeamId,
  TrickCard,
} from './types';

export const SUITS: Suit[] = ['clubs', 'spades', 'diamonds', 'hearts'];

export const RANKS: Rank[] = [
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
];

export const SEAT_ORDER: PlayerSeat[] = ['bottom', 'right', 'top', 'left'];

export const PLAYERS: Record<PlayerSeat, PlayerInfo> = {
  bottom: { seat: 'bottom', name: 'شما', team: 'us', isHuman: true },
  right: { seat: 'right', name: 'هستی', team: 'them', isHuman: false },
  top: { seat: 'top', name: 'عباس', team: 'us', isHuman: false },
  left: { seat: 'left', name: 'بنیامین', team: 'them', isHuman: false },
};

export const SUIT_NAMES_FA: Record<Suit, string> = {
  spades: 'پیک',
  hearts: 'دل',
  diamonds: 'خشت',
  clubs: 'گشنیز',
};

export const SUIT_SYMBOLS: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export const TARGET_MATCH_SCORE = 7;
export const TRICKS_TO_WIN_HAND = 7;

export function getRankValue(rank: Rank): number {
  switch (rank) {
    case 'A':
      return 14;
    case 'K':
      return 13;
    case 'Q':
      return 12;
    case 'J':
      return 11;
    default:
      return parseInt(rank, 10);
  }
}

export function getTeamForSeat(seat: PlayerSeat): TeamId {
  return seat === 'bottom' || seat === 'top' ? 'us' : 'them';
}

export function getPartnerSeat(seat: PlayerSeat): PlayerSeat {
  switch (seat) {
    case 'bottom':
      return 'top';
    case 'top':
      return 'bottom';
    case 'right':
      return 'left';
    case 'left':
      return 'right';
  }
}

export function getNextSeat(seat: PlayerSeat): PlayerSeat {
  const idx = SEAT_ORDER.indexOf(seat);
  return SEAT_ORDER[(idx + 1) % SEAT_ORDER.length];
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${rank}_${suit}`,
        suit,
        rank,
      });
    }
  }
  return deck;
}

export function shuffleDeck(deck: Card[], rng: () => number = Math.random): Card[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function sortHand(hand: Card[]): Card[] {
  const suitPriority: Record<Suit, number> = {
    clubs: 0,
    spades: 1,
    diamonds: 2,
    hearts: 3,
  };
  return [...hand].sort((a, b) => {
    if (a.suit !== b.suit) {
      return suitPriority[a.suit] - suitPriority[b.suit];
    }
    return getRankValue(b.rank) - getRankValue(a.rank);
  });
}

export interface HakemDealStep {
  seat: PlayerSeat;
  card: Card;
}

export function generateHakemDealSequence(deck: Card[]): {
  steps: HakemDealStep[];
  hakemSeat: PlayerSeat;
} {
  const steps: HakemDealStep[] = [];
  let seatIndex = 0;

  for (let i = 0; i < deck.length; i++) {
    const seat = SEAT_ORDER[seatIndex % SEAT_ORDER.length];
    const card = deck[i];
    steps.push({ seat, card });
    if (card.rank === 'A') {
      return { steps, hakemSeat: seat };
    }
    seatIndex++;
  }

  return { steps, hakemSeat: 'bottom' };
}

export function dealHandBatches(
  deck: Card[],
  hakemSeat: PlayerSeat
): {
  firstFive: Record<PlayerSeat, Card[]>;
  nextFour: Record<PlayerSeat, Card[]>;
  lastFour: Record<PlayerSeat, Card[]>;
  fullHands: Record<PlayerSeat, Card[]>;
} {
  const order: PlayerSeat[] = [];
  let cursor = hakemSeat;
  for (let i = 0; i < 4; i++) {
    order.push(cursor);
    cursor = getNextSeat(cursor);
  }

  const firstFive: Record<PlayerSeat, Card[]> = {
    bottom: [],
    right: [],
    top: [],
    left: [],
  };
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

  let idx = 0;
  for (const seat of order) {
    firstFive[seat] = deck.slice(idx, idx + 5);
    idx += 5;
  }
  for (const seat of order) {
    nextFour[seat] = deck.slice(idx, idx + 4);
    idx += 4;
  }
  for (const seat of order) {
    lastFour[seat] = deck.slice(idx, idx + 4);
    idx += 4;
  }

  const fullHands: Record<PlayerSeat, Card[]> = {
    bottom: sortHand([...firstFive.bottom, ...nextFour.bottom, ...lastFour.bottom]),
    right: sortHand([...firstFive.right, ...nextFour.right, ...lastFour.right]),
    top: sortHand([...firstFive.top, ...nextFour.top, ...lastFour.top]),
    left: sortHand([...firstFive.left, ...nextFour.left, ...lastFour.left]),
  };

  return { firstFive, nextFour, lastFour, fullHands };
}

export function getLegalCards(hand: Card[], ledSuit: Suit | null): Card[] {
  if (!ledSuit) {
    return hand;
  }
  const matching = hand.filter((c) => c.suit === ledSuit);
  return matching.length > 0 ? matching : hand;
}

export function isCardPlayable(
  card: Card,
  hand: Card[],
  ledSuit: Suit | null
): boolean {
  const legal = getLegalCards(hand, ledSuit);
  return legal.some((c) => c.id === card.id);
}

export function getTrickWinner(
  trick: TrickCard[],
  hokm: Suit | null
): TrickCard | null {
  if (trick.length === 0) return null;
  const ledSuit = trick[0].card.suit;

  let winner = trick[0];
  for (let i = 1; i < trick.length; i++) {
    const challenger = trick[i];
    const winnerIsTrump = hokm !== null && winner.card.suit === hokm;
    const challengerIsTrump = hokm !== null && challenger.card.suit === hokm;

    if (challengerIsTrump && !winnerIsTrump) {
      winner = challenger;
    } else if (challengerIsTrump && winnerIsTrump) {
      if (getRankValue(challenger.card.rank) > getRankValue(winner.card.rank)) {
        winner = challenger;
      }
    } else if (!winnerIsTrump && challenger.card.suit === ledSuit) {
      if (getRankValue(challenger.card.rank) > getRankValue(winner.card.rank)) {
        winner = challenger;
      }
    }
  }

  return winner;
}

export function chooseBotHokm(fiveCards: Card[]): Suit {
  let bestSuit: Suit = 'spades';
  let bestScore = -1;

  // Evaluate side-suit Aces and protected Kings since off-suit control boosts trump viability
  const sideControlScore = (candidate: Suit) => {
    let bonus = 0;
    for (const other of SUITS) {
      if (other === candidate) continue;
      const cards = fiveCards.filter((c) => c.suit === other);
      const hasA = cards.some((c) => c.rank === 'A');
      const hasK = cards.some((c) => c.rank === 'K');
      if (hasA) bonus += 8;
      if (hasK && (hasA || cards.length >= 2)) bonus += 4;
      if (cards.length === 0) bonus += 6;
      else if (cards.length === 1 && !hasA) bonus += 3;
    }
    return bonus;
  };

  for (const suit of SUITS) {
    const suitCards = fiveCards.filter((c) => c.suit === suit);
    if (suitCards.length === 0) continue;

    let score = suitCards.length * 22 + sideControlScore(suit);
    const ranks = new Set(suitCards.map((c) => c.rank));

    for (const c of suitCards) {
      const val = getRankValue(c.rank);
      score += val;
      if (c.rank === 'A') score += 13;
      if (c.rank === 'K') score += ranks.has('A') ? 10 : 6;
      if (c.rank === 'Q') score += ranks.has('K') || ranks.has('A') ? 6 : 2;
      if (c.rank === 'J') score += suitCards.length >= 3 ? 4 : 1;
      if (c.rank === '10') score += ranks.has('J') || ranks.has('Q') ? 2 : 0;
    }

    if (score > bestScore) {
      bestScore = score;
      bestSuit = suit;
    }
  }

  return bestSuit;
}

export function detectTrickVoids(
  trick: TrickCard[]
): Array<{ seat: PlayerSeat; suit: Suit }> {
  if (trick.length <= 1) return [];
  const ledSuit = trick[0].card.suit;
  const voids: Array<{ seat: PlayerSeat; suit: Suit }> = [];
  for (let i = 1; i < trick.length; i++) {
    if (trick[i].card.suit !== ledSuit) {
      voids.push({ seat: trick[i].seat, suit: ledSuit });
    }
  }
  return voids;
}

function getUnplayedValuesInSuit(suit: Suit, playedCards: Card[], myHand: Card[]): Set<number> {
  const seen = new Set<number>();
  for (const c of playedCards) if (c.suit === suit) seen.add(getRankValue(c.rank));
  for (const c of myHand) if (c.suit === suit) seen.add(getRankValue(c.rank));
  const unplayed = new Set<number>();
  for (let v = 2; v <= 14; v++) {
    if (!seen.has(v)) unplayed.add(v);
  }
  return unplayed;
}

function getHighestUnplayedInSuit(suit: Suit, playedCards: Card[]): number {
  const playedRanks = new Set(
    playedCards.filter((c) => c.suit === suit).map((c) => getRankValue(c.rank))
  );
  for (let val = 14; val >= 2; val--) {
    if (!playedRanks.has(val)) return val;
  }
  return 0;
}

function countRemainingInSuit(
  suit: Suit,
  myHand: Card[],
  playedCards: Card[],
  currentTrick: TrickCard[]
): number {
  const seen = new Set<string>();
  for (const c of myHand) if (c.suit === suit) seen.add(c.id);
  for (const c of playedCards) if (c.suit === suit) seen.add(c.id);
  for (const tc of currentTrick) if (tc.card.suit === suit) seen.add(tc.card.id);
  return Math.max(0, 13 - seen.size);
}

/**
 * Picks the lowest card of a touching honor sequence among `candidates`
 * (e.g., if holding A and K with Q already played or also held, plays K instead of A).
 */
function pickLowestOfTouchingSequence(
  targetCard: Card,
  allSuitCards: Card[],
  playedCards: Card[]
): Card {
  const targetVal = getRankValue(targetCard.rank);
  const playedSet = new Set(
    playedCards
      .filter((c) => c.suit === targetCard.suit)
      .map((c) => getRankValue(c.rank))
  );
  const myByVal = new Map<number, Card>();
  for (const c of allSuitCards) {
    if (c.suit === targetCard.suit) {
      myByVal.set(getRankValue(c.rank), c);
    }
  }

  let lowest = targetCard;
  for (let v = targetVal - 1; v >= 2; v--) {
    if (myByVal.has(v)) {
      lowest = myByVal.get(v)!;
    } else if (playedSet.has(v)) {
      // Gap already played, sequence continues below
      continue;
    } else {
      break;
    }
  }
  return lowest;
}

export function chooseBotCard(
  hand: Card[],
  currentTrick: TrickCard[],
  hokm: Suit,
  seat: PlayerSeat,
  playedCards: Card[],
  voidSuits?: Partial<Record<PlayerSeat, Suit[]>>
): Card {
  const ledSuit = currentTrick.length > 0 ? currentTrick[0].card.suit : null;
  const legal = getLegalCards(hand, ledSuit);
  if (legal.length === 1) return legal[0];

  const sortAsc = (cards: Card[]) =>
    [...cards].sort((a, b) => getRankValue(a.rank) - getRankValue(b.rank));

  const partnerSeat = getPartnerSeat(seat);
  const opponents: PlayerSeat[] = SEAT_ORDER.filter(
    (s) => s !== seat && s !== partnerSeat
  );

  const isSeatVoidIn = (target: PlayerSeat, suit: Suit): boolean =>
    Boolean(voidSuits?.[target]?.includes(suit));

  const opponentMightRuff = (suit: Suit): boolean => {
    if (suit === hokm) return false;
    const remainingTrumps = countRemainingInSuit(hokm, hand, playedCards, currentTrick);
    if (remainingTrumps === 0) return false;
    return opponents.some(
      (opp) => isSeatVoidIn(opp, suit) && !isSeatVoidIn(opp, hokm)
    );
  };

  // Leading a new trick
  if (currentTrick.length === 0) {
    const nonTrumps = legal.filter((c) => c.suit !== hokm);
    const trumps = legal.filter((c) => c.suit === hokm);
    const remainingTrumpsOut = countRemainingInSuit(hokm, hand, playedCards, currentTrick);
    const oppsAllVoidInTrump = opponents.every((opp) => isSeatVoidIn(opp, hokm));

    // 1. Pull trumps if we hold strong trumps and opponents still hold trumps
    if (!oppsAllVoidInTrump && trumps.length >= 3 && remainingTrumpsOut >= 2) {
      const topTrump = getHighestUnplayedInSuit(hokm, playedCards);
      const masterTrump = trumps.find((c) => getRankValue(c.rank) >= topTrump);
      if (masterTrump && (trumps.length >= 4 || remainingTrumpsOut <= 4)) {
        return pickLowestOfTouchingSequence(masterTrump, trumps, playedCards);
      }
      if (trumps.length >= 5) return sortAsc(trumps)[0];
    }

    // 2. Cash guaranteed master cards in side suits (avoid suits where an opponent is known void and holds trump)
    const sideMasters = nonTrumps.filter((c) => {
      const topRemaining = getHighestUnplayedInSuit(c.suit, playedCards);
      return getRankValue(c.rank) >= topRemaining;
    });
    if (sideMasters.length > 0) {
      const playedInSuit = (s: Suit) => playedCards.filter((c) => c.suit === s).length;
      const safeMasters = sideMasters.filter((c) => !opponentMightRuff(c.suit));
      const pool = safeMasters.length > 0 ? safeMasters : sideMasters;
      const chosen = [...pool].sort(
        (a, b) => playedInSuit(a.suit) - playedInSuit(b.suit)
      )[0];
      return pickLowestOfTouchingSequence(chosen, nonTrumps, playedCards);
    }

    // 3. Lead a suit where partner is known void (and not void in trump) to let partner ruff!
    if (
      remainingTrumpsOut > 0 &&
      !isSeatVoidIn(partnerSeat, hokm) &&
      nonTrumps.length > 0
    ) {
      const partnerRuffLeads = nonTrumps.filter((c) => isSeatVoidIn(partnerSeat, c.suit));
      if (partnerRuffLeads.length > 0) {
        return sortAsc(partnerRuffLeads)[0];
      }
    }

    // 4. Lead a singleton or short weak suit to create ruffing opportunities if we have trumps
    if (trumps.length >= 2 && nonTrumps.length > 0) {
      const bySuit: Partial<Record<Suit, Card[]>> = {};
      for (const c of nonTrumps) {
        if (!bySuit[c.suit]) bySuit[c.suit] = [];
        bySuit[c.suit]!.push(c);
      }
      const weakSingletons = Object.values(bySuit).filter(
        (list) => list && list.length === 1 && getRankValue(list[0].rank) <= 10
      );
      if (weakSingletons.length > 0 && weakSingletons[0]) {
        return weakSingletons[0][0];
      }
    }

    // 5. Lead lowest from longest safe non-trump suit (never lead naked K/Q or into opponent ruff if avoidable)
    if (nonTrumps.length > 0) {
      const suitCounts: Record<string, number> = {};
      for (const c of nonTrumps) {
        suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
      }
      const candidates = [...nonTrumps].sort((a, b) => {
        const aRuffRisk = opponentMightRuff(a.suit) ? 1 : 0;
        const bRuffRisk = opponentMightRuff(b.suit) ? 1 : 0;
        if (aRuffRisk !== bRuffRisk) return aRuffRisk - bRuffRisk;

        const aHonorRisk =
          (getRankValue(a.rank) === 13 || getRankValue(a.rank) === 12) &&
          (suitCounts[a.suit] || 0) <= 2
            ? 1
            : 0;
        const bHonorRisk =
          (getRankValue(b.rank) === 13 || getRankValue(b.rank) === 12) &&
          (suitCounts[b.suit] || 0) <= 2
            ? 1
            : 0;
        if (aHonorRisk !== bHonorRisk) return aHonorRisk - bHonorRisk;

        const lenDiff = (suitCounts[b.suit] || 0) - (suitCounts[a.suit] || 0);
        if (lenDiff !== 0) return lenDiff;
        return getRankValue(a.rank) - getRankValue(b.rank);
      });
      return candidates[0];
    }

    // Only trumps left
    const topTrump = getHighestUnplayedInSuit(hokm, playedCards);
    const masterTrump = trumps.find((c) => getRankValue(c.rank) >= topTrump);
    return masterTrump
      ? pickLowestOfTouchingSequence(masterTrump, trumps, playedCards)
      : sortAsc(trumps)[0];
  }

  // Following in an active trick
  const currentWinner = getTrickWinner(currentTrick, hokm)!;
  const partnerWinning = currentWinner.seat === partnerSeat;
  const isSecondSeat = currentTrick.length === 1;
  const isThirdSeat = currentTrick.length === 2;
  const isLastToPlay = currentTrick.length === 3;
  const winnerVal = getRankValue(currentWinner.card.rank);
  const trickIsTrumped = currentWinner.card.suit === hokm;
  const topRemainingInLed = getHighestUnplayedInSuit(ledSuit!, playedCards);
  const unplayedInLed = getUnplayedValuesInSuit(ledSuit!, playedCards, hand);

  const hasLedSuit = legal[0].suit === ledSuit;

  if (hasLedSuit) {
    const sortedAsc = sortAsc(legal);
    if (partnerWinning) {
      // If last seat or partner holds master/trump/Queen+, duck cheaply
      if (
        isLastToPlay ||
        trickIsTrumped ||
        winnerVal >= topRemainingInLed ||
        winnerVal >= 12
      ) {
        return sortedAsc[0];
      }
      // 3rd seat: overtake only with the master (or touching master) if partner played < 10 and 4th seat isn't void
      const highestMine = sortedAsc[sortedAsc.length - 1];
      if (winnerVal < 10 && getRankValue(highestMine.rank) >= topRemainingInLed) {
        return pickLowestOfTouchingSequence(highestMine, sortedAsc, playedCards);
      }
      return sortedAsc[0];
    }

    // Opponent is currently winning
    if (trickIsTrumped && ledSuit !== hokm) {
      return sortedAsc[0];
    }

    const winningCandidates = sortedAsc.filter(
      (c) => getRankValue(c.rank) > winnerVal
    );
    if (winningCandidates.length > 0) {
      // 4th seat wins as cheaply as possible
      if (isLastToPlay) {
        return winningCandidates[0];
      }
      // 2nd seat: "second hand low" if our best winning card is K/Q and higher unplayed cards sit behind us,
      // unless we have a sequence or master
      if (isSecondSeat) {
        const bestWinner = winningCandidates[winningCandidates.length - 1];
        const bestVal = getRankValue(bestWinner.rank);
        if (bestVal >= topRemainingInLed) {
          return pickLowestOfTouchingSequence(bestWinner, sortedAsc, playedCards);
        }
        // Protect guarded K (when Ace is unplayed) by playing low in 2nd seat
        if (
          (bestVal === 13 || bestVal === 12) &&
          unplayedInLed.has(14) &&
          sortedAsc.length >= 2 &&
          getRankValue(sortedAsc[0].rank) < 11
        ) {
          return sortedAsc[0];
        }
        return winningCandidates[0];
      }
      // 3rd seat: play master (lowest of touching sequence) or highest forcing card
      if (isThirdSeat) {
        const masterWinner = winningCandidates.find(
          (c) => getRankValue(c.rank) >= topRemainingInLed
        );
        if (masterWinner) {
          return pickLowestOfTouchingSequence(masterWinner, sortedAsc, playedCards);
        }
        return winningCandidates[winningCandidates.length - 1];
      }
      return winningCandidates[0];
    }
    return sortedAsc[0];
  }

  // Void in led suit
  const trumps = sortAsc(legal.filter((c) => c.suit === hokm));
  const nonTrumps = sortAsc(legal.filter((c) => c.suit !== hokm));

  // Helper to pick best discard (protect guarded Kings/Queens & discard from weak/short side suits)
  const pickSmartDiscard = (pool: Card[]): Card => {
    const counts: Record<string, number> = {};
    for (const c of pool) counts[c.suit] = (counts[c.suit] || 0) + 1;

    return [...pool].sort((a, b) => {
      const aVal = getRankValue(a.rank);
      const bVal = getRankValue(b.rank);
      const aTop = getHighestUnplayedInSuit(a.suit, playedCards);
      const bTop = getHighestUnplayedInSuit(b.suit, playedCards);
      // Never discard a guaranteed master card
      const aMasterPenalty = aVal >= aTop ? 50 : 0;
      const bMasterPenalty = bVal >= bTop ? 50 : 0;
      // Avoid throwing singleton/doubleton K or Q if possible
      const aGuardPenalty = (aVal === 13 || aVal === 12) && (counts[a.suit] || 0) <= 2 ? 22 : 0;
      const bGuardPenalty = (bVal === 13 || bVal === 12) && (counts[b.suit] || 0) <= 2 ? 22 : 0;
      const scoreA = aVal + aMasterPenalty + aGuardPenalty + (counts[a.suit] || 0) * 1.5;
      const scoreB = bVal + bMasterPenalty + bGuardPenalty + (counts[b.suit] || 0) * 1.5;
      return scoreA - scoreB;
    })[0];
  };

  if (partnerWinning) {
    // Partner is winning: never trump partner unless partner played very weak (< 10) in 2nd seat and 4th opponent isn't void
    if (nonTrumps.length > 0) {
      return pickSmartDiscard(nonTrumps);
    }
    return trumps[0];
  }

  // Opponent is winning and we are void: trump with lowest winning trump
  if (trumps.length > 0) {
    if (!trickIsTrumped) {
      return trumps[0];
    }
    const overTrumps = trumps.filter((c) => getRankValue(c.rank) > winnerVal);
    if (overTrumps.length > 0) {
      return overTrumps[0];
    }
  }

  if (nonTrumps.length > 0) {
    return pickSmartDiscard(nonTrumps);
  }
  return trumps[0];
}

export function evaluateHandEnd(
  usTricks: number,
  themTricks: number,
  hakem: PlayerSeat
): HandResult | null {
  if (usTricks < TRICKS_TO_WIN_HAND && themTricks < TRICKS_TO_WIN_HAND) {
    return null;
  }

  const winnerTeam: TeamId = usTricks >= TRICKS_TO_WIN_HAND ? 'us' : 'them';
  const loserTricks = winnerTeam === 'us' ? themTricks : usTricks;
  const hakemTeam = getTeamForSeat(hakem);

  const isKot = loserTricks === 0;
  const isHakemKot = isKot && winnerTeam !== hakemTeam;
  const pointsAwarded = isHakemKot ? 3 : isKot ? 2 : 1;

  const nextHakem =
    winnerTeam === hakemTeam ? hakem : getNextSeat(hakem);

  return {
    winnerTeam,
    usTricks,
    themTricks,
    pointsAwarded,
    isKot,
    isHakemKot,
    nextHakem,
  };
}
