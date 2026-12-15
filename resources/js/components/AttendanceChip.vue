<script setup>
import { computed } from 'vue';

const props = defineProps({
    absent: { type: Boolean, default: null }, // true / false / null = unknown
    off: { type: Boolean, default: false }, // rest day or holiday
    failed: { type: Boolean, default: false }, // the attendance server didn't answer
    leave: { type: String, default: '' },
    timeIn: { type: String, default: '' }, // "HH:MM:SS"
    size: { type: String, default: 'small' },
});

const look = computed(() => {
    if (props.failed) return { color: 'grey', icon: 'mdi-cloud-off-outline', text: 'Not loaded' };
    if (props.off) return { color: 'grey', icon: 'mdi-sofa-outline', text: props.leave || 'Day off' };
    if (props.absent === true) return { color: 'error', icon: 'mdi-airplane-takeoff', text: props.leave || 'On leave' };
    if (props.absent === false) {
        return { color: 'success', icon: 'mdi-check-circle-outline', text: props.timeIn ? `In ${props.timeIn.slice(0, 5)}` : 'Present' };
    }
    return { color: 'grey', icon: 'mdi-help-circle-outline', text: 'No record' };
});
</script>

<template>
    <v-chip :color="look.color" :prepend-icon="look.icon" :size="size" variant="tonal">{{ look.text }}</v-chip>
</template>
