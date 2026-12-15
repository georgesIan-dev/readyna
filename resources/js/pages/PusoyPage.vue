<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import OnlineLobby from '@/components/game/OnlineLobby.vue';
import PlayingCard from '@/components/game/PlayingCard.vue';
import { SUIT_SYMBOL } from '@/game/cards';
import { useOnline } from '@/game/online';
import { aiChoose, applyAction, applyPass, applyPlay, arrangeHand, checkPlay, classify, hint, newGame, validPlays, placings, PLAYER_NAMES, PUSOY_SUITS, sortHand, THREE_CLUBS } from '@/game/pusoy';

// Pusoy Dos: a hidden game. No link points here; it only opens at /pusoy.
// Rules live in game/pusoy.js (see the comment at the top of that file).
const router = useRouter();
const STORE = 'tc2.pusoy';
const ME = 0;
// seat on screen for each player: you at the bottom, then clockwise left, top, right
const SEAT = ['bottom', 'left', 'top', 'right'];

function readSave() {
    try {
        return JSON.parse(localStorage.getItem(STORE) || '{}');
    } catch {
        return {};
    }
}
const saved = readSave();
const games = ref(Math.max(0, Number(saved.games) || 0));
const wins = ref(Math.max(0, Number(saved.wins) || 0));
const sound = ref(saved.sound !== false);
const vibrate = ref(saved.vibrate !== false);
const SORTS = ['rank', 'suit', 'combo'];
const SORT_BTNS = [
    { key: 'rank', label: 'Rank', icon: 'mdi-sort-numeric-ascending', title: 'By rank: pairs, triples and fours stand apart' },
    { key: 'suit', label: 'Suit', icon: 'mdi-cards-heart-outline', title: 'One group per suit (helps spot flushes)' },
    { key: 'combo', label: 'Combos', icon: 'mdi-auto-fix', title: 'Split into the fewest playable combinations' },
];
const sortMode = ref(SORTS.includes(saved.sort) ? saved.sort : saved.arranged === true ? 'combo' : 'rank');
function save() {
    try {
        localStorage.setItem(STORE, JSON.stringify({ games: games.value, wins: wins.value, sound: sound.value, vibrate: vibrate.value, sort: sortMode.value }));
    } catch {
        /* private window: stats just aren't kept */
    }
}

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

// ---- game ----
const game = shallowRef(newGame());
const selected = ref([]); // card ids
const settings = ref(false);
const showResult = ref(false);
let timer = null;
let resultTimer = null;
let gen = 0;

function start() {
    clearTimeout(timer);
    clearTimeout(resultTimer);
    gen++;
    game.value = newGame(Date.now() ^ Math.floor(Math.random() * 1e9));
    selected.value = [];
    layout.value = null;
    showResult.value = false;
    schedule();
}

function finish() {
    const g = game.value;
    games.value++;
    if (g.winner === ME) wins.value++;
    save();
    resultTimer = setTimeout(() => (showResult.value = true), 900);
    if (g.winner === ME) {
        buzz([60, 40, 60]);
        setTimeout(() => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 160, 'triangle', 0.07), i * 110)), 300);
    } else {
        buzz(200);
        setTimeout(() => [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, 200, 'sawtooth', 0.04), i * 160)), 300);
    }
}

function commit(next, action) {
    game.value = next;
    if (action.type === 'pass') beep(220, 90, 'square', 0.03);
    else beep(480 + action.cards.length * 60, 110, 'triangle');
    if (next.over) finish();
    else schedule();
}

function schedule() {
    clearTimeout(timer);
    const g = game.value;
    if (g.over) return;
    if (g.turn === ME) {
        setTimeout(() => beep(880, 70, 'sine', 0.04), 250);
        return;
    }
    if (isOnline.value) return; // the server plays the computer seats
    const mine = gen;
    timer = setTimeout(
        () => {
            if (mine !== gen || isOnline.value) return;
            const cur = game.value;
            const p = cur.turn;
            if (cur.over || p === ME) return;
            const action = aiChoose(cur, p);
            commit(applyAction(cur, p, action), action);
        },
        700 + Math.random() * 200,
    );
}

// ---- online play: the server runs the game, this page shows it ----
const lobby = ref(false);
const online = useOnline('pusoy', onServer);
const fromServer = ref(false); // showing a game the server sent (set before room.started arrives)
const isOnline = computed(() => online.active && (fromServer.value || !!online.room?.started));
const waiting = ref(false); // your move is on its way to the server
const serverError = ref('');

/** A view from the server: you are seat 0 ("You"); other players' cards are { id, hidden } until the round ends. */
function prepView(view) {
    if (view.names) view.names[0] = 'You';
    return view;
}

