<script setup>
import { computed } from 'vue';
import ClashGlyph from '@/components/game/clash/ClashGlyph.vue';

// One Color Clash card: dark body, glowing elemental frame, big centre mark, small corners.
// Prism (wild) cards get a four-colour frame. `faceDown` shows the back.
const props = defineProps({
    card: { type: Object, default: null },
    faceDown: { type: Boolean, default: false },
    width: { type: Number, default: 64 },
    playable: { type: Boolean, default: false },
    dim: { type: Boolean, default: false },
});

const HEX = { ember: '#ff5a2c', tide: '#2f8cff', grove: '#2bd67b', spark: '#a45cff' };
const wild = computed(() => props.card && (props.card.kind === 'prism' || props.card.kind === 'prism4'));
const hex = computed(() => (props.card?.color ? HEX[props.card.color] : '#e8ecff'));
const corner = computed(() => {
    const c = props.card;
    if (!c) return '';
    return { num: String(c.value), draw2: '+2', prism4: '+4' }[c.kind] ?? '';
});
const cornerGlyph = computed(() => {
    const k = props.card?.kind;
    if (k === 'skip' || k === 'reverse') return k;
    if (k === 'prism') return 'prism';
    return null;
});
const label = computed(() => {
    const c = props.card;
    if (props.faceDown || !c) return 'Face-down card';
    const col = c.color ? c.color[0].toUpperCase() + c.color.slice(1) + ' ' : '';
    return col + ({ num: c.value, skip: 'Skip', reverse: 'Reverse', draw2: '+2', prism: 'Prism', prism4: 'Prism +4' }[c.kind] ?? '');
});
const style = computed(() => ({ '--c': hex.value, fontSize: `${props.width / 6}px` }));
</script>

<template>
    <div class="cc" :class="{ back: faceDown || !card, wild, playable, dim }" :style="style" role="img" :aria-label="label">
        <template v-if="faceDown || !card">
            <div class="frame">
                <div class="body">
                    <div class="weave" />
                    <div class="emblem">
                        <span class="e1"><ClashGlyph name="ember" /></span>
                        <span class="e2"><ClashGlyph name="tide" /></span>
                        <span class="e3"><ClashGlyph name="grove" /></span>
                        <span class="e4"><ClashGlyph name="spark" /></span>
                    </div>
                </div>
            </div>
        </template>
        <template v-else>
            <div class="frame">
                <div class="body">
                    <div v-if="card.color" class="water"><ClashGlyph :name="card.color" /></div>
                    <div class="mark">
                        <span v-if="card.kind === 'num'" class="num">{{ card.value }}</span>
                        <span v-else-if="card.kind === 'draw2'" class="num plus">+2</span>
                        <span v-else-if="card.kind === 'skip' || card.kind === 'reverse'" class="icon"><ClashGlyph :name="card.kind" /></span>
                        <span v-else class="gem">
                            <ClashGlyph name="prism" />
                            <b v-if="card.kind === 'prism4'">+4</b>
                        </span>
                    </div>
                    <div class="corner tl">
                        <span v-if="corner">{{ corner }}</span>
                        <span v-else class="mini"><ClashGlyph :name="cornerGlyph" /></span>
                        <span v-if="card.color" class="mini el"><ClashGlyph :name="card.color" /></span>
                    </div>
                    <div class="corner br">
                        <span v-if="corner">{{ corner }}</span>
                        <span v-else class="mini"><ClashGlyph :name="cornerGlyph" /></span>
                        <span v-if="card.color" class="mini el"><ClashGlyph :name="card.color" /></span>
                    </div>
                </div>
            </div>
        </template>
    </div>
</template>

