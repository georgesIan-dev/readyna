<script setup>
import { computed } from 'vue';

// One person's tasks for the day as a manga "hero file" on the mission board.
const props = defineProps({
    row: { type: Object, required: true }, // task row (+ absent/off/leave)
    rank: { type: Number, default: 0 }, // 1 = most tasks finished this day
    index: { type: Number, default: 0 },
    scale: { type: Number, default: 1 }, // biggest single number on the team, for the bars
});
defineEmits(['open']);

const r = computed(() => props.row);
const total = computed(() => r.value.finished_today + r.value.ongoing + r.value.not_yet);
const progress = computed(() => (total.value ? Math.round((r.value.finished_today / total.value) * 100) : 0));

const duty = computed(() => {
    if (r.value.off) return { text: 'OFF DUTY', cls: 'd-off' };
    if (r.value.absent === true) return { text: r.value.leave ? `ABSENT · ${r.value.leave}` : 'ABSENT', cls: 'd-absent' };
    if (r.value.absent === false) return { text: 'ON DUTY', cls: 'd-on' };
    return { text: 'NO RECORD', cls: 'd-unknown' };
});
const mvp = computed(() => props.rank === 1 && r.value.finished_today > 0);

// Square-root bars so one huge number doesn't flatten everyone else.
const bar = (n) => `${n ? Math.max(8, Math.sqrt(n / Math.max(1, props.scale)) * 100) : 0}%`;
const name = computed(() => r.value.name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()));
const initials = computed(() =>
    r.value.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join(''),
);
const tilt = computed(() => [-1.1, 0.9, -0.5, 1.3, -0.9, 0.5, -1.3, 0.7, 1.1, -0.6][props.index % 10]);
</script>

<template>
    <button
        type="button"
        class="file c-panel"
        :class="[duty.cls, { mvp }]"
        :style="{ '--tilt': `${tilt}deg`, '--d': `${index * 80}ms` }"
        :aria-label="`${name}: ${row.finished_today} cleared, ${row.ongoing} in progress, ${row.not_yet} pending. ${duty.text}`"
        @click="$emit('open', row)"
    >
        <span class="head">
            <span class="c-tag rank">{{ rank ? `No.${rank}` : '—' }}</span>
            <span class="duty">{{ duty.text }}</span>
        </span>

        <span class="who">
            <span class="photo">
                <v-img :src="row.photo" :alt="row.name" cover class="photo-img">
                    <template #error><span class="initials">{{ initials }}</span></template>
                </v-img>
                <span class="c-dots" aria-hidden="true" />
            </span>
            <span class="id">
                <span class="name">{{ name }}</span>
                <span class="code">HERO ID {{ row.employee_code }}</span>
                <span v-if="mvp" class="mvp-badge">★ MVP OF THE DAY</span>
            </span>
        </span>

        <span class="stamps">
            <span class="stamp s-done">
                <b>{{ row.finished_today }}</b>
                <small>CLEARED</small>
            </span>
            <span class="stamp s-active">
                <b>{{ row.ongoing }}</b>
                <small>ACTIVE</small>
            </span>
            <span class="stamp s-pending">
                <b>{{ row.not_yet }}</b>
                <small>PENDING</small>
            </span>
        </span>

        <span class="bars" aria-hidden="true">
            <span class="track"><span class="fill f-done" :style="{ width: bar(row.finished_today) }" /></span>
            <span class="track"><span class="fill f-active" :style="{ width: bar(row.ongoing) }" /></span>
            <span class="track"><span class="fill f-pending" :style="{ width: bar(row.not_yet) }" /></span>
        </span>

        <span class="progress">
            <span class="p-label">MISSION PROGRESS</span>
            <span class="p-track"><span class="p-fill" :style="{ width: `${progress}%` }" /></span>
            <span class="p-val">{{ progress }}%</span>
        </span>
    </button>
</template>

