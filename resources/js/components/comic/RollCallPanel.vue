<script setup>
import { computed } from 'vue';

// One person answering roll call, as a manga panel with a speech bubble.
const props = defineProps({
    person: { type: Object, required: true }, // attendance member + status (present/late/absent/off/none/failed)
    index: { type: Number, default: 0 },
});
defineEmits(['open']);

const p = computed(() => props.person);
const hhmm = (t) => (t ? t.slice(0, 5) : '');

// What they "say", and the caption box under it.
const say = computed(() => {
    const r = p.value.record;
    const t = hhmm(r.time_in);
    switch (p.value.status) {
        case 'present':
            return r.work_from_home
                ? { line: 'WORKING FROM HOME!', time: t, tone: 'wfh', caption: 'Logged in remotely' }
                : { line: 'PRESENT!', time: t, tone: 'in', caption: r.time_out ? `In ${t} · out ${hhmm(r.time_out)}` : `Logged in at ${t}` };
        case 'late':
            return {
                line: r.work_from_home ? "SORRY, I'M LATE! (WFH)" : "SORRY, I'M LATE!",
                time: t,
                tone: 'late',
                caption: `Logged in at ${t} — late`,
            };
        case 'absent': {
            const reason = r.leave_description || 'Absent';
            const notYet = /no time-in yet/i.test(reason);
            return { line: notYet ? '…' : null, time: null, tone: 'absent', caption: notYet ? 'Not in yet…' : `Absent — ${reason}`, reason };
        }
        case 'off':
            return { line: 'Zzz…', time: null, tone: 'off', caption: `Day off — ${r.leave_description || 'Rest day'}` };
        case 'failed':
            return { line: null, time: null, tone: 'off', caption: "Couldn't load attendance" };
        default:
            return { line: null, time: null, tone: 'off', caption: 'No time record' };
    }
});

