<script setup>
import { computed } from 'vue';

// One stacked bar: not yet started / ongoing / finished today.
const props = defineProps({
    notYet: { type: Number, default: 0 },
    ongoing: { type: Number, default: 0 },
    finished: { type: Number, default: 0 },
    showCounts: { type: Boolean, default: true },
});

const parts = computed(() => {
    const total = props.notYet + props.ongoing + props.finished;
    return [
        { key: 'notyet', label: 'Not yet started', n: props.notYet },
        { key: 'ongoing', label: 'Ongoing', n: props.ongoing },
        { key: 'done', label: 'Finished today', n: props.finished },
    ]
        .filter((p) => p.n > 0)
        .map((p) => ({ ...p, pct: (p.n / total) * 100 }));
});
</script>

<template>
    <div class="taskbar">
        <div v-if="parts.length" class="track">
            <div
                v-for="p in parts"
                :key="p.key"
                class="seg"
                :class="`bg-${p.key}`"
                :style="{ width: `${p.pct}%` }"
                :title="`${p.label}: ${p.n}`"
            >
                <span v-if="showCounts && p.pct >= 14">{{ p.n }}</span>
            </div>
        </div>
        <div v-else class="text-caption muted">No tasks</div>
    </div>
</template>

<style scoped>
.taskbar {
    min-width: 120px;
}
.track {
    display: flex;
    height: 20px;
    border-radius: 6px;
    overflow: hidden;
    gap: 2px;
}
.seg {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 700;
    min-width: 8px;
}
</style>
