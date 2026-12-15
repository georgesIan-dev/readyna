<script setup>
import { computed } from 'vue';

// A hexagon rank badge, E to SSS plus Transcendent. Higher ranks shine; SSS gets an
// animated rainbow foil; Transcendent is black with a crimson-and-gold sheen, a red glow
// and lightning. Names longer than three letters (Transcendent) are written in full on
// a ribbon across the badge.
const props = defineProps({
    rank: { type: Object, required: true }, // { name, color, label } from power.js
    size: { type: Number, default: 56 },
    delay: { type: Number, default: 0 }, // ms, for the stamp-in
});

const tier = computed(() => ({ Transcendent: 'ex', SSS: 'legend', SS: 'mythic', S: 'elite' })[props.rank.name] || 'plain');
const label = computed(() => props.rank.name);
const long = computed(() => label.value.length > 3);
const font = computed(() => {
    if (long.value) return Math.max(9, props.size * 0.19); // ribbon text
    return props.size * (label.value.length === 3 ? 0.34 : label.value.length === 2 ? 0.42 : 0.55);
});
const bright = computed(() => tier.value === 'legend' || tier.value === 'mythic' || tier.value === 'ex');
</script>

<template>
    <span
        class="badge"
        :class="`t-${tier}`"
        :style="{ '--size': `${size}px`, '--c': rank.color, '--font': `${font}px`, '--delay': `${delay}ms` }"
        :title="`Rank ${rank.name} — ${rank.label}`"
        role="img"
        :aria-label="`Rank ${rank.name}`"
    >
        <span v-if="tier === 'ex'" class="ex-aura" aria-hidden="true" />
        <span class="hex outer" aria-hidden="true" />
        <span class="hex inner" aria-hidden="true" />
        <span class="letters" :class="{ ribbon: long }">{{ label }}</span>
        <span v-if="tier !== 'plain'" class="sparkle s1" aria-hidden="true">✦</span>
        <span v-if="bright" class="sparkle s2" aria-hidden="true">✦</span>
        <span v-if="tier === 'legend' || tier === 'ex'" class="sparkle s3" aria-hidden="true">✦</span>
        <template v-if="tier === 'ex'">
            <span class="bolt b1" aria-hidden="true">⚡</span>
            <span class="bolt b2" aria-hidden="true">⚡</span>
        </template>
    </span>
</template>

