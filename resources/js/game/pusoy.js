// Pusoy Dos (Filipino "Big Two") rules and computer players. Pure functions, no Vue,
// so Node can import this file directly (shared helpers are imported relatively).
//
// House rules used here:
// - Card order: ranks 3 < 4 < ... < K < A < 2, then suits clubs < spades < hearts < diamonds.
// - 4 players, 13 cards each. The holder of 3♣ leads the first trick and must include 3♣.
// - Combinations: single, pair, triple, and five-card hands
//   (straight < flush < full house < four of a kind + kicker < straight flush).
// - Straights: five consecutive ranks in Pusoy order from 3-4-5-6-7 up to 10-J-Q-K-A.
//   A 2 can never be part of a straight, and straights don't wrap
//   (so J-Q-K-A-2, A-2-3-4-5 and 2-3-4-5-6 are all invalid). Compared by highest card.
// - Flushes: compared by suit first, then by the highest card, next highest, and so on.
// - Full house compares by its triple; four of a kind by its quad; straight flush like a straight.
// - Passing does not lock you out: a player who passed may play again later in the same trick.
//   When the other three players pass in a row, the last player to play leads a new trick.
// - The round ends as soon as one player empties their hand. Other places are ranked by
//   cards left (fewest first); ties go to whoever comes first in turn order after the winner.
import { makeDeck, mulberry32, shuffle, SUIT_SYMBOL } from './cards.js';

export const PUSOY_RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
export const PUSOY_SUITS = ['clubs', 'spades', 'hearts', 'diamonds'];
export const PLAYERS = 4;
export const THREE_CLUBS = '3C';
export const PLAYER_NAMES = ['You', 'Computer 1', 'Computer 2', 'Computer 3'];

const RANK_A = PUSOY_RANKS.indexOf('A');
const RANK_2 = PUSOY_RANKS.indexOf('2');

export const rankIndex = (rank) => PUSOY_RANKS.indexOf(rank);
export const suitIndex = (suit) => PUSOY_SUITS.indexOf(suit);
/** 0 (3♣) .. 51 (2♦). */
export const cardValue = (c) => rankIndex(c.rank) * 4 + suitIndex(c.suit);
export const compareCards = (a, b) => cardValue(a) - cardValue(b);
export const sortHand = (cards) => [...cards].sort(compareCards);
const label = (c) => `${c.rank}${SUIT_SYMBOL[c.suit]}`;

export const CATEGORY = { straight: 1, flush: 2, fullhouse: 3, quads: 4, straightflush: 5 };
const FIVE_BASE = 1e8; // five-card strength = category * FIVE_BASE + within-category value

const PLURAL = { J: 'Jacks', Q: 'Queens', K: 'Kings', A: 'Aces' };
const plural = (rank) => PLURAL[rank] ?? `${rank}s`;

function countRanks(sorted) {
    const m = new Map();
    for (const c of sorted) m.set(rankIndex(c.rank), (m.get(rankIndex(c.rank)) || 0) + 1);
    return m;
}

/**
 * Classify a set of cards. Returns null when it isn't a legal Pusoy combination, else
 * { type, size, category, strength, cards (sorted), high, name }. Two combos of the same
 * size compare by `strength` (a higher five-card category always has a higher strength).
 */
