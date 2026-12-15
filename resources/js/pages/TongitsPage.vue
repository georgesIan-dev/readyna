<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import PlayingCard from '@/components/game/PlayingCard.vue';
import OnlineLobby from '@/components/game/OnlineLobby.vue';
import * as T from '@/game/tongits';
import { cardName } from '@/game/cards';
import { useOnline } from '@/game/online';

// Tong-its: a hidden game. No link points here; it only opens at /tongits.
// Rules and the computer players live in game/tongits.js; this page draws the table,
// takes your moves and animates the computers' turns one action at a time.
const router = useRouter();
const STORE = 'tc2.tongits';

function readSave() {
    try {
        return JSON.parse(localStorage.getItem(STORE) || '{}');
    } catch {
        return {};
    }
}
const saved = readSave();
const wins = ref(Number(saved.wins) || 0);
const losses = ref(Number(saved.losses) || 0);
const sound = ref(saved.sound !== false);
const vibrate = ref(saved.vibrate !== false);
const sortMode = ref(['suit', 'rank'].includes(saved.sort) ? saved.sort : 'meld');
function save() {
    try {
        localStorage.setItem(STORE, JSON.stringify({ wins: wins.value, losses: losses.value, sound: sound.value, vibrate: vibrate.value, sort: sortMode.value }));
    } catch {
        /* private window: stats just aren't kept */
    }
}
watch([sound, vibrate, sortMode], save);

// ---- little sounds and buzzes ----
let ctx;
function beep(freq, ms, type = 'sine', gain = 0.06) {
    if (!sound.value) return;
    try {
        ctx ??= new (window.AudioContext || window.webkitAudioContext)();
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.value = freq;
        g.gain.setValueAtTime(gain, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000);
        o.connect(g).connect(ctx.destination);
        o.start();
        o.stop(ctx.currentTime + ms / 1000);
    } catch {
        /* no audio */
    }
}
const buzz = (ms) => vibrate.value && navigator.vibrate?.(ms);
const SOUND = {
    drawStock: () => beep(520, 70, 'triangle', 0.04),
    takeDiscard: () => [440, 660].forEach((f, i) => setTimeout(() => beep(f, 110, 'triangle'), i * 80)),
    expose: () => [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 110, 'triangle'), i * 70)),
    layOff: () => beep(880, 110, 'triangle'),
    discard: () => beep(330, 80, 'square', 0.03),
    callDraw: () => [392, 392, 523].forEach((f, i) => setTimeout(() => beep(f, 140, 'sawtooth', 0.04), i * 120)),
};

// ---- game state ----
const game = ref(T.newGame({ dealer: 0 }));
const selected = ref([]);
const busy = ref(false);
const caption = ref('You deal. Expose melds if you like, then discard one card.');
const settings = ref(false);
const showResult = ref(false);
const fightPrompt = ref(null); // { caller, resolve }
const sapawMode = ref(false);
let runId = 0; // bumps on a new round so a running computer turn stops

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const s = computed(() => game.value);
const me = computed(() => s.value.players[T.HUMAN]);
const top = computed(() => T.topDiscard(s.value));
const pileShown = computed(() => s.value.discard.slice(-3));
const myPoints = computed(() => T.deadwoodPoints(me.value.hand));

// Hand order. "Melds" (default) puts each set and run already in the hand in its own labelled
// group, then the loose cards (deadwood) by rank; Rank / Suit show one plain row.
const SORT_BTNS = [
    { key: 'meld', label: 'Melds', icon: 'mdi-auto-fix', title: 'Group sets and runs, then the loose cards' },
    { key: 'rank', label: 'Rank', icon: 'mdi-sort-numeric-ascending', title: 'Sort by rank' },
    { key: 'suit', label: 'Suit', icon: 'mdi-cards-heart-outline', title: 'Sort by suit' },
];
const handGroups = computed(() => {
    const hand = me.value.hand;
    if (sortMode.value !== 'meld') return [{ key: 'all', cards: [...hand].sort(sortMode.value === 'suit' ? T.bySuit : T.byRank), label: '', tone: '' }];
    const { melds, deadwood } = T.bestMeldSet(hand);
    const groups = [...melds]
        .sort((a, b) => T.byRank(a[0], b[0]))
        .map((m) => ({ key: m[0].id, cards: m, label: T.isSet(m) ? 'Set' : 'Run', tone: 'meld' }));
    if (deadwood.length) {
        const pts = T.handPoints(deadwood);
        groups.push({ key: 'dead', cards: [...deadwood].sort(T.byRank), label: melds.length ? `Loose · ${pts} pts` : '', tone: 'dead' });
    }
    return groups;
});
const sortedHand = computed(() => handGroups.value.flatMap((g) => g.cards));
function setSort(mode) {
    sortMode.value = mode;
    beep(620, 60, 'triangle', 0.03);
}
const selCards = computed(() => selected.value.map((id) => me.value.hand.find((c) => c.id === id)).filter(Boolean));
watch(
    () => me.value.hand.length,
    () => (selected.value = selected.value.filter((id) => me.value.hand.some((c) => c.id === id))),
);

const myTurn = computed(() => s.value.current === T.HUMAN && !busy.value && ['draw', 'play'].includes(s.value.phase));
const canDraw = computed(() => myTurn.value && s.value.phase === 'draw');
const takeOptions = computed(() => (myTurn.value && s.value.phase === 'draw' ? T.discardOptions(s.value, T.HUMAN) : []));
const canTake = computed(() => myTurn.value && T.canTakeDiscard(s.value, selected.value));
const canExpose = computed(() => myTurn.value && T.canExpose(s.value, selected.value));
const sapawTargets = computed(() => (myTurn.value && s.value.phase === 'play' && selected.value.length === 1 ? T.layOffTargets(s.value, selected.value[0], T.HUMAN) : []));
const targetIds = computed(() => new Set(sapawTargets.value.map((t) => t.meldId)));
const canDiscard = computed(() => myTurn.value && s.value.phase === 'play' && selected.value.length === 1);
const canCall = computed(() => myTurn.value && T.canCallDraw(s.value, T.HUMAN));

// Cards worth a look: they meld with the discard (draw step) or meld / lay off (play step).
const playableIds = computed(() => {
    const ids = new Set();
    if (!myTurn.value) return ids;
    if (s.value.phase === 'draw') takeOptions.value.flat().forEach((id) => ids.add(id));
    else {
        T.findMelds(me.value.hand).forEach((m) => m.forEach((c) => ids.add(c.id)));
        me.value.hand.forEach((c) => T.layOffTargets(s.value, c.id, T.HUMAN).length && ids.add(c.id));
    }
    return ids;
});