<style scoped>
.badge {
    position: relative;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--size);
    height: var(--size);
    animation: stamp 0.45s cubic-bezier(0.3, 1.8, 0.5, 1) var(--delay) both;
}
.hex {
    position: absolute;
    clip-path: polygon(25% 3%, 75% 3%, 100% 50%, 75% 97%, 25% 97%, 0 50%);
}
.outer {
    inset: 0;
    background: #111;
}
.inner {
    inset: 4px;
    background: radial-gradient(circle at 35% 25%, color-mix(in srgb, var(--c) 45%, #fff), var(--c) 60%, color-mix(in srgb, var(--c) 70%, #000));
}
.letters {
    position: relative;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: var(--font);
    letter-spacing: 0.02em;
    line-height: 1;
    color: #fff;
    -webkit-text-stroke: 1.5px #111;
    text-shadow: 2px 2px 0 #111;
}
/* Long names (Transcendent) on a ribbon across the badge, wider than the hexagon. */
.letters.ribbon {
    z-index: 2;
    padding: 0.15em 0.6em 0.1em;
    white-space: nowrap;
    letter-spacing: 0.05em;
    color: #ffd23f;
    -webkit-text-stroke: 0.6px #3a0010;
    text-shadow: 1px 1px 0 #000;
    background: linear-gradient(180deg, #8a0020, #3a0010);
    border: 2px solid #ffd23f;
    box-shadow:
        0 0 8px rgba(255, 31, 75, 0.8),
        2px 2px 0 #000;
    clip-path: polygon(0 0, 100% 0, 96% 50%, 100% 100%, 0 100%, 4% 50%);
    transform: rotate(-6deg);
}
.t-elite .inner {
    background: linear-gradient(120deg, #fff2a8, #ffc21a 35%, #c88a00 60%, #ffe27a 80%, #ffc21a);
    background-size: 220% 220%;
    animation: sheen 2.4s linear infinite;
}
.t-mythic .inner {
    background: linear-gradient(120deg, #ffd36b, #ff3b3b 35%, #8b0000 60%, #ff7a3b 80%, #ffd36b);
    background-size: 220% 220%;
    animation: sheen 2s linear infinite;
}
.t-mythic,
.t-elite {
    filter: drop-shadow(0 0 8px color-mix(in srgb, var(--c) 80%, transparent));
}
.t-legend .inner {
    background: linear-gradient(120deg, #ff4fd8, #ffcf3f, #4dffb0, #3dbbff, #b26bff, #ff4fd8);
    background-size: 300% 300%;
    animation: sheen 1.6s linear infinite;
}
.t-legend {
    filter: drop-shadow(0 0 10px rgba(255, 120, 230, 0.9)) drop-shadow(0 0 22px rgba(120, 200, 255, 0.6));
    animation:
        stamp 0.45s cubic-bezier(0.3, 1.8, 0.5, 1) var(--delay) both,
        pulse 1.8s ease-in-out calc(var(--delay) + 0.5s) infinite;
}
.sparkle {
    position: absolute;
    color: #fff;
    font-size: calc(var(--size) * 0.22);
    text-shadow: 0 0 6px #fff;
    animation: twinkle 1.6s ease-in-out infinite;
}
/* ---- Transcendent: black core, crimson-and-gold sheen, red glow, lightning ---- */
.t-ex .outer {
    background: linear-gradient(135deg, #ffd23f, #ff1f4b 45%, #ffd23f);
}
.t-ex .inner {
    inset: 5px;
    background:
        linear-gradient(120deg, transparent 30%, rgba(255, 210, 63, 0.55) 45%, rgba(255, 31, 75, 0.6) 55%, transparent 70%),
        radial-gradient(circle at 50% 35%, #3a0010, #0a0003 70%);
    background-size: 260% 260%, 100% 100%;
    animation: sheen 1.4s linear infinite;
}
.t-ex .letters {
    color: #ffd23f;
    -webkit-text-stroke: 1.5px #5a0014;
    text-shadow:
        0 0 6px #ff1f4b,
        0 0 14px #ff1f4b,
        2px 2px 0 #000;
}
.t-ex {
    filter: drop-shadow(0 0 10px rgba(255, 31, 75, 0.95)) drop-shadow(0 0 22px rgba(255, 190, 40, 0.6));
    animation:
        stamp 0.45s cubic-bezier(0.3, 1.8, 0.5, 1) var(--delay) both,
        pulse 1.2s ease-in-out calc(var(--delay) + 0.5s) infinite;
}
.ex-aura {
    position: absolute;
    inset: -22%;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 31, 75, 0.55), rgba(255, 190, 40, 0.2) 45%, transparent 70%);
    animation: pulse 1.2s ease-in-out infinite;
}
.bolt {
    position: absolute;
    font-size: calc(var(--size) * 0.3);
    color: #ffd23f;
    text-shadow: 0 0 8px #ff1f4b;
    animation: zap 1.1s steps(2) infinite;
}
.b1 {
    left: -18%;
    top: 8%;
}
.b2 {
    right: -18%;
    bottom: 6%;
    animation-delay: 0.55s;
}
@keyframes zap {
    0%,
    100% {
        opacity: 0;
        transform: scale(0.7) rotate(-10deg);
    }
    50% {
        opacity: 1;
        transform: scale(1.15) rotate(8deg);
    }
}
.s1 {
    top: -8%;
    right: -6%;
}
.s2 {
    bottom: 0;
    left: -10%;
    animation-delay: 0.5s;
}
.s3 {
    top: 30%;
    right: -18%;
    animation-delay: 1s;
}
@keyframes stamp {
    from {
        opacity: 0;
        transform: scale(2.4) rotate(-25deg);
    }
    to {
        opacity: 1;
        transform: none;
    }
}
@keyframes sheen {
    from {
        background-position: 0% 50%;
    }
    to {
        background-position: 100% 50%;
    }
}
@keyframes pulse {
    0%,
    100% {
        transform: scale(1);
    }
    50% {
        transform: scale(1.08);
    }
}
@keyframes twinkle {
    0%,
    100% {
        opacity: 0.2;
        transform: scale(0.6) rotate(0);
    }
    50% {
        opacity: 1;
        transform: scale(1.2) rotate(45deg);
    }
}
@media (prefers-reduced-motion: reduce) {
    .badge,
    .inner,
    .sparkle,
    .ex-aura,
    .bolt {
        animation: none !important;
    }
}
</style>
