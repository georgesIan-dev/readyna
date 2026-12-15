<script setup>
defineProps({ message: { type: String, required: true } });
defineEmits(['retry']);
</script>

<template>
    <v-card class="pa-6 text-center">
        <v-icon size="40" color="error">mdi-cloud-off-outline</v-icon>
        <div class="text-subtitle-1 mt-2">{{ message }}</div>
        <v-btn class="mt-4" color="primary" variant="tonal" prepend-icon="mdi-refresh" @click="$emit('retry')">Try again</v-btn>
    </v-card>
</template>