const initials = computed(() =>
    (p.value.name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join(''),
);
const tilt = computed(() => [-1.3, 1, -0.6, 1.5, -1, 0.6, -1.6, 0.8, 1.2, -0.7][props.index % 10]);
</script>

<template>
    <button
        type="button"
        class="rc c-panel"
        :class="`t-${say.tone}`"
        :style="{ '--tilt': `${tilt}deg`, '--d': `${index * 85}ms` }"
        :aria-label="`${person.name}: ${say.caption}`"
        @click="$emit('open', person)"
    >
        <span class="art">
            <v-img :src="person.photo" :alt="person.name" cover class="art-img">
                <template #error><span class="initials">{{ initials }}</span></template>
            </v-img>
            <span class="c-dots" aria-hidden="true" />
            <span v-if="say.tone === 'absent'" class="stamp">{{ /yet/i.test(say.caption) ? 'NOT IN' : 'ABSENT' }}</span>
        </span>

        <span v-if="say.line" class="bubble" :class="{ thought: say.tone === 'off' || say.tone === 'absent' }">
            <span class="b-line">{{ say.line }}</span>
            <span v-if="say.time" class="b-time"><v-icon size="0.9em">mdi-clock-outline</v-icon> {{ say.time }}</span>
        </span>

        <span class="name">{{ person.name }}</span>
        <span class="caption">{{ say.caption }}</span>
    </button>
</template>

<style scoped>
.rc {
    --tone: #3ecf6e;
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    padding: 10px 10px 12px;
    text-align: left;
    cursor: pointer;
    transform: rotate(var(--tilt));
    animation: c-smash 0.55s cubic-bezier(0.25, 1.6, 0.45, 1) var(--d) both;
    transition:
        transform 0.15s ease,
        box-shadow 0.15s ease;
}
.rc:hover,
.rc:focus-visible {
    transform: rotate(0) translate(-3px, -3px);
    box-shadow: 11px 11px 0 #111;
    outline: none;
}
.t-late {
    --tone: #ffb03a;
}
.t-wfh {
    --tone: #5aa2ff;
}
.t-absent {
    --tone: #e3262b;
    background:
        radial-gradient(circle, rgba(0, 0, 0, 0.12) 1.2px, transparent 1.5px) 0 0 / 6px 6px,
        #f3efe6;
}
.t-off {
    --tone: #bbb;
    background:
        radial-gradient(circle, rgba(0, 0, 0, 0.1) 1.2px, transparent 1.5px) 0 0 / 6px 6px,
        #f1f1ee;
}
/* A coloured band along the top says the status at a glance. */
.rc::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: 7px;
    background: var(--tone);
    border-bottom: 3px solid #111;
}
.art {
    position: relative;
    display: block;
    margin-top: 8px;
    aspect-ratio: 1 / 0.9;
    border: 3px solid #111;
    background: #ddd;
    overflow: hidden;
}
.art-img {
    width: 100%;
    height: 100%;
}
.t-absent .art-img,
.t-off .art-img {
    filter: grayscale(0.9) contrast(1.05);
}
.initials {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 2.4rem;
}
.stamp {
    position: absolute;
    left: 50%;
    top: 50%;
    padding: 2px 12px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.8rem;
    letter-spacing: 0.06em;
    color: #e3262b;
    border: 4px solid #e3262b;
    background: rgba(255, 255, 255, 0.75);
    transform: translate(-50%, -50%) rotate(-14deg);
    animation: stamp 0.4s cubic-bezier(0.3, 1.8, 0.5, 1) calc(var(--d) + 0.55s) both;
}
/* Speech bubble that pops out over the top of the photo. */
.bubble {
    position: absolute;
    top: 4px;
    right: -4px;
    max-width: 78%;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 6px 12px 7px;
    background: #fff;
    border: 3px solid #111;
    border-radius: 22px;
    box-shadow: 3px 3px 0 #111;
    animation: pop 0.4s cubic-bezier(0.3, 1.8, 0.5, 1) calc(var(--d) + 0.45s) both;
    z-index: 2;
}
.bubble::after {
    content: '';
    position: absolute;
    left: 18px;
    bottom: -15px;
    border: 8px solid transparent;
    border-top: 12px solid #111;
}
.bubble.thought {
    border-radius: 50%;
    padding: 8px 16px;
}
.bubble.thought::after {
    left: 14px;
    bottom: -12px;
    width: 10px;
    height: 10px;
    border: 3px solid #111;
    border-radius: 50%;
    background: #fff;
}
.b-line {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.05rem;
    letter-spacing: 0.04em;
    line-height: 1.05;
    text-align: center;
}
.t-late .b-line {
    color: #c26a00;
}
.t-wfh .b-line {
    color: #2f6fe4;
}
.t-off .b-line {
    color: #6d6d6d;
}
.b-time {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.7rem;
    line-height: 1;
    color: #fff;
    -webkit-text-stroke: 1px #111;
    text-shadow: 2px 2px 0 #111;
    background: var(--tone);
    padding: 1px 8px 0;
    margin-top: 2px;
    border: 2px solid #111;
}
.name {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.4rem;
    letter-spacing: 0.04em;
    line-height: 1.05;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.caption {
    padding: 3px 8px;
    font-size: 0.78rem;
    font-weight: 700;
    background: #fff7c9;
    border: 2.5px solid #111;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.t-absent .caption {
    color: #fff;
    background: #e3262b;
}
@keyframes pop {
    from {
        opacity: 0;
        transform: scale(0.2) translateY(20px);
    }
    to {
        opacity: 1;
        transform: none;
    }
}
@keyframes stamp {
    from {
        opacity: 0;
        transform: translate(-50%, -50%) rotate(-14deg) scale(2.4);
    }
    to {
        opacity: 1;
        transform: translate(-50%, -50%) rotate(-14deg) scale(1);
    }
}
@media (prefers-reduced-motion: reduce) {
    .rc,
    .bubble,
    .stamp {
        animation: none;
    }
}
</style>