export function classify(cards) {
    if (!Array.isArray(cards) || ![1, 2, 3, 5].includes(cards.length)) return null;
    if (cards.some((c) => !c || rankIndex(c.rank) < 0 || suitIndex(c.suit) < 0)) return null;
    if (new Set(cards.map((c) => c.id)).size !== cards.length) return null;
    const s = sortHand(cards);
    const n = s.length;
    const high = s[n - 1];
    const top = cardValue(high);
    const mk = (type, category, strength) => {
        const combo = { type, size: n, category, strength, cards: s, high };
        combo.name = describe(combo);
        return combo;
    };
    if (n === 1) return mk('single', 0, top);
    if (n <= 3) return s.every((c) => c.rank === s[0].rank) ? mk(n === 2 ? 'pair' : 'triple', 0, top) : null;

    const ranks = s.map((c) => rankIndex(c.rank));
    const counts = countRanks(s);
    const flush = s.every((c) => c.suit === s[0].suit);
    const straight = counts.size === 5 && ranks[4] - ranks[0] === 4 && ranks[4] <= RANK_A;
    if (straight && flush) return mk('straightflush', CATEGORY.straightflush, CATEGORY.straightflush * FIVE_BASE + top);
    const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    if (groups[0][1] === 4) return mk('quads', CATEGORY.quads, CATEGORY.quads * FIVE_BASE + groups[0][0]);
    if (groups[0][1] === 3 && groups[1][1] === 2) return mk('fullhouse', CATEGORY.fullhouse, CATEGORY.fullhouse * FIVE_BASE + groups[0][0]);
    if (flush) {
        // suit first, then ranks from the highest down (base 13)
        let v = 0;
        for (let i = 4; i >= 0; i--) v = v * 13 + ranks[i];
        return mk('flush', CATEGORY.flush, CATEGORY.flush * FIVE_BASE + suitIndex(s[0].suit) * 13 ** 5 + v);
    }
    if (straight) return mk('straight', CATEGORY.straight, CATEGORY.straight * FIVE_BASE + top);
    return null;
}

/** Human-readable name of a classified combo, e.g. "Full house, 8s over 4s". */
export function describe(combo) {
    const s = combo.cards;
    const h = combo.high;
    switch (combo.type) {
        case 'single':
            return `Single ${label(h)}`;
        case 'pair':
            return `Pair of ${plural(h.rank)} (${label(h)} high)`;
        case 'triple':
            return `Three ${plural(h.rank)}`;
        case 'straight':
            return `Straight ${s[0].rank} to ${label(h)}`;
        case 'straightflush':
            return `Straight flush ${s[0].rank} to ${label(h)}`;
        case 'flush':
            return `Flush ${SUIT_SYMBOL[h.suit]}, ${h.rank} high`;
        case 'fullhouse':
        case 'quads': {
            const counts = countRanks(s);
            const big = [...counts.entries()].find(([, n]) => n >= 3)[0];
            const rest = s.filter((c) => rankIndex(c.rank) !== big);
            if (combo.type === 'quads') return `Four ${plural(PUSOY_RANKS[big])} + ${label(rest[0])}`;
            return `Full house, ${plural(PUSOY_RANKS[big])} over ${plural(rest[0].rank)}`;
        }
        default:
            return '';
    }
}

const asCombo = (x) => (x == null ? null : Array.isArray(x) ? classify(x) : x);

/** Does `play` (cards or combo) beat `current` (cards, combo, or null = free lead)? */
export function beats(play, current) {
    const p = asCombo(play);
    if (!p) return false;
    const c = asCombo(current);
    if (!c) return true;
    return p.size === c.size && p.strength > c.strength;
}

function choose(arr, k, start = 0, acc = [], out = []) {
    if (acc.length === k) {
        out.push([...acc]);
        return out;
    }
    for (let i = start; i <= arr.length - (k - acc.length); i++) {
        acc.push(arr[i]);
        choose(arr, k, i + 1, acc, out);
        acc.pop();
    }
    return out;
}

/** Every legal combination that can be made from a hand (sorted by size, then strength). */
export function allCombos(hand) {
    const s = sortHand(hand);
    const byRank = Array.from({ length: 13 }, () => []);
    const bySuit = Array.from({ length: 4 }, () => []);
    for (const c of s) {
        byRank[rankIndex(c.rank)].push(c);
        bySuit[suitIndex(c.suit)].push(c);
    }
    const sets = [];
    for (const c of s) sets.push([c]);
    for (const g of byRank) {
        if (g.length >= 2) sets.push(...choose(g, 2));
        if (g.length >= 3) sets.push(...choose(g, 3));
    }
    if (s.length >= 5) {
        // straights (and straight flushes): ranks r..r+4, top at most A
        for (let r = 0; r + 4 <= RANK_A; r++) {
            const groups = byRank.slice(r, r + 5);
            if (groups.some((g) => !g.length)) continue;
            let partial = [[]];
            for (const g of groups) partial = partial.flatMap((p) => g.map((c) => [...p, c]));
            sets.push(...partial);
        }
        for (const g of bySuit) if (g.length >= 5) sets.push(...choose(g, 5));
        for (let t = 0; t < 13; t++) {
            if (byRank[t].length < 3) continue;
            const triples = choose(byRank[t], 3);
            for (let p = 0; p < 13; p++) {
                if (p === t || byRank[p].length < 2) continue;
                const pairs = choose(byRank[p], 2);
                for (const a of triples) for (const b of pairs) sets.push([...a, ...b]);
            }
            if (byRank[t].length === 4) for (const k of s) if (rankIndex(k.rank) !== t) sets.push([...byRank[t], k]);
        }
    }
    const seen = new Set();
    const out = [];
    for (const set of sets) {
        const combo = classify(set);
        if (!combo) continue;
        const key = combo.cards.map((c) => c.id).join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(combo);
    }
    return out.sort((a, b) => a.size - b.size || a.strength - b.strength);
}

