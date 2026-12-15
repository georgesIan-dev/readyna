// Pusoy adapter for the room server. Rules come from resources/js/game/pusoy.js.
//
// Moves over the wire: { type: 'play', cardIds: [...] } or { type: 'pass' }. Card ids are turned
// into the real card objects from the mover's hand here, so the rules always see real cards.
// Neither move holds a seat number, so rotating an action changes nothing.
import * as P from '../../resources/js/game/pusoy.js';
import { rot, rotArr, ids } from './common.js';

const N = P.PLAYERS;

export default {
    name: 'pusoy',
    seats: N,

    /** New round. The holder of 3♣ always leads, so the previous round doesn't matter. */
    newGame(prev, names) {
        const s = P.newGame(Date.now() ^ Math.floor(Math.random() * 1e9));
        return { ...s, names: [...names] };
    },

    over: (s) => s.over,
    setName: (s, seat, name) => (s.names[seat] = name),

    waitingOn: (s) => (s.over ? null : { seat: s.turn }),

    /** Apply one move from `seat`. Throws when it isn't legal. Returns the new state. */
    apply(s, seat, a) {
        if (s.over) throw new Error('The round is over.');
        if (s.turn !== seat) throw new Error('Not your turn.');
        if (a?.type === 'pass') return P.applyPass(s, seat);
        if (a?.type !== 'play') throw new Error('Unknown move.');
        if (!Array.isArray(a.cardIds) || !a.cardIds.length) throw new Error('Select cards to play.');
        if (a.cardIds.length > 5) throw new Error('At most 5 cards.');
        const hand = new Map(s.hands[seat].map((c) => [c.id, c]));
        const cards = a.cardIds.map((id) => hand.get(id));
        if (cards.some((c) => !c) || new Set(a.cardIds).size !== a.cardIds.length) throw new Error('Those cards are not in your hand.');
        return P.applyPlay(s, seat, cards);
    },

    aiMove(s, seat) {
        const a = P.aiChoose(s, seat);
        return a.type === 'pass' ? { type: 'pass' } : { type: 'play', cardIds: ids(a.cards) };
    },

    /** Other players' hands, until the round is over. */
    hiddenIds(s, viewer) {
        const out = new Set();
        if (!s.over) s.hands.forEach((h, i) => i !== viewer && ids(h).forEach((id) => out.add(id)));
        return out;
    },

    /** The state as seen from seat k (k becomes seat 0). Works on a copy. */
    rotate(s, k) {
        const r = (i) => rot(i, k, N);
        const v = structuredClone(s);
        v.hands = rotArr(v.hands, k);
        v.passed = rotArr(v.passed, k);
        if (v.names) v.names = rotArr(v.names, k);
        v.turn = r(v.turn);
        v.starter = r(v.starter);
        v.winner = r(v.winner);
        if (v.current) v.current = { ...v.current, player: r(v.current.player) };
        v.history = (v.history ?? []).map((e) => ({ ...e, player: r(e.player) }));
        return v;
    },

    rotateAction: (a) => a,
    unrotateAction: (a) => a,
};