async function onServer(msg) {
    if (msg.t === 'error') {
        if (isOnline.value) serverError.value = msg.message;
        if (msg.resync) waiting.value = false;
        return;
    }
    serverError.value = '';
    waiting.value = false;
    if (msg.t === 'state') {
        gen++; // stops any local game
        clearTimeout(timer);
        clearTimeout(resultTimer);
        fromServer.value = true;
        game.value = prepView(msg.state);
        selected.value = [];
        if (game.value.moves === 0) layout.value = null;
        showResult.value = game.value.over;
        lobby.value = false;
        schedule();
        return;
    }
    // one move by someone at the table (hands stay hidden, so the new view simply replaces the old)
    const a = msg.action;
    const next = prepView(msg.state);
    const mine = new Set(next.hands[ME].map((c) => c.id));
    selected.value = selected.value.filter((id) => mine.has(id));
    commit(next, a.type === 'pass' ? a : { type: 'play', cards: next.current?.cards ?? a.cardIds ?? [] });
    if (msg.by !== ME) await new Promise((r) => setTimeout(r, 150));
}

// Back to a game against the computer after leaving a room.
watch(
    () => online.active,
    (on, was) => {
        if (was && !on) {
            fromServer.value = false;
            waiting.value = false;
            serverError.value = '';
            start();
        }
    },
);
function playAgain() {
    if (isOnline.value) online.newRound();
    else start();
}

// Lobby choice "Play with computer": leave any room and deal a fresh offline round.
const firstLobby = ref(true);
function playComputer() {
    firstLobby.value = false;
    if (online.active) online.leave(); // leaving deals an offline round (see the watch above)
    else start();
}

const canDeal = computed(() => !isOnline.value || !!online.room?.host);
/** Player names: yours is "You"; online the others are the people (or computers) in the room. */
const nameOf = (p) => (isOnline.value && game.value.names ? game.value.names[p] : PLAYER_NAMES[p]);

// ---- your controls ----
// ---- your hand: sorting, groups and drag-and-drop ----
// The hand is shown as groups with a clear gap between them. A sort button builds the groups
// (Rank: pairs/triples/quads apart from the loose cards; Suit: one group per suit; Combos: the
// fewest playable combinations). Dragging a card makes the layout yours ("custom") until you
// pick a sort again: drop it on a card to slot it in, or in a gap to start a new group.
const layout = ref(null); // custom layout: arrays of card ids, null = follow sortMode
const SHORT = { pair: 'Pair', triple: 'Triple', straight: 'Straight', flush: 'Flush', fullhouse: 'Full house', quads: 'Four of a kind', straightflush: 'Straight flush' };

function buildGroups(hand, mode) {
    if (mode === 'suit') return PUSOY_SUITS.map((suit) => sortHand(hand.filter((c) => c.suit === suit))).filter((g) => g.length);
    const out = [];
    let loose = [];
    const flushLoose = () => {
        if (loose.length) out.push(loose);
        loose = [];
    };
    if (mode === 'combo') {
        for (const g of arrangeHand(hand)) {
            if (g.length === 1) loose.push(g[0]);
            else out.push(g);
        }
        flushLoose();
        return out;
    }
    // rank: same-rank runs of 2+ get their own group, the singles between them stay together
    const s = sortHand(hand);
    for (let i = 0; i < s.length; ) {
        let j = i;
        while (j < s.length && s[j].rank === s[i].rank) j++;
        if (j - i > 1) {
            flushLoose();
            out.push(s.slice(i, j));
        } else loose.push(s[i]);
        i = j;
    }
    flushLoose();
    return out;
}

const myHand = computed(() => game.value.hands[ME]);
const groups = computed(() => {
    const hand = myHand.value;
    let raw;
    if (layout.value) {
        const byId = new Map(hand.map((c) => [c.id, c]));
        const seen = new Set();
        raw = layout.value.map((g) => g.filter((id) => byId.has(id) && !seen.has(id) && seen.add(id)).map((id) => byId.get(id))).filter((g) => g.length);
        const missing = hand.filter((c) => !seen.has(c.id));
        if (missing.length) raw.push(sortHand(missing));
    } else raw = buildGroups(hand, sortMode.value);
    const g = game.value;
    return raw.map((cards) => {
        const combo = cards.length > 1 ? classify(cards) : null;
        let label = '';
        let tone = '';
        if (combo) {
            label = SHORT[combo.type];
            tone = 'combo';
            if (g.turn === ME && !g.over && checkPlay(g, ME, cards).ok) tone = 'live';
        } else if (cards.length === 4 && cards.every((c) => c.rank === cards[0].rank)) {
            label = 'Four · add 1';
            tone = 'part';
        } else if (cards.length > 1 && cards.every((c) => c.suit === cards[0].suit) && (sortMode.value === 'suit' || layout.value)) {
            label = `${SUIT_SYMBOL[cards[0].suit]} ${cards.length}${cards.length > 5 ? ' · flush' : ''}`;
            tone = cards.length > 5 ? 'part' : 'suit';
        }
        return { key: cards[0].id, cards, combo, label, tone };
    });
});
const shownCount = computed(() => myHand.value.length);

