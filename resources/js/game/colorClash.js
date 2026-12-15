// Color Clash: a colour-matching shedding card game (Crazy Eights family) for one
// human (seat 0) against three computer players. Pure functions, no Vue, so the
// rules can be checked straight from Node.
//
// Rule choices:
//  - Starting card: a Prism or Prism +4 is shuffled back in and another card is flipped.
//    Skip skips the first player, +2 makes the first player draw 2 and lose the turn,
//    Reverse flips the direction and the dealer (seat 3) plays first.
//  - Prism +4 is always playable (no "only when you hold no card of the colour" rule).
//  - Stacking: a +2 or Prism +4 doesn't hit at once. The next player may answer a +2
//    with a +2 or a Prism +4, and a Prism +4 with another Prism +4; the total passes on.
//    Whoever can't (or won't) answer draws the whole total and loses the turn.
//  - Last card!: a player may call it while holding 2 cards on their turn (before playing)
//    or right after playing down to 1 card. The call is open until the next player acts;
//    an uncalled last card can be caught (draw 2) until then.
//
// Every function that changes the game returns a new state; the old one is left alone.

export const COLORS = ['ember', 'tide', 'grove', 'spark'];
export const COLOR_INFO = {
    ember: { name: 'Ember', hex: '#ff5a2c' },
    tide: { name: 'Tide', hex: '#2f8cff' },
    grove: { name: 'Grove', hex: '#2bd67b' },
    spark: { name: 'Spark', hex: '#a45cff' },
};
export const PLAYERS = 4;
export const HAND_SIZE = 7;
export const DEALER = 3;
export const ACTIONS = ['skip', 'reverse', 'draw2'];
export const WILDS = ['prism', 'prism4'];

