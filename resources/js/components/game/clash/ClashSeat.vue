<script setup>
import { computed } from 'vue';
import ClashCard from '@/components/game/ClashCard.vue';
import ClashGlyph from '@/components/game/clash/ClashGlyph.vue';

// A computer player's seat: avatar, name, a face-down fan and the card count.
const props = defineProps({
    seat: { type: Number, required: true },
    name: { type: String, required: true },
    element: { type: String, default: 'ember' },
    count: { type: Number, default: 0 },
    active: { type: Boolean, default: false },
    vertical: { type: Boolean, default: false },
    bubble: { type: String, default: '' },
    bubbleKey: { type: Number, default: 0 },
});
const HEX = { ember: '#ff5a2c', tide: '#2f8cff', grove: '#2bd67b', spark: '#a45cff' };
const shown = computed(() => Math.min(props.count, 9));
</script>

<template>
    <div class="seat" :class="{ active, vertical }" :data-seat="seat" :style="{ '--c': HEX[element] }">
        <div class="who">
            <span class="avatar"><ClashGlyph :name="element" /></span>
            <span class="name">{{ name }}</span>
        </div>
        <div class="fan" :class="{ vertical }">
            <span v-for="i in shown" :key="i" class="slot" :style="{ '--i': i - 1, '--n': shown }">
                <ClashCard face-down :width="vertical ? 26 : 28" />
            </span>
            <span v-if="!count" class="empty">0</span>
        </div>
        <span :key="count" class="count" :class="{ hot: count === 1 }">{{ count }}</span>
        <span v-if="bubble" :key="bubbleKey" class="bubble">{{ bubble }}</span>
    </div>
</template>

<style scoped>
.seat {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 6px 6px 8px;
    border-radius: 16px;
    transition:
        background 0.3s ease,
        box-shadow 0.3s ease;
}
.seat.active {
    background: color-mix(in srgb, var(--c) 12%, transparent);
    box-shadow:
        0 0 0 2px var(--c),
        0 0 18px color-mix(in srgb, var(--c) 60%, transparent);
    animation: turn 1.4s ease-in-out infinite;
}
.who {
    display: flex;
    align-items: center;
    gap: 5px;
}
.vertical .who {
    flex-direction: column;
    gap: 2px;
}
.avatar {
    width: 26px;
    height: 26px;
    padding: 4px;
    color: var(--c);
    background: #0d1120;
    border: 2px solid var(--c);
    border-radius: 50%;
    box-shadow: 0 0 8px color-mix(in srgb, var(--c) 60%, transparent);
}
.name {
    font-size: 0.78rem;
    font-weight: 700;
    color: #dfe4ff;
}
.fan {
    position: relative;
    display: flex;
    min-height: 42px;
    padding-left: 4px;
}
.fan .slot {
    margin-left: -20px;
    transform: rotate(calc((var(--i) - (var(--n) - 1) / 2) * 5deg));
    transform-origin: 50% 120%;
}
.fan .slot:first-child {
    margin-left: 0;
}
.fan.vertical {
    flex-direction: column;
    padding: 0;
}
.fan.vertical .slot {
    margin-left: 0;
    margin-top: -32px;
    transform: none;
}
.fan.vertical .slot:first-child {
    margin-top: 0;
}
.empty {
    align-self: center;
    font-size: 0.7rem;
    color: #8790b8;
}
.count {
    position: absolute;
    top: 30px;
    right: -4px;
    min-width: 24px;
    height: 24px;
    padding: 0 6px;
    font-size: 0.8rem;
    font-weight: 800;
    line-height: 20px;
    text-align: center;
    color: #fff;
    background: #20263f;
    border: 2px solid var(--c);
    border-radius: 12px;
    animation: bump 0.35s cubic-bezier(0.3, 1.8, 0.5, 1);
    z-index: 2;
}
/* side seats: badge under the fan so it doesn't cover the name */
.seat.vertical .count {
    top: auto;
    bottom: -10px;
    right: calc(50% - 12px);
}
.count.hot {
    background: #ff5a2c;
    border-color: #fff;
}
.bubble {
    position: absolute;
    left: 50%;
    top: -10px;
    z-index: 5;
    padding: 4px 10px;
    font-size: 0.75rem;
    font-weight: 800;
    white-space: nowrap;
    color: #0b0f1a;
    background: #fff;
    border-radius: 999px;
    box-shadow: 0 0 12px var(--c);
    animation: bubble 1.6s ease both;
}
@keyframes turn {
    50% {
        box-shadow:
            0 0 0 3px var(--c),
            0 0 28px color-mix(in srgb, var(--c) 80%, transparent);
    }
}
@keyframes bump {
    0% {
        transform: scale(1.7);
    }
}
@keyframes bubble {
    0% {
        opacity: 0;
        transform: translate(-50%, 8px) scale(0.6);
    }
    15% {
        opacity: 1;
        transform: translate(-50%, 0) scale(1.08);
    }
    25% {
        transform: translate(-50%, 0) scale(1);
    }
    80% {
        opacity: 1;
    }
    100% {
        opacity: 0;
        transform: translate(-50%, -6px);
    }
}
</style>
