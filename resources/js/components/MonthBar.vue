<script setup>
import { computed } from 'vue';
import { useDay } from '@/stores/day';
import { addMonths, lastDayOfMonth, monthLabel, monthOf } from '@/dates';

// ‹ November 2026 › — moves the app's date to another month.
const day = useDay();
const month = computed(() => monthOf(day.date));
const isCurrent = computed(() => month.value >= monthOf(day.today));

function go(n) {
    const m = addMonths(month.value, n);
    // Land on the month's last day (or today, for the current month).
    day.setDate(lastDayOfMonth(m));
}
</script>

<template>
    <div class="d-flex align-center ga-1">
        <v-btn icon="mdi-chevron-left" variant="text" size="small" title="Previous month" @click="go(-1)" />
        <div class="text-subtitle-1 font-weight-bold month-label text-center">{{ monthLabel(month) }}</div>
        <v-btn icon="mdi-chevron-right" variant="text" size="small" title="Next month" :disabled="isCurrent" @click="go(1)" />
    </div>
</template>

<style scoped>
.month-label {
    min-width: 150px;
}
</style>
