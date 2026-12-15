<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import ClashCard from '@/components/game/ClashCard.vue';
import ClashGlyph from '@/components/game/clash/ClashGlyph.vue';
import ClashSeat from '@/components/game/clash/ClashSeat.vue';
import OnlineLobby from '@/components/game/OnlineLobby.vue';
import * as G from '@/game/colorClash';
import { useOnline } from '@/game/online';

// Color Clash: a hidden colour-matching card game against three computer players.
// No link points here; it only opens at its own address.
const router = useRouter();
const STORE = 'tc2.colorclash';
const SEATS = [
    { seat: 1, element: 'ember', area: 'left' },
    { seat: 2, element: 'tide', area: 'top' },
    { seat: 3, element: 'grove', area: 'right' },
];
const HEX = Object.fromEntries(G.COLORS.map((c) => [c, G.COLOR_INFO[c].hex]));

// ---- saved settings and record ----
function readSave() {
    try {
        return JSON.parse(localStorage.getItem(STORE) || '{}');
    } catch {
        return {};
    }
}
const saved = readSave();
const sound = ref(saved.sound !== false);
const vibrate = ref(saved.vibrate !== false);
const wins = ref(Math.max(0, Number(saved.wins) || 0));
const games = ref(Math.max(0, Number(saved.games) || 0));
const arrangeMode = ref(saved.arrange === 'number' ? 'number' : 'color');
function save() {
    try {
        localStorage.setItem(STORE, JSON.stringify({ sound: sound.value, vibrate: vibrate.value, wins: wins.value, games: games.value, arrange: arrangeMode.value }));
    } catch {
        /* private window: the record just isn't kept */
    }
}
watch([sound, vibrate], save);