/**
 * Split a hand into combinations for display ("Arrange"): the fewest groups possible, ties going
 * to stronger five-card hands. Returns arrays of cards: five-card hands, then triples, pairs and
 * singles, each kind from low to high.
 */
export function arrangeHand(hand) {
    const s = sortHand(hand);
    const n = s.length;
    if (!n) return [];
    const index = new Map(s.map((c, i) => [c.id, i]));
    const byLow = Array.from({ length: n }, () => []);
    for (const combo of allCombos(s)) {
        if (combo.size === 1) continue;
        const mask = combo.cards.reduce((m, c) => m | (1 << index.get(c.id)), 0);
        byLow[index.get(combo.cards[0].id)].push({ combo, mask });
    }
    const memo = new Map();
    // cost: fewer groups first, then more five-card strength (category)
    const better = (a, b) => a.groups < b.groups || (a.groups === b.groups && a.cat > b.cat);
    const rec = (mask) => {
        if (!mask) return { groups: 0, cat: 0, picks: [] };
        if (memo.has(mask)) return memo.get(mask);
        let i = 0;
        while (!(mask & (1 << i))) i++;
        const r0 = rec(mask & ~(1 << i));
        let best = { groups: r0.groups + 1, cat: r0.cat, picks: [[s[i]], ...r0.picks] };
        for (const { combo, mask: m } of byLow[i]) {
            if ((m & mask) !== m) continue;
            const r = rec(mask & ~m);
            const cand = { groups: r.groups + 1, cat: r.cat + combo.category, picks: [combo.cards, ...r.picks] };
            if (better(cand, best)) best = cand;
        }
        memo.set(mask, best);
        return best;
    };
    const groups = rec((1 << n) - 1).picks;
    const order = (g) => (g.length === 5 ? 0 : g.length === 3 ? 1 : g.length === 2 ? 2 : 3);
    return groups.sort((a, b) => order(a) - order(b) || compareCards(a[a.length - 1], b[b.length - 1]));
}

/**
 * Legal plays from `hand` against `current` (cards/combo, or null for a free lead).
 * `mustInclude` is a card id that every play must contain (3♣ on the very first play).
 */
export function validPlays(hand, current = null, { mustInclude = null } = {}) {
    const cur = asCombo(current);
    return allCombos(hand).filter((c) => (!cur || (c.size === cur.size && c.strength > cur.strength)) && (!mustInclude || c.cards.some((k) => k.id === mustInclude)));
}

// ---------------------------------------------------------------- game state

/** Deal a new round. Same seed, same deal. */
export function newGame(seed = Date.now()) {
    const deck = shuffle(makeDeck(), mulberry32(seed));
    const hands = Array.from({ length: PLAYERS }, (_, i) => sortHand(deck.slice(i * 13, i * 13 + 13)));
    const starter = hands.findIndex((h) => h.some((c) => c.id === THREE_CLUBS));
    return {
        seed,
        hands,
        turn: starter,
        starter,
        current: null, // { player, cards, combo, move } of the play to beat, null = free lead
        passes: 0, // passes in a row since the last play
        passed: [false, false, false, false], // shows a "Pass" bubble for this trick
        firstPlay: true,
        trick: 1,
        moves: 0,
        played: [], // every card played so far, in order
        history: [], // { player, type: 'play' | 'pass', cards?, name? }
        winner: null,
        over: false,
    };
}