const hint = computed(() => {
    const st = s.value;
    if (st.phase === 'over') return 'Round over.';
    if (fightPrompt.value) return 'Fight if you think your hand is lower than the caller’s.';
    if (st.current !== T.HUMAN) return `${st.players[st.current].name} is playing…`;
    if (busy.value) return 'Playing…';
    if (st.phase === 'draw') {
        let t = 'Draw from the stock';
        if (takeOptions.value.length) t += `, or select cards that meld with the ${T.label(top.value)} and Take discard`;
        if (canCall.value) t += '. You may also Call Draw now';
        return `${t}.`;
    }
    const n = selected.value.length;
    if (canExpose.value) return 'That’s a meld: tap Expose meld.';
    if (n === 1 && sapawTargets.value.length) return 'Tap a glowing meld to sapaw this card, or Discard it.';
    if (n === 1) return 'Tap Discard to end your turn.';
    if (n > 1) return 'Those cards don’t make a meld (3+ of a rank, or 3+ in a row of one suit).';
    if (st.turn === 1 && st.dealer === T.HUMAN) return 'You deal: expose melds if you like, then select one card to discard.';
    return playableIds.value.size ? 'Glowing cards can meld or sapaw. Select cards, or one card to discard.' : 'Select one card to discard.';
});

function toggle(card) {
    if (!myTurn.value) return;
    sapawMode.value = false;
    const i = selected.value.indexOf(card.id);
    if (i >= 0) selected.value.splice(i, 1);
    else selected.value.push(card.id);
    beep(700, 30, 'triangle', 0.025);
}

// ---- hand layout: overlap the cards to fit the width ----
const handEl = ref(null);
const handWidth = ref(360);
let ro;
onMounted(() => {
    ro = new ResizeObserver(([e]) => (handWidth.value = e.contentRect.width));
    if (handEl.value) ro.observe(handEl.value);
    // Invite link (?room=CODE) or a room you were in before a reload: go back to it.
    const code = online.suggestedCode();
    // Otherwise the lobby opens first: play with the computer, create a room or join one.
    if (code && online.name) online.join(code);
    else lobby.value = true;
});
onBeforeUnmount(() => {
    online.close();
    runId++;
    ro?.disconnect();
});
const handCardW = computed(() => (handWidth.value < 440 ? 48 : 62));
const GROUP_GAP = computed(() => (handWidth.value < 440 ? 6 : 10));
const GROUP_PAD = 8; // 4px padding on each side of a group
const handStep = computed(() => {
    const n = sortedHand.value.length;
    const G = handGroups.value.length;
    const w = handCardW.value;
    if (n <= G) return w;
    const fit = (handWidth.value - G * (w + GROUP_PAD) - (G - 1) * GROUP_GAP.value - 2) / (n - G);
    // too tight for one row: let the groups wrap and keep the corners readable
    return fit >= w * 0.4 ? Math.min(w + 6, fit) : w * 0.5;
});

// ---- flying cards ----
const boardEl = ref(null);
const flyers = ref([]);
const hidden = ref(new Set());
const fanHide = ref([0, 0, 0]);
let flyId = 0;

function findCard(st, id) {
    for (const p of st.players) {
        const c = p.hand.find((x) => x.id === id) || p.melds.flatMap((m) => m.cards).find((x) => x.id === id);
        if (c) return c;
    }
    return st.discard.find((x) => x.id === id) || st.stock.find((x) => x.id === id);
}
/** Position of a card (or a zone's centre) relative to the board. */
function spot(selector, fallbackW = 34) {
    const root = boardEl.value;
    const el = root?.querySelector(selector);
    if (!el) return null;
    const b = root.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (el.dataset.card) return { x: r.left - b.left, y: r.top - b.top, w: r.width };
    return { x: r.left - b.left + r.width / 2 - fallbackW / 2, y: r.top - b.top + r.height / 2 - fallbackW * 0.7, w: fallbackW };
}
const cardSel = (id) => `[data-card="${id}"]`;
function fly(card, from, to, faceDown, delay, dur = 480) {
    if (!from || !to) return Promise.resolve();
    const f = { id: ++flyId, card, faceDown, from, to, delay, dur };
    flyers.value.push(f);
    return new Promise((r) =>
        setTimeout(() => {
            flyers.value = flyers.value.filter((x) => x.id !== f.id);
            r();
        }, delay + dur),
    );
}

/** Ids of the cards an action moves. */
function movedIds(st, a) {
    switch (a.type) {
        case 'drawStock':
            return [st.stock[st.stock.length - 1].id];
        case 'takeDiscard':
            return [T.topDiscard(st).id, ...a.cardIds];
        case 'expose':
            return [...a.cardIds];
        case 'layOff':
        case 'discard':
            return [a.cardId];
        default:
            return [];
    }
}

/**
 * Apply one action with its caption, sound and card flight. `apply` changes the state; online it
 * swaps in the state the server sent instead of running the rules here.
 */
async function perform(a, dur = 480, apply = (st) => T.applyAction(st, a)) {
    const st = s.value;
    const p = st.current;
    const human = p === T.HUMAN;
    caption.value = T.describeAction(st, a);
    const ids = movedIds(st, a);
    const cards = ids.map((id) => findCard(st, id));
    // Where each card starts.
    const from = ids.map((id) => {
        if (a.type === 'drawStock') return spot('[data-zone="stock"] [data-card]') ?? spot('[data-zone="stock"]');
        if (a.type === 'takeDiscard' && id === T.topDiscard(st).id) return spot(cardSel(id));
        return human ? spot(cardSel(id)) : spot(`[data-zone="fan-${p}"]`, 26);
    });
    apply(st);
    SOUND[a.type]?.();
    if (!ids.length) return;
    hidden.value = new Set(ids);
    const toFan = a.type === 'drawStock' && !human;
    if (toFan) fanHide.value = fanHide.value.map((n, i) => (i === p ? 1 : n));
    await nextTick();
    const flights = ids.map((id, i) => {
        const to = toFan ? spot(`[data-zone="fan-${p}"]`, 26) : spot(cardSel(id));
        return fly(cards[i], from[i], to, toFan, i * 90, dur);
    });
    await Promise.all(flights);
    hidden.value = new Set();
    fanHide.value = [0, 0, 0];
}

// ---- online play: the server runs the game, this page shows it ----
const lobby = ref(false);
const online = useOnline('tongits', onServer);
const isOnline = computed(() => online.active && !!online.room?.started);

