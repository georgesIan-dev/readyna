<script setup>
import { computed, onBeforeUnmount, reactive, ref } from 'vue';
import { DIRS, firstBlock, key, occupancy, rayCells } from '@/game/arrowPuzzle';

// The Puzzle Arrow board: faint guide lines, bent arrows, and the snake-style slide.
// Tapping an arrow decides right away whether it can leave:
//   - clear  -> emits 'exit' (the page removes it) and a ghost slides it off the board;
//   - blocked -> slides up to the blocker, bounces back and emits 'blocked'.
const props = defineProps({
    size: { type: Number, required: true },
    cells: { type: Object, required: true }, // Set of "r,c"
    arrows: { type: Array, required: true }, // arrows still on the board
    hintId: { type: Number, default: null },
    ruler: { type: Boolean, default: false },
    locked: { type: Boolean, default: false },
});
const emit = defineEmits(['exit', 'blocked']);

// Always animate: seeing the arrow slide out is how the game shows a correct move,
// so it plays even when the computer asks for reduced motion.
const reduceMotion = false;
const SPEED = 14; // cells per second

// Rows and columns that have playable cells, for the guide lines.
const lines = computed(() => {
    const rows = new Set();
    const cols = new Set();
    for (const k of props.cells) {
        const [r, c] = k.split(',').map(Number);
        rows.add(r);
        cols.add(c);
    }
    return { rows: [...rows], cols: [...cols] };
});

const center = ([r, c]) => [c + 0.5, r + 0.5];

// A track the arrow slides along: its body, then its ray, then off the board.
function track(arrow) {
    const [dr, dc] = DIRS[arrow.dir];
    const pts = arrow.path.map(center);
    const [hr, hc] = arrow.path[arrow.path.length - 1];
    for (let i = 1; i <= props.size + 4; i++) pts.push(center([hr + dr * i, hc + dc * i]));
    return pts;
}
// Point at distance s along a track whose points are 1 apart.
function pointAt(pts, s) {
    const i = Math.max(0, Math.min(pts.length - 2, Math.floor(s)));
    const f = s - i;
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
}

// Polyline + arrowhead for an arrow shifted forward by t cells along its track.
function shape(arrow, t = 0) {
    const pts = track(arrow);
    const len = arrow.path.length - 1;
    const out = [pointAt(pts, t)];
    for (let i = Math.floor(t) + 1; i < t + len; i++) out.push(pts[i]);
    const head = pointAt(pts, t + len);
    out.push(head);
    // direction of travel at the head
    const ahead = pointAt(pts, t + len + 0.01);
    const dx = Math.sign(Math.round((ahead[0] - head[0]) * 1000));
    const dy = Math.sign(Math.round((ahead[1] - head[1]) * 1000));
    const tip = [head[0] + dx * 0.42, head[1] + dy * 0.42];
    const base = [head[0] + dx * 0.08, head[1] + dy * 0.08];
    const wing = 0.24;
    const headPoly = [tip, [base[0] - dy * wing, base[1] + dx * wing], [base[0] + dy * wing, base[1] - dx * wing]];
    const line = [...out.slice(0, -1), base];
    return {
        line: line.map((p) => p.map((v) => v.toFixed(3)).join(',')).join(' '),
        head: headPoly.map((p) => p.map((v) => v.toFixed(3)).join(',')).join(' '),
    };
}

// Arrows currently sliding: id -> { arrow, t, kind, flash }
const moving = reactive(new Map());
const frames = new Set();
onBeforeUnmount(() => frames.forEach((f) => cancelAnimationFrame(f)));

function animate(id, from, to, done) {
    const m = moving.get(id);
    if (reduceMotion) {
        m.t = to;
        done();
        return;
    }
    const dur = (Math.abs(to - from) / SPEED) * 1000 + 60;
    const start = performance.now();
    const step = (now) => {
        const k = Math.min(1, (now - start) / dur);
        const e = to > from ? k * k * (3 - 2 * k) * 0.35 + k * 0.65 : 1 - Math.pow(1 - k, 2);
        m.t = from + (to - from) * e;
        if (k < 1) {
            const f = requestAnimationFrame(step);
            frames.add(f);
        } else done();
    };
    frames.add(requestAnimationFrame(step));
}

