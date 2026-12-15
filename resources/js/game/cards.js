// Standard 52-card deck helpers shared by the hidden card games (Tong-its, Pusoy).
// Pure functions, no Vue, so the game rules can be checked with Node.

export const SUITS = ['clubs', 'spades', 'hearts', 'diamonds'];
export const SUIT_SYMBOL = { clubs: '♣', spades: '♠', hearts: '♥', diamonds: '♦' };
export const RED_SUITS = new Set(['hearts', 'diamonds']);
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** Rank as a number: A = 1, 2..10, J = 11, Q = 12, K = 13. */
export const rankValue = (rank) => RANKS.indexOf(rank) + 1;

/** A fresh, ordered deck. Each card: { id: 'QH', rank: 'Q', suit: 'hearts' }. */
export function makeDeck() {
    const deck = [];
    for (const suit of SUITS) {
        for (const rank of RANKS) deck.push({ id: `${rank}${suit[0].toUpperCase()}`, rank, suit });
    }
    return deck;
}

/** Small seeded random number generator (same seed, same shuffle). */
export function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Fisher-Yates shuffle into a new array. `rand` defaults to Math.random. */
export function shuffle(cards, rand = Math.random) {
    const out = [...cards];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

export const cardLabel = (c) => `${c.rank}${SUIT_SYMBOL[c.suit]}`;

const RANK_NAME = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };
/** Spoken name of a card: "8 of Hearts", "Queen of Spades". */
export const cardName = (c) => `${RANK_NAME[c.rank] ?? c.rank} of ${c.suit[0].toUpperCase()}${c.suit.slice(1)}`;
