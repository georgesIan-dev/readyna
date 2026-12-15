<script setup>
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import ArrowBoard from '@/components/game/ArrowBoard.vue';
import { difficulty, findMovable, generateLevel } from '@/game/arrowPuzzle';

// Puzzle Arrow: a hidden game. No link points here; it only opens at /puzzlearrow.
const router = useRouter();
const STORE = 'tc2.puzzlearrow';
const HEARTS = 3;
const HINTS = 3;

function readSave() {
    try {
        return JSON.parse(localStorage.getItem(STORE) || '{}');
    } catch {
        return {};
    }
}
const saved = readSave();
const level = ref(Math.max(1, Number(saved.level) || 1));
const best = ref(Math.max(level.value, Number(saved.best) || 1));
const sound = ref(saved.sound !== false);
const vibrate = ref(saved.vibrate !== false);
function save() {
    try {
        localStorage.setItem(STORE, JSON.stringify({ level: level.value, best: best.value, sound: sound.value, vibrate: vibrate.value }));
    } catch {
        /* private window: progress just isn't kept */
    }
}

const board = ref(null); // { size, cells, arrows }
const arrows = ref([]);
const hearts = ref(HEARTS);
const hints = ref(HINTS);
const hintId = ref(null);
const ruler = ref(false);
const state = ref('play'); // play | won | lost
const settings = ref(false);
const total = ref(0);

function start(n = level.value) {
    level.value = n;
    board.value = generateLevel(n);
    arrows.value = board.value.arrows.map((a) => ({ ...a }));
    total.value = arrows.value.length;
    hearts.value = HEARTS;
    hints.value = HINTS;
    hintId.value = null;
    state.value = 'play';
    save();
}
start();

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

// ---- moves ----
function onExit(id) {
    arrows.value = arrows.value.filter((a) => a.id !== id);
    if (hintId.value === id) hintId.value = null;
    beep(660 + Math.random() * 120, 90, 'triangle');
    if (!arrows.value.length) {
        state.value = 'won';
        best.value = Math.max(best.value, level.value + 1);
        save();
        setTimeout(() => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 160, 'triangle', 0.07), i * 110)), 250);
    }
}
// Board shake on a blocked move.
const shake = ref(false);
function shakeBoard() {
    shake.value = false;
    requestAnimationFrame(() => (shake.value = true));
    setTimeout(() => (shake.value = false), 450);
}
// Confetti arrows when a level is cleared (fixed pattern per level).
const confetti = computed(() =>
    Array.from({ length: 36 }, (_, i) => ({
        left: (i * 37 + level.value * 13) % 100,
        delay: ((i * 0.11) % 1.2).toFixed(2),
        dur: (1.6 + ((i * 0.27) % 1.2)).toFixed(2),
        rot: (i * 47) % 360,
        glyph: ['↑', '→', '↓', '←'][i % 4],
        color: ['#2f6fe4', '#7c5cff', '#ffb03a', '#22c55e', '#ef2b3c'][i % 5],
    })),
);

function onBlocked() {
    shakeBoard();
    hearts.value = Math.max(0, hearts.value - 1);
    beep(140, 180, 'sawtooth', 0.05);
    buzz(120);
    if (hearts.value === 0) {
        state.value = 'lost';
        beep(90, 400, 'sawtooth', 0.05);
    }
}
function useHint() {
    if (!hints.value || state.value !== 'play') return;
    const movable = findMovable(arrows.value, board.value.size);
    if (!movable.length) return;
    // Prefer one that isn't on the rim, so the hint is useful.
    hintId.value = movable[Math.floor(Math.random() * movable.length)].id;
    hints.value--;
    beep(880, 120);
}
const next = () => start(level.value + 1);
const retry = () => start(level.value);
function resetProgress() {
    best.value = 1;
    start(1);
    settings.value = false;
}
watch([sound, vibrate], save);

const left = computed(() => arrows.value.length);
const progress = computed(() => (total.value ? Math.round(((total.value - left.value) / total.value) * 100) : 0));
const label = computed(() => difficulty(level.value));
</script>

