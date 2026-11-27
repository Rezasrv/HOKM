import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseBotCard,
  chooseBotHokm,
  createDeck,
  dealHandBatches,
  detectTrickVoids,
  evaluateHandEnd,
  generateHakemDealSequence,
  getLegalCards,
  getTrickWinner,
  isCardPlayable,
  shuffleDeck,
  sortHand,
} from './hokmEngine';
import type { Card, PlayerSeat, TrickCard } from './types';

function makeRng(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test('createDeck produces 52 unique cards across 4 suits', () => {
  const deck = createDeck();
  assert.equal(deck.length, 52);
  const uniqueIds = new Set(deck.map((c) => c.id));
  assert.equal(uniqueIds.size, 52);
});

test('generateHakemDealSequence stops on first Ace and assigns matching seat', () => {
  const deck = shuffleDeck(createDeck(), makeRng(7));
  const { steps, hakemSeat } = generateHakemDealSequence(deck);
  assert.ok(steps.length >= 1);
  const lastStep = steps[steps.length - 1];
  assert.equal(lastStep.card.rank, 'A');
  assert.equal(lastStep.seat, hakemSeat);
  for (let i = 0; i < steps.length - 1; i++) {
    assert.notEqual(steps[i].card.rank, 'A');
  }
});

test('dealHandBatches deals 5 + 4 + 4 = 13 unique cards per player (52 total)', () => {
  const deck = shuffleDeck(createDeck(), makeRng(123));
  const { firstFive, nextFour, lastFour, fullHands } = dealHandBatches(
    deck,
    'right'
  );
  const seats: PlayerSeat[] = ['bottom', 'right', 'top', 'left'];
  const allDealtIds = new Set<string>();

  for (const seat of seats) {
    assert.equal(firstFive[seat].length, 5);
    assert.equal(nextFour[seat].length, 4);
    assert.equal(lastFour[seat].length, 4);
    assert.equal(fullHands[seat].length, 13);
    for (const c of fullHands[seat]) {
      allDealtIds.add(c.id);
    }
  }
  assert.equal(allDealtIds.size, 52);
});

test('getLegalCards enforces follow-suit rule when player holds led suit', () => {
  const hand: Card[] = [
    { id: 'A_hearts', suit: 'hearts', rank: 'A' },
    { id: '5_hearts', suit: 'hearts', rank: '5' },
    { id: 'K_spades', suit: 'spades', rank: 'K' },
  ];

  const legalHearts = getLegalCards(hand, 'hearts');
  assert.equal(legalHearts.length, 2);
  assert.equal(isCardPlayable(hand[2], hand, 'hearts'), false);
  assert.equal(isCardPlayable(hand[0], hand, 'hearts'), true);

  // Void in clubs -> all cards are legal
  const legalClubs = getLegalCards(hand, 'clubs');
  assert.equal(legalClubs.length, 3);
});

test('getTrickWinner respects Hokm trump and led suit hierarchy', () => {
  const trick: TrickCard[] = [
    { seat: 'bottom', card: { id: 'A_hearts', suit: 'hearts', rank: 'A' } },
    { seat: 'right', card: { id: '2_spades', suit: 'spades', rank: '2' } },
    { seat: 'top', card: { id: 'K_diamonds', suit: 'diamonds', rank: 'K' } },
    { seat: 'left', card: { id: 'K_hearts', suit: 'hearts', rank: 'K' } },
  ];

  // With spades as Hokm, 2 of spades beats Ace of hearts
  const winnerWithSpades = getTrickWinner(trick, 'spades');
  assert.equal(winnerWithSpades?.seat, 'right');

  // With clubs as Hokm, Ace of hearts wins (K_diamonds is off-suit slough)
  const winnerWithClubs = getTrickWinner(trick, 'clubs');
  assert.equal(winnerWithClubs?.seat, 'bottom');
});

test('evaluateHandEnd calculates normal win, Kot (2 pts), Hakem Kot (3 pts), and Hakem rotation', () => {
  // Normal win by non-Hakem team -> 1 pt, Hakem rotates
  const normal = evaluateHandEnd(7, 3, 'right');
  assert.ok(normal);
  assert.equal(normal.winnerTeam, 'us');
  assert.equal(normal.pointsAwarded, 1);
  assert.equal(normal.isKot, false);
  assert.equal(normal.nextHakem, 'top');

  // Kot by Hakem team -> 2 pts, Hakem stays
  const kot = evaluateHandEnd(0, 7, 'right');
  assert.ok(kot);
  assert.equal(kot.winnerTeam, 'them');
  assert.equal(kot.pointsAwarded, 2);
  assert.equal(kot.isKot, true);
  assert.equal(kot.isHakemKot, false);
  assert.equal(kot.nextHakem, 'right');

  // Hakem Kot (non-Hakem team wins 7-0) -> 3 pts, Hakem rotates
  const hakemKot = evaluateHandEnd(7, 0, 'right');
  assert.ok(hakemKot);
  assert.equal(hakemKot.winnerTeam, 'us');
  assert.equal(hakemKot.pointsAwarded, 3);
  assert.equal(hakemKot.isKot, true);
  assert.equal(hakemKot.isHakemKot, true);
  assert.equal(hakemKot.nextHakem, 'top');
});

test('Bot AI picks valid Hokm and plays a full simulated 13-trick hand legally', () => {
  const deck = shuffleDeck(createDeck(), makeRng(999));
  const { firstFive, fullHands } = dealHandBatches(deck, 'bottom');
  const hokm = chooseBotHokm(firstFive.bottom);
  assert.ok(['spades', 'hearts', 'diamonds', 'clubs'].includes(hokm));

  const hands: Record<PlayerSeat, Card[]> = {
    bottom: [...fullHands.bottom],
    right: [...fullHands.right],
    top: [...fullHands.top],
    left: [...fullHands.left],
  };

  let leader: PlayerSeat = 'bottom';
  let usTricks = 0;
  let themTricks = 0;
  const played: Card[] = [];

  for (let t = 0; t < 13; t++) {
    const trick: TrickCard[] = [];
    const order: PlayerSeat[] = [
      leader,
      leader === 'bottom'
        ? 'right'
        : leader === 'right'
          ? 'top'
          : leader === 'top'
            ? 'left'
            : 'bottom',
      leader === 'bottom'
        ? 'top'
        : leader === 'right'
          ? 'left'
          : leader === 'top'
            ? 'bottom'
            : 'right',
      leader === 'bottom'
        ? 'left'
        : leader === 'right'
          ? 'bottom'
          : leader === 'top'
            ? 'right'
            : 'top',
    ];

    for (const seat of order) {
      const card = chooseBotCard(hands[seat], trick, hokm, seat, played);
      const ledSuit = trick.length > 0 ? trick[0].card.suit : null;
      assert.equal(isCardPlayable(card, hands[seat], ledSuit), true);
      hands[seat] = hands[seat].filter((c) => c.id !== card.id);
      trick.push({ seat, card });
      played.push(card);
    }

    const winner = getTrickWinner(trick, hokm)!;
    leader = winner.seat;
    if (winner.seat === 'bottom' || winner.seat === 'top') {
      usTricks++;
    } else {
      themTricks++;
    }
  }

  assert.equal(usTricks + themTricks, 13);
  assert.equal(sortHand(hands.bottom).length, 0);
});

test('Upgraded Bot AI ducks when partner leads Ace and wins cheaply in 4th seat', () => {
  // Partner ('top') played Ace of hearts; 'bottom' (us) holds K and 3 of hearts -> must duck with 3
  const trickPartnerAce: TrickCard[] = [
    { seat: 'top', card: { id: 'A_hearts', suit: 'hearts', rank: 'A' } },
    { seat: 'left', card: { id: '9_hearts', suit: 'hearts', rank: '9' } },
  ];
  const hand1: Card[] = [
    { id: 'K_hearts', suit: 'hearts', rank: 'K' },
    { id: '3_hearts', suit: 'hearts', rank: '3' },
  ];
  const pick1 = chooseBotCard(hand1, trickPartnerAce, 'spades', 'bottom', []);
  assert.equal(pick1.id, '3_hearts');

  // 4th seat ('left'): opponent 'top' winning with 8 of clubs; 'left' holds 9 and Ace -> must win cheaply with 9
  const trick4thSeat: TrickCard[] = [
    { seat: 'right', card: { id: '4_clubs', suit: 'clubs', rank: '4' } },
    { seat: 'top', card: { id: '8_clubs', suit: 'clubs', rank: '8' } },
    { seat: 'bottom', card: { id: '5_clubs', suit: 'clubs', rank: '5' } },
  ];
  const hand2: Card[] = [
    { id: 'A_clubs', suit: 'clubs', rank: 'A' },
    { id: '9_clubs', suit: 'clubs', rank: '9' },
    { id: '2_clubs', suit: 'clubs', rank: '2' },
  ];
  const pick2 = chooseBotCard(hand2, trick4thSeat, 'spades', 'left', []);
  assert.equal(pick2.id, '9_clubs');
});

import { PERSIAN_NAMES, pickThreePlayerNames } from './persianNames';

test('PERSIAN_NAMES contains 100 unique Iranian names and picks 3 distinct names', () => {
  assert.equal(PERSIAN_NAMES.length, 100);
  const unique = new Set(PERSIAN_NAMES);
  assert.equal(unique.size, 100);

  const picked = pickThreePlayerNames(makeRng(1234));
  const pickedSet = new Set([picked.top, picked.right, picked.left]);
  assert.equal(pickedSet.size, 3);
  for (const name of pickedSet) {
    assert.ok(unique.has(name));
  }
});

test('Expert AI conserves touching honors, avoids opponent voids, and plays 2nd-hand low behind unplayed Ace', () => {
  // 1. Touching honors: holding A and K of hearts, lead K instead of A
  const handAK: Card[] = [
    { id: 'A_hearts', suit: 'hearts', rank: 'A' },
    { id: 'K_hearts', suit: 'hearts', rank: 'K' },
    { id: '4_clubs', suit: 'clubs', rank: '4' },
  ];
  const leadAK = chooseBotCard(handAK, [], 'spades', 'right', []);
  assert.equal(leadAK.id, 'K_hearts');

  // 2. Avoid leading a side Ace if an opponent is known void in that suit and still has trumps
  const handTwoAces: Card[] = [
    { id: 'A_hearts', suit: 'hearts', rank: 'A' },
    { id: 'A_diamonds', suit: 'diamonds', rank: 'A' },
    { id: '6_clubs', suit: 'clubs', rank: '6' },
  ];
  const safeLead = chooseBotCard(handTwoAces, [], 'spades', 'right', [], {
    bottom: ['hearts'],
  });
  assert.equal(safeLead.id, 'A_diamonds');

  // 3. 2nd-hand low: opponent led 7 of clubs, bot holds K and 3 of clubs while Ace is unplayed -> play 3
  const trick2nd: TrickCard[] = [
    { seat: 'bottom', card: { id: '7_clubs', suit: 'clubs', rank: '7' } },
  ];
  const handK3: Card[] = [
    { id: 'K_clubs', suit: 'clubs', rank: 'K' },
    { id: '3_clubs', suit: 'clubs', rank: '3' },
  ];
  const pick2nd = chooseBotCard(handK3, trick2nd, 'spades', 'right', []);
  assert.equal(pick2nd.id, '3_clubs');

  // 4. detectTrickVoids detects seats failing to follow led suit
  const voids = detectTrickVoids([
    { seat: 'bottom', card: { id: 'A_hearts', suit: 'hearts', rank: 'A' } },
    { seat: 'right', card: { id: '4_spades', suit: 'spades', rank: '4' } },
    { seat: 'top', card: { id: '7_hearts', suit: 'hearts', rank: '7' } },
  ]);
  assert.deepEqual(voids, [{ seat: 'right', suit: 'hearts' }]);
});