// Short-lived effects: sparks where an arrow leaves, an impact where one hits, a tap ring.
const effects = ref([]);
let fxId = 0;
function addEffect(fx, ms) {
    if (reduceMotion) return;
    const id = ++fxId;
    effects.value = [...effects.value, { ...fx, id }];
    setTimeout(() => (effects.value = effects.value.filter((f) => f.id !== id)), ms);
}
function sparks(x, y, color) {
    const bits = Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2 + Math.random() * 0.5;
        const d = 0.9 + Math.random() * 1.1;
        return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, r: 0.07 + Math.random() * 0.07 };
    });
    addEffect({ kind: 'sparks', x, y, color, bits }, 700);
}

function tap(arrow) {
    if (props.locked || moving.has(arrow.id)) return;
    const occ = occupancy(props.arrows.filter((a) => !moving.has(a.id) || moving.get(a.id).kind !== 'exit'));
    const block = firstBlock(arrow, occ, props.size);
    const [hx, hy] = center(arrow.path[arrow.path.length - 1]);
    addEffect({ kind: 'ring', x: hx, y: hy }, 450);
    const ray = rayCells(arrow, props.size);
    if (block === -1) {
        // Clear: leave the board, with sparks where it crosses the edge.
        moving.set(arrow.id, { arrow, t: 0, kind: 'exit', flash: false });
        emit('exit', arrow.id);
        const [dr, dc] = DIRS[arrow.dir];
        const last = ray.length ? ray[ray.length - 1] : arrow.path[arrow.path.length - 1];
        const [ex, ey] = center([last[0] + dr * 0.6, last[1] + dc * 0.6]);
        const end = ray.length + arrow.path.length + 2;
        animate(arrow.id, 0, end, () => moving.delete(arrow.id));
        setTimeout(() => sparks(ex, ey, '#2f6fe4'), reduceMotion ? 0 : (ray.length / SPEED) * 1000);
    } else {
        // Blocked: run up to the blocker, flash an impact, and bounce back.
        moving.set(arrow.id, { arrow, t: 0, kind: 'bounce', flash: true });
        const reach = Math.max(0.3, block);
        animate(arrow.id, 0, reach, () => {
            const [bx, by] = center(ray[block]);
            const [dr, dc] = DIRS[arrow.dir];
            addEffect({ kind: 'impact', x: bx - dc * 0.5, y: by - dr * 0.5 }, 500);
            sparks(bx - dc * 0.5, by - dr * 0.5, '#e3262b');
            emit('blocked', arrow.id);
            animate(arrow.id, reach, 0, () => moving.delete(arrow.id));
        });
    }
}

// What to draw: arrows on the board (possibly bouncing) plus ghosts of arrows leaving.
const drawn = computed(() => {
    const list = props.arrows.map((a) => {
        const m = moving.get(a.id);
        return { a, t: m ? m.t : 0, flash: m?.flash, moving: !!m };
    });
    for (const [id, m] of moving) {
        if (m.kind === 'exit') list.push({ a: m.arrow, t: m.t, flash: false, moving: true, ghost: true, id });
    }
    return list.map((d) => ({ ...d, ...shape(d.a, d.t) }));
});

