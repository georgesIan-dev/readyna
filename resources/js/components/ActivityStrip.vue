<script setup>
import { computed } from 'vue';
import { longDate, weekdayLetter } from '@/dates';

// Seven small bars, one per day, the last one being the chosen day.
const props = defineProps({
    days: { type: Array, required: true }, // [{ date, commits }]
    scale: { type: Number, default: 0 }, // tallest bar's value; 0 = scale to these days
    labels: { type: Boolean, default: true },
});

const max = computed(() => Math.max(1, props.scale || 0, ...props.days.map((d) => d.commits)));
const height = (n) => (n > 0 ? Math.max(18, Math.round((n / max.value) * 100)) : 6);
const tip = (d) => `${longDate(d.date)}: ${d.commits} ${d.commits === 1 ? 'commit' : 'commits'}`;
</script>

<template>
    <div class="strip" role="img" :aria-label="days.map(tip).join('; ')">
        <div v-for="(d, i) in days" :key="d.date" class="col" :title="tip(d)">
            <div class="track">
                <div
                    class="bar"
                    :class="{ zero: d.commits === 0, last: i === days.length - 1 }"
                    :style="{ height: `${height(d.commits)}%` }"
                />
            </div>
            <div v-if="labels" class="lbl">{{ weekdayLetter(d.date) }}</div>
        </div>
    </div>
</template>

<style scoped>
.strip {
    display: flex;
    gap: 4px;
    align-items: flex-end;
}
.col {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 14px;
}
.track {
    height: 32px;
    width: 100%;
    display: flex;
    align-items: flex-end;
}
.bar {
    width: 100%;
    border-radius: 3px;
    background: rgba(var(--v-theme-success), 0.55);
}
.bar.last {
    background: rgb(var(--v-theme-success));
}
.bar.zero {
    background: rgba(var(--v-theme-on-surface), 0.12);
}
.lbl {
    font-size: 10px;
    line-height: 14px;
    color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
</style>