<style scoped>
.cc {
    position: relative;
    width: 6em;
    height: 8.8em;
    flex: none;
    border-radius: 0.72em;
    user-select: none;
    transition:
        transform 0.18s ease,
        filter 0.2s ease,
        box-shadow 0.2s ease;
    box-shadow: 0 0.25em 0.7em rgba(0, 0, 0, 0.55);
}
.frame {
    position: absolute;
    inset: 0;
    padding: 0.16em;
    border-radius: inherit;
    background: linear-gradient(150deg, color-mix(in srgb, var(--c) 75%, #fff), var(--c) 40%, color-mix(in srgb, var(--c) 55%, #000));
    box-shadow:
        0 0 0.55em color-mix(in srgb, var(--c) 70%, transparent),
        inset 0 0 0.2em rgba(255, 255, 255, 0.4);
}
.wild .frame {
    background: conic-gradient(from 45deg, #ff5a2c, #a45cff, #2f8cff, #2bd67b, #ff5a2c);
    box-shadow: 0 0 0.6em rgba(190, 160, 255, 0.55);
}
.body {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: 0.58em;
    background:
        radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--c) 22%, transparent), transparent 62%),
        linear-gradient(170deg, #1c2236, #0b0f1a 75%);
    box-shadow: inset 0 0 0.6em color-mix(in srgb, var(--c) 45%, transparent);
}
.water {
    position: absolute;
    right: -0.9em;
    bottom: -0.6em;
    width: 4.6em;
    height: 4.6em;
    color: var(--c);
    opacity: 0.13;
    transform: rotate(-14deg);
}
.mark {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--c);
}
.num {
    font-family: 'Trebuchet MS', 'Segoe UI', sans-serif;
    font-size: 3.6em;
    font-weight: 900;
    line-height: 1;
    color: #fff;
    text-shadow:
        0 0 0.12em var(--c),
        0 0 0.3em var(--c),
        0 0.05em 0 color-mix(in srgb, var(--c) 60%, #000);
}
.num.plus {
    font-size: 2.8em;
    letter-spacing: -0.04em;
}
.icon {
    width: 3.3em;
    height: 3.3em;
    filter: drop-shadow(0 0 0.25em var(--c));
}
.gem {
    position: relative;
    width: 3.1em;
    height: 3.1em;
    filter: drop-shadow(0 0 0.3em rgba(200, 170, 255, 0.8));
}
.gem b {
    position: absolute;
    left: 50%;
    top: 56%;
    transform: translate(-50%, -50%);
    font-size: 1.45em;
    font-weight: 900;
    color: #fff;
    text-shadow:
        0 0 0.15em #000,
        0 0 0.3em #000;
}
.corner {
    position: absolute;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.08em;
    font-size: 0.95em;
    font-weight: 800;
    line-height: 1;
    color: #fff;
    text-shadow: 0 0 0.3em var(--c);
}
.corner.tl {
    top: 0.32em;
    left: 0.34em;
}
.corner.br {
    right: 0.34em;
    bottom: 0.32em;
    transform: rotate(180deg);
}
.mini {
    display: block;
    width: 0.95em;
    height: 0.95em;
    color: var(--c);
}
.mini.el {
    width: 0.8em;
    height: 0.8em;
}
.wild .corner .mini {
    color: #fff;
}

/* back */
.back .frame {
    background: conic-gradient(from 0deg, #ff5a2c, #a45cff, #2f8cff, #2bd67b, #ff5a2c);
    box-shadow: 0 0 0.35em rgba(150, 130, 255, 0.35);
    filter: saturate(0.75) brightness(0.8);
}
.back .body {
    background: linear-gradient(160deg, #1a1f3a, #0a0d1a);
}
.weave {
    position: absolute;
    inset: 0;
    opacity: 0.22;
    background:
        repeating-linear-gradient(45deg, #6d78c9 0 0.08em, transparent 0.08em 0.6em),
        repeating-linear-gradient(-45deg, #6d78c9 0 0.08em, transparent 0.08em 0.6em);
}
.emblem {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 3.4em;
    height: 3.4em;
    transform: translate(-50%, -50%) rotate(45deg);
    border-radius: 0.5em;
    background: #0b0f1a;
    border: 0.1em solid rgba(200, 190, 255, 0.55);
    box-shadow: 0 0 0.6em rgba(140, 120, 255, 0.5);
    display: grid;
    grid-template: 1fr 1fr / 1fr 1fr;
    padding: 0.35em;
    gap: 0.2em;
}
.emblem span {
    transform: rotate(-45deg);
}
.e1 {
    color: #ff5a2c;
}
.e2 {
    color: #2f8cff;
}
.e3 {
    color: #2bd67b;
}
.e4 {
    color: #a45cff;
}

/* states */
.playable {
    cursor: pointer;
    transform: translateY(-0.35em);
    box-shadow:
        0 0 0 0.08em #fff,
        0 0 0.9em color-mix(in srgb, var(--c) 85%, #fff),
        0 0.4em 0.8em rgba(0, 0, 0, 0.6);
    animation: ready 1.6s ease-in-out infinite;
}
.wild.playable {
    --c: #c9b4ff;
}
.dim {
    filter: brightness(0.62) saturate(0.6);
}
@keyframes ready {
    50% {
        box-shadow:
            0 0 0 0.08em #fff,
            0 0 1.4em color-mix(in srgb, var(--c) 95%, #fff),
            0 0.4em 0.8em rgba(0, 0, 0, 0.6);
    }
}
</style>
