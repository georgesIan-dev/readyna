<script setup>
import { computed } from 'vue';

const props = defineProps({
    photo: { type: String, default: '' },
    name: { type: String, default: '' },
    size: { type: [Number, String], default: 40 },
    status: { type: String, default: '' }, // '', 'success', 'error', 'grey' → small dot
});

const initials = computed(() =>
    (props.name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join(''),
);
</script>

<template>
    <div class="avatar-wrap" :style="{ width: `${size}px`, height: `${size}px` }">
        <v-avatar :size="size" color="primary" variant="tonal">
            <v-img :src="photo" :alt="name" cover>
                <template #error>
                    <div class="d-flex fill-height align-center justify-center font-weight-bold" :style="{ fontSize: `${Number(size) / 2.8}px` }">
                        {{ initials }}
                    </div>
                </template>
            </v-img>
        </v-avatar>
        <span v-if="status" class="dot" :class="`bg-${status}`" />
    </div>
</template>

<style scoped>
.avatar-wrap {
    position: relative;
    flex: none;
}
.dot {
    position: absolute;
    right: 0;
    bottom: 0;
    width: 28%;
    height: 28%;
    min-width: 9px;
    min-height: 9px;
    border-radius: 50%;
    border: 2px solid rgb(var(--v-theme-surface));
}
</style>
