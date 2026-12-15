// Color Clash adapter for the room server. Rules come from resources/js/game/colorClash.js.
//
// Moves (no seat numbers in them, so rotating an action changes nothing):
//   { type: 'play', cardId, color }   on your turn (color only for a Prism card)
//   { type: 'draw' }                  on your turn: draw one card, or take a waiting +2 / +4 stack
//   { type: 'pass' }                  keep the card you just drew
//   { type: 'call' }                  say "Last card!" (any seat, whenever the rules allow it)
//   { type: 'catch' }                 catch an uncalled last card (any seat but its owner)
import * as G from '../../resources/js/game/colorClash.js';
import { rot, rotArr, ids } from './common.js';

const N = G.PLAYERS;
const CATCH_WINDOW = 1800; // ms a computer waits before acting while an uncalled last card is open

/** The rules number the cards 0..107; the server hides cards by string id, so prefix them. */
function stringIds(v) {
    if (Array.isArray(v)) return v.map(stringIds);
    if (v && typeof v === 'object') {
        const out = {};
        for (const [k, x] of Object.entries(v)) out[k] = stringIds(x);
        if (typeof v.id === 'number' && 'kind' in v) out.id = `c${v.id}`;
        return out;
    }
    return v;
}

const openCatch = (s, seat) => !!s.pending && !s.pending.called && s.pending.player !== seat && s.phase !== 'over';

export default {
    name: 'clash',
    seats: N,

    newGame(prev, names) {
        const s = stringIds(G.newGame(undefined, names));
        s.players.forEach((p) => (p.ai = false));
        return s;
    },

    over: (s) => s.phase === 'over',
    setName: (s, seat, name) => (s.players[seat].name = name),

    /** The turn holder. "Last card!" and catching are open to everyone and need no waiting. */
    waitingOn: (s) => (s.phase === 'over' ? null : { seat: s.current }),

    /**
     * Optional hook (see server.js pump): how long the computer waits before moving for `seat`.
     * While someone's uncalled last card is open it waits longer, so a person can still call it
     * (or catch it) before the computer catches them.
     */
    aiDelay: (s, seat) => (openCatch(s, seat) ? CATCH_WINDOW : undefined),

    apply(s, seat, a) {
        switch (a?.type) {
            case 'call':
                if (!G.canCallLastCard(s, seat)) throw new Error('You can’t call "Last card!" now.');
                return G.callLastCard(s, seat);
            case 'catch':
                if (!openCatch(s, seat)) throw new Error('Nobody to catch.');
                return G.catchLastCard(s, seat);
        }
        if (s.phase === 'over') throw new Error('The round is over.');
        if (s.current !== seat) throw new Error('Not your turn.');
        switch (a?.type) {
            case 'play':
                if (!G.legalCards(s, seat).includes(a.cardId)) throw new Error('That card doesn’t match.');
                return G.applyPlay(s, seat, a.cardId, G.isWild(s.players[seat].hand.find((c) => c.id === a.cardId)) ? a.color : null);
            case 'draw':
                return G.drawCard(s, seat);
            case 'pass':
                return G.passTurn(s, seat);
            default:
                throw new Error('Unknown move.');
        }
    },

    /**
     * One computer step, like the page's local computers: catch an uncalled last card first,
     * say "Last card!" (9 times in 10) before playing the second-last card, then play / draw / pass.
     */
    aiMove(s, seat) {
        if (openCatch(s, seat)) return { type: 'catch' };
        const m = G.aiChoose(s, seat);
        if (m.action === 'play') {
            if (G.canCallLastCard(s, seat) && s.players[seat].hand.length === 2 && Math.random() >= 0.1) return { type: 'call' };
            return { type: 'play', cardId: m.cardId, color: m.color };
        }
        return { type: m.action === 'pass' ? 'pass' : 'draw' };
    },

    /** Other players' hands and the draw pile. `last.drawn` cards sit in a hand, so they follow it. */
    hiddenIds(s, viewer) {
        const out = new Set(ids(s.draw));
        s.players.forEach((p, i) => i !== viewer && ids(p.hand).forEach((id) => out.add(id)));
        return out;
    },

    /** The state as seen from seat k (k becomes seat 0). `direction` stays valid: rotation keeps the order. */
    rotate(s, k) {
        const r = (i) => rot(i, k, N);
        const v = structuredClone(s);
        delete v.seed; // the seed would predict every shuffle
        if (v.current !== k) v.drawnId = null; // someone else's drawn card stays secret
        v.players = rotArr(v.players, k).map((p, i) => ({ ...p, ai: i !== 0 }));
        v.declared = rotArr(v.declared, k);
        v.current = r(v.current);
        v.winner = r(v.winner);
        if (v.pending) v.pending.player = r(v.pending.player);
        if (v.last) for (const f of ['player', 'victim', 'catcher']) if (v.last[f] != null) v.last[f] = r(v.last[f]);
        return v;
    },

    rotateAction: (a) => a,
    unrotateAction: (a) => a,
};
