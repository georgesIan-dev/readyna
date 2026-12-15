<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { addDays, fromISO, longDate, todayISO } from '@/dates';

// Contribution heatmap for the last 53 weeks. Click a day to select it.
const props = defineProps({
    calendar: { type: Object, required: true },
    today: { type: String, default: () => todayISO() },
    selected: { type: String, default: '' },
});
defineEmits(['select']);

const DAY_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];
const scroller = ref(null);

// Columns of 7 days (Sunday..Saturday); days after today are null.
const weeks = computed(() => {
    const yearAgo = addDays(props.today, -364);
    const start = addDays(yearAgo, -fromISO(yearAgo).getUTCDay());
    const out = [];
    for (let day = start; day <= props.today; ) {
        const week = [];
        for (let i = 0; i < 7; i++, day = addDays(day, 1)) week.push(day <= props.today ? day : null);
        out.push(week);
    }
    return out;
});

// Month name above the first week that starts in a new month.
const monthLabels = computed(() => {
    const labels = weeks.value.map((week, i) => {
        const month = fromISO(week[0]).getUTCMonth();
        const prev = i > 0 ? fromISO(weeks.value[i - 1][0]).getUTCMonth() : null;
        return month !== prev ? fromISO(week[0]).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }) : '';
    });
    const next = labels.findIndex((l, i) => i > 0 && l);
    if (next > 0 && next < 3) labels[0] = '';
    return labels;
});

const count = (day) => (day ? props.calendar[day] || 0 : 0);
const level = (day) => Math.min(count(day), 4);
function tip(day) {
    const n = count(day);
    return `${longDate(day)}: ${n} ${n === 1 ? 'commit' : 'commits'}`;
}

// Show the most recent weeks on narrow screens.
async function scrollToEnd() {
    await nextTick();
    if (scroller.value) scroller.value.scrollLeft = scroller.value.scrollWidth;
}
onMounted(scrollToEnd);
watch(() => props.today, scrollToEnd);
</script>

<template>
    <div ref="scroller" class="cal-scroll">
        <div class="cal">
            <div class="cal-col">
                <div class="cal-month" />
                <div v-for="(label, i) in DAY_LABELS" :key="i" class="cal-daylabel">{{ label }}</div>
            </div>
            <div v-for="(week, w) in weeks" :key="week[0]" class="cal-col">
                <div class="cal-month">{{ monthLabels[w] }}</div>
                <template v-for="(day, d) in week" :key="d">
                    <button
                        v-if="day"
                        type="button"
                        class="cal-cell"
                        :class="[`lvl-${level(day)}`, { sel: day === selected }]"
                        :title="tip(day)"
                        :aria-label="tip(day)"
                        @click="$emit('select', day)"
                    />
                    <div v-else class="cal-cell empty" />
                </template>
            </div>
        </div>
    </div>
    <div class="cal-legend">
        <span>Less</span>
        <div v-for="i in 5" :key="i" class="cal-cell" :class="`lvl-${i - 1}`" />
        <span>More</span>
    </div>
</template>

<style scoped>
.cal-scroll {
    overflow-x: auto;
    padding: 2px 2px 8px;
}
.cal {
    display: flex;
    gap: 3px;
    width: max-content;
}
.cal-col {
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.cal-month,
.cal-daylabel,
.cal-legend {
    font-size: 10px;
    color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.cal-month {
    height: 16px;
    width: 13px;
    white-space: nowrap;
    overflow: visible;
}
.cal-daylabel {
    height: 13px;
    width: 26px;
    line-height: 13px;
}
.cal-cell {
    width: 13px;
    height: 13px;
    border-radius: 3px;
    padding: 0;
    border: 0;
    display: block;
}
button.cal-cell {
    cursor: pointer;
}
button.cal-cell:hover {
    outline: 1px solid rgba(var(--v-theme-on-surface), 0.6);
}
.cal-cell.sel {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 1px;
}
.empty {
    background: transparent;
}
.lvl-0 { background: rgba(var(--v-theme-on-surface), 0.08); }
.lvl-1 { background: rgba(var(--v-theme-success), 0.3); }
.lvl-2 { background: rgba(var(--v-theme-success), 0.55); }
.lvl-3 { background: rgba(var(--v-theme-success), 0.8); }
.lvl-4 { background: rgb(var(--v-theme-success)); }
.cal-legend {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    margin-top: 6px;
}
</style>