<template>
    <div class="arcade">
        <div class="phone">
            <!-- top bar -->
            <header class="top">
                <button type="button" class="icon-btn" aria-label="Back to Overview" @click="router.push({ name: 'overview' })">
                    <v-icon>mdi-chevron-left</v-icon>
                </button>
                <div class="title">Level {{ level }}</div>
                <button type="button" class="icon-btn" aria-label="Settings" @click="settings = true">
                    <v-icon>mdi-cog-outline</v-icon>
                </button>
            </header>

            <!-- stats -->
            <div class="stats">
                <span class="pill" title="Arrows left">
                    <v-icon size="18">mdi-arrow-top-right-thick</v-icon>
                    <span :key="left" class="count">{{ left }}</span>
                </span>
                <span class="hearts" :aria-label="`${hearts} of ${HEARTS} hearts left`">
                    <v-icon v-for="n in HEARTS" :key="n" size="28" :class="{ lost: n > hearts }">{{ n > hearts ? 'mdi-heart-outline' : 'mdi-heart' }}</v-icon>
                </span>
                <span class="pill">{{ label }}</span>
            </div>
            <div class="progress" aria-hidden="true"><span :style="{ width: `${progress}%` }" /></div>

            <!-- board -->
            <div class="board-wrap" :class="{ shake }">
                <ArrowBoard
                    v-if="board"
                    :key="level"
                    :size="board.size"
                    :cells="board.cells"
                    :arrows="arrows"
                    :hint-id="hintId"
                    :ruler="ruler"
                    :locked="state !== 'play'"
                    @exit="onExit"
                    @blocked="onBlocked"
                />

                <!-- win -->
                <div v-if="state === 'won'" class="overlay">
                    <div class="confetti" aria-hidden="true">
                        <span
                            v-for="(c, i) in confetti"
                            :key="i"
                            :style="{ left: `${c.left}%`, color: c.color, '--rot': `${c.rot}deg`, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s` }"
                            >{{ c.glyph }}</span
                        >
                    </div>
                    <div class="result">
                        <div class="burst">CLEAR!</div>
                        <div class="sub">Level {{ level }} solved{{ hearts === HEARTS ? ' without a mistake' : '' }}.</div>
                        <button type="button" class="primary" @click="next">Next level</button>
                    </div>
                </div>
                <!-- lose -->
                <div v-if="state === 'lost'" class="overlay">
                    <div class="result">
                        <div class="burst lose">Out of hearts</div>
                        <div class="sub">{{ left }} arrow{{ left === 1 ? '' : 's' }} left on level {{ level }}.</div>
                        <button type="button" class="primary" @click="retry">Try again</button>
                    </div>
                </div>
            </div>

            <!-- tools -->
            <footer class="tools">
                <button type="button" class="tool" :disabled="!hints || state !== 'play'" aria-label="Hint: show an arrow that can move" @click="useHint">
                    <v-icon size="30" color="#f5b301">mdi-lightbulb-on</v-icon>
                    <span class="badge">{{ hints }}</span>
                </button>
                <button
                    type="button"
                    class="tool"
                    :class="{ on: ruler }"
                    :aria-pressed="ruler"
                    aria-label="Ruler: show guide lines and each arrow's way out"
                    @click="ruler = !ruler"
                >
                    <v-icon size="30" color="#7c5cff">mdi-ruler</v-icon>
                </button>
            </footer>
            <div class="foot-note">Best: level {{ best }} · Tap an arrow to slide it out. Blocked arrows cost a heart.</div>
        </div>

        <!-- settings -->
        <v-dialog v-model="settings" max-width="360">
            <v-card class="pa-4" rounded="xl">
                <div class="text-h6 mb-2">Settings</div>
                <v-switch v-model="sound" label="Sound" color="primary" hide-details density="compact" />
                <v-switch v-model="vibrate" label="Vibration" color="primary" hide-details density="compact" />
                <div class="d-flex ga-2 mt-4">
                    <v-btn variant="tonal" @click="retry(), (settings = false)">Restart level</v-btn>
                    <v-spacer />
                    <v-btn variant="text" color="error" @click="resetProgress">Reset progress</v-btn>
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
    width: 100%;
    max-width: 560px;
    padding: 6px 16px 18px;
    color: #1b2347;
    background: #fff;
    border-radius: 22px;
    box-shadow: 0 10px 30px rgba(20, 30, 60, 0.18);
}
.top {
    display: grid;
    grid-template-columns: 44px 1fr 44px;
    align-items: center;
    padding: 6px 0;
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
.icon-btn:hover {
    background: #eef3ff;
}
.stats {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 4px;
}
.pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 72px;
    justify-content: center;
    padding: 6px 12px;
    font-weight: 700;
    background: #f0f2f7;
    border-radius: 12px;
}
.hearts {
    display: flex;
    gap: 4px;
    color: #ef2b3c;
}
.hearts .lost {
    color: #c9cfdc;
    animation: drop 0.4s ease;
}
.progress {
    height: 4px;
    margin: 12px 0 4px;
    background: #eef0f5;
    border-radius: 2px;
    overflow: hidden;
}
.progress span {
    display: block;
    height: 100%;
    background: linear-gradient(90deg, #2f6fe4, #7c5cff);
    transition: width 0.3s ease;
}
.board-wrap {
    position: relative;
    margin: 6px 0 10px;
}
.overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 255, 255, 0.78);
    backdrop-filter: blur(2px);
    animation: fade 0.3s ease both;
}
.result {
    text-align: center;
}
.burst {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 3.6rem;
    letter-spacing: 0.04em;
    color: #ffd23f;
    -webkit-text-stroke: 2px #1b2347;
    text-shadow: 4px 4px 0 #1b2347;
    animation: pop 0.5s cubic-bezier(0.3, 1.8, 0.5, 1) both;
}
.burst.lose {
    font-size: 2.6rem;
    color: #ef2b3c;
}
.sub {
    margin: 4px 0 14px;
    font-weight: 600;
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
.tools {
    display: flex;
    justify-content: center;
    gap: 40px;
    padding-top: 8px;
}
.tool {
    position: relative;
    width: 66px;
    height: 66px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #fff;
    border-radius: 50%;
    box-shadow: 0 4px 14px rgba(20, 30, 60, 0.18);
    transition: transform 0.12s ease;
}
.tool:hover:not(:disabled) {
    transform: translateY(-2px);
}
.tool:disabled {
    opacity: 0.45;
}
.tool.on {
    box-shadow:
        0 0 0 3px #7c5cff,
        0 4px 14px rgba(20, 30, 60, 0.18);
}
.badge {
    position: absolute;
    top: -2px;
    right: -2px;
    min-width: 22px;
    height: 22px;
    padding: 0 6px;
    font-size: 0.78rem;
    font-weight: 700;
    line-height: 22px;
    color: #fff;
    background: #2f6fe4;
    border: 2px solid #fff;
    border-radius: 11px;
}
.foot-note {
    margin-top: 14px;
    text-align: center;
    font-size: 0.74rem;
    color: #8a93ab;
}
.count {
    display: inline-block;
    animation: bump 0.35s cubic-bezier(0.3, 1.8, 0.5, 1);
}
.board-wrap.shake {
    animation: shake 0.42s ease;
}
.confetti {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
}
.confetti span {
    position: absolute;
    top: -10%;
    font-size: 1.4rem;
    font-weight: 900;
    animation: fall 2s ease-in infinite;
}
.result {
    position: relative;
}
@keyframes bump {
    0% {
        transform: scale(1.6);
        color: #2f6fe4;
    }
}
@keyframes shake {
    0%,
    100% {
        transform: translateX(0);
    }
    20% {
        transform: translateX(-8px) rotate(-0.6deg);
    }
    40% {
        transform: translateX(7px) rotate(0.5deg);
    }
    60% {
        transform: translateX(-5px);
    }
    80% {
        transform: translateX(3px);
    }
}
@keyframes fall {
    from {
        transform: translateY(0) rotate(0deg);
        opacity: 1;
    }
    to {
        transform: translateY(560px) rotate(var(--rot));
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
@keyframes drop {
    0% {
        transform: scale(1.4);
    }
}
</style>