// Ruler: show the hovered arrow's way out, green if clear, red up to what blocks it.
const hover = ref(null);
const rayView = computed(() => {
    if (!props.ruler || hover.value === null) return null;
    const arrow = props.arrows.find((a) => a.id === hover.value);
    if (!arrow) return null;
    const occ = occupancy(props.arrows);
    const block = firstBlock(arrow, occ, props.size);
    const ray = rayCells(arrow, props.size);
    const [hx, hy] = center(arrow.path[arrow.path.length - 1]);
    const endCell = block === -1 ? ray[ray.length - 1] : ray[block];
    const [ex, ey] = endCell ? center(endCell) : [hx, hy];
    const [dr, dc] = DIRS[arrow.dir];
    const far = block === -1 ? [ex + dc * 1.2, ey + dr * 1.2] : [ex, ey];
    return { x1: hx, y1: hy, x2: far[0], y2: far[1], clear: block === -1 };
});

const onKey = (e, arrow) => {
    if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        tap(arrow);
    }
};
</script>

<template>
    <svg class="board" :viewBox="`-0.6 -0.6 ${size + 1.2} ${size + 1.2}`" role="group" aria-label="Puzzle board">
        <!-- guide lines -->
        <g class="guides" :class="{ strong: ruler }">
            <line v-for="c in lines.cols" :key="`c${c}`" :x1="c + 0.5" :x2="c + 0.5" :y1="-0.6" :y2="size + 0.6" />
            <line v-for="r in lines.rows" :key="`r${r}`" :y1="r + 0.5" :y2="r + 0.5" :x1="-0.6" :x2="size + 0.6" />
        </g>
        <!-- empty playable cells: faint dots -->
        <g class="dots">
            <circle v-for="k in [...cells]" :key="k" :cx="Number(k.split(',')[1]) + 0.5" :cy="Number(k.split(',')[0]) + 0.5" r="0.04" />
        </g>

        <!-- ruler ray -->
        <line
            v-if="rayView"
            class="ray"
            :class="rayView.clear ? 'clear' : 'stop'"
            :x1="rayView.x1"
            :y1="rayView.y1"
            :x2="rayView.x2"
            :y2="rayView.y2"
        />

        <!-- arrows: they draw themselves in when the level starts -->
        <g
            v-for="d in drawn"
            :key="d.ghost ? `g${d.id}` : d.a.id"
            class="arrow"
            :class="{ hint: d.a.id === hintId && !d.moving, flash: d.flash, ghost: d.ghost, enter: !d.ghost }"
            :style="{ '--delay': `${Math.min(d.a.id * 18, 900)}ms` }"
            :tabindex="d.ghost ? -1 : 0"
            role="button"
            :aria-label="`Arrow pointing ${d.a.dir}, ${d.a.path.length} cells`"
            @click="!d.ghost && tap(d.a)"
            @keydown="!d.ghost && onKey($event, d.a)"
            @pointerenter="hover = d.a.id"
            @pointerleave="hover = null"
        >
            <polyline class="hit" :points="d.line" />
            <polyline class="body" :points="d.line" pathLength="1" />
            <polygon class="head" :points="d.head" />
        </g>

        <!-- effects -->
        <g class="fx" aria-hidden="true">
            <template v-for="f in effects" :key="f.id">
                <circle v-if="f.kind === 'ring'" class="ring" :cx="f.x" :cy="f.y" r="0.35" />
                <g v-else-if="f.kind === 'impact'" :transform="`translate(${f.x} ${f.y})`">
                    <circle class="impact" r="0.4" />
                    <path class="star" d="M0 -0.7 L0.16 -0.16 L0.7 0 L0.16 0.16 L0 0.7 L-0.16 0.16 L-0.7 0 L-0.16 -0.16 Z" />
                </g>
                <g v-else-if="f.kind === 'sparks'" :transform="`translate(${f.x} ${f.y})`">
                    <circle
                        v-for="(b, i) in f.bits"
                        :key="i"
                        class="spark"
                        :r="b.r"
                        :fill="f.color"
                        :style="{ '--dx': `${b.dx}px`, '--dy': `${b.dy}px` }"
                    />
                </g>
            </template>
        </g>
    </svg>
</template>

