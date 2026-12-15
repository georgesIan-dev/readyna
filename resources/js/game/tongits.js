// Tong-its (Filipino rummy) for 3 players: you (player 0) + two computer players.
// Pure rules and computer-player logic, no Vue, so Node can import this file directly.
//
// Rules as implemented:
// - 52 cards. The dealer gets 13, the others 12; the rest is the face-down stock.
//   The dealer's first turn skips the draw: expose melds if wanted, then discard.
// - Melds: a set (3-4 cards of one rank) or a run (3+ consecutive cards of one suit, A low only).
// - Turn: draw the top stock card OR take the top discard (only if it melds at once with cards
//   in hand; that meld is exposed right away), then optionally expose melds and lay cards off
//   ("sapaw") on any exposed meld, then discard one card.
// - Tong-its: a hand that becomes empty (by melding, laying off or discarding the last card) wins.
// - Stock-out: after a discard leaves the stock empty, the lowest hand among players with at least
//   one exposed meld wins. Ties: the player whose discard ended the round, then the next players in
//   turn order. If nobody has a meld the round is void (no winner).
// - Draw call: at the start of a turn, before drawing, a player with an exposed meld whose melds
//   were not laid off on by an opponent since their last turn may call Draw. The others fight or
//   fold (no meld = must fold). Nobody fights: the caller wins. Otherwise the lowest hand among the
//   caller and the fighters wins. If two or more of them share the lowest points, the round is a
//   tie (no winner).
// - Points: A = 1, 2-10 face value, J/Q/K = 10. A hand scores only its deadwood: sets and runs
//   still held in the hand (not exposed) count 0, using the best arrangement of the hand.

import { makeDeck, shuffle, rankValue, SUIT_SYMBOL, mulberry32 } from './cards.js';

export const PLAYER_NAMES = ['You', 'Computer 1', 'Computer 2'];
export const HUMAN = 0;

export const cardPoints = (c) => Math.min(10, rankValue(c.rank));
export const handPoints = (hand) => hand.reduce((s, c) => s + cardPoints(c), 0);
export const label = (c) => `${c.rank}${SUIT_SYMBOL[c.suit]}`;
export const labels = (cards) => cards.map(label).join(' ');
const next = (p) => (p + 1) % 3;

// ---------------------------------------------------------------- melds

export function isSet(cards) {
    if (cards.length < 3 || cards.length > 4) return false;
    if (!cards.every((c) => c.rank === cards[0].rank)) return false;
    return new Set(cards.map((c) => c.suit)).size === cards.length;
}

export function isRun(cards) {
    if (cards.length < 3) return false;
    if (!cards.every((c) => c.suit === cards[0].suit)) return false;
    const v = cards.map((c) => rankValue(c.rank)).sort((a, b) => a - b);
    for (let i = 1; i < v.length; i++) if (v[i] !== v[i - 1] + 1) return false;
    return true;
}

export const isMeld = (cards) => isSet(cards) || isRun(cards);

