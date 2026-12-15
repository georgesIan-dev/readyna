<script setup>
defineProps({
    label: { type: String, required: true },
    value: { type: [String, Number], default: null },
    total: { type: [String, Number], default: null },
    hint: { type: String, default: '' },
    icon: { type: String, required: true },
    color: { type: String, default: 'primary' },
    loading: { type: Boolean, default: false },
    error: { type: String, default: '' },
    to: { type: [String, Object], default: null },
});
</script>

<template>
    <v-card :to="to" class="pa-4 fill-height kpi" :ripple="!!to">
        <div class="d-flex align-start justify-space-between">
            <div class="section-title">{{ label }}</div>
            <v-avatar :color="color" variant="tonal" rounded="lg" size="36">
                <v-icon size="20">{{ icon }}</v-icon>
            </v-avatar>
        </div>
        <v-skeleton-loader v-if="loading && value === null" type="heading" class="mt-1 bg-transparent" />
        <div v-else-if="error" class="mt-2 text-body-2 text-error d-flex align-center ga-1" :title="error">
            <v-icon size="18">mdi-cloud-off-outline</v-icon> Couldn't load
        </div>
        <div v-else class="mt-1">
            <span class="text-h4 font-weight-bold">{{ value ?? '—' }}</span>
            <span v-if="total !== null" class="text-h6 muted"> / {{ total }}</span>
        </div>
        <div v-if="hint && !error" class="text-caption muted mt-1">{{ hint }}</div>
    </v-card>
</template>

<style scoped>
.kpi {
    transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.kpi:hover {
    transform: translateY(-2px);
}
</style>
