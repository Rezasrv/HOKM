export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export type Rank =
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'A';

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
}

export type PlayerSeat = 'bottom' | 'right' | 'top' | 'left';

export type TeamId = 'us' | 'them';

export interface PlayerInfo {
  seat: PlayerSeat;
  name: string;
  team: TeamId;
  isHuman: boolean;
}

export interface TrickCard {
  seat: PlayerSeat;
  card: Card;
}

export type GameSpeed = 1 | 2 | 3 | 4 | 5;

export interface GameSettings {
  speed: GameSpeed;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  cardBackId: string;
  carpetId: string;
}

export type RoundPhase =
  | 'DEALING_HAKEM'
  | 'HAKEM_FOUND'
  | 'DEALING_5'
  | 'CHOOSING_HOKM'
  | 'DEALING_8'
  | 'PLAYING_TRICK'
  | 'TRICK_COMPLETE'
  | 'HAND_COMPLETE'
  | 'MATCH_COMPLETE';

export interface HandResult {
  winnerTeam: TeamId;
  usTricks: number;
  themTricks: number;
  pointsAwarded: number;
  isKot: boolean;
  isHakemKot: boolean;
  nextHakem: PlayerSeat;
}

export interface SavedMatchState {
  version: number;
  savedAt: number;
  targetScore: number;
  usScore: number;
  themScore: number;
  handNumber: number;
  hakem: PlayerSeat;
  hokm: Suit | null;
  phase: RoundPhase;
  currentTurn: PlayerSeat;
  playerNames?: Record<PlayerSeat, string>;
  hands: Record<PlayerSeat, Card[]>;
  currentTrick: TrickCard[];
  playedCards: Card[];
  usTricks: number;
  themTricks: number;
  lastTrickWinner: PlayerSeat | null;
}