const SUIT_ORDER = { clubs: 0, spades: 1, hearts: 2, diamonds: 3 };
export const byRank = (a, b) => rankValue(a.rank) - rankValue(b.rank) || SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
export const bySuit = (a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || rankValue(a.rank) - rankValue(b.rank);
export const sortMeld = (cards) => [...cards].sort(byRank);

/** Can `card` be laid off (sapaw) on `meld` (a meld object or an array of cards)? */
export function canLayOff(card, meld) {
    const cards = Array.isArray(meld) ? meld : meld.cards;
    if (cards.some((c) => c.id === card.id)) return false;
    return isMeld([...cards, card]);
}

/** Every meld that can be made from the hand (overlapping), as arrays of cards. */
export function findMelds(hand) {
    const out = [];
    const ranks = {};
    const suits = {};
    for (const c of hand) {
        (ranks[c.rank] ??= []).push(c);
        (suits[c.suit] ??= []).push(c);
    }
    for (const g of Object.values(ranks)) {
        if (g.length < 3) continue;
        if (g.length === 4) {
            out.push([...g]);
            for (let skip = 0; skip < 4; skip++) out.push(g.filter((_, i) => i !== skip));
        } else out.push([...g]);
    }
    for (const g of Object.values(suits)) {
        const s = [...g].sort(byRank);
        let start = 0;
        for (let i = 1; i <= s.length; i++) {
            if (i < s.length && rankValue(s[i].rank) === rankValue(s[i - 1].rank) + 1) continue;
            // s[start..i-1] is a maximal chain
            for (let a = start; a < i; a++) for (let b = a + 2; b < i; b++) out.push(s.slice(a, b + 1));
            start = i;
        }
    }
    return out;
}

/**
 * Best way to arrange a hand into disjoint melds, keeping the fewest deadwood points.
 * Returns { melds: Card[][], deadwood: Card[], points }.
 */
export function bestMeldSet(hand) {
    const n = hand.length;
    const index = new Map(hand.map((c, i) => [c.id, i]));
    const masks = findMelds(hand).map((m) => ({ cards: m, mask: m.reduce((s, c) => s | (1 << index.get(c.id)), 0) }));
    const pts = hand.map(cardPoints);
    const memo = new Map();
    const rec = (mask) => {
        if (mask === 0) return { dead: 0, cnt: 0, melds: [] };
        if (memo.has(mask)) return memo.get(mask);
        let i = 0;
        while (!(mask & (1 << i))) i++;
        const r0 = rec(mask & ~(1 << i));
        let best = { dead: r0.dead + pts[i], cnt: r0.cnt + 1, melds: r0.melds };
        for (const m of masks) {
            if (!(m.mask & (1 << i)) || (m.mask & mask) !== m.mask) continue;
            const r = rec(mask & ~m.mask);
            if (r.dead < best.dead || (r.dead === best.dead && r.cnt < best.cnt)) best = { dead: r.dead, cnt: r.cnt, melds: [m.cards, ...r.melds] };
        }
        memo.set(mask, best);
        return best;
    };
    const r = rec(n ? (1 << n) - 1 : 0);
    const used = new Set(r.melds.flat().map((c) => c.id));
    return { melds: r.melds.map(sortMeld), deadwood: hand.filter((c) => !used.has(c.id)), points: r.dead };
}

/** A hand's score: points of the cards left after taking out its best sets and runs. */
export const deadwoodPoints = (hand) => bestMeldSet(hand).points;

// ---------------------------------------------------------------- game state

/**
 * New round. `seed` (optional) makes the shuffle repeatable; `dealer` starts (13 cards, no draw).
 * phase: 'draw' (turn start) | 'play' (expose / sapaw / discard) | 'drawCall' (others answer) | 'over'.
 */
export function newGame({ seed, dealer = 0 } = {}) {
    const rand = seed == null ? Math.random : mulberry32(seed);
    const stock = shuffle(makeDeck(), rand);
    const players = PLAYER_NAMES.map((name, i) => ({ name, human: i === HUMAN, hand: [], melds: [], sapawed: false }));
    for (let r = 0; r < 12; r++) for (let k = 0; k < 3; k++) players[(dealer + k) % 3].hand.push(stock.pop());
    players[dealer].hand.push(stock.pop());
    return { players, stock, discard: [], dealer, current: dealer, phase: 'play', turn: 1, nextMeldId: 1, drawCall: null, result: null, log: [] };
}

/**
 * Card history of the round: every card that went face up on the table, oldest first.
 * Entry: { n, turn, player, type: 'discard' | 'take' | 'expose' | 'sapaw', cards, owner? }
 * ('take' = took the top discard and exposed it with `cards`; 'sapaw' = laid off on `owner`'s meld).
 */
function record(s, type, cards, extra = {}) {
    const log = (s.log ??= []);
    log.push({ n: log.length + 1, turn: s.turn, player: s.current, type, cards: [...cards], ...extra });
}

export const topDiscard = (s) => s.discard[s.discard.length - 1] ?? null;
export const totalCards = (s) =>
    s.stock.length + s.discard.length + s.players.reduce((n, p) => n + p.hand.length + p.melds.reduce((m, x) => m + x.cards.length, 0), 0);

function fail(msg) {
    throw new Error(`Tong-its: ${msg}`);
}
function needPhase(s, phase) {
    if (s.phase !== phase) fail(`expected phase ${phase}, got ${s.phase}`);
}
function handCards(s, p, ids) {
    const hand = s.players[p].hand;
    const cards = ids.map((id) => hand.find((c) => c.id === id) ?? fail(`card ${id} not in hand`));
    if (new Set(ids).size !== ids.length) fail('duplicate card');
    return cards;
}
function removeFromHand(s, p, ids) {
    const set = new Set(ids);
    s.players[p].hand = s.players[p].hand.filter((c) => !set.has(c.id));
}
function addMeld(s, p, cards) {
    const meld = { id: s.nextMeldId++, owner: p, cards: sortMeld(cards) };
    s.players[p].melds.push(meld);
    return meld;
}
function finish(s, winner, reason, extra = {}) {
    s.phase = 'over';
    s.result = { winner, reason, points: s.players.map((p) => deadwoodPoints(p.hand)), ...extra };
}
function checkTongits(s) {
    if (s.players[s.current].hand.length === 0) finish(s, s.current, 'tongits');
}

export function drawStock(s) {
    needPhase(s, 'draw');
    if (!s.stock.length) fail('stock is empty');
    const c = s.stock.pop();
    s.players[s.current].hand.push(c);
    s.phase = 'play';
    return c;
}

/** Ways the top discard melds with the current player's hand: arrays of hand card ids. */
export function discardOptions(s, p = s.current) {
    const top = topDiscard(s);
    if (!top) return [];
    return findMelds([...s.players[p].hand, top])
        .filter((m) => m.some((c) => c.id === top.id))
        .map((m) => m.filter((c) => c.id !== top.id).map((c) => c.id));
}

export function canTakeDiscard(s, ids) {
    const top = topDiscard(s);
    if (s.phase !== 'draw' || !top || !ids?.length) return false;
    const hand = s.players[s.current].hand;
    const cards = ids.map((id) => hand.find((c) => c.id === id));
    if (cards.some((c) => !c) || new Set(ids).size !== ids.length) return false;
    return isMeld([...cards, top]);
}

export function takeDiscard(s, ids) {
    if (!canTakeDiscard(s, ids)) fail('cannot take the discard with those cards');
    const cards = handCards(s, s.current, ids);
    const top = s.discard.pop();
    removeFromHand(s, s.current, ids);
    const meld = addMeld(s, s.current, [...cards, top]);
    record(s, 'take', meld.cards, { taken: top });
    s.phase = 'play';
    checkTongits(s);
    return meld;
}

export function canExpose(s, ids) {
    if (s.phase !== 'play' || !ids?.length) return false;
    const hand = s.players[s.current].hand;
    const cards = ids.map((id) => hand.find((c) => c.id === id));
    return cards.every(Boolean) && new Set(ids).size === ids.length && isMeld(cards);
}

export function exposeMeld(s, ids) {
    if (!canExpose(s, ids)) fail('not a valid meld');
    const cards = handCards(s, s.current, ids);
    removeFromHand(s, s.current, ids);
    const meld = addMeld(s, s.current, cards);
    record(s, 'expose', meld.cards);
    checkTongits(s);
    return meld;
}

export const allMelds = (s) => s.players.flatMap((p) => p.melds);

/** Melds the given hand card can be laid off on: [{ owner, meldId }]. */
export function layOffTargets(s, cardId, p = s.current) {
    const card = s.players[p].hand.find((c) => c.id === cardId);
    if (!card) return [];
    return allMelds(s)
        .filter((m) => canLayOff(card, m))
        .map((m) => ({ owner: m.owner, meldId: m.id }));
}

export function layOff(s, cardId, owner, meldId) {
    needPhase(s, 'play');
    const [card] = handCards(s, s.current, [cardId]);
    const meld = s.players[owner]?.melds.find((m) => m.id === meldId) ?? fail('no such meld');
    if (!canLayOff(card, meld)) fail('card does not fit that meld');
    removeFromHand(s, s.current, [cardId]);
    meld.cards = sortMeld([...meld.cards, card]);
    if (owner !== s.current) s.players[owner].sapawed = true;
    record(s, 'sapaw', [card], { owner });
    checkTongits(s);
}

export function discard(s, cardId) {
    needPhase(s, 'play');
    const [card] = handCards(s, s.current, [cardId]);
    removeFromHand(s, s.current, [cardId]);
    s.discard.push(card);
    record(s, 'discard', [card]);
    const P = s.players[s.current];
    P.sapawed = false; // the "since their last turn" window starts again
    if (P.hand.length === 0) return finish(s, s.current, 'tongits');
    if (s.stock.length === 0) return stockOut(s);
    s.current = next(s.current);
    s.phase = 'draw';
    s.turn++;
}

function stockOut(s) {
    const order = [s.current, next(s.current), next(next(s.current))];
    const eligible = order.filter((i) => s.players[i].melds.length > 0);
    if (!eligible.length) return finish(s, null, 'stock', { void: true });
    const pts = eligible.map((i) => deadwoodPoints(s.players[i].hand));
    const min = Math.min(...pts);
    finish(s, eligible[pts.indexOf(min)], 'stock');
}

export function canCallDraw(s, p = s.current) {
    const P = s.players[p];
    return s.phase === 'draw' && s.current === p && P.melds.length > 0 && !P.sapawed;
}

export function callDraw(s) {
    if (!canCallDraw(s)) fail('cannot call Draw now');
    const caller = s.current;
    const responses = s.players.map((P, i) => (i === caller ? 'caller' : P.melds.length ? null : 'fold'));
    s.phase = 'drawCall';
    s.drawCall = { caller, responses };
    if (!pendingResponders(s).length) resolveDraw(s);
}

/** Players who still have to answer a Draw call (in turn order from the caller). */
export function pendingResponders(s) {
    if (s.phase !== 'drawCall') return [];
    const c = s.drawCall.caller;
    return [next(c), next(next(c))].filter((i) => s.drawCall.responses[i] === null);
}

export function respondDraw(s, p, fight) {
    needPhase(s, 'drawCall');
    if (s.drawCall.responses[p] !== null) fail('player already answered');
    s.drawCall.responses[p] = fight && s.players[p].melds.length ? 'fight' : 'fold';
    if (!pendingResponders(s).length) resolveDraw(s);
}

function resolveDraw(s) {
    const { caller, responses } = s.drawCall;
    const fighters = [next(caller), next(next(caller))].filter((i) => responses[i] === 'fight');
    const contest = [caller, ...fighters];
    const pts = contest.map((i) => deadwoodPoints(s.players[i].hand));
    const min = Math.min(...pts);
    const tied = contest.filter((_, k) => pts[k] === min);
    // Two or more players share the lowest hand: the round is a tie, nobody wins.
    if (tied.length > 1) return finish(s, null, 'draw', { caller, fighters, tie: true, tied });
    finish(s, tied[0], 'draw', { caller, fighters });
}

/** Apply one action object (as returned by aiTakeTurn) to the state. */
export function applyAction(s, a) {
    switch (a.type) {
        case 'drawStock':
            return drawStock(s);
        case 'takeDiscard':
            return takeDiscard(s, a.cardIds);
        case 'expose':
            return exposeMeld(s, a.cardIds);
        case 'layOff':
            return layOff(s, a.cardId, a.owner, a.meldId);
        case 'discard':
            return discard(s, a.cardId);
        case 'callDraw':
            return callDraw(s);
        default:
            fail(`unknown action ${a.type}`);
    }
}

/** Human-readable caption for an action (call before applying it, so the cards are still found). */
export function describeAction(s, a) {
    const who = s.players[s.current].name;
    const find = (id) => s.players[s.current].hand.find((c) => c.id === id);
    switch (a.type) {
        case 'drawStock':
            return `${who} draw${who === 'You' ? '' : 's'} from the stock`;
        case 'takeDiscard': {
            const top = topDiscard(s);
            return `${who} take${who === 'You' ? '' : 's'} the ${label(top)} and expose${who === 'You' ? '' : 's'} ${labels(sortMeld([...a.cardIds.map(find), top]))}`;
        }
        case 'expose':
            return `${who} expose${who === 'You' ? '' : 's'} ${labels(sortMeld(a.cardIds.map(find)))}`;
        case 'layOff': {
            const owner = a.owner === s.current ? (who === 'You' ? 'your' : 'their') : a.owner === HUMAN ? 'your' : `${s.players[a.owner].name}'s`;
            return `${who} lay${who === 'You' ? '' : 's'} ${label(find(a.cardId))} on ${owner} meld (sapaw)`;
        }
        case 'discard':
            return `${who} discard${who === 'You' ? '' : 's'} ${label(find(a.cardId))}`;
        case 'callDraw':
            return `${who} call${who === 'You' ? '' : 's'} Draw!`;
        default:
            return '';
    }
}

// ---------------------------------------------------------------- computer players

const clone = (s) => JSON.parse(JSON.stringify(s));
export const DRAW_CALL_MAX = 4;

/** How "worth keeping" a card is: pairs and near-runs count. Higher score = better to discard. */
function discardScore(card, hand) {
    let keep = 0;
    const v = rankValue(card.rank);
    for (const o of hand) {
        if (o.id === card.id) continue;
        if (o.rank === card.rank) keep += 6;
        else if (o.suit === card.suit) {
            const d = Math.abs(rankValue(o.rank) - v);
            if (d === 1) keep += 5;
            else if (d === 2) keep += 2;
        }
    }
    return cardPoints(card) * 1.2 - keep + v * 0.01;
}

export function aiChooseDiscard(hand) {
    let best = hand[0];
    let bestScore = -Infinity;
    for (const c of hand) {
        const sc = discardScore(c, hand);
        if (sc > bestScore) [best, bestScore] = [c, sc];
    }
    return best;
}

export function aiShouldCallDraw(s, p) {
    if (!canCallDraw(s, p)) return false;
    const pts = deadwoodPoints(s.players[p].hand);
    return pts <= DRAW_CALL_MAX || (s.stock.length <= 3 && pts <= 8);
}

/** Fight or fold when someone else calls Draw. */
export function aiRespondDraw(s, p) {
    const P = s.players[p];
    if (!P.melds.length) return false;
    const pts = deadwoodPoints(P.hand);
    const callerCards = s.players[s.drawCall.caller].hand.length;
    // A caller with few cards is likely very low; with many cards less so.
    return pts <= 6 || (pts <= 12 && callerCards >= 3) || (pts <= 18 && callerCards >= 6);
}

/**
 * Plan a whole computer turn. Works on a copy of the state and returns the list of actions
 * (apply them one by one with applyAction to animate). A 'callDraw' action ends the list:
 * the page then collects answers with respondDraw.
 */
export function aiTakeTurn(state, p = state.current) {
    if (state.current !== p) fail('not this player’s turn');
    const s = clone(state);
    const actions = [];
    const act = (a) => {
        applyAction(s, a);
        actions.push(a);
        return s.phase !== 'over';
    };
    const P = () => s.players[p];

    if (s.phase === 'draw') {
        if (aiShouldCallDraw(s, p)) return [{ type: 'callDraw' }];
        const opts = discardOptions(s, p);
        let pick = null;
        if (opts.length) {
            const now = bestMeldSet(P().hand).points;
            let bestPts = Infinity;
            for (const ids of opts) {
                const rest = P().hand.filter((c) => !ids.includes(c.id));
                const pts = bestMeldSet(rest).points;
                if (pts < bestPts) [pick, bestPts] = [ids, pts];
            }
            if (bestPts > now) pick = null; // would break better melds
        }
        if (!act(pick ? { type: 'takeDiscard', cardIds: pick } : { type: 'drawStock' })) return actions;
    }
    if (s.phase !== 'play') return actions;

    // Expose every meld of the best arrangement.
    for (const m of bestMeldSet(P().hand).melds) if (!act({ type: 'expose', cardIds: m.map((c) => c.id) })) return actions;

    // Sapaw whatever fits, highest cards first, opponents' melds first.
    for (;;) {
        const hand = [...P().hand].sort((a, b) => cardPoints(b) - cardPoints(a));
        let move = null;
        for (const c of hand) {
            const t = layOffTargets(s, c.id, p).sort((a, b) => (a.owner === p) - (b.owner === p));
            if (t.length) {
                move = { type: 'layOff', cardId: c.id, owner: t[0].owner, meldId: t[0].meldId };
                break;
            }
        }
        if (!move) break;
        if (!act(move)) return actions;
    }

    act({ type: 'discard', cardId: aiChooseDiscard(P().hand).id });
    return actions;
}