<style scoped>
.file {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    padding: 10px 12px 12px;
    text-align: left;
    cursor: pointer;
    overflow: hidden;
    transform: rotate(var(--tilt));
    animation: c-smash 0.55s cubic-bezier(0.25, 1.6, 0.45, 1) var(--d) both;
    transition:
        transform 0.15s ease,
        box-shadow 0.15s ease;
}
.file:hover,
.file:focus-visible {
    transform: rotate(0) translate(-3px, -3px);
    box-shadow: 11px 11px 0 #111;
    outline: none;
}
/* Absent / off heroes are shaded with screentone. */
.d-absent,
.d-off {
    background:
        radial-gradient(circle, rgba(0, 0, 0, 0.12) 1.2px, transparent 1.5px) 0 0 / 6px 6px,
        #f1efe8;
}
.mvp {
    background:
        repeating-conic-gradient(from 0deg at 85% 15%, rgba(255, 200, 0, 0.18) 0 4deg, transparent 4deg 12deg),
        #fffdf0;
}
.head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.rank {
    font-size: 1.15rem;
}
.mvp .rank {
    color: #111;
    background: linear-gradient(90deg, #ffd700, #fff3a0, #ffd700);
    border: 2px solid #111;
}
.duty {
    padding: 1px 8px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.9rem;
    letter-spacing: 0.06em;
    border: 2.5px solid #111;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 62%;
}
.d-on .duty {
    background: #3ecf6e;
}
.d-absent .duty {
    color: #fff;
    background: #e3262b;
    transform: rotate(-3deg);
}
.d-off .duty,
.d-unknown .duty {
    background: #ddd;
}
.who {
    display: flex;
    align-items: center;
    gap: 12px;
}
.photo {
    position: relative;
    flex: none;
    width: 76px;
    height: 76px;
    border: 3px solid #111;
    background: #ddd;
    overflow: hidden;
}
.photo-img {
    width: 100%;
    height: 100%;
}
.d-absent .photo-img,
.d-off .photo-img {
    filter: grayscale(0.85);
}
.initials {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.8rem;
}
.id {
    display: flex;
    flex-direction: column;
    min-width: 0;
}
.name {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.45rem;
    line-height: 1.05;
    letter-spacing: 0.03em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.code {
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    opacity: 0.6;
}
.mvp-badge {
    margin-top: 3px;
    align-self: flex-start;
    padding: 0 6px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.85rem;
    letter-spacing: 0.06em;
    background: #ffd700;
    border: 2px solid #111;
    animation: c-throb 1.4s ease-in-out infinite;
}
.stamps {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
}
.stamp {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 4px 0 2px;
    border: 3px solid #111;
    box-shadow: 3px 3px 0 #111;
    animation: c-pop 0.4s cubic-bezier(0.3, 1.8, 0.5, 1) calc(var(--d) + 0.45s) both;
}
.stamp b {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-weight: 400;
    font-size: 1.7rem;
    line-height: 1;
    -webkit-text-stroke: 1px #111;
    color: #fff;
    text-shadow: 2px 2px 0 #111;
}
.stamp small {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.75rem;
    letter-spacing: 0.08em;
}
.s-done {
    background: #3ecf6e;
}
.s-active {
    background: #5aa2ff;
    animation-delay: calc(var(--d) + 0.55s);
}
.s-pending {
    background: #ffb03a;
    animation-delay: calc(var(--d) + 0.65s);
}
.bars {
    display: grid;
    gap: 4px;
}
.track {
    height: 9px;
    border: 2px solid #111;
    background: #fff;
    overflow: hidden;
}
.fill {
    display: block;
    height: 100%;
    transform-origin: left;
    animation: c-grow-x 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) calc(var(--d) + 0.6s) both;
}
.f-done {
    background: #3ecf6e;
}
.f-active {
    background: #5aa2ff;
}
.f-pending {
    background: #ffb03a;
}
.progress {
    display: grid;
    grid-template-columns: auto 1fr 42px;
    align-items: center;
    gap: 8px;
    padding-top: 8px;
    border-top: 3px dashed #111;
}
.p-label {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.85rem;
    letter-spacing: 0.06em;
}
.p-track {
    height: 14px;
    border: 2.5px solid #111;
    background: #fff;
    overflow: hidden;
}
.p-fill {
    display: block;
    height: 100%;
    background: repeating-linear-gradient(-45deg, #2f6fe4 0 7px, #5aa2ff 7px 14px);
    transform-origin: left;
    animation:
        c-grow-x 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) calc(var(--d) + 0.7s) both,
        c-stripes 0.8s linear infinite;
}
.p-val {
    text-align: right;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.15rem;
}
@media (prefers-reduced-motion: reduce) {
    .file,
    .stamp,
    .fill,
    .p-fill,
    .mvp-badge {
        animation: none;
    }
}
</style>