function setSort(mode) {
    sortMode.value = mode;
    layout.value = null;
    beep(620, 60, 'triangle', 0.03);
}
/** Tap a group's label: select exactly that group (tap again to clear). */
function pickGroup(g) {
    if (game.value.over || !g.combo) return;
    const ids = g.cards.map((c) => c.id);
    const same = ids.length === selected.value.length && ids.every((id) => selected.value.includes(id));
    selected.value = same ? [] : ids;
    beep(same ? 520 : 700, 50, 'sine', 0.03);
}
/** Put the selected cards side by side as one new group, where the first of them was. */
function groupSelected() {
    const sel = new Set(selected.value);
    if (sel.size < 2) return;
    const cur = groups.value.map((g) => g.cards.map((c) => c.id));
    const at = cur.findIndex((g) => g.some((id) => sel.has(id)));
    const rest = cur.map((g) => g.filter((id) => !sel.has(id)));
    rest.splice(at, 0, sortHand(myHand.value.filter((c) => sel.has(c.id))).map((c) => c.id));
    layout.value = rest.filter((g) => g.length);
    selected.value = [];
    beep(700, 70, 'triangle', 0.04);
}

// sizes: cards overlap inside a group just enough to fit; groups wrap to a second row if needed
const handEl = ref(null);
const handW = ref(600);
let ro;
onMounted(() => {
    ro = new ResizeObserver(([e]) => (handW.value = e.contentRect.width));
    if (handEl.value) ro.observe(handEl.value);
    // Invite link (?room=CODE) or a room you were in before a reload: go back to it.
    const code = online.suggestedCode();
    // Otherwise the lobby opens first: play with the computer, create a room or join one.
    if (code && online.name) online.join(code);
    else lobby.value = true;
});
const cardW = computed(() => (handW.value < 400 ? 46 : handW.value < 540 ? 54 : 62));
const groupGap = computed(() => (handW.value < 400 ? 7 : 12));
const GROUP_PAD = 8; // 4px padding each side
const step = computed(() => {
    const n = shownCount.value;
    const G = groups.value.length;
    const w = cardW.value;
    if (n <= G) return w;
    const free = handW.value - G * (w + GROUP_PAD) - (G - 1) * groupGap.value - 2;
    const fit = free / (n - G);
    // too tight for one row: let the groups wrap and keep the corners easy to read
    return fit >= w * 0.42 ? Math.min(w * 0.72, fit) : w * 0.52;
});

// drag-and-drop with pointer events (mouse and touch)
const drag = ref(null); // { card, x, y, offX, offY }
let press = null;
let suppressClick = false;
let lastTarget = '';
function onDown(e, card) {
    if (game.value.over || e.button > 0) return;
    press = { card, x0: e.clientX, y0: e.clientY, el: e.currentTarget };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
}
function onMove(e) {
    if (!press) return;
    if (!drag.value) {
        if (Math.hypot(e.clientX - press.x0, e.clientY - press.y0) < 8) return;
        const r = press.el.getBoundingClientRect();
        layout.value = groups.value.map((g) => g.cards.map((c) => c.id));
        lastTarget = '';
        drag.value = { card: press.card, x: e.clientX, y: e.clientY, offX: press.x0 - r.left, offY: press.y0 - r.top };
        buzz(10);
    }
    e.preventDefault();
    drag.value = { ...drag.value, x: e.clientX, y: e.clientY };
    retarget(e.clientX, e.clientY);
}
function onUp() {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if (drag.value) {
        suppressClick = true;
        setTimeout(() => (suppressClick = false), 350);
        beep(560, 40, 'triangle', 0.03);
    }
    drag.value = null;
    press = null;
}
function withoutCard(id) {
    return layout.value.map((g) => g.filter((x) => x !== id));
}
function retarget(x, y) {
    const zone = document.elementFromPoint(x, y)?.closest('[data-drop]');
    if (!zone || !handEl.value?.contains(zone)) return;
    const id = drag.value.card.id;
    const d = zone.dataset;
    let key;
    let next;
    if (d.drop === 'card') {
        if (d.id === id) return;
        const r = zone.getBoundingClientRect();
        const after = x > r.left + r.width * 0.6;
        key = `c${d.id}${after}`;
        if (key === lastTarget) return;
        next = withoutCard(id);
        const gi = next.findIndex((g) => g.includes(d.id));
        next[gi].splice(next[gi].indexOf(d.id) + (after ? 1 : 0), 0, id);
    } else if (d.drop === 'gap') {
        const at = Number(d.index);
        key = `g${at}`;
        if (key === lastTarget) return;
        const from = layout.value.findIndex((g) => g.includes(id));
        if (layout.value[from].length === 1 && (at === from || at === from + 1)) return; // already alone here
        next = withoutCard(id);
        next.splice(at, 0, [id]);
    } else if (d.drop === 'group') {
        const gi = Number(d.index);
        key = `e${gi}`;
        if (key === lastTarget || layout.value[gi]?.includes(id)) return;
        next = withoutCard(id);
        next[gi].push(id);
    } else return;
    lastTarget = key;
    layout.value = next.filter((g) => g.length);
}
onBeforeUnmount(() => {
    online.close();
    ro?.disconnect();
    onUp();
});
const myTurn = computed(() => !game.value.over && game.value.turn === ME && !waiting.value);
// Cards that glow on your turn: the 3♣ on the very first play, else every card that is part of
// some play beating the table (nothing glows on a free lead, when any card could be played).
const playableIds = computed(() => {
    const g = game.value;
    if (!myTurn.value) return new Set();
    if (g.firstPlay) return new Set([THREE_CLUBS]);
    if (!g.current) return new Set();
    return new Set(validPlays(g.hands[ME], g.current.combo ?? g.current.cards).flatMap((p) => (p.cards ?? p).map((c) => c.id)));
});
const selectedCards = computed(() => myHand.value.filter((c) => selected.value.includes(c.id)));
const check = computed(() => (selectedCards.value.length ? checkPlay({ ...game.value, turn: ME }, ME, selectedCards.value) : null));
const canPlay = computed(() => myTurn.value && check.value?.ok);
const canPass = computed(() => myTurn.value && !!game.value.current);