<style scoped>
.board {
    display: block;
    width: 100%;
    height: auto;
    touch-action: manipulation;
    user-select: none;
}
.guides line {
    stroke: #cfd5e6;
    stroke-width: 0.035;
}
.guides.strong line {
    stroke: #9fb0d8;
    stroke-width: 0.045;
}
.dots circle {
    fill: #c3cadb;
}
.ray {
    stroke-width: 0.12;
    stroke-dasharray: 0.25 0.18;
    stroke-linecap: round;
}
.ray.clear {
    stroke: #22c55e;
}
.ray.stop {
    stroke: #e3262b;
}
.arrow {
    cursor: pointer;
    outline: none;
}
.hit {
    fill: none;
    stroke: transparent;
    stroke-width: 0.8;
    stroke-linecap: round;
    stroke-linejoin: round;
    pointer-events: stroke;
}
.body {
    fill: none;
    stroke: #1b2347;
    stroke-width: 0.13;
    stroke-linecap: round;
    stroke-linejoin: round;
    pointer-events: none;
    transition: stroke 0.12s ease;
}
.head {
    fill: #1b2347;
    pointer-events: none;
    transition: fill 0.12s ease;
}
.arrow:hover .body,
.arrow:focus-visible .body {
    stroke: #3b4a8a;
}
.arrow:hover .head,
.arrow:focus-visible .head {
    fill: #3b4a8a;
}
.arrow.hint .body {
    stroke: #2f6fe4;
    stroke-width: 0.17;
    animation: hint 0.9s ease-in-out infinite;
}
.arrow.hint .head {
    fill: #2f6fe4;
}
.arrow.flash .body {
    stroke: #e3262b;
}
.arrow.flash .head {
    fill: #e3262b;
}
.arrow.ghost {
    pointer-events: none;
}
/* Level start: each arrow's line draws in, then its head pops on. */
.arrow.enter .body {
    stroke-dasharray: 1;
    animation: draw 0.55s ease-out var(--delay) backwards;
}
.arrow.enter .head {
    transform-box: fill-box;
    transform-origin: center;
    animation: head-pop 0.3s cubic-bezier(0.3, 1.8, 0.5, 1) calc(var(--delay) + 0.45s) backwards;
}
.arrow.hint .body {
    stroke-dasharray: none;
}
/* Effects */
.fx {
    pointer-events: none;
}
.ring {
    fill: none;
    stroke: #2f6fe4;
    stroke-width: 0.06;
    transform-box: fill-box;
    transform-origin: center;
    animation: ring 0.45s ease-out forwards;
}
.impact {
    fill: rgba(227, 38, 43, 0.35);
    stroke: #e3262b;
    stroke-width: 0.06;
    transform-box: fill-box;
    transform-origin: center;
    animation: ring 0.5s ease-out forwards;
}
.star {
    fill: #ffd23f;
    stroke: #e3262b;
    stroke-width: 0.05;
    transform-box: fill-box;
    transform-origin: center;
    animation: star 0.5s ease-out forwards;
}
.spark {
    animation: spark 0.65s cubic-bezier(0.2, 0.8, 0.3, 1) forwards;
}
@keyframes draw {
    from {
        stroke-dashoffset: 1;
    }
    to {
        stroke-dashoffset: 0;
    }
}
@keyframes head-pop {
    from {
        transform: scale(0);
    }
    to {
        transform: scale(1);
    }
}
@keyframes ring {
    from {
        transform: scale(0.4);
        opacity: 1;
    }
    to {
        transform: scale(2.2);
        opacity: 0;
    }
}
@keyframes star {
    0% {
        transform: scale(0.2) rotate(0deg);
        opacity: 1;
    }
    100% {
        transform: scale(1.4) rotate(45deg);
        opacity: 0;
    }
}
@keyframes spark {
    from {
        transform: translate(0, 0);
        opacity: 1;
    }
    to {
        transform: translate(var(--dx), var(--dy));
        opacity: 0;
    }
}
@keyframes hint {
    50% {
        stroke-width: 0.24;
        opacity: 0.7;
    }
}
</style>