/** A view from the server: you are seat 0 ("You"); other players' hidden cards are { id, hidden }. */
function prepView(view) {
    view.players[0].name = 'You';
    return view;
}
/** Swap a hidden stand-in card in `st` for the real card (now visible to you). */
function revealIn(st, token, card) {
    for (const list of [...st.players.map((p) => p.hand), st.stock]) {
        const i = list.findIndex((c) => c.id === token);
        if (i >= 0) return void (list[i] = card);
    }
}
function askFightOnline() {
    const st = s.value;
    if (st.phase !== 'drawCall' || T.pendingResponders(st)[0] !== T.HUMAN || fightPrompt.value) return;
    beep(660, 120);
    buzz(60);
    fightPrompt.value = {
        caller: st.players[st.drawCall.caller].name,
        resolve: (fight) => {
            fightPrompt.value = null;
            busy.value = true;
            online.act({ type: 'respond', fight });
        },
    };
}
function onlineCaption() {
    const st = s.value;
    if (st.phase === 'over') return;
    if (st.phase === 'drawCall') {
        const [p] = T.pendingResponders(st);
        caption.value = p === T.HUMAN ? `${st.players[st.drawCall.caller].name} called Draw!` : `Waiting for ${st.players[p]?.name ?? '…'}`;
    } else if (st.current === T.HUMAN) caption.value = st.phase === 'draw' ? 'Your turn: draw a card.' : 'Your turn.';
}

async function onServer(msg) {
    if (msg.t === 'error') {
        if (isOnline.value) caption.value = msg.message;
        if (msg.resync) busy.value = false;
        return;
    }
    if (msg.t === 'state') {
        runId++; // stops any local game still animating
        game.value = prepView(msg.state);
        selected.value = [];
        hidden.value = new Set();
        flyers.value = [];
        fightPrompt.value = null;
        sapawMode.value = false;
        showResult.value = game.value.phase === 'over';
        busy.value = false;
        lobby.value = false;
        caption.value = game.value.turn === 1 ? `New round: ${game.value.players[game.value.dealer].name} deal${game.value.dealer === T.HUMAN ? '' : 's'}.` : 'Back at the table.';
        onlineCaption();
        askFightOnline();
        return;
    }
    // one move by someone at the table
    const next = prepView(msg.state);
    const a = msg.action;
    busy.value = true;
    if (a.type === 'respond') {
        const who = msg.by === T.HUMAN ? 'You' : s.value.players[msg.by].name;
        caption.value = `${who} ${msg.by === T.HUMAN ? (a.fight ? 'fight' : 'fold') : a.fight ? 'fights!' : 'folds.'}`;
        a.fight ? beep(300, 160, 'sawtooth', 0.04) : beep(240, 120, 'sine', 0.04);
        game.value = next;
        await wait(450);
    } else {
        const st = s.value;
        for (const [token, id] of Object.entries(msg.reveal ?? {})) {
            const card = findCard(next, id);
            if (card) revealIn(st, token, card);
        }
        await perform(a, msg.by === T.HUMAN ? 380 : 480, () => (game.value = next));
        if (msg.by !== T.HUMAN) await wait(120);
    }
    busy.value = false;
    onlineCaption();
    askFightOnline();
}

// Back to a game against the computer after leaving a room.
watch(
    () => online.active,
    (on, was) => {
        if (was && !on) newRound(T.HUMAN);
    },
);
function playAgain() {
    if (isOnline.value) online.newRound();
    else newRound();
}

// Lobby choice "Play with computer": leave any room and deal a fresh offline round.
const firstLobby = ref(true);
function playComputer() {
    firstLobby.value = false;
    if (online.active) online.leave(); // leaving deals an offline round (see the watch above)
    else newRound(T.HUMAN);
}


// ---- your moves ----
async function humanAct(a) {
    if (!myTurn.value) return;
    if (isOnline.value) {
        busy.value = true;
        sapawMode.value = false;
        selected.value = [];
        online.act(a);
        return;
    }
    busy.value = true;
    sapawMode.value = false;
    selected.value = [];
    const my = runId;
    try {
        await perform(a, 380);
    } catch (e) {
        caption.value = e.message;
    }
    if (my !== runId) return;
    busy.value = false;
    const st = s.value;
    if (st.phase === 'drawCall') await resolveResponses();
    else if (st.phase !== 'over' && st.current !== T.HUMAN) runAI();
}
const doDraw = () => canDraw.value && humanAct({ type: 'drawStock' });
const doTake = () => canTake.value && humanAct({ type: 'takeDiscard', cardIds: [...selected.value] });
const doExpose = () => canExpose.value && humanAct({ type: 'expose', cardIds: [...selected.value] });
const doDiscard = () => canDiscard.value && humanAct({ type: 'discard', cardId: selected.value[0] });
const doCall = () => canCall.value && humanAct({ type: 'callDraw' });
function doSapaw() {
    const t = sapawTargets.value;
    if (!t.length) return;
    if (t.length === 1) humanAct({ type: 'layOff', cardId: selected.value[0], owner: t[0].owner, meldId: t[0].meldId });
    else sapawMode.value = true;
}
function onMeld(m) {
    if (targetIds.value.has(m.id)) humanAct({ type: 'layOff', cardId: selected.value[0], owner: m.owner, meldId: m.id });
    else if (!selected.value.length) history.value = true;
}
function onPile() {
    if (canTake.value) doTake();
    else if (takeOptions.value.length === 1 && !selected.value.length) {
        selected.value = [...takeOptions.value[0]];
    } else history.value = true;
}

// ---- card history: every card put face up this round, newest first ----
const history = ref(false);
const HISTORY_VERB = { discard: 'discarded', take: 'took the discard and exposed', expose: 'exposed', sapaw: 'sapaw' };
const historyRows = computed(() => {
    const P = s.value.players;
    const who = (i) => (i === T.HUMAN ? 'You' : P[i].name);
    return [...(s.value.log ?? [])].reverse().map((e) => ({
        ...e,
        who: who(e.player),
        verb: e.type === 'sapaw' ? `laid off on ${e.owner === e.player ? 'own' : e.owner === T.HUMAN ? 'your' : `${P[e.owner].name}’s`} meld` : HISTORY_VERB[e.type],
    }));
});

// ---- computer turns ----
async function resolveResponses() {
    const my = runId;
    busy.value = true;
    const st = s.value;
    for (const i of T.pendingResponders(st)) {
        if (my !== runId) return;
        let fight;
        if (i === T.HUMAN) {
            beep(660, 120);
            buzz(60);
            fight = await new Promise((resolve) => (fightPrompt.value = { caller: st.players[st.drawCall.caller].name, resolve }));
            fightPrompt.value = null;
        } else {
            await wait(700);
            fight = T.aiRespondDraw(st, i);
        }
        if (my !== runId) return;
        caption.value = `${st.players[i].name} ${i === T.HUMAN ? (fight ? 'fight' : 'fold') : fight ? 'fights!' : 'folds.'}`;
        fight ? beep(300, 160, 'sawtooth', 0.04) : beep(240, 120, 'sine', 0.04);
        T.respondDraw(st, i, fight);
        await wait(500);
    }
    busy.value = false;
}
const answerFight = (fight) => fightPrompt.value?.resolve(fight);