function toggle(card) {
    if (suppressClick) {
        suppressClick = false;
        return;
    }
    if (game.value.over) return;
    serverError.value = '';
    const i = selected.value.indexOf(card.id);
    selected.value = i >= 0 ? selected.value.filter((id) => id !== card.id) : [...selected.value, card.id];
    beep(i >= 0 ? 520 : 620, 40, 'sine', 0.03);
}
function play() {
    if (!canPlay.value) return;
    const cards = selectedCards.value;
    selected.value = [];
    buzz(15);
    if (isOnline.value) {
        waiting.value = true;
        online.act({ type: 'play', cardIds: cards.map((c) => c.id) });
        return;
    }
    commit(applyPlay(game.value, ME, cards), { type: 'play', cards });
}
function pass() {
    if (!canPass.value) return;
    selected.value = [];
    if (isOnline.value) {
        waiting.value = true;
        online.act({ type: 'pass' });
        return;
    }
    commit(applyPass(game.value, ME), { type: 'pass' });
}
function useHint() {
    if (!myTurn.value) return;
    const h = hint(game.value, ME);
    if (h) {
        selected.value = h.cards.map((c) => c.id);
        beep(880, 120);
    } else {
        selected.value = [];
        beep(180, 160, 'sawtooth', 0.04);
        buzz(60);
    }
}

const status = computed(() => {
    const g = game.value;
    if (g.over) return { text: g.winner === ME ? 'You emptied your hand!' : `${nameOf(g.winner)} won the round.`, tone: '' };
    if (serverError.value) return { text: serverError.value, tone: 'bad' };
    if (check.value) {
        if (check.value.ok) return { text: check.value.combo.name, tone: 'good' };
        if (!myTurn.value && check.value.combo) return { text: check.value.combo.name, tone: '' };
        return { text: check.value.reason, tone: 'bad' };
    }
    if (!myTurn.value) return { text: g.turn === ME ? 'Sending your move…' : `Waiting for ${nameOf(g.turn)}…`, tone: '' };
    if (g.firstPlay) return { text: 'You have 3♣: lead with a play that includes it.', tone: '' };
    if (!g.current) return { text: 'Your lead: play any combination.', tone: '' };
    return { text: `Beat ${g.current.combo.name}, or pass.`, tone: '' };
});

// ---- table ----
const tableNote = computed(() => {
    const g = game.value;
    if (g.current) return `${nameOf(g.current.player)} played ${g.current.combo.name}`;
    if (g.firstPlay) return `${nameOf(g.turn)} ${g.turn === ME ? 'have' : 'has'} 3♣ and ${g.turn === ME ? 'lead' : 'leads'}`;
    return `${nameOf(g.turn)} won the trick: ${g.turn === ME ? 'lead' : 'leads'} anything`;
});
const opponents = [1, 2, 3].map((p) => ({ p, seat: SEAT[p] }));

// ---- result ----
const ORD = ['1st', '2nd', '3rd', '4th'];
const results = computed(() => (game.value.over ? placings(game.value) : []));
const myPlace = computed(() => results.value.find((r) => r.player === ME)?.place ?? 0);

function resetStats() {
    games.value = 0;
    wins.value = 0;
    save();
    settings.value = false;
}
watch([sound, vibrate, sortMode], save);

onBeforeUnmount(() => {
    gen++;
    clearTimeout(timer);
    clearTimeout(resultTimer);
});
</script>

