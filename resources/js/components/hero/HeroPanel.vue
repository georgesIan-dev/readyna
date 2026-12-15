<script setup>
import { computed } from 'vue';
import '@fontsource/bangers/400.css';
import { longDate, weekdayLetter } from '@/dates';
import { gitlabProblem } from '@/gitlab';

// One person's commits as a manga panel in a hero ranking (an original design).
const props = defineProps({
    member: { type: Object, required: true }, // commits member: name, title, photo, ok, commits, recent, error
    rank: { type: Number, default: 0 }, // 1 = most commits today
    index: { type: Number, default: 0 },
    big: { type: Boolean, default: false }, // podium panel
});
defineEmits(['open']);

const m = computed(() => props.member);
const week = computed(() => (m.value.recent || []).reduce((s, r) => s + r.commits, 0));
const weekMax = computed(() => Math.max(1, ...(m.value.recent || []).map((r) => r.commits)));

// Sound effect and colour by how much they pushed today.
const fx = computed(() => {
    if (!m.value.ok) return { word: 'OFFLINE', tone: 'grey' };
    const n = m.value.commits;
    if (props.rank === 1 && n > 0) return { word: 'KA-BOOM!!', tone: 'gold' };
    if (n >= 6) return { word: 'BOOM!', tone: 'red' };
    if (n >= 3) return { word: 'BAM!', tone: 'orange' };
    if (n >= 1) return { word: 'TAP!', tone: 'blue' };
    return { word: 'zzz…', tone: 'sleep' };
});
const tilt = computed(() => [-1.4, 1.1, -0.7, 1.6, -1.1, 0.6, -1.7, 0.9, 1.3, -0.8][props.index % 10]);
const rankLabel = computed(() => (props.rank ? `No.${props.rank}` : '—'));
</script>

<template>
    <button
        type="button"
        class="panel"
        :class="[`tone-${fx.tone}`, { big, champ: fx.tone === 'gold' }]"
        :style="{ '--tilt': `${tilt}deg`, '--d': `${index * 90}ms` }"
        :aria-label="`${rankLabel} ${member.name}: ${member.ok ? `${member.commits} commits this day, ${week} in 7 days` : gitlabProblem(member)}`"
        @click="$emit('open', member)"
    >
        <span class="speed" aria-hidden="true" />

        <span class="rank-tag">{{ rankLabel }}</span>

        <span class="art">
            <v-img :src="member.photo" :alt="member.name" cover class="art-img" />
            <span class="dots" aria-hidden="true" />
            <span class="burst" :title="member.ok ? `${member.commits} commits this day` : gitlabProblem(member)">
                <span class="burst-shape" aria-hidden="true" />
                <span class="burst-text">
                    <span class="burst-num">{{ member.ok ? member.commits : '?' }}</span>
                    <span class="burst-cap">{{ member.ok && member.commits === 1 ? 'commit' : 'commits' }}</span>
                </span>
            </span>
            <span class="sfx">{{ fx.word }}</span>
        </span>

        <span class="caption">
            <span class="name">{{ member.name }}</span>
            <span class="role">{{ member.title }} · {{ member.employee_code }}</span>
        </span>

        <span class="gauge" :title="member.ok ? `Last 7 days: ${week} commits` : gitlabProblem(member)">
            <span class="g-label">7-DAY POWER <b>{{ member.ok ? week : '?' }}</b></span>
            <span class="g-bars">
                <span v-for="r in member.recent || []" :key="r.date" class="g-col" :title="`${longDate(r.date)}: ${r.commits}`">
                    <span class="g-bar" :style="{ height: `${r.commits ? Math.max(14, (r.commits / weekMax) * 100) : 4}%` }" />
                    <span class="g-day">{{ weekdayLetter(r.date) }}</span>
                </span>
            </span>
            <span v-if="!member.ok" class="g-off">{{ gitlabProblem(member) }}</span>
        </span>
    </button>
</template>