// ---- little sounds and buzzes ----
let ctx;
function beep(freq, ms, type = 'sine', gain = 0.06, delay = 0) {
    if (!sound.value) return;
    try {
        ctx ??= new (window.AudioContext || window.webkitAudioContext)();
        const t0 = ctx.currentTime + delay / 1000;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.value = freq;
        g.gain.setValueAtTime(gain, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
        o.connect(g).connect(ctx.destination);
        o.start(t0);
        o.stop(t0 + ms / 1000);
    } catch {
        /* no audio */
    }
}
const tune = (notes, gap = 90, type = 'triangle', ms = 140) => notes.forEach((f, i) => beep(f, ms, type, 0.06, i * gap));
const buzz = (ms) => vibrate.value && navigator.vibrate?.(ms);

// ---- game state ----
const state = shallowRef(G.newGame());
const busy = ref(false); // the human's own card is flying
const settings = ref(false);
const stage = ref(null);
const handEl = ref(null);
const drawEl = ref(null);
const discardEl = ref(null);
const leaving = ref(null); // id of the human card in flight
const fresh = ref(new Set()); // human cards that just arrived
const bubbles = ref({}); // seat -> { text, key }
const stamp = ref(null); // { text, color, key }
const burst = ref(null); // { color, key }
const toast = ref('');
const dirFlip = ref(0);
let gen = 0; // bumps on every new round so old timers stop
let runningGen = -1;
let uid = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const me = computed(() => state.value.players[0]);
const top = computed(() => G.topCard(state.value));
const myTurn = computed(() => state.value.current === 0 && state.value.phase !== 'over');
const legal = computed(() => new Set(G.legalCards(state.value, 0)));
const canCall = computed(() => G.canCallLastCard(state.value, 0));
const canCatch = computed(() => {
    const pd = state.value.pending;
    return !!pd && !pd.called && pd.player !== 0 && state.value.phase !== 'over';
});
const status = computed(() => {
    const s = state.value;
    if (s.phase === 'over') return s.winner === 0 ? 'You cleared your hand!' : `${s.players[s.winner].name} wins the round`;
    if (s.current !== 0) return `${s.players[s.current].name} is playing…`;
    if (s.stack) {
        const answer = s.stack.kind === 'draw2' ? 'a +2 or +4' : 'a +4';
        return legal.value.size ? `+${s.stack.count} on you: fight back with ${answer}, or tap the draw pile to take it` : `+${s.stack.count} on you: tap the draw pile to take it`;
    }
    if (s.phase === 'drawn') return 'You can play the card you drew, or keep it';
    if (!legal.value.size) return 'No match: tap the draw pile';
    return `Your turn: match ${G.COLOR_INFO[s.activeColor].name}${top.value.kind === 'num' ? ` or ${top.value.value}` : ''}`;
});

function say(seat, text) {
    bubbles.value = { ...bubbles.value, [seat]: { text, key: ++uid } };
    const k = uid;
    setTimeout(() => {
        if (bubbles.value[seat]?.key === k) {
            const b = { ...bubbles.value };
            delete b[seat];
            bubbles.value = b;
        }
    }, 1700);
}
function showStamp(text, color = '#ffffff') {
    stamp.value = { text, color, key: ++uid };
    const k = uid;
    setTimeout(() => stamp.value?.key === k && (stamp.value = null), 1000);
}
function showBurst(color) {
    burst.value = { color, key: ++uid };
    const k = uid;
    setTimeout(() => burst.value?.key === k && (burst.value = null), 950);
}
function showToast(text) {
    toast.value = text;
    setTimeout(() => toast.value === text && (toast.value = ''), 1800);
}

// ---- flying cards (Web Animations; independent of reduced-motion settings) ----
const flyers = ref([]);
const seatEl = (p) => (p === 0 ? handEl.value : stage.value?.querySelector(`[data-seat="${p}"] .fan`));
const handCardEl = (id) => stage.value?.querySelector(`[data-card="${id}"]`);
async function fly({ card = null, faceDown = false, from, to, width = 60, delay = 0, duration = 400 }) {
    const st = stage.value;
    if (!st || !from || !to) return;
    const sr = st.getBoundingClientRect();
    const fr = from.getBoundingClientRect();
    const tr = to.getBoundingClientRect();
    const h = (width * 8.8) / 6;
    const x = tr.left + tr.width / 2 - sr.left - width / 2;
    const y = tr.top + tr.height / 2 - sr.top - h / 2;
    const dx = fr.left + fr.width / 2 - (tr.left + tr.width / 2);
    const dy = fr.top + fr.height / 2 - (tr.top + tr.height / 2);
    const id = ++uid;
    flyers.value = [...flyers.value, { id, card, faceDown, x, y, width }];
    await nextTick();
    const el = st.querySelector(`[data-fly="${id}"]`);
    const spin = (Math.random() * 40 - 20).toFixed(1);
    try {
        if (!el?.animate) throw new Error('no WAAPI');
        await el.animate(
            [
                { transform: `translate(${dx}px, ${dy}px) scale(0.55) rotate(${spin}deg)`, opacity: 0.85 },
                { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 30}px) scale(1.12) rotate(${spin / 3}deg)`, opacity: 1, offset: 0.6 },
                { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
            ],
            { duration, delay, easing: 'cubic-bezier(.25,.8,.35,1)', fill: 'backwards' },
        ).finished;
    } catch {
        await sleep(duration + delay);
    }
    flyers.value = flyers.value.filter((f) => f.id !== id);
}
function penaltyFlights(victim, cards) {
    const target = seatEl(victim);
    return Promise.all(cards.map((c, i) => fly({ card: victim === 0 ? c : null, faceDown: victim !== 0, from: drawEl.value, to: target, width: 44, delay: i * 110, duration: 360 })));
}

// ---- applying actions ----
async function commit(next) {
    const prev = state.value;
    state.value = next;
    const L = next.last;
    if (next.reshuffles > prev.reshuffles) {
        showToast('Discards shuffled back into the draw pile');
        tune([300, 380, 460], 60, 'sine', 90);
    }
    if (!L) return;
    if (L.type === 'play' || L.type === 'start') {
        const color = HEX[next.activeColor];
        if (L.type === 'play') beep(520 + Math.random() * 120, 80, 'triangle');
        if (L.effect === 'skip') {
            showStamp('SKIP', color);
            say(L.victim, 'Skipped!');
            beep(220, 160, 'square', 0.04);
        } else if (L.effect === 'reverse') {
            showStamp('REVERSE', color);
            dirFlip.value++;
            tune([440, 330], 90, 'square', 120);
        } else if (L.effect === 'draw2' || L.effect === 'prism4') {
            const total = L.stack ?? (L.effect === 'draw2' ? 2 : 4);
            const add = L.effect === 'draw2' ? 2 : 4;
            showStamp(total > add ? `+${add} → +${total}` : `+${add}`, color);
            say(L.victim, L.type === 'start' ? '+2 cards' : `+${total} coming!`);
            beep(L.effect === 'draw2' ? 160 : 120, 300, 'sawtooth', 0.05);
            if (L.victim === 0 && L.type === 'play') buzz(80);
        }
        if (L.effect === 'prism' || L.effect === 'prism4') {
            showBurst(color);
            tune([523, 659, 784, 1046], 55, 'sine', 120);
        }
        if (L.drawn?.length) {
            if (L.victim === 0) buzz(140);
            markFresh(L.victim, L.drawn);
            await penaltyFlights(L.victim, L.drawn);
        }
        if (next.phase === 'over') endRound();
    } else if (L.type === 'penalty') {
        showStamp(`+${L.count}`, '#ff4d6d');
        say(L.player, `Takes ${L.count}!`);
        beep(110, 340, 'sawtooth', 0.05);
        if (L.player === 0) buzz(160);
        markFresh(L.player, L.drawn);
        await penaltyFlights(L.player, L.drawn);
    } else if (L.type === 'caught') {
        showStamp('CAUGHT!', '#ffd23f');
        say(L.player, 'Caught! +2');
        beep(140, 260, 'sawtooth', 0.05);
        if (L.player === 0) buzz(160);
        markFresh(L.player, L.drawn);
        await penaltyFlights(L.player, L.drawn);
    } else if (L.type === 'call') {
        say(L.player, 'Last card!');
        tune([880, 1175], 80, 'triangle', 110);
    }
}
function markFresh(p, cards) {
    if (p !== 0 || !cards?.length) return;
    fresh.value = new Set([...fresh.value, ...cards.map((c) => c.id)]);
    setTimeout(() => {
        const f = new Set(fresh.value);
        cards.forEach((c) => f.delete(c.id));
        fresh.value = f;
    }, 700);
}

/**
 * Fly a card from seat p to the discard pile, then apply the play. Returns false if the round changed.
 * Online, `server` is the state the server sent; it is shown instead of running the rules here.
 */
async function doPlay(p, cardId, color, g, server = null) {
    const card = state.value.players[p].hand.find((c) => c.id === cardId);
    if (!card) {
        if (server) await commit(server);
        return false;
    }
    if (p === 0) leaving.value = cardId;
    await fly({ card, from: p === 0 ? handCardEl(cardId) : seatEl(p), to: discardEl.value, width: 64, duration: p === 0 ? 340 : 420 });
    if (g !== gen) return false;
    leaving.value = null;
    await commit(server ?? G.applyPlay(state.value, p, cardId, color));
    return g === gen;
}
async function doDraw(p, g, server = null) {
    const next = server ?? G.drawCard(state.value, p);
    if (next.last.type === 'penalty') {
        await commit(next); // flies the whole stack
        return g === gen;
    }
    const c = next.last.drawn[0];
    beep(300, 70, 'sine');
    if (c) await fly({ card: p === 0 ? c : null, faceDown: p !== 0, from: drawEl.value, to: seatEl(p), width: p === 0 ? 60 : 44, duration: 380 });
    if (g !== gen) return false;
    if (c) markFresh(p, [c]);
    await commit(next);
    if (!c) showToast('Nothing left to draw');
    return g === gen;
}

// ---- computer turns ----
async function runComputers() {
    const g = gen;
    if (runningGen === g || isOnline.value) return; // online, the server plays the computers
    runningGen = g;
    try {
        while (g === gen && !isOnline.value && state.value.phase !== 'over' && state.value.current !== 0) {
            const p = state.value.current;
            const pd = state.value.pending;
            // Longer pause while an uncalled last card is open, so the human can react.
            await sleep(pd && !pd.called ? 1800 : 720 + Math.random() * 180);
            if (g !== gen) return;
            // The computers always catch a human who forgot to say "Last card!".
            const pd2 = state.value.pending;
            if (pd2 && !pd2.called && pd2.player === 0) {
                await commit(G.catchLastCard(state.value, p));
                await sleep(450);
                if (g !== gen) return;
            }
            const move = G.aiChoose(state.value, p);
            if (move.action === 'draw') {
                if (!(await doDraw(p, g))) return;
                if (state.value.phase === 'drawn' && state.value.current === p) {
                    await sleep(520);
                    if (g !== gen) return;
                    const again = G.aiChoose(state.value, p);
                    if (again.action === 'play') {
                        if (!(await aiPlay(p, again, g))) return;
                    } else await commit(G.passTurn(state.value, p));
                }
            } else if (move.action === 'play') {
                if (!(await aiPlay(p, move, g))) return;
            } else {
                await commit(G.passTurn(state.value, p));
            }
        }
    } finally {
        if (runningGen === g) runningGen = -1;
    }
}
async function aiPlay(p, move, g) {
    // Computers call "Last card!" as they play their second-last card, but forget 1 time in 10.
    if (state.value.players[p].hand.length === 2 && Math.random() >= 0.1) await commit(G.callLastCard(state.value, p));
    return doPlay(p, move.cardId, move.color, g);
}

// ---- the human's moves ----
const picker = ref(false);
let pickResolve = null;
function pickColor() {
    picker.value = true;
    return new Promise((r) => (pickResolve = r));
}
function choose(color) {
    picker.value = false;
    pickResolve?.(color);
    pickResolve = null;
}
watch(picker, (open) => !open && pickResolve && choose(null));

const wobble = ref(null);
async function tapCard(card) {
    if (!myTurn.value || busy.value) return;
    if (!legal.value.has(card.id)) {
        wobble.value = card.id;
        setTimeout(() => wobble.value === card.id && (wobble.value = null), 400);
        beep(140, 120, 'sawtooth', 0.04);
        buzz(60);
        return;
    }
    let color = null;
    if (G.isWild(card)) {
        color = await pickColor();
        if (!color) return;
    }
    if (isOnline.value) {
        if (!myTurn.value || busy.value) return;
        busy.value = true;
        online.act({ type: 'play', cardId: card.id, color });
        return;
    }
    const g = gen;
    busy.value = true;
    try {
        if (!(await doPlay(0, card.id, color, g))) return;
    } finally {
        busy.value = false;
        leaving.value = null;
    }
    runComputers();
}
async function tapDraw() {
    if (!myTurn.value || busy.value || state.value.phase !== 'play') return;
    if (isOnline.value) {
        busy.value = true;
        online.act({ type: 'draw' });
        return;
    }
    const g = gen;
    busy.value = true;
    try {
        if (!(await doDraw(0, g))) return;
    } finally {
        busy.value = false;
    }
    if (state.value.phase !== 'drawn') runComputers();
}
async function keepDrawn() {
    if (!myTurn.value || busy.value || state.value.phase !== 'drawn') return;
    if (isOnline.value) {
        busy.value = true;
        online.act({ type: 'pass' });
        return;
    }
    await commit(G.passTurn(state.value, 0));
    runComputers();
}
function callLast() {
    if (!canCall.value) return;
    if (isOnline.value) return online.act({ type: 'call' }); // the stamp shows when the server confirms
    commit(G.callLastCard(state.value, 0));
    showStamp('LAST CARD!', '#ffd23f');
}
async function catchThem() {
    if (!canCatch.value) return;
    buzz(40);
    if (isOnline.value) return online.act({ type: 'catch' });
    await commit(G.catchLastCard(state.value, 0));
}

// ---- online play: the server runs the game, this page shows it ----
const lobby = ref(false);
const online = useOnline('clash', onServer);
const isOnline = computed(() => online.active && !!online.room?.started);

/** A view from the server: you are seat 0 ("You"); cards you can't see are { id, hidden }. */
function prepView(view) {
    view.players[0].name = 'You';
    return view;
}
/** Swap a hidden stand-in card in `st` for the real card (now visible to you). */
function revealIn(st, token, card) {
    for (const list of [...st.players.map((p) => p.hand), st.draw]) {
        const i = list.findIndex((c) => c.id === token);
        if (i >= 0) return void (list[i] = card);
    }
}
function findCard(st, id) {
    for (const list of [...st.players.map((p) => p.hand), st.discard, st.draw]) {
        const c = list.find((x) => x.id === id);
        if (c) return c;
    }
    return null;
}

async function onServer(msg) {
    if (msg.t === 'error') {
        if (isOnline.value) showToast(msg.message);
        if (msg.resync) busy.value = false;
        return;
    }
    if (msg.t === 'state') {
        gen++; // stops any local game still animating
        resetTable();
        lobby.value = false;
        const view = prepView(msg.state);
        if (view.turn === 0 && view.last?.type === 'start') {
            // a fresh deal: show it like a local new round
            state.value = view;
            fresh.value = new Set(view.players[0].hand.map((c) => c.id));
            setTimeout(() => (fresh.value = new Set()), 900);
            await commit(view);
        } else {
            state.value = view; // rejoined mid-round, or after it ended
            roundOver.value = view.phase === 'over';
        }
        return;
    }
    // one move by someone at the table (`by` is their seat as you see it)
    const g = gen;
    const next = prepView(msg.state);
    const a = msg.action;
    const st = state.value;
    for (const [token, id] of Object.entries(msg.reveal ?? {})) {
        const card = findCard(next, id);
        if (card) revealIn(st, token, card);
    }
    busy.value = true;
    try {
        if (a.type === 'play') await doPlay(msg.by, a.cardId, a.color, g, next);
        else if (a.type === 'draw') await doDraw(msg.by, g, next);
        else {
            await commit(next);
            if (a.type === 'call' && msg.by === 0) showStamp('LAST CARD!', '#ffd23f');
        }
    } finally {
        if (g === gen) {
            busy.value = false;
            leaving.value = null;
        }
    }
}

// Back to a game against the computer after leaving a room.
watch(
    () => online.active,
    (on, was) => {
        if (was && !on) newRound();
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
    else newRound();
}


// ---- rounds ----
const roundOver = ref(false);
function endRound() {
    games.value++;
    if (state.value.winner === 0) {
        wins.value++;
        buzz([60, 40, 120]);
        setTimeout(() => tune([523, 659, 784, 1046, 1318], 110, 'triangle', 170), 250);
    } else {
        setTimeout(() => tune([392, 330, 262], 160, 'sine', 220), 250);
    }
    save();
    setTimeout(() => (roundOver.value = true), 600);
}
function resetTable() {
    flyers.value = [];
    leaving.value = null;
    busy.value = false;
    roundOver.value = false;
    picker.value = false;
    bubbles.value = {};
    stamp.value = null;
    burst.value = null;
}
function newRound() {
    gen++;
    resetTable();
    state.value = G.newGame();
    fresh.value = new Set(state.value.players[0].hand.map((c) => c.id));
    setTimeout(() => (fresh.value = new Set()), 900);
    commit(state.value).then(() => runComputers());
}
function resetStats() {
    wins.value = 0;
    games.value = 0;
    save();
    settings.value = false;
}

// ---- hand layout: overlap the cards when they don't fit ----
const handWidth = ref(360);
let ro;
onMounted(() => {
    if (handEl.value && window.ResizeObserver) {
        ro = new ResizeObserver(([e]) => (handWidth.value = e.contentRect.width));
        ro.observe(handEl.value);
    }
    // Invite link (?room=CODE) or a room you were in before a reload: go back to it.
    const code = online.suggestedCode();
    // Otherwise the lobby opens first: play with the computer, create a room or join one.
    if (code && online.name) online.join(code);
    else lobby.value = true;
});
onBeforeUnmount(() => {
    online.close();
    gen++;
    ro?.disconnect();
});
const cardW = computed(() => (handWidth.value < 420 ? 58 : 70));
// Hand order. "Color" (default): one group per colour, wilds last. "Number": matching numbers
// and matching action cards side by side across colours, wilds last. A gap separates groups.
const COLOR_ORDER = { ember: 0, tide: 1, grove: 2, spark: 3 };
const KIND_ORDER = { num: 0, skip: 1, reverse: 2, draw2: 3, prism: 4, prism4: 5 };
const handGroups = computed(() => {
    const byColor = (a, b) => (COLOR_ORDER[a.color] ?? 9) - (COLOR_ORDER[b.color] ?? 9);
    const byKind = (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.value ?? 0) - (b.value ?? 0);
    const key = arrangeMode.value === 'number' ? (c) => (c.color ? `${c.kind}:${c.value ?? ''}` : 'wild') : (c) => c.color ?? 'wild';
    const sorted = me.value.hand.slice().sort(arrangeMode.value === 'number' ? (a, b) => (!a.color) - (!b.color) || byKind(a, b) || byColor(a, b) : (a, b) => byColor(a, b) || byKind(a, b));
    const groups = [];
    for (const c of sorted) {
        const g = groups[groups.length - 1];
        if (g && key(g[0]) === key(c)) g.push(c);
        else groups.push([c]);
    }
    return groups;
});
const sortedHand = computed(() => handGroups.value.flat());
const GROUP_GAP = 10;
const handStep = computed(() => {
    const n = me.value.hand.length;
    if (n <= 1) return cardW.value;
    const gaps = (handGroups.value.length - 1) * GROUP_GAP;
    const fit = (handWidth.value - cardW.value - 8 - gaps) / (n - 1);
    return Math.max(24, Math.min(cardW.value + 6, fit));
});
/** Left offset of each hand card, with the group gaps added. */
const cardLeft = computed(() => {
    const out = [];
    let x = 0;
    handGroups.value.forEach((g, gi) => {
        if (gi) x += GROUP_GAP;
        g.forEach(() => {
            out.push(x);
            x += handStep.value;
        });
    });
    return out;
});
/** A coloured bar under each group of the hand (its colour, or a rainbow for wilds / mixed). */
const groupBars = computed(() => {
    let i = 0;
    return handGroups.value.map((g) => {
        const left = cardLeft.value[i] ?? 0;
        i += g.length;
        const last = i >= cardLeft.value.length;
        // the visible part of the group: the next group overlaps nothing, but its own cards do
        const right = (cardLeft.value[i - 1] ?? left) + (last ? cardW.value : Math.min(cardW.value, handStep.value));
        const colors = new Set(g.map((c) => c.color));
        const one = colors.size === 1 && g[0].color;
        return { key: g[0].id, left, width: right - left, color: one ? HEX[g[0].color] : null };
    });
});
const rowWidth = computed(() => (cardLeft.value.length ? cardLeft.value[cardLeft.value.length - 1] + cardW.value : cardW.value));
function arrange() {
    arrangeMode.value = arrangeMode.value === 'number' ? 'color' : 'number';
    save();
}

const glow = computed(() => HEX[state.value.activeColor] || '#ffffff');
const confetti = computed(() =>
    Array.from({ length: 40 }, (_, i) => ({
        left: (i * 37 + games.value * 11) % 100,
        delay: ((i * 0.13) % 1.4).toFixed(2),
        dur: (1.8 + ((i * 0.29) % 1.3)).toFixed(2),
        rot: (i * 53) % 360,
        el: G.COLORS[i % 4],
    })),
);
const winnerName = computed(() => (state.value.winner === null ? '' : state.value.players[state.value.winner].name));
</script>

<template>
    <div class="arcade">
        <div class="panel">
            <!-- top bar -->
            <header class="top">
                <button type="button" class="icon-btn" aria-label="Back to Overview" @click="router.push('/')">
                    <v-icon>mdi-chevron-left</v-icon>
                </button>
                <div class="title">
                    <span class="t-glyph"><ClashGlyph name="prism" /></span>
                    Color Clash
                </div>
                <button type="button" class="icon-btn online-btn" :class="{ on: isOnline }" aria-label="Play online" title="Play online with friends" @click="lobby = true">
                    <v-icon>mdi-account-multiple</v-icon>
                    <span v-if="online.room" class="room-code">{{ online.room.code }}</span>
                </button>
                <button type="button" class="icon-btn" aria-label="Settings" @click="settings = true">
                    <v-icon>mdi-cog-outline</v-icon>
                </button>
            </header>
            <div class="stats">
                <span class="pill" title="Rounds you won">Wins {{ wins }}</span>
                <span class="status" aria-live="polite">{{ status }}</span>
                <span class="pill" title="Rounds played">Games {{ games }}</span>
            </div>

            <div ref="stage" class="stage">
                <!-- the table -->
                <div class="table">
                    <ClashSeat
                        v-for="s in SEATS"
                        :key="s.seat"
                        :class="`a-${s.area}`"
                        :seat="s.seat"
                        :name="state.players[s.seat].name"
                        :element="s.element"
                        :count="state.players[s.seat].hand.length"
                        :active="state.current === s.seat && state.phase !== 'over'"
                        :vertical="s.area !== 'top'"
                        :bubble="bubbles[s.seat]?.text || ''"
                        :bubble-key="bubbles[s.seat]?.key || 0"
                    />

                    <div class="center a-center">
                        <div :key="dirFlip" class="dir" :class="{ ccw: state.direction < 0, flipped: dirFlip > 0 }" aria-hidden="true">
                            <svg viewBox="0 0 100 100">
                                <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(200,210,255,.14)" stroke-width="1.5" stroke-dasharray="3 5" />
                                <g v-for="a in [0, 120, 240]" :key="a" :transform="`rotate(${a} 50 50)`">
                                    <path d="M50 6 a44 44 0 0 1 30 12" fill="none" :stroke="glow" stroke-width="2.6" stroke-linecap="round" opacity=".75" />
                                    <path d="M80 18 l-1.5 -6.5 M80 18 l-6.6 1" fill="none" :stroke="glow" stroke-width="2.6" stroke-linecap="round" opacity=".9" />
                                </g>
                            </svg>
                        </div>
                        <button
                            ref="drawEl"
                            type="button"
                            class="pile draw"
                            :class="{ ready: myTurn && state.phase === 'play' && (!legal.size || state.stack) && !busy }"
                            :aria-label="`Draw pile, ${state.draw.length} cards`"
                            @click="tapDraw"
                        >
                            <span v-if="state.draw.length > 2" class="under u2"><ClashCard face-down :width="64" /></span>
                            <span v-if="state.draw.length > 1" class="under u1"><ClashCard face-down :width="64" /></span>
                            <ClashCard v-if="state.draw.length" face-down :width="64" />
                            <span v-else class="empty-pile">empty</span>
                            <span class="pile-count">{{ state.draw.length }}</span>
                            <span v-if="state.stack" class="stack-badge">+{{ state.stack.count }}</span>
                        </button>
                        <div ref="discardEl" class="pile discard" :aria-label="`Top card ${G.describe(top)}, colour ${G.COLOR_INFO[state.activeColor].name}`">
                            <span class="active-glow" :style="{ '--g': glow }" />
                            <span v-if="state.discard.length > 1" class="under tilt"><ClashCard :card="state.discard[state.discard.length - 2]" :width="64" /></span>
                            <ClashCard :key="top.id" class="top-card" :card="top" :width="64" />
                            <span class="active-chip" :style="{ '--g': glow }">
                                <ClashGlyph :name="state.activeColor" />
                            </span>
                        </div>
                    </div>
                </div>

                <!-- the human -->
                <div class="me" :class="{ active: myTurn }">
                    <div class="me-bar">
                        <span class="me-name">You · {{ me.hand.length }} card{{ me.hand.length === 1 ? '' : 's' }}</span>
                        <div class="me-actions">
                            <button type="button" class="act arrange" :title="arrangeMode === 'number' ? 'Matching numbers together: tap to group by color' : 'Grouped by color: tap to put matching numbers together'" @click="arrange">
                                <v-icon size="14">mdi-auto-fix</v-icon>{{ arrangeMode === 'number' ? 'Number' : 'Color' }}
                            </button>
                            <button v-if="canCatch" type="button" class="act catch" @click="catchThem">Catch!</button>
                            <button v-if="myTurn && state.phase === 'drawn'" type="button" class="act keep" @click="keepDrawn">Keep</button>
                            <button
                                type="button"
                                class="act last"
                                :class="{ urgent: state.pending?.player === 0 && !state.pending.called, done: (state.pending?.player === 0 && state.pending.called) || state.declared[0] }"
                                :disabled="!canCall"
                                @click="callLast"
                            >
                                Last card!
                            </button>
                        </div>
                    </div>
                    <div ref="handEl" class="hand" :style="{ '--w': `${cardW}px`, '--step': `${handStep}px` }">
                        <div class="hand-row" :style="{ width: `${rowWidth}px` }">
                            <button
                                v-for="(c, i) in sortedHand"
                                :key="c.id"
                                type="button"
                                class="hand-card"
                                :class="{ leaving: leaving === c.id, fresh: fresh.has(c.id), wobble: wobble === c.id }"
                                :style="{ left: `${cardLeft[i] ?? i * handStep}px`, zIndex: i + 1 }"
                                :data-card="c.id"
                                :aria-label="`${G.describe(c)}${legal.has(c.id) ? ', playable' : ''}`"
                                @click="tapCard(c)"
                            >
                                <ClashCard :card="c" :width="cardW" :playable="myTurn && !busy && legal.has(c.id)" :dim="myTurn && !legal.has(c.id)" />
                            </button>
                            <span
                                v-for="b in groupBars"
                                :key="b.key"
                                class="group-bar"
                                :class="{ mixed: !b.color }"
                                :style="{ left: `${b.left + 4}px`, width: `${Math.max(8, b.width - 8)}px`, '--gc': b.color || '#c9b4ff' }"
                                aria-hidden="true"
                            />
                        </div>
                    </div>
                </div>

                <!-- effects -->
                <div v-if="burst" :key="burst.key" class="burst" :style="{ '--b': burst.color }" aria-hidden="true">
                    <span class="ring" />
                    <span class="ring r2" />
                    <span v-for="n in 12" :key="n" class="ray" :style="{ '--a': `${n * 30}deg` }" />
                </div>
                <div v-if="stamp" :key="stamp.key" class="stamp" :style="{ '--s': stamp.color }" aria-hidden="true">
                    <span>{{ stamp.text }}</span>
                </div>
                <div v-if="toast" class="toast">{{ toast }}</div>
                <div class="flyers" aria-hidden="true">
                    <div v-for="f in flyers" :key="f.id" class="flyer" :data-fly="f.id" :style="{ left: `${f.x}px`, top: `${f.y}px` }">
                        <ClashCard :card="f.card" :face-down="f.faceDown || !f.card" :width="f.width" />
                    </div>
                </div>

                <!-- round end -->
                <div v-if="roundOver" class="overlay">
                    <div v-if="state.winner === 0" class="confetti" aria-hidden="true">
                        <span
                            v-for="(c, i) in confetti"
                            :key="i"
                            :style="{ left: `${c.left}%`, color: HEX[c.el], '--rot': `${c.rot}deg`, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s` }"
                            ><ClashGlyph :name="c.el"
                        /></span>
                    </div>
                    <div class="result">
                        <div class="big" :class="{ lose: state.winner !== 0 }">{{ state.winner === 0 ? 'YOU WIN!' : `${winnerName} wins` }}</div>
                        <div class="sub">Record: {{ wins }} win{{ wins === 1 ? '' : 's' }} in {{ games }} game{{ games === 1 ? '' : 's' }}</div>
                        <button v-if="!isOnline || online.room.host" type="button" class="primary" @click="playAgain">Play again</button>
                        <div v-else class="sub">Waiting for the host to start the next round…</div>
                    </div>
                </div>
            </div>

            <div class="foot-note">Match the colour, number or symbol. Prism cards fit anywhere. Down to one card? Hit <b>Last card!</b></div>
        </div>

        <OnlineLobby v-model="lobby" :online="online" :first="firstLobby" title="Color Clash" @computer="playComputer" />

        <!-- colour picker -->
        <v-dialog v-model="picker" max-width="340">
            <v-card class="pick" rounded="xl">
                <div class="pick-title">Choose a colour</div>
                <div class="pick-grid">
                    <button v-for="c in G.COLORS" :key="c" type="button" class="pick-btn" :style="{ '--c': HEX[c] }" @click="choose(c)">
                        <span class="pick-glyph"><ClashGlyph :name="c" /></span>
                        {{ G.COLOR_INFO[c].name }}
                    </button>
                </div>
                <v-btn variant="text" block class="mt-2" @click="choose(null)">Cancel</v-btn>
            </v-card>
        </v-dialog>

        <!-- settings -->
        <v-dialog v-model="settings" max-width="360">
            <v-card class="pa-4" rounded="xl">
                <div class="text-h6 mb-2">Settings</div>
                <v-switch v-model="sound" label="Sound" color="primary" hide-details density="compact" />
                <v-switch v-model="vibrate" label="Vibration" color="primary" hide-details density="compact" />
                <div class="d-flex ga-2 mt-4">
                    <v-btn variant="tonal" :disabled="isOnline && !online.room.host" @click="playAgain(), (settings = false)">New round</v-btn>
                    <v-spacer />
                    <v-btn variant="text" color="error" @click="resetStats">Reset record</v-btn>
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
.panel {
    width: 100%;
    max-width: 640px;
    padding: 6px 12px 16px;
    color: #e6e9ff;
    background:
        radial-gradient(120% 80% at 50% 40%, #1d2546 0%, #10142a 60%, #0a0d1c 100%),
        #0a0d1c;
    border: 1px solid rgba(150, 160, 255, 0.15);
    border-radius: 22px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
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
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-size: 1.25rem;
    font-weight: 800;
    letter-spacing: 0.02em;
    background: linear-gradient(90deg, #ff5a2c, #a45cff, #2f8cff, #2bd67b);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
}
.t-glyph {
    width: 22px;
    height: 22px;
}
.icon-btn {
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    color: #b9c2ff;
}
.icon-btn:hover {
    background: rgba(255, 255, 255, 0.08);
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
.stats {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.pill {
    flex: none;
    padding: 4px 10px;
    font-size: 0.78rem;
    font-weight: 700;
    background: rgba(255, 255, 255, 0.07);
    border-radius: 10px;
}
.status {
    flex: 1;
    min-width: 0;
    text-align: center;
    font-size: 0.8rem;
    color: #aab3e0;
}
.stage {
    position: relative;
    margin-top: 8px;
}
.table {
    display: grid;
    grid-template-columns: minmax(64px, 1fr) minmax(170px, 2.4fr) minmax(64px, 1fr);
    grid-template-areas:
        '. top .'
        'left center right';
    align-items: center;
    justify-items: center;
    gap: 4px;
    padding: 8px 4px 12px;
    background: radial-gradient(ellipse at 50% 60%, rgba(90, 100, 200, 0.16), transparent 70%);
    border-radius: 24px;
}
.a-top {
    grid-area: top;
}
.a-left {
    grid-area: left;
}
.a-right {
    grid-area: right;
}
.a-center {
    grid-area: center;
}
.center {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 18px;
    width: 100%;
    min-height: 150px;
}
.dir {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 178px;
    height: 178px;
    margin: -89px 0 0 -89px;
    pointer-events: none;
    animation: spin 9s linear infinite;
}
.dir.ccw {
    animation-direction: reverse;
}
.dir svg {
    width: 100%;
    height: 100%;
}
.dir.flipped {
    animation:
        flip 0.6s ease,
        spin 9s linear 0.6s infinite;
}
.dir.flipped.ccw {
    animation:
        flip 0.6s ease,
        spin 9s linear 0.6s infinite reverse;
}
.pile {
    position: relative;
    z-index: 1;
    width: 64px;
    height: 94px;
}
.pile .under {
    position: absolute;
    left: 0;
    top: 0;
}
.u1 {
    transform: translate(-2px, 2px);
}
.u2 {
    transform: translate(-4px, 4px);
}
.under.tilt {
    transform: rotate(-9deg) translate(-4px, 2px);
    opacity: 0.85;
}
.draw {
    cursor: pointer;
    border-radius: 10px;
}
.draw.ready {
    animation: nudge 1.2s ease-in-out infinite;
}
.pile-count {
    position: absolute;
    bottom: -18px;
    left: 0;
    right: 0;
    font-size: 0.7rem;
    color: #8f98c7;
    text-align: center;
}
.stack-badge {
    position: absolute;
    top: -10px;
    right: -12px;
    z-index: 3;
    padding: 2px 8px;
    border-radius: 999px;
    background: #ff4d6d;
    color: #fff;
    font-weight: 800;
    font-size: 0.85rem;
    box-shadow: 0 0 0 2px #1a1d33, 0 0 14px rgba(255, 77, 109, 0.7);
    animation: stack-pulse 0.9s ease-in-out infinite alternate;
    pointer-events: none;
}
@keyframes stack-pulse {
    to {
        transform: scale(1.12);
    }
}
.empty-pile {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 64px;
    height: 94px;
    font-size: 0.75rem;
    color: #6c759f;
    border: 2px dashed #3a4270;
    border-radius: 10px;
}
.active-glow {
    position: absolute;
    inset: -26px;
    border-radius: 50%;
    background: radial-gradient(circle, var(--g) 0%, transparent 65%);
    opacity: 0.55;
    filter: blur(6px);
    transition: background 0.4s ease;
    animation: breathe 2.2s ease-in-out infinite;
}
.top-card {
    position: relative;
    animation: land 0.35s cubic-bezier(0.3, 1.6, 0.5, 1);
}
.active-chip {
    position: absolute;
    right: -12px;
    top: -12px;
    z-index: 2;
    width: 26px;
    height: 26px;
    padding: 4px;
    color: var(--g);
    background: #0b0f1a;
    border: 2px solid var(--g);
    border-radius: 50%;
    box-shadow: 0 0 10px var(--g);
}

/* the human's area */
.me {
    margin-top: 4px;
    padding: 6px 4px 4px;
    border-radius: 18px;
    transition: box-shadow 0.3s ease;
}
.me.active {
    box-shadow:
        0 0 0 2px #a45cff,
        0 0 22px rgba(164, 92, 255, 0.45);
    animation: me-turn 1.4s ease-in-out infinite;
}
.me-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-height: 36px;
    padding: 0 4px;
}
.me-name {
    font-size: 0.8rem;
    font-weight: 700;
    color: #cfd5ff;
}
.me-actions {
    display: flex;
    gap: 6px;
}
.act {
    padding: 6px 12px;
    font-size: 0.8rem;
    font-weight: 800;
    border-radius: 999px;
    transition:
        transform 0.12s ease,
        opacity 0.2s ease;
}
.act:active:not(:disabled) {
    transform: scale(0.94);
}
.act.last {
    color: #0b0f1a;
    background: linear-gradient(90deg, #ffd23f, #ff8a2c);
    box-shadow: 0 0 12px rgba(255, 180, 60, 0.5);
}
.act.last:disabled {
    opacity: 0.35;
    box-shadow: none;
}
.act.last.urgent {
    animation: urgent 0.6s ease-in-out infinite;
}
.act.last.done {
    opacity: 1;
    background: #2bd67b;
}
.act.catch {
    color: #fff;
    background: #ff3b5c;
    box-shadow: 0 0 14px rgba(255, 59, 92, 0.7);
    animation: urgent 0.6s ease-in-out infinite;
}
.act.keep {
    color: #e6e9ff;
    background: rgba(255, 255, 255, 0.12);
}
.act.arrange {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: #e6e9ff;
    background: rgba(120, 140, 255, 0.22);
}
.hand {
    position: relative;
    height: calc(var(--w) * 8.8 / 6 + 26px);
    overflow-x: auto;
    overflow-y: hidden;
    padding-top: 10px;
}
.hand-row {
    position: relative;
    height: 100%;
    margin: 0 auto;
}
.hand-card {
    position: absolute;
    top: 0;
    transition: left 0.25s ease;
}
.hand-card :deep(.cc.playable) {
    transform: translateY(-0.35em);
}
.hand-card:hover :deep(.cc.playable) {
    transform: translateY(-0.8em);
}
.group-bar {
    position: absolute;
    bottom: 3px;
    height: 4px;
    border-radius: 2px;
    background: var(--gc);
    box-shadow: 0 0 8px var(--gc);
    opacity: 0.85;
    transition:
        left 0.25s ease,
        width 0.25s ease;
}
.group-bar.mixed {
    background: linear-gradient(90deg, #ff6a3d, #3db2ff, #3fd17a, #ffd23f);
    box-shadow: none;
}
.hand-card.leaving {
    visibility: hidden;
}
.hand-card.fresh {
    animation: dealt 0.45s cubic-bezier(0.3, 1.5, 0.5, 1);
}
.hand-card.wobble {
    animation: wobble 0.38s ease;
}

/* effects */
.flyers {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 20;
}
.flyer {
    position: absolute;
    will-change: transform;
}
.stamp {
    position: absolute;
    inset: 0;
    z-index: 25;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
}
.stamp span {
    padding: 4px 22px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 3.4rem;
    letter-spacing: 0.06em;
    color: #fff;
    border: 4px solid var(--s);
    border-radius: 14px;
    background: rgba(10, 13, 28, 0.6);
    text-shadow:
        0 0 10px var(--s),
        0 0 24px var(--s);
    box-shadow:
        0 0 24px var(--s),
        inset 0 0 18px var(--s);
    animation: stamp 1s cubic-bezier(0.2, 1.4, 0.4, 1) both;
}
.burst {
    position: absolute;
    left: 50%;
    top: 40%;
    z-index: 15;
    width: 0;
    height: 0;
    pointer-events: none;
}
.burst .ring {
    position: absolute;
    left: -100px;
    top: -100px;
    width: 200px;
    height: 200px;
    border: 6px solid var(--b);
    border-radius: 50%;
    box-shadow:
        0 0 30px var(--b),
        inset 0 0 30px var(--b);
    animation: ring 0.9s ease-out both;
}
.burst .r2 {
    animation-delay: 0.12s;
    border-width: 3px;
}
.burst .ray {
    position: absolute;
    left: -4px;
    top: -4px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--b);
    box-shadow: 0 0 12px var(--b);
    animation: ray 0.85s ease-out both;
}
.toast {
    position: absolute;
    left: 50%;
    top: 46%;
    z-index: 26;
    transform: translateX(-50%);
    padding: 6px 14px;
    font-size: 0.78rem;
    font-weight: 700;
    white-space: nowrap;
    background: rgba(20, 26, 50, 0.92);
    border: 1px solid rgba(160, 170, 255, 0.4);
    border-radius: 999px;
    animation: fade 0.25s ease both;
}
.overlay {
    position: absolute;
    inset: -4px;
    z-index: 30;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    background: rgba(8, 10, 24, 0.78);
    backdrop-filter: blur(3px);
    border-radius: 20px;
    animation: fade 0.35s ease both;
}
.result {
    position: relative;
    text-align: center;
}
.big {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 3.4rem;
    letter-spacing: 0.04em;
    background: linear-gradient(90deg, #ff5a2c, #ffd23f, #2bd67b, #2f8cff, #a45cff);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    filter: drop-shadow(0 0 12px rgba(200, 160, 255, 0.6));
    animation: pop 0.55s cubic-bezier(0.3, 1.8, 0.5, 1) both;
}
.big.lose {
    font-size: 2.4rem;
    background: none;
    color: #cfd5ff;
}
.sub {
    margin: 4px 0 16px;
    font-weight: 600;
    color: #aab3e0;
}
.primary {
    padding: 10px 28px;
    font-weight: 800;
    color: #fff;
    background: linear-gradient(90deg, #a45cff, #2f8cff);
    border-radius: 999px;
    box-shadow: 0 4px 16px rgba(120, 100, 255, 0.5);
}
.primary:hover {
    filter: brightness(1.1);
}
.confetti {
    position: absolute;
    inset: 0;
    pointer-events: none;
}
.confetti span {
    position: absolute;
    top: -10%;
    width: 20px;
    height: 20px;
    animation: fall 2s ease-in infinite;
}
.foot-note {
    margin-top: 12px;
    text-align: center;
    font-size: 0.74rem;
    color: #7f88b5;
}

/* colour picker */
.pick {
    padding: 18px;
    color: #e6e9ff !important;
    background: #12172d !important;
}
.pick-title {
    margin-bottom: 12px;
    text-align: center;
    font-size: 1.1rem;
    font-weight: 800;
}
.pick-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
}
.pick-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 14px 8px;
    font-weight: 800;
    color: #fff;
    background: radial-gradient(circle at 50% 35%, color-mix(in srgb, var(--c) 35%, transparent), #0b0f1a 80%);
    border: 2px solid var(--c);
    border-radius: 16px;
    box-shadow: 0 0 14px color-mix(in srgb, var(--c) 50%, transparent);
    transition: transform 0.12s ease;
}
.pick-btn:hover {
    transform: translateY(-2px) scale(1.03);
}
.pick-glyph {
    width: 38px;
    height: 38px;
    color: var(--c);
    filter: drop-shadow(0 0 6px var(--c));
}

@media (max-width: 420px) {
    .panel {
        padding: 4px 8px 12px;
    }
    .table {
        grid-template-columns: 62px 1fr 62px;
        padding: 6px 0 10px;
    }
    .center {
        gap: 12px;
    }
    .stamp span {
        font-size: 2.6rem;
    }
    .big {
        font-size: 2.8rem;
    }
}

@keyframes spin {
    to {
        transform: rotate(360deg);
    }
}
@keyframes flip {
    0% {
        transform: scale(1) rotateY(0deg);
    }
    50% {
        transform: scale(1.2) rotateY(90deg);
    }
    100% {
        transform: scale(1) rotateY(0deg);
    }
}
@keyframes breathe {
    50% {
        opacity: 0.85;
        transform: scale(1.08);
    }
}
@keyframes land {
    0% {
        transform: scale(1.18);
    }
}
@keyframes nudge {
    50% {
        transform: translateY(-4px);
        filter: drop-shadow(0 0 10px #b9a4ff);
    }
}
@keyframes me-turn {
    50% {
        box-shadow:
            0 0 0 3px #a45cff,
            0 0 32px rgba(164, 92, 255, 0.65);
    }
}
@keyframes urgent {
    50% {
        transform: scale(1.08);
    }
}
@keyframes dealt {
    0% {
        transform: translateY(-40px) scale(0.6);
        opacity: 0;
    }
}
@keyframes wobble {
    25% {
        transform: translateX(-5px) rotate(-3deg);
    }
    75% {
        transform: translateX(5px) rotate(3deg);
    }
}
@keyframes stamp {
    0% {
        opacity: 0;
        transform: scale(2.6) rotate(-14deg);
    }
    25% {
        opacity: 1;
        transform: scale(0.95) rotate(-6deg);
    }
    35% {
        transform: scale(1) rotate(-6deg);
    }
    80% {
        opacity: 1;
    }
    100% {
        opacity: 0;
        transform: scale(1.05) rotate(-6deg);
    }
}
@keyframes ring {
    0% {
        transform: scale(0.1);
        opacity: 1;
    }
    100% {
        transform: scale(1.9);
        opacity: 0;
    }
}
@keyframes ray {
    0% {
        transform: rotate(var(--a)) translateX(0) scale(1.4);
        opacity: 1;
    }
    100% {
        transform: rotate(var(--a)) translateX(150px) scale(0.3);
        opacity: 0;
    }
}
@keyframes fall {
    from {
        transform: translateY(0) rotate(0deg);
        opacity: 1;
    }
    to {
        transform: translateY(620px) rotate(var(--rot));
        opacity: 0;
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