/** Small seeded random number generator step: returns [value 0..1, nextSeed]. */
function step(seed) {
    const a = (seed + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return [((t ^ (t >>> 14)) >>> 0) / 4294967296, a];
}
/** Random number from the state's own seed (advances it; use on a cloned state only). */
function rand(s) {
    const [v, next] = step(s.seed);
    s.seed = next;
    return v;
}
function shuffleInPlace(arr, s) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rand(s) * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

/** The 108-card deck, in order. Card: { id, color (null for Prism), kind, value }. */
export function makeDeck() {
    const deck = [];
    let id = 0;
    const add = (color, kind, value = null) => deck.push({ id: id++, color, kind, value });
    for (const c of COLORS) {
        add(c, 'num', 0);
        for (let n = 1; n <= 9; n++) {
            add(c, 'num', n);
            add(c, 'num', n);
        }
        for (const k of ACTIONS) {
            add(c, k);
            add(c, k);
        }
    }
    for (let i = 0; i < 4; i++) add(null, 'prism');
    for (let i = 0; i < 4; i++) add(null, 'prism4');
    return deck;
}

export const isWild = (card) => card.kind === 'prism' || card.kind === 'prism4';

/** Can `card` go on `top` when the colour in play is `activeColor`? */
export function isPlayable(card, top, activeColor) {
    if (isWild(card)) return true;
    if (!top) return true;
    if (card.color === activeColor) return true;
    if (card.kind === 'num') return top.kind === 'num' && top.value === card.value;
    return card.kind === top.kind;
}

/** Seat after `from`, `steps` places along the current direction. */
export function nextSeat(state, from = state.current, steps = 1) {
    const n = state.players.length;
    return (((from + state.direction * steps) % n) + n) % n;
}

export const topCard = (state) => state.discard[state.discard.length - 1];

function clone(s) {
    return {
        ...s,
        players: s.players.map((p) => ({ ...p, hand: p.hand.slice() })),
        draw: s.draw.slice(),
        discard: s.discard.slice(),
        declared: s.declared.slice(),
        pending: s.pending ? { ...s.pending } : null,
        stack: s.stack ? { ...s.stack } : null,
        last: null,
    };
}

/** Draw pile empty: shuffle every discard except the top card back in. */
function reshuffle(s) {
    if (s.discard.length <= 1) return false;
    const top = s.discard.pop();
    s.draw = shuffleInPlace(s.discard, s);
    s.discard = [top];
    s.reshuffles++;
    return true;
}
/** Move up to n cards from the draw pile to a hand; returns the cards drawn. */
function take(s, p, n) {
    const got = [];
    for (let i = 0; i < n; i++) {
        if (!s.draw.length && !reshuffle(s)) break;
        const c = s.draw.pop();
        s.players[p].hand.push(c);
        got.push(c);
    }
    if (got.length) s.declared[p] = false;
    return got;
}

/** The window for catching an uncalled last card closes once anyone else acts. */
function closeWindow(s, actor) {
    if (s.pending && s.pending.player !== actor) s.pending = null;
}

/**
 * Start a round. `seed` makes it repeatable. `names` are the four seat names.
 */
export function newGame(seed = (Math.random() * 2 ** 32) >>> 0, names = ['You', 'Blaze', 'Nimbus', 'Fern']) {
    const s = {
        seed: seed >>> 0,
        players: names.map((name, i) => ({ name, ai: i !== 0, hand: [] })),
        draw: [],
        discard: [],
        activeColor: null,
        direction: 1,
        current: 0,
        phase: 'play', // play | drawn (may play the drawn card or pass) | over
        drawnId: null,
        winner: null,
        declared: [false, false, false, false], // said "Last card!" ahead of playing
        pending: null, // { player, called } after someone plays down to 1 card
        stack: null, // { count, kind } while a +2 / Prism +4 chain waits on the current player
        reshuffles: 0,
        turn: 0,
        last: null, // what the latest action did, for the page's animations
    };
    s.draw = shuffleInPlace(makeDeck(), s);
    for (let r = 0; r < HAND_SIZE; r++) for (let p = 0; p < PLAYERS; p++) s.players[p].hand.push(s.draw.pop());

    // Flip a starting card; Prism cards go back into the pile.
    let first = s.draw.pop();
    while (isWild(first)) {
        s.draw.unshift(first);
        shuffleInPlace(s.draw, s);
        first = s.draw.pop();
    }
    s.discard.push(first);
    s.activeColor = first.color;
    s.current = (DEALER + 1) % PLAYERS;
    const start = { type: 'start', card: first, effect: first.kind === 'num' ? null : first.kind, victim: null, drawn: [] };
    if (first.kind === 'skip') {
        start.victim = s.current;
        s.current = nextSeat(s, s.current);
    } else if (first.kind === 'reverse') {
        s.direction = -1;
        s.current = DEALER;
    } else if (first.kind === 'draw2') {
        start.victim = s.current;
        start.drawn = take(s, s.current, 2);
        s.current = nextSeat(s, s.current);
    }
    s.last = start;
    return s;
}

/** Can `card` be stacked on a waiting +2 / Prism +4 chain? (+2 on +2, +4 on +2 or +4) */
export function canStack(card, stack) {
    if (!stack) return false;
    if (card.kind === 'prism4') return true;
    return card.kind === 'draw2' && stack.kind === 'draw2';
}

/** Ids of the cards seat `p` may play right now. */
export function legalCards(state, p) {
    if (state.phase === 'over' || state.current !== p) return [];
    const top = topCard(state);
    if (state.stack) return state.players[p].hand.filter((c) => canStack(c, state.stack)).map((c) => c.id);
    if (state.phase === 'drawn') {
        const c = state.players[p].hand.find((x) => x.id === state.drawnId);
        return c && isPlayable(c, top, state.activeColor) ? [c.id] : [];
    }
    return state.players[p].hand.filter((c) => isPlayable(c, top, state.activeColor)).map((c) => c.id);
}

/**
 * Seat `p` plays card `cardId` (with `color` for a Prism). Throws on an illegal play.
 */
export function applyPlay(state, p, cardId, color = null) {
    if (state.phase === 'over') throw new Error('Round is over');
    if (state.current !== p) throw new Error(`Not seat ${p}'s turn`);
    if (state.phase === 'drawn' && cardId !== state.drawnId) throw new Error('Only the drawn card may be played');
    const s = clone(state);
    const hand = s.players[p].hand;
    const at = hand.findIndex((c) => c.id === cardId);
    if (at < 0) throw new Error(`Seat ${p} does not hold card ${cardId}`);
    const card = hand[at];
    if (s.stack ? !canStack(card, s.stack) : !isPlayable(card, topCard(s), s.activeColor)) throw new Error('Card does not match');
    if (isWild(card) && !COLORS.includes(color)) throw new Error('Prism needs a colour');

    closeWindow(s, p);
    hand.splice(at, 1);
    s.discard.push(card);
    s.activeColor = isWild(card) ? color : card.color;
    s.phase = 'play';
    s.drawnId = null;
    s.turn++;
    const last = { type: 'play', player: p, card, color: s.activeColor, effect: card.kind === 'num' ? null : card.kind, victim: null, drawn: [] };
    s.last = last;

    if (hand.length === 0) {
        s.phase = 'over';
        s.winner = p;
        s.pending = null;
        s.stack = null;
        return s;
    }
    if (hand.length === 1) s.pending = { player: p, called: s.declared[p] };
    s.declared[p] = false;

    switch (card.kind) {
        case 'skip':
            last.victim = nextSeat(s, p);
            s.current = nextSeat(s, p, 2);
            break;
        case 'reverse':
            s.direction = -s.direction;
            s.current = nextSeat(s, p);
            break;
        case 'draw2':
        case 'prism4':
            // Passed on, not drawn yet: the next player may stack on it.
            s.stack = { count: (s.stack?.count ?? 0) + (card.kind === 'draw2' ? 2 : 4), kind: card.kind };
            last.victim = nextSeat(s, p);
            last.stack = s.stack.count;
            s.current = last.victim;
            break;
        default:
            s.current = nextSeat(s, p);
    }
    return s;
}

/**
 * Seat `p` draws one card on their turn. If it can be played, the phase becomes
 * 'drawn' (play it with applyPlay or keep it with passTurn); otherwise the turn ends.
 * With a +2 / +4 chain waiting, they draw the whole total instead and lose the turn.
 */
export function drawCard(state, p) {
    if (state.phase !== 'play') throw new Error('Cannot draw now');
    if (state.current !== p) throw new Error(`Not seat ${p}'s turn`);
    const s = clone(state);
    closeWindow(s, p);
    s.turn++;
    if (s.stack) {
        const count = s.stack.count;
        s.stack = null;
        s.last = { type: 'penalty', player: p, count, drawn: take(s, p, count) };
        s.current = nextSeat(s, p);
        return s;
    }
    const got = take(s, p, 1);
    s.last = { type: 'draw', player: p, drawn: got, playable: false };
    const c = got[0];
    if (c && isPlayable(c, topCard(s), s.activeColor)) {
        s.phase = 'drawn';
        s.drawnId = c.id;
        s.last.playable = true;
    } else {
        s.current = nextSeat(s, p);
    }
    return s;
}

/** Keep the drawn card and end the turn. */
export function passTurn(state, p) {
    if (state.phase !== 'drawn' || state.current !== p) throw new Error('Cannot pass now');
    const s = clone(state);
    s.phase = 'play';
    s.drawnId = null;
    s.current = nextSeat(s, p);
    s.last = { type: 'pass', player: p };
    return s;
}

/** Say "Last card!": right after playing down to 1, or ahead of time with 2 cards on your turn. */
export function callLastCard(state, p) {
    const s = clone(state);
    s.last = { type: 'call', player: p };
    if (s.pending && s.pending.player === p) s.pending.called = true;
    else if (s.current === p && s.phase !== 'over' && s.players[p].hand.length === 2) s.declared[p] = true;
    else return state;
    return s;
}

/** Can seat `p` say "Last card!" right now? */
export function canCallLastCard(state, p) {
    if (state.phase === 'over') return false;
    if (state.pending && state.pending.player === p) return !state.pending.called;
    return state.current === p && state.players[p].hand.length === 2 && !state.declared[p];
}

/** Someone caught seat `pending.player` without a call: they draw 2. */
export function catchLastCard(state, catcher) {
    const pd = state.pending;
    if (!pd || pd.called || pd.player === catcher || state.phase === 'over') return state;
    const s = clone(state);
    const drawn = take(s, pd.player, 2);
    s.pending = null;
    s.last = { type: 'caught', player: pd.player, catcher, drawn };
    return s;
}

/** The colour seat `p` holds most of (ties broken by the colour order), ignoring `except`. */
export function bestColor(hand, except = null) {
    const count = Object.fromEntries(COLORS.map((c) => [c, 0]));
    for (const c of hand) if (c.color && c.id !== except) count[c.color] += c.kind === 'num' ? 1 : 1.2;
    let best = null;
    for (const c of COLORS) if (best === null || count[c] > count[best]) best = c;
    return count[best] > 0 ? best : COLORS[hand.length % 4];
}

/**
 * Heuristic computer move for seat `p`:
 *   { action: 'play', cardId, color } | { action: 'draw' } | { action: 'pass' }
 * Prefers the current colour, keeps Prism cards for when nothing else fits, and
 * throws +2 / Skip / Prism +4 at the next player when that player is nearly out.
 */
export function aiChoose(state, p) {
    const hand = state.players[p].hand;
    const legal = legalCards(state, p);
    if (!legal.length) return { action: state.phase === 'drawn' ? 'pass' : 'draw' };

    const next = nextSeat(state, p);
    const nextCount = state.players[next].hand.length;
    const prevCount = state.players[nextSeat(state, p, -1)].hand.length;
    const danger = nextCount <= 2;
    const colorCount = (col, except) => hand.filter((c) => c.color === col && c.id !== except).length;

    let best = null;
    for (const id of legal) {
        const card = hand.find((c) => c.id === id);
        let score = 0;
        if (card.kind === 'num') score += 2 + card.value * 0.15;
        if (!isWild(card)) {
            if (card.color === state.activeColor) score += 10;
            else score += 4 + colorCount(card.color, card.id) * 1.5; // switching to a colour we hold
        }
        if (card.kind === 'skip') score += danger ? 25 : 3;
        if (card.kind === 'draw2') score += danger ? 30 : 4;
        if (card.kind === 'reverse') score += danger && prevCount > nextCount ? 22 : 2;
        if (card.kind === 'prism') score += hand.length <= 2 ? 6 : -12;
        if (card.kind === 'prism4') score += danger ? 32 : hand.length <= 2 ? 5 : -16;
        if (!best || score > best.score) best = { id, card, score };
    }
    // After a draw: keep a drawn Prism while the hand is still big.
    if (state.phase === 'drawn' && isWild(best.card) && hand.length > 4 && !danger) return { action: 'pass' };
    return { action: 'play', cardId: best.id, color: isWild(best.card) ? bestColor(hand, best.id) : null };
}

/** Total cards in the game (should always be 108). */
export const cardCount = (s) => s.draw.length + s.discard.length + s.players.reduce((n, p) => n + p.hand.length, 0);

export const describe = (card) => {
    if (!card) return '';
    const col = card.color ? COLOR_INFO[card.color].name + ' ' : '';
    const k = { num: String(card.value), skip: 'Skip', reverse: 'Reverse', draw2: '+2', prism: 'Prism', prism4: 'Prism +4' }[card.kind];
    return col + k;
};