<style scoped>
.panel {
    --ink: #111;
    --accent: #2f6fe4;
    --burst: #ffe14d;
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    padding: 10px 10px 12px;
    text-align: left;
    color: var(--ink);
    background: #fffdf6;
    border: 4px solid var(--ink);
    box-shadow: 7px 7px 0 var(--ink);
    cursor: pointer;
    overflow: hidden;
    transform: rotate(var(--tilt));
    animation: smash 0.55s cubic-bezier(0.25, 1.6, 0.45, 1) var(--d) both;
    transition:
        transform 0.15s ease,
        box-shadow 0.15s ease;
}
.panel:hover,
.panel:focus-visible {
    transform: rotate(0deg) translate(-3px, -3px) scale(1.02);
    box-shadow: 11px 11px 0 var(--ink);
    outline: none;
}
.tone-red {
    --accent: #e3262b;
    --burst: #ffd23f;
}
.tone-orange {
    --accent: #f07a12;
    --burst: #fff07a;
}
.tone-blue {
    --accent: #2f6fe4;
    --burst: #bfe3ff;
}
.tone-gold {
    --accent: #d99a00;
    --burst: #ffd700;
}
.tone-sleep,
.tone-grey {
    --accent: #8a8a8a;
    --burst: #eeeeee;
}

/* Speed lines that show on hover (always on for No.1). */
.speed {
    position: absolute;
    inset: -40%;
    background: repeating-conic-gradient(from 0deg at 50% 50%, rgba(0, 0, 0, 0.07) 0 2deg, transparent 2deg 9deg);
    opacity: 0;
    transition: opacity 0.2s ease;
    pointer-events: none;
}
.panel:hover .speed,
.champ .speed {
    opacity: 1;
    animation: spin 18s linear infinite;
}
.champ .speed {
    background: repeating-conic-gradient(from 0deg at 50% 50%, rgba(255, 190, 0, 0.22) 0 3deg, transparent 3deg 10deg);
}

