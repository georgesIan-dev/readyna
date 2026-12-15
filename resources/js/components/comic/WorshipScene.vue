<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import SeatedHero from './SeatedHero.vue';
import GuardFigure from './GuardFigure.vue';
import KneelingHero from './KneelingHero.vue';

// A gothic cathedral throne room: the day's No.1 sits on the throne as a crowned hero,
// No.2 and No.3 stand guard either side, and everyone else kneels on one knee before
// them. Stained glass, wall lanterns, light from above and fog. Original artwork drawn
// on a fixed 960 x 560 stage that scales to fit its box.
const props = defineProps({
    champion: { type: Object, required: true }, // scored person: name, photo, rank { name, color }
    followers: { type: Array, default: () => [] }, // everyone else, best first
});
defineEmits(['open']);

const W = 960;
const H = 560;

const guards = computed(() => props.followers.slice(0, 2)); // No.2 (left), No.3 (right)

// Kneeling spots along the front, facing the throne from both sides.
const SPOTS = [
    { x: 330, y: 552, s: 1, side: 'L' },
    { x: 630, y: 552, s: 1, side: 'R' },
    { x: 200, y: 556, s: 1.05, side: 'L' },
    { x: 760, y: 556, s: 1.05, side: 'R' },
    { x: 70, y: 558, s: 1.1, side: 'L' },
    { x: 890, y: 558, s: 1.1, side: 'R' },
    { x: 260, y: 500, s: 0.78, side: 'L' },
    { x: 700, y: 500, s: 0.78, side: 'R' },
    { x: 140, y: 504, s: 0.78, side: 'L' },
    { x: 820, y: 504, s: 0.78, side: 'R' },
];
const kneelers = computed(() => props.followers.slice(2, 2 + SPOTS.length).map((p, i) => ({ p, ...SPOTS[i], i, place: i + 4 })));