/** Is it legal for `player` to play `cards` now? Returns { ok, combo, reason }. */
export function checkPlay(state, player, cards) {
    const fail = (reason, combo = null) => ({ ok: false, combo, reason });
    if (state.over) return fail('The round is over.');
    if (state.turn !== player) return fail('Not your turn.');
    if (!cards?.length) return fail('Select cards to play.');
    const ids = new Set(state.hands[player].map((c) => c.id));
    if (cards.some((c) => !ids.has(c.id))) return fail('Those cards are not in your hand.');
    const combo = classify(cards);
    if (!combo) {
        if (cards.length === 4) return fail('4 cards is not a combination (use 4 of a kind + 1 card).');
        if (cards.length > 5) return fail('At most 5 cards.');
        if (cards.length === 2 || cards.length === 3) return fail(`Not a ${cards.length === 2 ? 'pair' : 'triple'}: ranks differ.`);
        return fail('Not a valid five-card hand.');
    }
    if (state.firstPlay && !combo.cards.some((c) => c.id === THREE_CLUBS)) return fail(`${combo.name}: the first play must include 3♣.`, combo);
    const cur = state.current?.combo;
    if (cur) {
        if (combo.size !== cur.size) return fail(`${combo.name}: must play ${cur.size} card${cur.size === 1 ? '' : 's'} to match the table.`, combo);
        if (combo.strength <= cur.strength) return fail(`${combo.name}: too low to beat ${cur.name}.`, combo);
    }
    return { ok: true, combo, reason: '' };
}

/** Play cards (throws if illegal). Returns a new state. */
export function applyPlay(state, player, cards) {
    const { ok, combo, reason } = checkPlay(state, player, cards);
    if (!ok) throw new Error(reason);
    const out = new Set(combo.cards.map((c) => c.id));
    const hands = state.hands.map((h, i) => (i === player ? h.filter((c) => !out.has(c.id)) : h));
    const passed = [...state.passed];
    passed[player] = false;
    const moves = state.moves + 1;
    const over = hands[player].length === 0;
    return {
        ...state,
        hands,
        current: { player, cards: combo.cards, combo, move: moves },
        passes: 0,
        passed,
        firstPlay: false,
        moves,
        played: [...state.played, ...combo.cards],
        history: [...state.history, { player, type: 'play', cards: combo.cards, name: combo.name }],
        turn: over ? player : (player + 1) % PLAYERS,
        winner: over ? player : null,
        over,
    };
}

/** Pass (not allowed when leading). Returns a new state. */
export function applyPass(state, player) {
    if (state.over) throw new Error('The round is over.');
    if (state.turn !== player) throw new Error('Not your turn.');
    if (!state.current) throw new Error('You must lead: passing is not allowed.');
    const passes = state.passes + 1;
    const history = [...state.history, { player, type: 'pass' }];
    if (passes >= PLAYERS - 1) {
        // everyone else passed: the last player to play leads a new trick
        return { ...state, current: null, passes: 0, passed: [false, false, false, false], trick: state.trick + 1, moves: state.moves + 1, history, turn: state.current.player };
    }
    const passed = [...state.passed];
    passed[player] = true;
    return { ...state, passes, passed, moves: state.moves + 1, history, turn: (player + 1) % PLAYERS };
}

/** Apply an action from aiChoose / hint: { type: 'play', cards } or { type: 'pass' }. */
export const applyAction = (state, player, action) => (action.type === 'pass' ? applyPass(state, player) : applyPlay(state, player, action.cards));

/** Final places: [{ player, place, cardsLeft }], winner first. */
export function placings(state) {
    const start = state.winner ?? 0;
    const order = Array.from({ length: PLAYERS }, (_, k) => (start + k) % PLAYERS);
    return order
        .map((player, seat) => ({ player, seat, cardsLeft: state.hands[player].length }))
        .sort((a, b) => a.cardsLeft - b.cardsLeft || a.seat - b.seat)
        .map((r, i) => ({ player: r.player, place: i + 1, cardsLeft: r.cardsLeft }));
}

// ---------------------------------------------------------------- computer players

