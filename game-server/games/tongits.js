// Tong-its adapter for the room server. Rules come from resources/js/game/tongits.js.
import * as T from '../../resources/js/game/tongits.js';
import { rot, unrot, rotArr, ids } from './common.js';

const N = 3;

export default {
    name: 'tongits',
    seats: N,

    /** New round. The last winner deals; otherwise the deal moves one seat on. */
    newGame(prev, names) {
        const dealer = prev ? (prev.result?.winner ?? (prev.dealer + 1) % N) : Math.floor(Math.random() * N);
        const s = T.newGame({ dealer });
        s.players.forEach((p, i) => (p.name = names[i]));
        return s;
    },

    over: (s) => s.phase === 'over',
    setName: (s, seat, name) => (s.players[seat].name = name),

    /** Whose input the game waits for: { seat } or null. */
    waitingOn(s) {
        if (s.phase === 'over') return null;
        if (s.phase === 'drawCall') {
            const [p] = T.pendingResponders(s);
            return p == null ? null : { seat: p };
        }
        return { seat: s.current };
    },

    /** Apply one move from `seat`. Throws when it isn't legal. */
    apply(s, seat, a) {
        if (a.type === 'respond') {
            if (s.phase !== 'drawCall' || T.pendingResponders(s)[0] !== seat) throw new Error('Not your answer to give.');
            T.respondDraw(s, seat, !!a.fight);
            return s;
        }
        if (s.current !== seat || !['draw', 'play'].includes(s.phase)) throw new Error('Not your turn.');
        if (!['drawStock', 'takeDiscard', 'expose', 'layOff', 'discard', 'callDraw'].includes(a.type)) throw new Error('Unknown move.');
        T.applyAction(s, a);
        return s;
    },

    /** The computer's next single move for `seat` (re-planned every step). */
    aiMove(s, seat) {
        if (s.phase === 'drawCall') return { type: 'respond', fight: T.aiRespondDraw(s, seat) };
        return T.aiTakeTurn(s, seat)[0];
    },

    /** Real ids of the cards `viewer` can't see. */
    hiddenIds(s, viewer) {
        const out = new Set(ids(s.stock));
        if (s.phase !== 'over') s.players.forEach((p, i) => i !== viewer && ids(p.hand).forEach((id) => out.add(id)));
        return out;
    },

    /** The state as seen from seat k (k becomes seat 0). Works on a copy. */
    rotate(s, k) {
        const r = (i) => rot(i, k, N);
        const v = structuredClone(s);
        v.players = rotArr(v.players, k).map((p, i) => ({ ...p, human: i === 0, melds: p.melds.map((m) => ({ ...m, owner: r(m.owner) })) }));
        v.current = r(v.current);
        v.dealer = r(v.dealer);
        if (v.drawCall) v.drawCall = { caller: r(v.drawCall.caller), responses: rotArr(v.drawCall.responses, k) };
        if (v.result) {
            const x = v.result;
            v.result = {
                ...x,
                winner: r(x.winner),
                points: rotArr(x.points, k),
                ...(x.caller != null ? { caller: r(x.caller) } : {}),
                ...(x.fighters ? { fighters: x.fighters.map(r) } : {}),
                ...(x.tied ? { tied: x.tied.map(r) } : {}),
            };
        }
        v.log = (v.log ?? []).map((e) => ({ ...e, player: r(e.player), ...(e.owner != null ? { owner: r(e.owner) } : {}) }));
        return v;
    },

    rotateAction: (a, k) => (a?.owner != null ? { ...a, owner: rot(a.owner, k, N) } : a),
    unrotateAction: (a, k) => (a?.owner != null ? { ...a, owner: unrot(a.owner, k, N) } : a),
};