<template>
    <div class="arcade">
        <div class="phone">
            <!-- top bar -->
            <header class="top">
                <button type="button" class="icon-btn" aria-label="Back" @click="router.push('/')">
                    <v-icon>mdi-chevron-left</v-icon>
                </button>
                <div class="title">
                    Pusoy
                    <span class="score">{{ wins }} win{{ wins === 1 ? '' : 's' }} / {{ games }} game{{ games === 1 ? '' : 's' }}</span>
                </div>
                <button type="button" class="icon-btn online-btn" :class="{ on: isOnline }" aria-label="Play online" title="Play online with friends" @click="lobby = true">
                    <v-icon>mdi-account-multiple</v-icon>
                    <span v-if="online.room" class="room-code">{{ online.room.code }}</span>
                </button>
                <button type="button" class="icon-btn" aria-label="Settings" @click="settings = true">
                    <v-icon>mdi-cog-outline</v-icon>
                </button>
            </header>

            <!-- table -->
            <div class="table">
                <div v-for="o in opponents" :key="o.p" class="seat" :class="[o.seat, { active: game.turn === o.p && !game.over }]">
                    <div class="who">
                        <span class="name">{{ nameOf(o.p) }}</span>
                        <span :key="game.hands[o.p].length" class="count" :class="{ low: game.hands[o.p].length <= 3 }">{{ game.hands[o.p].length }}</span>
                    </div>
                    <div class="fan" :aria-label="`${game.hands[o.p].length} cards`">
                        <PlayingCard v-for="c in game.hands[o.p]" :key="c.id" face-down disabled />
                    </div>
                    <div v-if="game.passed[o.p]" class="bubble">Pass</div>
                    <div v-if="game.turn === o.p && !game.over" class="thinking" aria-hidden="true"><i /><i /><i /></div>
                </div>

                <div class="centre">
                    <div v-if="game.current" :key="game.current.move" class="trick" :class="`from-${SEAT[game.current.player]}`">
                        <PlayingCard v-for="(c, i) in game.current.cards" :key="c.id" :card="c" disabled :style="{ animationDelay: `${i * 40}ms` }" />
                    </div>
                    <div v-else class="trick empty">
                        <span>{{ game.firstPlay ? '3♣ starts' : 'Free lead' }}</span>
                    </div>
                    <div :key="tableNote" class="note">{{ tableNote }}</div>
                </div>
            </div>

            <!-- your hand -->
            <div class="me" :class="{ active: myTurn }">
                <div v-if="game.passed[ME]" class="bubble mine">Pass</div>
                <div class="status" :class="status.tone">
                    <span v-if="selectedCards.length" class="pick" aria-hidden="true">
                        <PlayingCard v-for="c in selectedCards" :key="c.id" :card="c" disabled />
                    </span>
                    <v-icon v-if="status.tone === 'good'" size="16">mdi-check-circle</v-icon>
                    <v-icon v-else-if="status.tone === 'bad'" size="16">mdi-alert-circle</v-icon>
                    <span>{{ status.text }}</span>
                </div>
                <div class="toolbar">
                    <div class="seg" role="group" aria-label="Sort your hand">
                        <button v-for="m in SORT_BTNS" :key="m.key" type="button" :class="{ on: !layout && sortMode === m.key }" :title="m.title" @click="setSort(m.key)">
                            <v-icon size="15">{{ m.icon }}</v-icon>{{ m.label }}
                        </button>
                    </div>
                    <span v-if="layout" class="custom-chip">Custom</span>
                    <button type="button" class="tool" :disabled="selected.length < 2" title="Put the selected cards together as one group" @click="groupSelected">
                        <v-icon size="15">mdi-group</v-icon>Group
                    </button>
                </div>
                <div
                    ref="handEl"
                    class="hand"
                    :class="{ dragging: !!drag }"
                    :style="{ '--card-w': `${cardW}px`, '--step': `${step - cardW}px`, '--ggap': `${groupGap}px` }"
                >
                    <template v-for="(g, gi) in groups" :key="g.key">
                        <span class="drop-gap" data-drop="gap" :data-index="gi" aria-hidden="true" />
                        <div class="group" :class="[g.tone, { loose: !g.label }]" data-drop="group" :data-index="gi">
                            <div class="group-cards">
                                <PlayingCard
                                    v-for="c in g.cards"
                                    :key="c.id"
                                    :card="c"
                                    class="hcard"
                                    :class="{ lifting: drag && drag.card.id === c.id }"
                                    data-drop="card"
                                    :data-id="c.id"
                                    :selected="selected.includes(c.id)"
                                    :playable="playableIds.has(c.id)"
                                    :disabled="game.over"
                                    @pointerdown="onDown($event, c)"
                                    @click="toggle(c)"
                                />
                            </div>
                            <button v-if="g.label" type="button" class="glabel" :disabled="!g.combo || game.over" :title="g.combo ? 'Select this group' : ''" @click="pickGroup(g)">
                                <v-icon v-if="g.tone === 'live'" size="12">mdi-play-circle</v-icon>{{ g.label }}
                            </button>
                        </div>
                    </template>
                    <span class="drop-gap" data-drop="gap" :data-index="groups.length" aria-hidden="true" />
                </div>
                <div class="hand-tip">Drag cards to rearrange · drop between groups to start a new one · tap a label to select it</div>
                <Teleport to="body">
                    <div v-if="drag" class="drag-ghost" :style="{ left: `${drag.x - drag.offX}px`, top: `${drag.y - drag.offY}px`, '--card-w': `${cardW}px` }">
                        <PlayingCard :card="drag.card" selected />
                    </div>
                </Teleport>
                <div class="controls">
                    <button type="button" class="btn ghost" :disabled="!canPass" @click="pass">Pass</button>
                    <button type="button" class="btn hint" :disabled="!myTurn" @click="useHint">
                        <v-icon size="18">mdi-lightbulb-on</v-icon>
                        Hint
                    </button>
                    <button type="button" class="btn primary" :disabled="!canPlay" @click="play">Play</button>
                </div>
            </div>
            <div class="foot-note">3 4 5 … K A 2 · ♣ &lt; ♠ &lt; ♥ &lt; ♦ · Straights end at A (no 2s) · Flush: suit first</div>

            <!-- round over -->
            <div v-if="showResult" class="overlay">
                <div class="result">
                    <div class="burst" :class="{ lose: game.winner !== ME }">{{ game.winner === ME ? 'You win!' : `${ORD[myPlace - 1]} place` }}</div>
                    <div class="sub">{{ game.winner === ME ? 'First to empty your hand.' : `${nameOf(game.winner)} went out first.` }}</div>
                    <ul class="ranks">
                        <li v-for="r in results" :key="r.player">
                            <span class="place">{{ ORD[r.place - 1] }}</span>
                            <span class="rname">{{ nameOf(r.player) }}</span>
                            <span class="rest">
                                <template v-if="r.cardsLeft">
                                    <PlayingCard v-for="c in game.hands[r.player]" :key="c.id" :card="c" disabled />
                                </template>
                                <em v-else>out</em>
                            </span>
                        </li>
                    </ul>
                    <button v-if="canDeal" type="button" class="btn primary big" @click="playAgain">Play again</button>
                    <div v-else class="sub">Waiting for the host to deal again…</div>
                </div>
            </div>
        </div>

        <!-- settings -->
        <v-dialog v-model="settings" max-width="360">
            <v-card class="pa-4" rounded="xl">
                <div class="text-h6 mb-2">Settings</div>
                <v-switch v-model="sound" label="Sound" color="primary" hide-details density="compact" />
                <v-switch v-model="vibrate" label="Vibration" color="primary" hide-details density="compact" />
                <div class="d-flex ga-2 mt-4">
                    <v-btn variant="tonal" :disabled="!canDeal" @click="playAgain(), (settings = false)">New deal</v-btn>
                    <v-spacer />
                    <v-btn variant="text" color="error" @click="resetStats">Reset stats</v-btn>
                </div>
            </v-card>
        </v-dialog>
        <OnlineLobby v-model="lobby" :online="online" :first="firstLobby" title="Pusoy" @computer="playComputer" />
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
    max-width: 680px;
    padding: 6px 12px 14px;
    color: #1b2347;
    background: #fff;
    border-radius: 22px;
    box-shadow: 0 10px 30px rgba(20, 30, 60, 0.18);
    overflow: hidden;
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
    line-height: 1.1;
}
.score {
    display: block;
    font-size: 0.72rem;
    font-weight: 600;
    color: #8a93ab;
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

/* ---- table (white) ---- */
.table {
    position: relative;
    display: grid;
    grid-template-columns: minmax(70px, 1fr) minmax(118px, 2fr) minmax(70px, 1fr);
    grid-template-rows: auto 1fr;
    grid-template-areas:
        'top top top'
        'left centre right';
    gap: 6px;
    min-height: 250px;
    padding: 10px 8px 14px;
    background: linear-gradient(160deg, #ffffff, #eef1f7);
    border: 2px solid #d5dbe7;
    border-radius: 26px;
    box-shadow: 0 4px 18px rgba(27, 35, 71, 0.1);
    color: #1b2347;
}
.seat {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 6px 4px;
    border-radius: 14px;
    transition:
        background 0.25s ease,
        box-shadow 0.25s ease;
}
.seat.top {
    grid-area: top;
}
.seat.left {
    grid-area: left;
}
.seat.right {
    grid-area: right;
}
.seat.active,
.me.active {
    background: rgba(255, 210, 63, 0.18);
    box-shadow: 0 0 0 2px rgba(230, 170, 0, 0.85);
}
.who {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px 6px;
    font-size: 0.74rem;
    font-weight: 700;
    text-align: center;
}
.count {
    min-width: 22px;
    height: 22px;
    padding: 0 6px;
    line-height: 22px;
    text-align: center;
    font-size: 0.75rem;
    color: #fff;
    background: #1b2347;
    border-radius: 11px;
    animation: bump 0.35s cubic-bezier(0.3, 1.8, 0.5, 1);
}
.count.low {
    color: #fff;
    background: #ef2b3c;
}
.fan {
    --card-w: 22px;
    display: flex;
    justify-content: center;
    min-height: calc(22px * 1.4);
}
.fan > * + * {
    margin-left: calc(var(--card-w) * -0.82);
}
.bubble {
    position: absolute;
    top: -6px;
    right: 2px;
    padding: 2px 10px;
    font-size: 0.75rem;
    font-weight: 800;
    color: #fff;
    background: #1b2347;
    border-radius: 12px 12px 12px 2px;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
    animation: pop 0.35s cubic-bezier(0.3, 1.8, 0.5, 1) both;
    z-index: 2;
}
.thinking {
    display: flex;
    gap: 3px;
    height: 6px;
}
.thinking i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #ffd23f;
    animation: dot 0.9s ease-in-out infinite;
}
.thinking i:nth-child(2) {
    animation-delay: 0.15s;
}
.thinking i:nth-child(3) {
    animation-delay: 0.3s;
}
.centre {
    grid-area: centre;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-width: 0;
}
.trick {
    --card-w: clamp(32px, 9vw, 56px);
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: calc(var(--card-w) * 1.4);
}
.trick > * + * {
    margin-left: calc(var(--card-w) * -0.42);
}
.trick > * {
    animation: slide 0.45s cubic-bezier(0.2, 0.8, 0.3, 1) both;
}
.trick.from-left {
    --fx: -140px;
    --fy: 0px;
}
.trick.from-right {
    --fx: 140px;
    --fy: 0px;
}
.trick.from-top {
    --fx: 0px;
    --fy: -120px;
}
.trick.from-bottom {
    --fx: 0px;
    --fy: 170px;
}
.trick.empty {
    width: calc(var(--card-w) * 2.2);
    border: 2px dashed rgba(27, 35, 71, 0.25);
    border-radius: 12px;
    font-size: 0.78rem;
    font-weight: 700;
    color: rgba(27, 35, 71, 0.55);
    text-align: center;
}
.note {
    max-width: 100%;
    padding: 3px 10px;
    font-size: 0.74rem;
    font-weight: 600;
    text-align: center;
    background: rgba(27, 35, 71, 0.07);
    border-radius: 10px;
    animation: fade 0.3s ease both;
}

/* ---- your hand ---- */
.me {
    position: relative;
    margin-top: 10px;
    padding: 6px 4px 8px;
    border-radius: 16px;
    transition:
        background 0.25s ease,
        box-shadow 0.25s ease;
}
.bubble.mine {
    top: -10px;
    right: 10px;
    background: #1b2347;
    color: #fff;
}
.status {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 6px;
    min-height: 1.6em;
    margin-bottom: 6px;
    text-align: center;
    font-size: 0.85rem;
    font-weight: 600;
    color: #5a6584;
}
.status.good {
    color: #1a9a52;
}
.status.bad {
    color: #d1203a;
}
.pick {
    --card-w: 26px;
    display: inline-flex;
    gap: 2px;
    padding: 2px 4px;
    background: #f3f5fa;
    border-radius: 7px;
}
.status.good .pick {
    background: #e3f8ec;
    box-shadow: 0 0 0 1.5px #3fd17a;
}
.status.bad .pick {
    background: #fde8eb;
    box-shadow: 0 0 0 1.5px #ef8090;
}
.toolbar {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 2px;
}
.seg {
    display: inline-flex;
    padding: 2px;
    background: #eef1f7;
    border-radius: 999px;
}
.seg button,
.tool {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 4px 10px;
    font-size: 0.76rem;
    font-weight: 700;
    color: #47506d;
    border-radius: 999px;
    transition:
        background 0.15s ease,
        color 0.15s ease;
}
.seg button.on {
    color: #fff;
    background: #2f6fe4;
    box-shadow: 0 2px 6px rgba(47, 111, 228, 0.35);
}
.seg button:not(.on):hover {
    background: #dfe5f2;
}
.tool {
    margin-left: auto;
    color: #2f6fe4;
    background: #eaf1ff;
}
.tool:disabled {
    opacity: 0.4;
    cursor: default;
}
@media (max-width: 440px) {
    .toolbar {
        gap: 4px;
    }
    .seg button,
    .tool {
        padding: 4px 8px;
    }
    .seg :deep(.v-icon) {
        display: none;
    }
    .custom-chip {
        padding: 1px 6px;
    }
}
.custom-chip {
    padding: 1px 8px;
    font-size: 0.7rem;
    font-weight: 700;
    color: #8a5a00;
    background: #fff4d1;
    border-radius: 999px;
}
.hand {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: flex-start;
    row-gap: 6px;
    min-height: calc(var(--card-w) * 1.4 + 40px);
    padding-top: 16px;
    user-select: none;
}
.drop-gap {
    align-self: stretch;
    width: var(--ggap);
    flex: 0 0 auto;
    border-radius: 6px;
    transition:
        width 0.15s ease,
        background 0.15s ease;
}
.drop-gap:first-child,
.drop-gap:last-child {
    width: 0;
}
.hand.dragging .drop-gap {
    width: calc(var(--ggap) + 8px);
    background: repeating-linear-gradient(180deg, rgba(47, 111, 228, 0.35) 0 6px, transparent 6px 11px) center / 2px 100% no-repeat;
}
.group {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 4px 4px 0;
    border-radius: 12px;
    transition: background 0.2s ease;
}
.group.combo {
    background: #eaf1ff;
    box-shadow: inset 0 0 0 1.5px #b9cdf5;
}
.group.live {
    background: #e3f8ec;
    box-shadow: inset 0 0 0 1.5px #6fd99b;
}
.group.part,
.group.suit {
    background: #f6f3ea;
    box-shadow: inset 0 0 0 1.5px #e6dcc0;
}
.group-cards {
    display: flex;
}
.group-cards > * + * {
    margin-left: var(--step);
}
.hcard {
    touch-action: none;
}
.hcard.lifting {
    opacity: 0.3;
    transform: none !important;
}
.glabel {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin: 3px 0 4px;
    padding: 0 8px;
    font-size: 0.68rem;
    font-weight: 800;
    line-height: 18px;
    white-space: nowrap;
    color: #2f6fe4;
    background: #fff;
    border-radius: 9px;
    box-shadow: 0 1px 3px rgba(20, 30, 60, 0.15);
}
.live .glabel {
    color: #fff;
    background: #1a9a52;
}
.part .glabel,
.suit .glabel {
    color: #8a5a00;
}
.glabel:disabled {
    cursor: default;
}
.group.loose {
    padding-bottom: 25px;
}
.hand-tip {
    margin-top: 2px;
    text-align: center;
    font-size: 0.7rem;
    color: #a0a8bd;
}
.drag-ghost {
    position: fixed;
    z-index: 3000;
    pointer-events: none;
    transform: rotate(-5deg) scale(1.08);
    filter: drop-shadow(0 10px 14px rgba(10, 16, 40, 0.35));
}
.drag-ghost :deep(.pcard) {
    transform: none;
}
.controls {
    display: flex;
    justify-content: center;
    gap: 10px;
    margin-top: 12px;
}
.btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 84px;
    justify-content: center;
    padding: 9px 18px;
    font-weight: 700;
    border-radius: 999px;
    transition:
        transform 0.12s ease,
        opacity 0.15s ease;
}
.btn:hover:not(:disabled) {
    transform: translateY(-2px);
}
.btn:disabled {
    opacity: 0.4;
    cursor: default;
}
.primary {
    color: #fff;
    background: #2f6fe4;
    box-shadow: 0 4px 12px rgba(47, 111, 228, 0.4);
}
.primary:hover:not(:disabled) {
    background: #2459c4;
}
.ghost {
    color: #1b2347;
    background: #f0f2f7;
}
.hint {
    color: #8a5a00;
    background: #fff4d1;
}
.big {
    padding: 11px 30px;
}
.foot-note {
    margin-top: 12px;
    text-align: center;
    font-size: 0.72rem;
    color: #8a93ab;
}