async function runAI() {
    const my = runId;
    busy.value = true;
    try {
        while (my === runId && s.value.phase !== 'over' && s.value.current !== T.HUMAN) {
            if (s.value.phase === 'drawCall') {
                await resolveResponses();
                busy.value = true;
                continue;
            }
            caption.value = `${s.value.players[s.value.current].name}’s turn`;
            await wait(550);
            if (my !== runId) return;
            const actions = T.aiTakeTurn(s.value, s.value.current);
            for (const a of actions) {
                if (my !== runId) return;
                await perform(a);
                await wait(280);
            }
        }
    } catch (e) {
        caption.value = `Oops: ${e.message}`;
    }
    if (my !== runId) return;
    busy.value = false;
    if (s.value.phase !== 'over') caption.value = s.value.phase === 'draw' ? 'Your turn: draw a card.' : 'Your turn.';
}

// ---- round end ----
watch(
    () => s.value.phase,
    (ph) => {
        if (ph !== 'over') return;
        const r = s.value.result;
        if (r.winner === T.HUMAN) wins.value++;
        else if (r.winner != null) losses.value++;
        save();
        busy.value = true;
        setTimeout(() => {
            showResult.value = true;
            if (r.winner === T.HUMAN) {
                [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 160, 'triangle', 0.07), i * 110));
                buzz([60, 40, 60]);
            } else {
                beep(180, 380, 'sawtooth', 0.04);
                buzz(150);
            }
        }, 650);
    },
);
const result = computed(() => s.value.result);
const resultTitle = computed(() => {
    const r = result.value;
    if (!r) return '';
    if (r.tie) return "It's a tie!";
    if (r.winner == null) return 'No winner';
    return r.winner === T.HUMAN ? 'You win!' : `${s.value.players[r.winner].name} wins`;
});
const resultWhy = computed(() => {
    const r = result.value;
    if (!r) return '';
    const P = s.value.players;
    const name = (i) => (i === T.HUMAN ? 'You' : P[i].name);
    if (r.reason === 'tongits') return `Tong-its! ${name(r.winner)} emptied ${r.winner === T.HUMAN ? 'your' : 'their'} hand.`;
    if (r.reason === 'stock') {
        if (r.void) return 'The stock ran out and nobody had exposed a meld.';
        const burned = s.value.players.map((p, i) => (p.melds.length ? null : name(i))).filter(Boolean);
        const note = burned.length ? ` ${burned.join(' and ')} never exposed a meld (sunog), so can't win even with lower points.` : '';
        return `The stock ran out: lowest hand with an exposed meld wins.${note}`;
    }
    const f = r.fighters.map(name);
    if (r.tie) return `${name(r.caller)} called Draw. ${r.tied.map(name).join(' and ')} have the same lowest points, so nobody wins.`;
    return `${name(r.caller)} called Draw. ${f.length ? `${f.join(' and ')} fought; lowest hand wins.` : 'Everybody folded.'}`;
});
const resultRows = computed(() =>
    s.value.players.map((p, i) => {
        const best = T.bestMeldSet(p.hand);
        return {
            i,
            name: p.name,
            melds: best.melds, // sets / runs kept in the hand: not counted
            deadwood: [...best.deadwood].sort(T.byRank),
            points: result.value?.points[i] ?? 0,
            exposed: p.melds.length,
            winner: result.value?.winner === i,
            role: result.value?.reason === 'draw' ? (result.value.caller === i ? 'Called' : result.value.fighters.includes(i) ? 'Fought' : 'Folded') : '',
        };
    }),
);

function newRound(dealer = result.value?.winner ?? s.value.dealer) {
    runId++;
    game.value = T.newGame({ dealer });
    selected.value = [];
    hidden.value = new Set();
    flyers.value = [];
    fightPrompt.value = null;
    sapawMode.value = false;
    showResult.value = false;
    busy.value = false;
    caption.value = dealer === T.HUMAN ? 'You deal. Expose melds if you like, then discard one card.' : `${game.value.players[dealer].name} deals and starts.`;
    if (dealer !== T.HUMAN) runAI();
}
function resetStats() {
    wins.value = 0;
    losses.value = 0;
    save();
    settings.value = false;
}

const opponents = computed(() => [1, 2].map((i) => ({ i, p: s.value.players[i] })));
const fanCards = (i) => s.value.players[i].hand.slice(0, s.value.players[i].hand.length - fanHide.value[i]);
const fanTilt = (k, n) => `rotate(${(k - (n - 1) / 2) * 3.2}deg)`;
const flyStyle = (f) => ({
    '--card-w': `${f.to.w}px`,
    '--x0': `${f.from.x}px`,
    '--y0': `${f.from.y}px`,
    '--s0': f.from.w / f.to.w,
    '--x1': `${f.to.x}px`,
    '--y1': `${f.to.y}px`,
    animationDuration: `${f.dur}ms`,
    animationDelay: `${f.delay}ms`,
});
</script>