.rank-tag {
    position: relative;
    align-self: flex-start;
    padding: 0 10px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.25rem;
    letter-spacing: 0.06em;
    color: #fff;
    background: var(--ink);
    transform: skew(-12deg);
    z-index: 2;
}
.champ .rank-tag {
    color: #111;
    background: linear-gradient(90deg, #ffd700, #fff3a0, #ffd700);
    border: 3px solid #111;
}

.art {
    position: relative;
    display: block;
    aspect-ratio: 1 / 0.85;
    border: 3px solid var(--ink);
    background: #ddd;
    overflow: hidden;
}
.art-img {
    width: 100%;
    height: 100%;
}
.tone-grey .art-img {
    filter: grayscale(1);
}
/* Halftone dots fading in from the corner. */
.dots {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle, rgba(0, 0, 0, 0.32) 1.3px, transparent 1.6px) 0 0 / 7px 7px;
    -webkit-mask-image: linear-gradient(135deg, transparent 45%, #000 100%);
    mask-image: linear-gradient(135deg, transparent 45%, #000 100%);
    pointer-events: none;
}
.burst {
    position: absolute;
    right: -6px;
    bottom: -6px;
    width: 92px;
    height: 92px;
    display: flex;
    align-items: center;
    justify-content: center;
    animation: burst-in 0.45s cubic-bezier(0.3, 1.8, 0.5, 1) calc(var(--d) + 0.45s) both;
}
.big .burst {
    width: 120px;
    height: 120px;
}
.burst-shape {
    position: absolute;
    inset: 0;
    background: var(--burst);
    clip-path: polygon(50% 0, 61% 22%, 85% 10%, 78% 36%, 100% 42%, 80% 58%, 94% 82%, 68% 76%, 60% 100%, 47% 80%, 26% 96%, 26% 72%, 2% 74%, 18% 54%, 0 34%, 24% 30%, 18% 6%, 40% 20%);
    filter: drop-shadow(3px 3px 0 #111);
}
.champ .burst-shape {
    animation: throb 1s ease-in-out infinite;
}
.burst-text {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 0.9;
    transform: rotate(-8deg);
}
.burst-num {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 2.1rem;
    color: #111;
    -webkit-text-stroke: 1px #111;
}
.big .burst-num {
    font-size: 2.8rem;
}
.burst-cap {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.75rem;
    letter-spacing: 0.06em;
}
.sfx {
    position: absolute;
    left: 8px;
    top: 6px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.6rem;
    color: var(--accent);
    -webkit-text-stroke: 1.5px #111;
    text-shadow: 3px 3px 0 #111;
    transform: rotate(-10deg);
    animation: sfx-in 0.4s cubic-bezier(0.3, 1.8, 0.5, 1) calc(var(--d) + 0.6s) both;
}
.big .sfx {
    font-size: 2.1rem;
}
.tone-sleep .sfx {
    color: #9bb3d9;
    font-size: 1.3rem;
    animation:
        sfx-in 0.4s ease calc(var(--d) + 0.6s) both,
        doze 2.4s ease-in-out calc(var(--d) + 1s) infinite;
}

.caption {
    position: relative;
    display: flex;
    flex-direction: column;
    padding: 4px 8px;
    background: #fff;
    border: 2.5px solid var(--ink);
}
.name {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.45rem;
    letter-spacing: 0.04em;
    line-height: 1.05;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.big .name {
    font-size: 1.8rem;
}
.role {
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    opacity: 0.6;
}

.gauge {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.g-label {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.85rem;
    letter-spacing: 0.08em;
}
.g-label b {
    font-weight: 400;
    color: var(--accent);
    -webkit-text-stroke: 0.5px #111;
}
.g-bars {
    display: flex;
    gap: 4px;
    height: 34px;
}
.g-col {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
}
.g-bar {
    width: 100%;
    background: var(--accent);
    border: 2px solid #111;
    border-bottom: 0;
    transform-origin: bottom;
    animation: rise 0.5s cubic-bezier(0.3, 1.5, 0.5, 1) calc(var(--d) + 0.7s) both;
}
.g-day {
    font-size: 0.55rem;
    font-weight: 700;
    border-top: 2px solid #111;
    width: 100%;
    text-align: center;
}
.g-off {
    font-size: 0.75rem;
    font-weight: 600;
    opacity: 0.7;
}

@keyframes smash {
    0% {
        opacity: 0;
        transform: rotate(calc(var(--tilt) - 12deg)) scale(1.6);
    }
    70% {
        opacity: 1;
        transform: rotate(calc(var(--tilt) + 2deg)) scale(0.96);
    }
    100% {
        transform: rotate(var(--tilt)) scale(1);
    }
}
@keyframes burst-in {
    from {
        opacity: 0;
        transform: scale(0) rotate(-40deg);
    }
    to {
        opacity: 1;
        transform: none;
    }
}
@keyframes sfx-in {
    from {
        opacity: 0;
        transform: rotate(-10deg) scale(2.5);
    }
    to {
        opacity: 1;
        transform: rotate(-10deg) scale(1);
    }
}
@keyframes throb {
    0%,
    100% {
        transform: scale(1) rotate(0);
    }
    50% {
        transform: scale(1.1) rotate(8deg);
    }
}
@keyframes doze {
    0%,
    100% {
        transform: rotate(-10deg) translateY(0);
        opacity: 1;
    }
    50% {
        transform: rotate(-10deg) translateY(-5px);
        opacity: 0.6;
    }
}
@keyframes rise {
    from {
        transform: scaleY(0);
    }
    to {
        transform: scaleY(1);
    }
}
@keyframes spin {
    to {
        transform: rotate(360deg);
    }
}
@media (prefers-reduced-motion: reduce) {
    .panel,
    .burst,
    .sfx,
    .g-bar,
    .champ .burst-shape,
    .panel:hover .speed,
    .champ .speed,
    .tone-sleep .sfx {
        animation: none;
    }
}
</style>
