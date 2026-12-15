<script setup>
import { useView } from '@/composables/useView';

const view = useView();
</script>

<template>
    <v-btn-toggle v-model="view" mandatory density="compact" variant="outlined" divided rounded="lg" color="primary">
        <v-btn value="day" prepend-icon="mdi-calendar-today-outline">Day</v-btn>
        <v-btn value="month" prepend-icon="mdi-calendar-month-outline">Month</v-btn>
    </v-btn-toggle>
</template>