<template>
    <div class="arcade">
        <div class="phone">
            <!-- top bar -->
            <header class="top">
                <button type="button" class="icon-btn" aria-label="Back to Overview" @click="router.push('/')">
                    <v-icon>mdi-chevron-left</v-icon>
                </button>
                <div class="title">Tong-its</div>
                <button type="button" class="icon-btn online-btn" :class="{ on: isOnline }" aria-label="Play online" title="Play online with friends" @click="lobby = true">
                    <v-icon>mdi-account-multiple</v-icon>
                    <span v-if="online.room" class="room-code">{{ online.room.code }}</span>
                </button>
                <button type="button" class="icon-btn" aria-label="Settings" @click="settings = true">
                    <v-icon>mdi-cog-outline</v-icon>
                </button>
            </header>

            <div class="stats">
                <span class="pill win" title="Wins"><v-icon size="16">mdi-trophy</v-icon>{{ wins }}</span>
                <span class="pill" title="Losses"><v-icon size="16">mdi-close-circle-outline</v-icon>{{ losses }}</span>
                <span class="pill" title="Cards left in the stock"><v-icon size="16">mdi-cards-outline</v-icon>{{ s.stock.length }}</span>
            </div>

            <!-- table -->
            <div ref="boardEl" class="board">
                <!-- computers -->
                <div class="opps">
                    <section v-for="o in opponents" :key="o.i" class="opp" :class="{ active: s.current === o.i && s.phase !== 'over' }">
                        <div class="opp-head">
                            <span class="name">{{ o.p.name }}</span>
                            <span v-if="s.dealer === o.i" class="chip">Dealer</span>
                            <span v-if="o.p.sapawed" class="chip warn" title="Its melds were laid off on: it can't call Draw next turn">Sapaw'd</span>
                            <span class="count" :title="`${o.p.hand.length} cards`">{{ o.p.hand.length }}</span>
                        </div>
                        <div class="fan" :data-zone="`fan-${o.i}`">
                            <span v-for="(c, k) in fanCards(o.i)" :key="c.id" class="fan-card" :style="{ transform: fanTilt(k, fanCards(o.i).length) }">
                                <PlayingCard :card="null" face-down disabled />
                            </span>
                        </div>
                        <div class="melds small" :data-zone="`melds-${o.i}`">
                            <div
                                v-for="m in o.p.melds"
                                :key="m.id"
                                class="meld"
                                :class="{ target: targetIds.has(m.id), pulse: sapawMode && targetIds.has(m.id) }"
                                :role="targetIds.has(m.id) ? 'button' : undefined"
                                @click="onMeld(m)"
                            >
                                <PlayingCard v-for="c in m.cards" :key="c.id" :card="c" :data-card="c.id" :class="{ ghost: hidden.has(c.id), still: !targetIds.has(m.id) }" />
                            </div>
                            <span v-if="!o.p.melds.length" class="no-meld">no melds</span>
                        </div>
                    </section>
                </div>

                <!-- stock and discard -->
                <div class="middle">
                    <button type="button" class="stock" data-zone="stock" :class="{ live: canDraw }" :disabled="!canDraw" aria-label="Draw from the stock" @click="doDraw">
                        <span v-for="k in Math.min(3, s.stock.length)" :key="k" class="stack" :class="{ topcard: k === Math.min(3, s.stock.length) }" :style="{ transform: `translate(${(k - 1) * 2}px, ${-(k - 1) * 2}px)` }">
                            <PlayingCard :card="null" face-down disabled :data-card="k === Math.min(3, s.stock.length) ? 'stock-top' : undefined" />
                        </span>
                        <span v-if="!s.stock.length" class="empty">empty</span>
                        <span class="stock-n">{{ s.stock.length }}</span>
                    </button>
                    <div class="pile" data-zone="discard" @click="onPile">
                        <span v-for="(c, k) in pileShown" :key="c.id" class="stack" :title="cardName(c)" :style="{ transform: `rotate(${((c.id.charCodeAt(0) * 7 + k * 13) % 15) - 7}deg)` }">
                            <PlayingCard
                                :card="c"
                                :data-card="c.id"
                                :class="{ ghost: hidden.has(c.id) }"
                                :playable="k === pileShown.length - 1 && takeOptions.length > 0"
                                :selected="k === pileShown.length - 1 && canTake"
                                :disabled="k !== pileShown.length - 1 || !takeOptions.length"
                            />
                        </span>
                        <span v-if="!pileShown.length" class="empty">discard</span>
                    </div>
                    <button type="button" class="hist-btn" title="Card history: every discard and exposed card" @click="history = true">
                        <v-icon size="18">mdi-history</v-icon>
                        <span>History</span>
                        <b v-if="s.log?.length">{{ s.log.length }}</b>
                    </button>
                </div>
                <div :key="caption" class="caption" aria-live="polite">{{ caption }}</div>

                <!-- Draw call: your answer -->
                <div v-if="fightPrompt" class="fight">
                    <div>
                        <b>{{ fightPrompt.caller }} called Draw!</b> Your hand: <b>{{ myPoints }}</b> points.
                    </div>
                    <div class="fight-btns">
                        <button type="button" class="primary danger" @click="answerFight(true)">Fight</button>
                        <button type="button" class="primary ghosty" @click="answerFight(false)">Fold</button>
                    </div>
                </div>

                <!-- you -->
                <section class="mine" :class="{ active: s.current === 0 && s.phase !== 'over' }">
                    <div class="melds" data-zone="melds-0">
                        <div
                            v-for="m in me.melds"
                            :key="m.id"
                            class="meld"
                            :class="{ target: targetIds.has(m.id), pulse: sapawMode && targetIds.has(m.id) }"
                            :role="targetIds.has(m.id) ? 'button' : undefined"
                            @click="onMeld(m)"
                        >
                            <PlayingCard v-for="c in m.cards" :key="c.id" :card="c" :data-card="c.id" :class="{ ghost: hidden.has(c.id), still: !targetIds.has(m.id) }" />
                        </div>
                        <span v-if="!me.melds.length" class="no-meld">Your exposed melds go here</span>
                    </div>
                    <div class="hand-head">
                        <span class="name">Your hand</span>
                        <span v-if="s.dealer === 0" class="chip">Dealer</span>
                        <span v-if="me.sapawed" class="chip warn">Sapaw'd</span>
                        <span class="pts">{{ me.hand.length }} cards · {{ myPoints }} pts</span>
                        <div class="seg" role="group" aria-label="Sort your hand">
                            <button v-for="m in SORT_BTNS" :key="m.key" type="button" :class="{ on: sortMode === m.key }" :title="m.title" @click="setSort(m.key)">
                                <v-icon size="14">{{ m.icon }}</v-icon>{{ m.label }}
                            </button>
                        </div>
                    </div>
                    <div
                        ref="handEl"
                        class="hand"
                        data-zone="hand-0"
                        :style="{ '--card-w': `${handCardW}px`, '--step': `${handStep - handCardW}px`, '--ggap': `${GROUP_GAP}px` }"
                    >
                        <div v-for="g in handGroups" :key="g.key" class="hgroup" :class="[g.tone, { plain: !g.label }]">
                            <div class="hgroup-cards">
                                <PlayingCard
                                    v-for="c in g.cards"
                                    :key="c.id"
                                    :card="c"
                                    :data-card="c.id"
                                    :class="{ ghost: hidden.has(c.id) }"
                                    :selected="selected.includes(c.id)"
                                    :playable="playableIds.has(c.id)"
                                    @click="toggle(c)"
                                />
                            </div>
                            <span v-if="g.label" class="glabel">{{ g.label }}</span>
                        </div>
                    </div>
                </section>

                <!-- flying cards -->
                <div v-for="f in flyers" :key="f.id" class="flyer" :style="flyStyle(f)">
                    <PlayingCard :card="f.faceDown ? null : f.card" :face-down="f.faceDown" disabled />
                </div>
            </div>

            <!-- controls -->
            <div class="hint">{{ hint }}</div>
            <div class="controls">
                <button type="button" class="ctl" :class="{ go: canDraw }" :disabled="!canDraw" @click="doDraw"><v-icon size="18">mdi-cards</v-icon>Draw</button>
                <button type="button" class="ctl" :class="{ go: canTake }" :disabled="!canTake" @click="doTake">
                    <v-icon size="18">mdi-hand-back-left-outline</v-icon>Take discard
                </button>
                <button type="button" class="ctl" :class="{ go: canExpose }" :disabled="!canExpose" @click="doExpose">
                    <v-icon size="18">mdi-cards-playing-outline</v-icon>Expose meld
                </button>
                <button type="button" class="ctl" :class="{ go: sapawTargets.length }" :disabled="!sapawTargets.length" @click="doSapaw">
                    <v-icon size="18">mdi-plus-box-multiple-outline</v-icon>Sapaw
                </button>
                <button type="button" class="ctl" :class="{ go: canDiscard }" :disabled="!canDiscard" @click="doDiscard">
                    <v-icon size="18">mdi-arrow-down-bold-box-outline</v-icon>Discard
                </button>
                <button type="button" class="ctl call" :class="{ go: canCall }" :disabled="!canCall" @click="doCall">
                    <v-icon size="18">mdi-flag-checkered</v-icon>Call Draw
                </button>
            </div>
            <div class="foot-note">Melds: 3–4 of a rank, or 3+ in a row of one suit (A low). Empty your hand for Tong-its, or have the lowest points.</div>

            <!-- round over -->
            <div v-if="showResult && result" class="overlay">
                <div class="result">
                    <div class="burst" :class="{ lose: result.winner !== 0 }">{{ resultTitle }}</div>
                    <div class="sub">{{ resultWhy }}</div>
                    <div class="rows">
                        <div v-for="r in resultRows" :key="r.i" class="row" :class="{ winner: r.winner }">
                            <div class="row-head">
                                <b>{{ r.name }}</b>
                                <span v-if="r.winner" class="chip gold">Winner</span>
                                <span v-if="r.role" class="chip">{{ r.role }}</span>
                                <span v-if="!r.exposed" class="chip warn">No meld</span>
                                <span class="row-pts">{{ r.points }} pts</span>
                            </div>
                            <div class="row-cards">
                                <span v-for="(m, k) in r.melds" :key="k" class="held-meld" title="Set or run in the hand: not counted">
                                    <PlayingCard v-for="c in m" :key="c.id" :card="c" disabled />
                                    <span class="zero">0</span>
                                </span>
                                <PlayingCard v-for="c in r.deadwood" :key="c.id" :card="c" disabled />
                                <span v-if="!r.melds.length && !r.deadwood.length" class="no-meld">empty hand</span>
                            </div>
                        </div>
                    </div>
                    <button v-if="!isOnline || online.room.host" type="button" class="primary" @click="playAgain">Play again</button>
                    <div v-else class="sub">Waiting for the host to start the next round…</div>
                </div>
            </div>
        </div>

        <OnlineLobby v-model="lobby" :online="online" :first="firstLobby" title="Tong-its" @computer="playComputer" />

        <!-- card history -->
        <v-dialog v-model="history" max-width="460" scrollable>
            <v-card rounded="xl" class="hist">
                <div class="hist-head">
                    <v-icon>mdi-history</v-icon>
                    <span class="text-h6">Card history</span>
                    <v-spacer />
                    <button type="button" class="icon-btn" aria-label="Close" @click="history = false"><v-icon>mdi-close</v-icon></button>
                </div>
                <div class="hist-sub">Newest first · every card discarded or exposed this round</div>
                <v-card-text class="hist-list">
                    <div v-if="!historyRows.length" class="hist-empty">Nothing played yet.</div>
                    <div v-for="e in historyRows" :key="e.n" class="hist-row" :class="e.type">
                        <div class="hist-line">
                            <b>{{ e.who }}</b> {{ e.verb }}
                            <span class="hist-turn">turn {{ e.turn }}</span>
                        </div>
                        <div class="hist-cards">
                            <PlayingCard v-for="c in e.cards" :key="c.id" :card="c" :class="{ taken: e.taken?.id === c.id }" disabled />
                        </div>
                    </div>
                </v-card-text>
            </v-card>
        </v-dialog>

        <!-- settings -->
        <v-dialog v-model="settings" max-width="360">
            <v-card class="pa-4" rounded="xl">
                <div class="text-h6 mb-2">Settings</div>
                <v-switch v-model="sound" label="Sound" color="primary" hide-details density="compact" />
                <v-switch v-model="vibrate" label="Vibration" color="primary" hide-details density="compact" />
                <div class="text-body-2 mt-2">Record: {{ wins }} won · {{ losses }} lost</div>
                <div class="d-flex ga-2 mt-4">
                    <v-btn variant="tonal" :disabled="isOnline && !online.room.host" @click="isOnline ? online.newRound() : newRound(s.dealer), (settings = false)">New round</v-btn>
                    <v-spacer />
                    <v-btn variant="text" color="error" @click="resetStats">Reset stats</v-btn>
                </div>
            </v-card>
        </v-dialog>
    </div>
