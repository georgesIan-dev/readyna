<script setup>
// A teammate kneeling on one knee toward the throne, side view facing right: a hero
// suit in their rank colour with dark panels, a short cape, one fist on the raised
// knee, head bowed. Original design. viewBox 130 x 130, hip at (54, 78).
// The parent animates .upper (bows from the hip).
defineProps({
    photo: { type: String, default: '' },
    initials: { type: String, default: '' },
    color: { type: String, default: '#3d8bff' }, // rank colour
});
const uid = Math.random().toString(36).slice(2, 8);
const id = (n) => `${n}-${uid}`;
const url = (n) => `url(#${n}-${uid})`;
</script>

<template>
    <svg class="kneel" viewBox="0 0 130 130" aria-hidden="true">
        <defs>
            <linearGradient :id="id('suit')" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" :stop-color="color" />
                <stop offset="1" stop-color="#14182b" />
            </linearGradient>
            <linearGradient :id="id('dark')" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#3b4460" />
                <stop offset="1" stop-color="#0d1020" />
            </linearGradient>
            <linearGradient :id="id('cape')" x1="1" y1="0" x2="0" y2="1">
                <stop offset="0" :stop-color="color" stop-opacity="0.9" />
                <stop offset="1" stop-color="#0a0c18" />
            </linearGradient>
            <clipPath :id="id('face')"><circle cx="78" cy="26" r="14" /></clipPath>
        </defs>

        <ellipse cx="62" cy="124" rx="52" ry="5" fill="#000" opacity="0.45" />

        <!-- back leg: knee on the floor -->
        <path d="M46 72 C 52 88, 58 102, 62 118 L 50 122 C 44 106, 38 92, 34 80 Z" :fill="url('dark')" stroke="#05060c" stroke-width="2" stroke-linejoin="round" />
        <path d="M60 114 C 46 116, 32 118, 18 120 L 18 126 L 64 124 Z" :fill="url('dark')" stroke="#05060c" stroke-width="2" stroke-linejoin="round" />
        <path d="M20 118 L 6 122 L 8 127 L 22 126 Z" :fill="color" stroke="#05060c" stroke-width="1.5" />

        <!-- front leg: knee raised, foot flat -->
        <path d="M50 70 C 66 70, 80 72, 94 78 L 92 90 C 78 86, 64 84, 50 84 Z" :fill="url('suit')" stroke="#05060c" stroke-width="2" stroke-linejoin="round" />
        <path d="M84 80 L 96 80 L 98 118 L 86 118 Z" :fill="url('suit')" stroke="#05060c" stroke-width="2" stroke-linejoin="round" />
        <path d="M84 104 L 98 104 L 108 124 L 82 124 Z" :fill="url('dark')" stroke="#05060c" stroke-width="2" stroke-linejoin="round" />

        <!-- upper body bows from the hip -->
        <g class="upper">
            <path d="M54 40 C 40 64, 30 92, 22 118 L 40 116 C 46 92, 54 68, 64 46 Z" :fill="url('cape')" stroke="#05060c" stroke-width="2" stroke-linejoin="round" />
            <path d="M44 80 C 40 64, 44 48, 56 40 C 66 36, 78 38, 82 48 C 84 60, 78 72, 70 82 Z" :fill="url('suit')" stroke="#05060c" stroke-width="2" stroke-linejoin="round" />
            <path d="M48 74 C 56 78, 64 78, 70 74 L 70 82 C 62 86, 52 86, 46 82 Z" :fill="url('dark')" stroke="#05060c" stroke-width="1.5" />
            <path d="M56 48 L 72 48 L 64 58 Z" fill="#fff" opacity="0.55" />
            <path d="M50 50 C 52 60, 52 68, 50 76" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity="0.2" />
            <!-- arm: fist resting on the raised knee -->
            <path d="M72 46 C 82 54, 88 64, 90 74 L 82 78 C 80 68, 74 60, 66 54 Z" :fill="url('suit')" stroke="#05060c" stroke-width="2" stroke-linejoin="round" />
            <ellipse cx="88" cy="76" rx="7" ry="6" :fill="url('dark')" stroke="#05060c" stroke-width="2" />
            <!-- bowed head (their photo) -->
            <path d="M66 34 L 76 32 L 78 42 L 68 44 Z" fill="#e0b08a" stroke="#6b3d1e" stroke-width="1.5" />
            <circle cx="78" cy="26" r="16" :fill="color" stroke="#05060c" stroke-width="2" />
            <circle cx="78" cy="26" r="14" fill="#f1c9a5" />
            <text x="78" y="31" text-anchor="middle" class="initials">{{ initials }}</text>
            <image :href="photo" x="64" y="12" width="28" height="28" preserveAspectRatio="xMidYMid slice" :clip-path="url('face')" />
        </g>
    </svg>
</template>

<style scoped>
.kneel {
    overflow: visible;
}
.upper {
    transform-box: view-box;
    transform-origin: 54px 78px;
}
.initials {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 12px;
    fill: #5a3d00;
}
</style>