const firstName = computed(() => (props.champion.name || '').split(/\s+/)[0]);
const short = (name) => (name || '').split(/\s+/)[0];
const initials = (name) =>
    (name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');

// Scale the stage to the width available.
const box = ref(null);
const scale = ref(1);
let ro;
onMounted(() => {
    ro = new ResizeObserver(([e]) => (scale.value = Math.min(1.2, e.contentRect.width / W)));
    ro.observe(box.value);
});
onBeforeUnmount(() => ro?.disconnect());

const glassL = computed(() => props.followers[0]?.rank.color || '#b26bff');
const glassR = computed(() => props.followers[1]?.rank.color || '#22c55e');
</script>

<template>
    <div ref="box" class="scene-box" :style="{ height: `${H * scale}px` }">
        <div class="stage" :style="{ width: `${W}px`, height: `${H}px`, transform: `scale(${scale})` }">
            <!-- Cathedral -->
            <svg class="hall" viewBox="0 0 960 560" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                    <linearGradient id="hall-stone" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stop-color="#1d2436" />
                        <stop offset="1" stop-color="#0c0f18" />
                    </linearGradient>
                    <linearGradient id="hall-pillar" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0" stop-color="#4a5470" />
                        <stop offset="0.5" stop-color="#262c40" />
                        <stop offset="1" stop-color="#0e1119" />
                    </linearGradient>
                    <linearGradient id="hall-glass-l" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" :stop-color="glassL" />
                        <stop offset="0.5" stop-color="#3b2a7a" />
                        <stop offset="1" :stop-color="glassL" />
                    </linearGradient>
                    <linearGradient id="hall-glass-r" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" :stop-color="glassR" />
                        <stop offset="0.5" stop-color="#1b5a6a" />
                        <stop offset="1" :stop-color="glassR" />
                    </linearGradient>
                    <linearGradient id="hall-floor" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stop-color="#2a3146" />
                        <stop offset="1" stop-color="#0d1019" />
                    </linearGradient>
                </defs>
                <rect width="960" height="560" fill="url(#hall-stone)" />
                <!-- far vaults -->
                <g fill="#151a28" stroke="#05070c" stroke-width="3">
                    <path d="M330 420 L 330 160 Q 330 60 400 30 Q 470 60 470 160 L 470 420 Z" />
                    <path d="M490 420 L 490 160 Q 490 60 560 30 Q 630 60 630 160 L 630 420 Z" />
                    <path d="M210 420 L 210 190 Q 210 110 260 84 Q 310 110 310 190 L 310 420 Z" />
                    <path d="M650 420 L 650 190 Q 650 110 700 84 Q 750 110 750 190 L 750 420 Z" />
                </g>
                <!-- stained glass windows, tinted by No.2 and No.3's rank colours -->
                <g class="glass">
                    <path d="M56 380 L 56 180 Q 56 110 104 84 Q 152 110 152 180 L 152 380 Z" fill="url(#hall-glass-l)" opacity="0.85" stroke="#05070c" stroke-width="5" />
                    <path d="M104 84 L 104 380 M 56 200 L 152 200 M 56 270 L 152 270 M 56 330 L 152 330 M 72 140 L 136 240 M 136 140 L 72 240" stroke="#05070c" stroke-width="3" fill="none" />
                    <circle cx="104" cy="236" r="26" fill="none" stroke="#05070c" stroke-width="4" />
                    <path d="M808 380 L 808 180 Q 808 110 856 84 Q 904 110 904 180 L 904 380 Z" fill="url(#hall-glass-r)" opacity="0.85" stroke="#05070c" stroke-width="5" />
                    <path d="M856 84 L 856 380 M 808 200 L 904 200 M 808 270 L 904 270 M 808 330 L 904 330 M 824 140 L 888 240 M 888 140 L 824 240" stroke="#05070c" stroke-width="3" fill="none" />
                    <circle cx="856" cy="236" r="26" fill="none" stroke="#05070c" stroke-width="4" />
                </g>
                <!-- pillars -->
                <g fill="url(#hall-pillar)" stroke="#05070c" stroke-width="3">
                    <rect x="0" y="0" width="44" height="440" />
                    <rect x="170" y="60" width="34" height="380" />
                    <rect x="300" y="40" width="30" height="400" />
                    <rect x="630" y="40" width="30" height="400" />
                    <rect x="756" y="60" width="34" height="380" />
                    <rect x="916" y="0" width="44" height="440" />
                </g>
                <!-- ribbed vault arches -->
                <g fill="none" stroke="#2f3750" stroke-width="10">
                    <path d="M0 160 Q 240 -40 480 40 Q 720 -40 960 160" />
                    <path d="M170 90 Q 320 -10 480 60 Q 640 -10 790 90" stroke-width="7" />
                </g>
                <!-- floor -->
                <path d="M0 440 L 960 440 L 960 560 L 0 560 Z" fill="url(#hall-floor)" />
                <g stroke="#05070c" stroke-width="2" opacity="0.6">
                    <path d="M480 440 L 120 560 M 480 440 L 300 560 M 480 440 L 480 560 M 480 440 L 660 560 M 480 440 L 840 560" />
                    <path d="M0 470 L 960 470 M 0 510 L 960 510" />
                </g>
            </svg>

            <!-- Light from above, wall lanterns and fog -->
            <span class="beam" aria-hidden="true" />
            <span class="lamp l1" aria-hidden="true" />
            <span class="lamp l2" aria-hidden="true" />
            <span class="lamp l3" aria-hidden="true" />
            <span class="lamp l4" aria-hidden="true" />
            <span class="fog fog-back" aria-hidden="true" />

            <div class="hail">ALL HAIL {{ firstName.toUpperCase() }}!</div>

            <!-- No.1 on the throne -->
            <button type="button" class="throne-btn" :aria-label="`${champion.name}, No.1`" @click="$emit('open', champion)">
                <SeatedHero class="throne-svg" :photo="champion.photo" :initials="initials(champion.name)" :rank="champion.rank.name" :color="champion.rank.color" />
            </button>

            <!-- No.2 and No.3 standing guard -->
            <button
                v-for="(g, i) in guards"
                :key="g.key"
                type="button"
                class="guard-btn"
                :class="i === 0 ? 'g-left' : 'g-right'"
                :aria-label="`${g.name}, No.${i + 2}`"
                @click="$emit('open', g)"
            >
                <span class="plate">No.{{ i + 2 }} · {{ short(g.name).toUpperCase() }}</span>
                <GuardFigure class="guard-svg" :photo="g.photo" :initials="initials(g.name)" :color="g.rank.color" />
            </button>

            <!-- Everyone else, kneeling -->
            <button
                v-for="k in kneelers"
                :key="k.p.key"
                type="button"
                class="kneeler"
                :class="k.side === 'R' ? 'face-left' : 'face-right'"
                :style="{ left: `${k.x}px`, top: `${k.y}px`, '--s': k.s, '--bow': `${(k.i % 4) * 0.35}s`, zIndex: Math.round(k.y) }"
                :aria-label="`${k.p.name}, No.${k.place}, rank ${k.p.rank.name}`"
                :title="`No.${k.place} · ${k.p.name} · ${k.p.rank.name}`"
                @click="$emit('open', k.p)"
            >
                <KneelingHero class="k-svg" :photo="k.p.photo" :initials="initials(k.p.name)" :color="k.p.rank.color" />
                <span class="k-tag">
                    <span class="k-rank" :style="{ background: k.p.rank.color }">{{ k.p.rank.name }}</span>
                    {{ short(k.p.name) }}
                </span>
            </button>

            <span class="fog fog-front" aria-hidden="true" />
            <span class="vignette" aria-hidden="true" />
        </div>
    </div>
</template>

<style scoped>
.scene-box {
    position: relative;
    width: 100%;
    overflow: hidden;
}
.stage {
    position: absolute;
    left: 50%;
    top: 0;
    margin-left: -480px;
    transform-origin: top center;
    overflow: hidden;
    background: #0c0f18;
    border: 4px solid #111;
    box-shadow: 8px 8px 0 #111;
}
.hall {
    position: absolute;
    inset: 0;
    width: 960px;
    height: 560px;
}
.glass {
    animation: glass 5s ease-in-out infinite;
}

/* Light falling on the throne */
.beam {
    position: absolute;
    left: 50%;
    top: -30px;
    width: 520px;
    height: 560px;
    margin-left: -260px;
    background: linear-gradient(180deg, rgba(200, 225, 255, 0.45), rgba(200, 225, 255, 0.08) 70%, transparent);
    clip-path: polygon(38% 0, 62% 0, 100% 100%, 0 100%);
    animation: beam 6s ease-in-out infinite;
    pointer-events: none;
}
/* Wall lanterns */
.lamp {
    position: absolute;
    width: 14px;
    height: 22px;
    margin-left: -7px;
    border-radius: 3px 3px 6px 6px;
    background: radial-gradient(circle at 50% 60%, #fff2c4, #ffb340 60%, #7a3f00);
    border: 2px solid #1a1206;
    box-shadow:
        0 0 14px 4px rgba(255, 180, 70, 0.8),
        0 0 46px 16px rgba(255, 150, 40, 0.35);
    animation: flicker 2.4s ease-in-out infinite;
}
.l1 {
    left: 186px;
    top: 200px;
}
.l2 {
    left: 314px;
    top: 220px;
    animation-delay: 0.6s;
}
.l3 {
    left: 646px;
    top: 220px;
    animation-delay: 1.1s;
}
.l4 {
    left: 774px;
    top: 200px;
    animation-delay: 0.3s;
}
/* Fog */
.fog {
    position: absolute;
    left: -10%;
    width: 120%;
    pointer-events: none;
    border-radius: 50%;
    filter: blur(18px);
    background: radial-gradient(ellipse at center, rgba(190, 205, 235, 0.35), transparent 70%);
    animation: drift 14s ease-in-out infinite alternate;
}
.fog-back {
    top: 360px;
    height: 160px;
}
.fog-front {
    top: 470px;
    height: 150px;
    z-index: 800;
    opacity: 0.7;
    animation-duration: 18s;
}
.vignette {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 900;
    box-shadow: inset 0 0 120px rgba(0, 0, 0, 0.75);
}

/* Weathered banner */
.hail {
    position: absolute;
    left: 18px;
    top: 14px;
    padding: 6px 22px 8px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.9rem;
    letter-spacing: 0.06em;
    white-space: nowrap;
    color: #1a1208;
    background:
        radial-gradient(circle at 20% 30%, rgba(255, 255, 255, 0.35), transparent 40%),
        linear-gradient(180deg, #d9cbb0, #a8987a);
    border: 3px solid #2a2014;
    clip-path: polygon(0 6%, 4% 0, 30% 4%, 60% 0, 96% 3%, 100% 18%, 98% 60%, 100% 92%, 70% 100%, 40% 96%, 8% 100%, 1% 80%, 3% 40%);
    transform: rotate(-3deg);
    z-index: 950;
    animation: c-pop 0.5s cubic-bezier(0.3, 1.8, 0.5, 1) 0.2s both;
}

/* Throne */
.throne-btn {
    position: absolute;
    left: 50%;
    top: 30px;
    width: 400px;
    margin-left: -200px;
    z-index: 300;
    cursor: pointer;
    animation: appear 0.9s ease-out 0.1s both;
}
.throne-svg {
    width: 400px;
    height: 470px;
    filter: drop-shadow(0 12px 16px rgba(0, 0, 0, 0.7));
    transition: filter 0.2s ease;
}
.throne-btn:hover .throne-svg {
    filter: drop-shadow(0 12px 16px rgba(0, 0, 0, 0.7)) drop-shadow(0 0 24px rgba(255, 220, 140, 0.8));
}

/* Guards */
.guard-btn {
    position: absolute;
    top: 96px;
    width: 150px;
    display: flex;
    flex-direction: column;
    align-items: center;
    z-index: 250;
    cursor: pointer;
    animation: appear 0.9s ease-out 0.4s both;
}
.g-left {
    left: 150px;
}
.g-right {
    right: 150px;
}
.guard-svg {
    width: 150px;
    height: 343px;
    filter: drop-shadow(0 10px 12px rgba(0, 0, 0, 0.65));
}
.guard-btn:hover .guard-svg {
    filter: drop-shadow(0 10px 12px rgba(0, 0, 0, 0.65)) drop-shadow(0 0 16px rgba(200, 225, 255, 0.7));
}
/* Metal name plates */
.plate {
    margin-bottom: 6px;
    padding: 3px 12px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.05rem;
    letter-spacing: 0.06em;
    color: #1a1d28;
    background: linear-gradient(180deg, #f2f4f8, #b9bfcc 50%, #8a92a3);
    border: 2px solid #2a2f3c;
    border-radius: 3px;
    box-shadow:
        inset 0 1px 0 #fff,
        0 3px 6px rgba(0, 0, 0, 0.6);
    white-space: nowrap;
}

/* Kneeling heroes */
.kneeler {
    position: absolute;
    width: 130px;
    margin-left: -65px;
    transform: translateY(-100%) scale(var(--s));
    transform-origin: bottom center;
    display: flex;
    flex-direction: column;
    align-items: center;
    cursor: pointer;
    animation: kneel-in 0.6s ease-out calc(0.8s + var(--bow)) both;
}
.k-svg {
    width: 130px;
    height: 130px;
    filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.6));
}
.face-left .k-svg {
    transform: scaleX(-1);
}
.k-svg :deep(.upper) {
    animation: bow 2.8s ease-in-out calc(1.4s + var(--bow)) infinite;
}
.kneeler:hover .k-svg :deep(.upper) {
    animation-duration: 1s;
}
.k-tag {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: -4px;
    padding: 1px 7px;
    font-size: 0.78rem;
    font-weight: 700;
    color: #1a1d28;
    background: linear-gradient(180deg, #f2f4f8, #b9bfcc);
    border: 2px solid #2a2f3c;
    border-radius: 3px;
    white-space: nowrap;
}
.k-rank {
    padding: 0 4px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.9rem;
    color: #fff;
    border: 1.5px solid #111;
    -webkit-text-stroke: 0.4px #111;
}

@keyframes glass {
    0%,
    100% {
        opacity: 0.85;
    }
    50% {
        opacity: 1;
    }
}
@keyframes beam {
    0%,
    100% {
        opacity: 0.9;
    }
    50% {
        opacity: 0.6;
    }
}
@keyframes flicker {
    0%,
    100% {
        opacity: 1;
    }
    40% {
        opacity: 0.8;
    }
    60% {
        opacity: 0.95;
    }
}
@keyframes drift {
    from {
        transform: translateX(-4%);
    }
    to {
        transform: translateX(4%);
    }
}
@keyframes appear {
    from {
        opacity: 0;
        transform: translateY(20px);
    }
    to {
        opacity: 1;
        transform: none;
    }
}
@keyframes kneel-in {
    from {
        opacity: 0;
        transform: translateY(-70%) scale(calc(var(--s) * 0.7));
    }
    to {
        opacity: 1;
        transform: translateY(-100%) scale(var(--s));
    }
}
@keyframes bow {
    0%,
    20% {
        transform: rotate(0deg);
    }
    50%,
    70% {
        transform: rotate(22deg);
    }
    100% {
        transform: rotate(0deg);
    }
}
@media (prefers-reduced-motion: reduce) {
    .glass,
    .beam,
    .lamp,
    .fog,
    .hail,
    .throne-btn,
    .guard-btn,
    .kneeler,
    .k-svg :deep(.upper) {
        animation: none !important;
    }
}
</style>