</template>

<style scoped>
.arcade {
    display: flex;
    justify-content: center;
    margin: -8px 0;
}
.phone {
    position: relative;
    width: 100%;
    max-width: 760px;
    padding: 6px 12px 16px;
    color: #1b2347;
    background: #fff;
    border-radius: 22px;
    box-shadow: 0 10px 30px rgba(20, 30, 60, 0.18);
}
.top {
    display: grid;
    grid-template-columns: 44px 1fr auto 44px;
    align-items: center;
    padding: 6px 0;
}
.top .title {
    padding-left: 44px; /* keeps the title centred with the online button on the right */
}
.title {
    text-align: center;
    font-size: 1.2rem;
    font-weight: 700;
}
.icon-btn {
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    color: #2f6fe4;
}
.online-btn {
    width: auto;
    min-width: 40px;
    padding: 0 8px;
    gap: 4px;
    border-radius: 20px;
}
.online-btn.on {
    background: rgba(63, 209, 122, 0.25);
}
.room-code {
    font-size: 0.75rem;
    font-weight: 800;
    letter-spacing: 0.1em;
}
.icon-btn:hover {
    background: #eef3ff;
}
.stats {
    display: flex;
    justify-content: center;
    gap: 8px;
    margin-bottom: 8px;
}
.pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 12px;
    font-weight: 700;
    background: #f0f2f7;
    border-radius: 12px;
}
.pill.win {
    color: #b07800;
}

