<script setup>
import { computed, ref } from 'vue';
import { useDay } from '@/stores/day';
import { isoFromLocal, isWeekend, localFromISO, mediumDate, shortDate } from '@/dates';

// The one date picker for the whole app: ‹ day › plus "Today".
defineProps({ compact: { type: Boolean, default: false } });

const day = useDay();
const open = ref(false);

const picked = computed({
    get: () => localFromISO(day.date),
    set: (d) => {
        if (d) day.setDate(isoFromLocal(d));
        open.value = false;
    },
});
const maxDate = computed(() => localFromISO(day.today));
</script>

<template>
    <div class="date-bar d-flex align-center ga-1">
        <v-btn icon="mdi-chevron-left" variant="text" size="small" title="Previous day" @click="day.shift(-1)" />

        <v-menu v-model="open" :close-on-content-click="false" location="bottom center">
            <template #activator="{ props: menuProps }">
                <v-btn v-bind="menuProps" variant="tonal" color="primary" prepend-icon="mdi-calendar-blank-outline" class="date-btn">
                    {{ compact ? shortDate(day.date) : mediumDate(day.date) }}
                    <v-chip v-if="isWeekend(day.date)" size="x-small" class="ml-2" variant="outlined">weekend</v-chip>
                </v-btn>
            </template>
            <v-date-picker v-model="picked" :max="maxDate" show-adjacent-months hide-header elevation="8" />
        </v-menu>

        <v-btn
            icon="mdi-chevron-right"
            variant="text"
            size="small"
            title="Next day"
            :disabled="day.isToday"
            @click="day.shift(1)"
        />
        <v-btn v-if="!day.isToday" variant="text" size="small" color="primary" @click="day.goToday()">Today</v-btn>
    </div>
</template>

<style scoped>
.date-btn {
    min-width: 150px;
}
</style>