const PASS = { type: 'pass' };
const playOf = (combo) => ({ type: 'play', cards: combo.cards, combo });
const has2 = (combo) => combo.cards.some((c) => rankIndex(c.rank) === RANK_2);

/** How much of the hand's structure this combo breaks (pairs/triples split up). */
function breakage(combo, counts) {
    let b = 0;
    const used = countRanks(combo.cards);
    for (const [r, n] of used) {
        const have = counts.get(r) || 0;
        if (n < have) b += have >= 2 && n === 1 ? 1 : 0.5;
    }
    return b;
}

function chooseLead(state, p, options, hand, minOpp) {
    const counts = countRanks(hand);
    const lowest = hand[0];
    const small = hand.length <= 6;
    const ok = (o) => small || !has2(o);
    // An opponent on one card: never hand them a free single if anything else works.
    if (minOpp === 1) {
        const multi = options.filter((o) => o.size > 1 && ok(o));
        if (multi.length) return playOf(multi.sort((a, b) => b.size - a.size || a.strength - b.strength)[0]);
        return playOf(options.filter((o) => o.size === 1).at(-1));
    }
    // Get rid of the lowest card, in the biggest sensible group that contains it.
    const withLow = options.filter((o) => o.cards.some((c) => c.id === lowest.id) && ok(o));
    const pick = (size) => withLow.filter((o) => o.size === size).sort((a, b) => breakage(a, counts) - breakage(b, counts) || a.strength - b.strength)[0];
    const five = pick(5);
    if (five && five.category <= CATEGORY.fullhouse) return playOf(five);
    const triple = pick(3);
    if (triple) return playOf(triple);
    const pair = pick(2);
    if (pair) return playOf(pair);
    // Lowest card is a loner: dump a cheap five-card hand first when one exists.
    if (!state.firstPlay) {
        const anyFive = options.filter((o) => o.size === 5 && ok(o) && o.category <= CATEGORY.fullhouse && o.high && rankIndex(o.high.rank) < RANK_A);
        if (anyFive.length && hand.length >= 8) return playOf(anyFive[0]);
    }
    return playOf(pick(1) ?? options[0]);
}

function chooseFollow(state, p, options, hand, minOpp) {
    const counts = countRanks(hand);
    const danger = minOpp <= 2 || (minOpp <= 3 && state.hands[state.current.player].length <= 3);
    const scored = options
        .map((o) => {
            let penalty = 0;
            if (!danger) {
                if (has2(o)) penalty += 2;
                penalty += breakage(o, counts);
                if (o.size === 5 && o.category >= CATEGORY.quads && state.current.combo.category < CATEGORY.fullhouse) penalty += 1;
            }
            return { o, penalty };
        })
        .sort((a, b) => a.penalty - b.penalty || a.o.strength - b.o.strength);
    const best = scored[0];
    if (danger) {
        // An opponent is nearly out: play high enough to be hard to beat.
        if (best.o.size === 1 && minOpp === 1) return playOf(options.at(-1));
        return playOf(best.o);
    }
    // Save 2s and don't wreck the hand when nobody is close to winning.
    if (best.penalty >= 2 && hand.length > 4) return PASS;
    if (best.penalty >= 1 && hand.length > 8 && best.o.size === 1) return PASS;
    return playOf(best.o);
}

/** The computer's move for `player`: { type: 'play', cards, combo } or { type: 'pass' }. */
export function aiChoose(state, player) {
    const hand = state.hands[player];
    const options = validPlays(hand, state.current?.combo ?? null, { mustInclude: state.firstPlay ? THREE_CLUBS : null });
    if (!options.length) return state.current ? PASS : playOf(classify([hand[0]]));
    const finisher = options.find((o) => o.size === hand.length);
    if (finisher) return playOf(finisher);
    const minOpp = Math.min(...[1, 2, 3].map((k) => state.hands[(player + k) % PLAYERS].length));
    return state.current ? chooseFollow(state, player, options, hand, minOpp) : chooseLead(state, player, options, hand, minOpp);
}

/** Hint for a human: the cheapest beating play when following, a sensible lead otherwise. */
export function hint(state, player) {
    if (state.current) return validPlays(state.hands[player], state.current.combo)[0] ?? null;
    return aiChoose(state, player).combo ?? null;
}