/* table */
.board {
    position: relative;
    padding: 10px 8px 12px;
    border-radius: 18px;
    /* white table */
    background: linear-gradient(160deg, #ffffff, #eef1f7);
    box-shadow: inset 0 0 0 2px #d5dbe7, 0 4px 18px rgba(27, 35, 71, 0.1);
    color: #1b2347;
    overflow: hidden;
}
.opps {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
}
.opp,
.mine {
    border-radius: 12px;
    padding: 6px;
    background: rgba(27, 35, 71, 0.04);
    box-shadow: inset 0 0 0 1px rgba(27, 35, 71, 0.08);
    transition: box-shadow 0.2s ease;
    min-width: 0;
}
.opp.active,
.mine.active {
    box-shadow: 0 0 0 2px #ffd23f;
}
.opp-head,
.hand-head {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.8rem;
    min-height: 22px;
}
.name {
    font-weight: 700;
}
.chip {
    padding: 0 6px;
    font-size: 0.66rem;
    font-weight: 700;
    line-height: 16px;
    border-radius: 8px;
    background: rgba(27, 35, 71, 0.1);
}
.chip.warn {
    background: #ef8a2b;
    color: #fff;
}
.chip.gold {
    background: #ffd23f;
    color: #1b2347;
}
.count {
    margin-left: auto;
    min-width: 24px;
    padding: 0 6px;
    text-align: center;
    font-weight: 800;
    color: #1b2347;
    background: #ffd23f;
    border-radius: 10px;
}
.fan {
    --card-w: 26px;
    display: flex;
    justify-content: center;
    height: 48px;
    padding-top: 6px;
}
.fan-card {
    display: block;
    margin-left: -19px;
    transform-origin: 50% 120%;
}
.fan-card:first-child {
    margin-left: 0;
}
.melds {
    --card-w: 34px;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 8px;
    min-height: 50px;
    align-items: center;
}
.melds.small {
    --card-w: 28px;
    min-height: 42px;
    margin-top: 4px;
}
.meld {
    display: flex;
    padding: 2px;
    border-radius: 6px;
    transition: box-shadow 0.15s ease;
}
.meld > * + * {
    margin-left: calc(var(--card-w) * -0.52);
}
/* a meld you can sapaw on: bright green frame with a glow */
.meld.target {
    cursor: pointer;
    box-shadow:
        0 0 0 3px #39e27c,
        0 0 16px 5px rgba(57, 226, 124, 0.8);
    background: rgba(57, 226, 124, 0.3);
}
.meld.pulse {
    animation: pulse 0.9s ease-in-out infinite;
}
.no-meld {
    font-size: 0.72rem;
    opacity: 0.6;
    font-style: italic;
}
.middle {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 34px;
    margin: 10px 0 4px;
    --card-w: 52px;
}
.stock,
.pile {
    position: relative;
    width: 60px;
    height: 78px;
    display: block;
    padding: 0;
}
.stack {
    position: absolute;
    left: 2px;
    top: 2px;
    display: block;
}
.pile {
    cursor: pointer;
}
/* let taps on the lower (disabled) pile cards reach the pile, which opens the history;
   the pile slot itself shows the card's name on hover */
.pile :deep(.pcard:disabled) {
    pointer-events: none;
}
/* exposed meld cards: show their name on hover, but don't lift like cards you can pick;
   a tap goes on to the meld (sapaw target or card history) */
.meld :deep(.pcard.still) {
    cursor: pointer;
}
.meld :deep(.pcard.still:hover) {
    transform: none;
}
.hist-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 6px 8px;
    border-radius: 10px;
    border: 1px solid rgba(27, 35, 71, 0.2);
    background: rgba(27, 35, 71, 0.04);
    color: inherit;
    font-size: 0.7rem;
    font-weight: 700;
    position: relative;
}
.hist-btn:hover {
    background: rgba(27, 35, 71, 0.1);
}
.hist-btn b {
    position: absolute;
    top: -8px;
    right: -8px;
    min-width: 20px;
    padding: 0 5px;
    border-radius: 10px;
    background: #ffd23f;
    color: #1b2347;
    font-size: 0.7rem;
}
.hist-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 14px 16px 0;
}
.hist-sub {
    padding: 2px 16px 8px;
    font-size: 0.8rem;
    opacity: 0.7;
}
.hist-list {
    max-height: 70vh;
    padding-top: 0 !important;
}
.hist-empty {
    padding: 24px 0;
    text-align: center;
    opacity: 0.7;
}
.hist-row {
    padding: 8px 10px;
    margin-bottom: 6px;
    border-radius: 10px;
    border-left: 4px solid #9aa3b8;
    background: rgba(127, 127, 127, 0.08);
}
.hist-row.expose,
.hist-row.take {
    border-left-color: #3fd17a;
}
.hist-row.sapaw {
    border-left-color: #ffb300;
}
.hist-line {
    font-size: 0.88rem;
    margin-bottom: 6px;
}
.hist-turn {
    float: right;
    font-size: 0.75rem;
    opacity: 0.6;
}
.hist-cards {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    --card-w: 40px;
}
.hist-cards .taken {
    box-shadow:
        0 0 0 2px #ffb300,
        0 2px 6px rgba(10, 16, 40, 0.25);
}
.stock.live .topcard {
    animation: nudge 1.4s ease-in-out infinite;
}
.stock-n {
    position: absolute;
    right: -10px;
    bottom: -8px;
    min-width: 24px;
    padding: 0 5px;
    font-size: 0.75rem;
    font-weight: 800;
    color: #fff;
    background: #1b2347;
    border-radius: 10px;
}
.empty {
    position: absolute;
    inset: 2px;
    display: grid;
    place-items: center;
    border: 2px dashed rgba(27, 35, 71, 0.25);
    border-radius: 6px;
    font-size: 0.7rem;
    opacity: 0.7;
}
.caption {
    min-height: 22px;
    margin: 6px 0;
    text-align: center;
    font-size: 0.86rem;
    font-weight: 700;
    color: #a35f00;
    animation: rise 0.3s ease both;
}
.fight {
    margin: 0 0 8px;
    padding: 8px 10px;
    text-align: center;
    font-size: 0.86rem;
    background: rgba(255, 210, 63, 0.16);
    border: 2px solid #ffd23f;
    border-radius: 12px;
    animation: pop 0.35s cubic-bezier(0.3, 1.8, 0.5, 1) both;
}
.fight-btns {
    display: flex;
    justify-content: center;
    gap: 10px;
    margin-top: 6px;
}
.hand-head {
    flex-wrap: wrap;
    margin: 4px 0 2px;
}
.hand-head .name,
.hand-head .pts {
    white-space: nowrap;
}
.pts {
    opacity: 0.8;
}
.seg {
    margin-left: auto;
    display: inline-flex;
    padding: 2px;
    background: rgba(27, 35, 71, 0.08);
    border-radius: 999px;
}
.seg button {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 2px 9px;
    font-size: 0.72rem;
    font-weight: 700;
    color: rgba(27, 35, 71, 0.75);
    border-radius: 999px;
    transition: background 0.15s ease;
}
.seg button.on {
    color: #1b2347;
    background: #ffd23f;
}
.seg button:not(.on):hover {
    background: rgba(27, 35, 71, 0.08);
}
@media (max-width: 440px) {
    .seg :deep(.v-icon) {
        display: none;
    }
    .seg button {
        padding: 2px 7px;
    }
}
.hand {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: flex-start;
    gap: 6px var(--ggap);
    padding: 16px 0 2px;
    min-height: 92px;
}
.hgroup {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 4px 4px 0;
    border-radius: 12px;
}
.hgroup.meld {
    background: rgba(63, 209, 122, 0.14);
    box-shadow: inset 0 0 0 1.5px rgba(47, 180, 100, 0.6);
}
.hgroup.dead:not(.plain) {
    background: rgba(27, 35, 71, 0.05);
    box-shadow: inset 0 0 0 1.5px rgba(27, 35, 71, 0.12);
}
.hgroup.plain {
    padding-bottom: 4px;
}
.hgroup-cards {
    display: flex;
}
.hgroup-cards > * + * {
    margin-left: var(--step);
}
.glabel {
    margin: 3px 0 4px;
    padding: 0 8px;
    font-size: 0.66rem;
    font-weight: 800;
    line-height: 17px;
    white-space: nowrap;
    color: #0f3d24;
    background: #8ff0b8;
    border-radius: 9px;
}
.dead .glabel {
    color: #fff;
    background: rgba(27, 35, 71, 0.55);
}
.ghost {
    visibility: hidden;
}
.flyer {
    position: absolute;
    left: 0;
    top: 0;
    z-index: 40;
    pointer-events: none;
    transform-origin: 0 0;
    animation-name: fly;
    animation-timing-function: cubic-bezier(0.25, 0.8, 0.3, 1);
    animation-fill-mode: both;
    filter: drop-shadow(0 8px 10px rgba(0, 0, 0, 0.35));
}

