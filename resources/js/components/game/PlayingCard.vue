<script setup>
import { computed } from 'vue';
import { RED_SUITS, SUIT_SYMBOL, cardName } from '@/game/cards';

// One standard playing card (original design), used by the hidden card games.
// Face up: rank and suit in the corners and a big centre mark; J/Q/K get a crowned
// monogram. Face down: a navy back with a gold "C2" crest.
// Size comes from the parent: set `--card-w` (height follows at 1.4x).
const props = defineProps({
    card: { type: Object, default: null }, // { rank, suit }
    faceDown: { type: Boolean, default: false },
    selected: { type: Boolean, default: false },
    playable: { type: Boolean, default: false }, // gently highlights a legal card
    disabled: { type: Boolean, default: false },
});
defineEmits(['click']);

const red = computed(() => props.card && RED_SUITS.has(props.card.suit));
const sym = computed(() => (props.card ? SUIT_SYMBOL[props.card.suit] : ''));
const face = computed(() => props.card && ['J', 'Q', 'K'].includes(props.card.rank));
const shown = computed(() => !props.faceDown && !!props.card?.rank);
const label = computed(() => (shown.value ? cardName(props.card) : 'Hidden card'));
</script>

<template>
    <button
        type="button"
        class="pcard"
        :class="{ red, back: faceDown || !card, selected, playable, disabled }"
        :aria-label="label"
        :title="shown ? label : undefined"
        :aria-pressed="selected"
        :disabled="disabled"
        @click="$emit('click', card)"
    >
        <template v-if="!faceDown && card">
            <span class="corner tl">
                <b>{{ card.rank }}</b><i>{{ sym }}</i>
            </span>
            <span class="corner br">
                <b>{{ card.rank }}</b><i>{{ sym }}</i>
            </span>
            <span v-if="face" class="monogram">
                <svg viewBox="0 0 40 20" class="crown" aria-hidden="true"><path d="M3 18 L 1 4 L 11 11 L 20 1 L 29 11 L 39 4 L 37 18 Z" /></svg>
                <span class="mono-letter">{{ card.rank }}</span>
                <span class="mono-suit">{{ sym }}</span>
            </span>
            <span v-else class="pip" :class="{ ace: card.rank === 'A' }">{{ sym }}</span>
        </template>
        <span v-else class="crest">C2</span>
    </button>
</template>

<style scoped>
.pcard {
    --w: var(--card-w, 64px);
    position: relative;
    width: var(--w);
    height: calc(var(--w) * 1.4);
    flex: 0 0 auto;
    border-radius: calc(var(--w) * 0.1);
    background: linear-gradient(160deg, #ffffff, #f1f3f8);
    border: 1px solid #c9cfdc;
    box-shadow: 0 2px 6px rgba(10, 16, 40, 0.25);
    color: #161a2c;
    font-family: 'Inter', system-ui, sans-serif;
    cursor: pointer;
    padding: 0;
    transition:
        transform 0.15s ease,
        box-shadow 0.15s ease;
    user-select: none;
}
.pcard.red {
    color: #d1203a;
}
.pcard:not(:disabled):hover {
    transform: translateY(-4px);
}
.pcard.selected {
    transform: translateY(-14px);
    box-shadow:
        0 0 0 3px #ffb300,
        0 0 0 4.5px rgba(27, 35, 71, 0.55),
        0 10px 18px rgba(10, 16, 40, 0.35);
}
/* a card you can use now: a bright green ring with a soft glow that breathes */
.pcard.playable:not(.selected) {
    border-color: #2fd16f;
    box-shadow:
        0 0 0 3px #39e27c,
        0 0 14px 4px rgba(57, 226, 124, 0.75),
        0 2px 6px rgba(10, 16, 40, 0.25);
    animation: playable-glow 1.3s ease-in-out infinite;
}
@keyframes playable-glow {
    50% {
        box-shadow:
            0 0 0 3px #7dffb0,
            0 0 22px 8px rgba(57, 226, 124, 0.95),
            0 2px 6px rgba(10, 16, 40, 0.25);
    }
}
@media (prefers-reduced-motion: reduce) {
    .pcard.playable:not(.selected) {
        animation: none;
    }
}
.pcard:disabled {
    cursor: default;
}
.corner {
    position: absolute;
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 1;
    /* never below 12px, so the rank stays readable when cards shrink on small windows */
    font-size: max(12px, calc(var(--w) * 0.3));
}
.corner b {
    font-weight: 800;
    letter-spacing: -0.04em;
}
.corner i {
    font-style: normal;
    font-size: 0.9em;
}
.tl {
    top: calc(var(--w) * 0.05);
    left: calc(var(--w) * 0.06);
}
.br {
    bottom: calc(var(--w) * 0.05);
    right: calc(var(--w) * 0.06);
    transform: rotate(180deg);
}
.pip {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font-size: calc(var(--w) * 0.42);
}
.pip.ace {
    font-size: calc(var(--w) * 0.6);
}
.monogram {
    position: absolute;
    inset: 22% 20%;
    display: grid;
    place-items: center;
    border-radius: calc(var(--w) * 0.06);
    background: linear-gradient(160deg, rgba(255, 194, 26, 0.18), rgba(255, 194, 26, 0.05));
    border: 1px solid rgba(201, 145, 20, 0.6);
}
.crown {
    position: absolute;
    top: -14%;
    width: 60%;
    fill: #f0b323;
    stroke: #8a5a00;
    stroke-width: 1.5;
}
.mono-letter {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: calc(var(--w) * 0.42);
    line-height: 1;
}
.mono-suit {
    position: absolute;
    bottom: 4%;
    font-size: calc(var(--w) * 0.16);
}
/* back */
.pcard.back {
    background:
        repeating-linear-gradient(45deg, rgba(255, 210, 63, 0.14) 0 4px, transparent 4px 9px),
        repeating-linear-gradient(-45deg, rgba(255, 210, 63, 0.14) 0 4px, transparent 4px 9px),
        linear-gradient(160deg, #1d2a5c, #0b1230);
    border: 2px solid #ffd23f;
}
.crest {
    position: absolute;
    inset: 18%;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: radial-gradient(circle, #23346f, #0b1230);
    border: 2px solid #ffd23f;
    color: #ffd23f;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: calc(var(--w) * 0.26);
    letter-spacing: 0.04em;
}
</style>