/* ---- round over ---- */
.overlay {
    position: absolute;
    inset: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(255, 255, 255, 0.86);
    backdrop-filter: blur(2px);
    animation: fade 0.3s ease both;
    overflow-y: auto;
}
.result {
    width: 100%;
    max-width: 480px;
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
    color: #ef2b3c;
    font-size: 2.6rem;
}
.sub {
    margin: 2px 0 10px;
    font-weight: 600;
}
.ranks {
    list-style: none;
    margin: 0 0 14px;
    padding: 0;
    text-align: left;
}
.ranks li {
    display: grid;
    grid-template-columns: 34px 92px 1fr;
    align-items: center;
    gap: 6px;
    padding: 6px 4px;
    border-bottom: 1px solid #eef0f5;
    animation: fade 0.3s ease both;
}
.place {
    font-weight: 800;
    color: #2f6fe4;
}
.rname {
    font-weight: 700;
    font-size: 0.85rem;
}
.rest {
    --card-w: 26px;
    display: flex;
    flex-wrap: wrap;
    row-gap: 4px;
    min-width: 0;
}
.rest > * + * {
    margin-left: calc(var(--card-w) * -0.35);
}
.rest em {
    color: #1a9a52;
    font-weight: 700;
}

@keyframes slide {
    from {
        opacity: 0;
        transform: translate(var(--fx, 0px), var(--fy, 0px)) scale(0.6) rotate(-12deg);
    }
    to {
        opacity: 1;
        transform: none;
    }
}
@keyframes bump {
    0% {
        transform: scale(1.6);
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
@keyframes dot {
    0%,
    100% {
        transform: translateY(0);
        opacity: 0.4;
    }
    50% {
        transform: translateY(-4px);
        opacity: 1;
    }
}
</style>