/* controls */
.hint {
    min-height: 40px;
    margin: 10px 2px 8px;
    text-align: center;
    font-size: 0.84rem;
    font-weight: 600;
    color: #3a4569;
}
.controls {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
}
.ctl {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 9px 4px;
    font-size: 0.8rem;
    font-weight: 700;
    color: #1b2347;
    background: #f0f2f7;
    border-radius: 12px;
    transition:
        transform 0.12s ease,
        background 0.15s ease;
}
.ctl:disabled {
    opacity: 0.42;
}
.ctl.go {
    color: #fff;
    background: #2f6fe4;
    box-shadow: 0 3px 10px rgba(47, 111, 228, 0.35);
}
.ctl.call.go {
    background: #e0612a;
    box-shadow: 0 3px 10px rgba(224, 97, 42, 0.35);
}
.ctl.go:hover {
    transform: translateY(-1px);
}
.foot-note {
    margin-top: 12px;
    text-align: center;
    font-size: 0.72rem;
    color: #8a93ab;
}

/* round over */
.overlay {
    position: absolute;
    inset: 0;
    z-index: 60;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: 24px 12px;
    overflow-y: auto;
    border-radius: 22px;
    background: rgba(255, 255, 255, 0.9);
    backdrop-filter: blur(2px);
    animation: fade 0.3s ease both;
}
.result {
    width: 100%;
    max-width: 520px;
    text-align: center;
}
.burst {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 3.2rem;
    letter-spacing: 0.04em;
    color: #ffd23f;
    -webkit-text-stroke: 2px #1b2347;
    text-shadow: 4px 4px 0 #1b2347;
    animation: pop 0.5s cubic-bezier(0.3, 1.8, 0.5, 1) both;
}
.burst.lose {
    font-size: 2.4rem;
    color: #ef2b3c;
}
.sub {
    margin: 4px 0 12px;
    font-weight: 600;
}
.rows {
    display: grid;
    gap: 8px;
    margin-bottom: 16px;
    text-align: left;
}
.row {
    padding: 8px;
    border-radius: 12px;
    background: #f0f2f7;
    animation: rise 0.35s ease both;
}
.row:nth-child(2) {
    animation-delay: 0.08s;
}
.row:nth-child(3) {
    animation-delay: 0.16s;
}
.row.winner {
    background: #fff6d6;
    box-shadow: 0 0 0 2px #ffd23f;
}
.row-head {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.86rem;
}
.row-head .chip:not(.gold):not(.warn) {
    background: #dde3f0;
}
.row-pts {
    margin-left: auto;
    font-weight: 800;
}
.row-cards {
    --card-w: 32px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px;
    margin-top: 6px;
}
.held-meld {
    position: relative;
    display: inline-flex;
    gap: 2px;
    margin-right: 6px;
    padding: 2px;
    border-radius: 6px;
    background: rgba(63, 209, 122, 0.18);
    box-shadow: 0 0 0 1.5px #3fd17a;
    opacity: 0.75;
}
.held-meld .zero {
    position: absolute;
    top: -7px;
    right: -7px;
    min-width: 16px;
    padding: 0 4px;
    font-size: 0.66rem;
    font-weight: 800;
    line-height: 16px;
    text-align: center;
    color: #fff;
    background: #1d9a57;
    border-radius: 8px;
}
.primary {
    padding: 10px 26px;
    font-weight: 700;
    color: #fff;
    background: #2f6fe4;
    border-radius: 999px;
    box-shadow: 0 4px 12px rgba(47, 111, 228, 0.4);
}
.primary:hover {
    background: #2459c4;
}
.primary.danger {
    background: #e0612a;
}
.primary.ghosty {
    color: #1b2347;
    background: #eafff2;
    box-shadow: none;
}
.fight .primary {
    padding: 6px 20px;
}

@media (max-width: 420px) {
    .phone {
        padding: 4px 8px 14px;
    }
    .board {
        padding: 8px 5px 10px;
    }
    .ctl {
        font-size: 0.74rem;
    }
    .ctl .v-icon {
        display: none;
    }
    .middle {
        gap: 26px;
    }
}

/* Animations play regardless of prefers-reduced-motion (the owner wants them). */
@keyframes fly {
    from {
        transform: translate(var(--x0), var(--y0)) scale(var(--s0)) rotate(-4deg);
    }
    60% {
        transform: translate(calc(var(--x0) + (var(--x1) - var(--x0)) * 0.7), calc(var(--y0) + (var(--y1) - var(--y0)) * 0.7 - 14px)) scale(1.08) rotate(3deg);
    }
    to {
        transform: translate(var(--x1), var(--y1)) scale(1) rotate(0deg);
    }
}
@keyframes pulse {
    50% {
        box-shadow:
            0 0 0 4px #7dffb0,
            0 0 24px 9px rgba(57, 226, 124, 0.95);
        transform: translateY(-2px);
    }
}
@keyframes nudge {
    50% {
        transform: translate(4px, -6px);
    }
}
@keyframes rise {
    from {
        opacity: 0;
        transform: translateY(6px);
    }
}
@keyframes pop {
    from {
        opacity: 0;
        transform: scale(0.3) rotate(-10deg);
    }
    to {
        opacity: 1;
        transform: none;
    }
}
@keyframes fade {
    from {
        opacity: 0;
    }
}
</style>
