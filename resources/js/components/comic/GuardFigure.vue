<script setup>
// No.2 / No.3 standing guard beside the throne: dark spiked plate armour with accents
// glowing in their rank colour, a horned helmet opened around their photo, a tattered
// cape lined in their rank colour, both hands on a greatsword planted point-down.
// viewBox 140 x 320, feet at y 300.
defineProps({
    photo: { type: String, default: '' },
    initials: { type: String, default: '' },
    color: { type: String, default: '#3d8bff' }, // rank colour
});
const uid = Math.random().toString(36).slice(2, 8);
const id = (n) => `${n}-${uid}`;
const url = (n) => `url(#${n}-${uid})`;
const RIM = "#c9d3f0";
</script>

<template>
    <svg class="guard-fig" viewBox="0 0 140 320" aria-hidden="true">
        <defs>
            <linearGradient :id="id('armor')" x1="0" y1="0" x2="1" y2="0.2">
                <stop offset="0" stop-color="#8f98b4" />
                <stop offset="0.4" stop-color="#3f465f" />
                <stop offset="1" stop-color="#14161f" />
            </linearGradient>
            <linearGradient :id="id('cape')" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#22253a" />
                <stop offset="1" stop-color="#07080d" />
            </linearGradient>
            <linearGradient :id="id('blade')" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stop-color="#e6efff" />
                <stop offset="1" stop-color="#5a6a96" />
            </linearGradient>
            <linearGradient :id="id('shade')" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#1b2550" stop-opacity="0.5" />
                <stop offset="0.5" stop-color="#1b2550" stop-opacity="0.1" />
                <stop offset="1" stop-color="#000" stop-opacity="0" />
            </linearGradient>
            <filter :id="id('glow')" x="-1" y="-1" width="3" height="3">
                <feGaussianBlur stdDeviation="2.5" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
            <clipPath :id="id('face')"><circle cx="70" cy="66" r="16" /></clipPath>
        </defs>

        <ellipse cx="70" cy="304" rx="56" ry="7" fill="#000" opacity="0.6" />

        <!-- tattered cape -->
        <path
            class="cape"
            d="M30 94 C 18 170, 12 240, 6 304 L 22 290 L 34 306 L 50 292 L 70 308 L 90 292 L 106 306 L 118 290 L 134 304 C 128 240, 122 170, 110 94 Z"
            :fill="url('cape')"
            stroke="#05060a"
            stroke-width="2.5"
            stroke-linejoin="miter"
        />
        <path d="M30 96 C 20 170, 14 240, 8 300" fill="none" :stroke="color" stroke-width="2.5" opacity="0.8" />

        <!-- legs -->
        <path d="M48 196 L 40 294 L 64 294 L 70 214 L 76 294 L 100 294 L 92 196 Z" :fill="url('armor')" stroke="#05060a" stroke-width="2.5" stroke-linejoin="miter" />
        <path d="M48 198 L 40 292" :stroke="RIM" stroke-width="2" opacity="0.8" />
        <path d="M42 236 L 62 230 L 66 244 L 44 250 Z M 98 236 L 78 230 L 74 244 L 96 250 Z" fill="#1c1f2c" stroke="#05060a" stroke-width="2" />
        <path d="M36 296 L 66 296 L 66 304 L 30 304 Z M 74 296 L 104 296 L 110 304 L 74 304 Z" fill="#0d0f16" stroke="#05060a" stroke-width="2" />

        <!-- body -->
        <path d="M38 96 C 34 136, 40 172, 48 200 L 92 200 C 100 172, 106 136, 102 96 Z" :fill="url('armor')" stroke="#05060a" stroke-width="2.5" />
        <path d="M70 104 L 70 190 M 48 140 L 70 152 L 92 140 M 50 170 L 70 180 L 90 170" fill="none" stroke="#05060a" stroke-width="2.5" />
        <path d="M38 100 C 34 138, 40 172, 48 198" fill="none" :stroke="RIM" stroke-width="2.5" opacity="0.85" />
        <path d="M44 186 L 96 186 L 94 204 L 46 204 Z" fill="#1c1f2c" stroke="#05060a" stroke-width="2" />
        <circle cx="70" cy="128" r="6" :fill="color" :filter="url('glow')" />

        <!-- spiked pauldrons -->
        <path d="M14 112 C 12 92, 30 82, 50 88 L 46 112 C 36 110, 24 114, 18 120 Z" :fill="url('armor')" stroke="#05060a" stroke-width="2.5" />
        <path d="M18 98 L 0 78 L 26 92 Z M 30 88 L 22 64 L 40 86 Z" :fill="url('armor')" stroke="#05060a" stroke-width="2" stroke-linejoin="miter" />
        <path d="M18 98 L 0 78 M 30 88 L 22 64" :stroke="RIM" stroke-width="2" opacity="0.9" />
        <path d="M126 112 C 128 92, 110 82, 90 88 L 94 112 C 104 110, 116 114, 122 120 Z" :fill="url('armor')" stroke="#05060a" stroke-width="2.5" />
        <path d="M122 98 L 140 78 L 114 92 Z M 110 88 L 118 64 L 100 86 Z" :fill="url('armor')" stroke="#05060a" stroke-width="2" stroke-linejoin="miter" />

        <!-- arms down to the sword -->
        <path d="M20 116 C 20 148, 36 174, 60 188 L 66 178 C 46 164, 36 140, 36 116 Z" :fill="url('armor')" stroke="#05060a" stroke-width="2.5" />
        <path d="M120 116 C 120 148, 104 174, 80 188 L 74 178 C 94 164, 104 140, 104 116 Z" :fill="url('armor')" stroke="#05060a" stroke-width="2.5" />
        <path d="M20 118 C 20 148, 36 172, 58 186" fill="none" :stroke="RIM" stroke-width="2" opacity="0.8" />

        <!-- greatsword planted point-down -->
        <path d="M64 200 L 76 200 L 76 284 L 70 300 L 64 284 Z" :fill="url('blade')" stroke="#05060a" stroke-width="2" stroke-linejoin="miter" />
        <path d="M70 202 L 70 296" stroke="#2b3560" stroke-width="1.5" />
        <path d="M44 190 L 96 190 L 92 198 L 48 198 Z" fill="#2a2e40" stroke="#05060a" stroke-width="2" />
        <path d="M44 190 L 38 184 L 46 186 Z M 96 190 L 102 184 L 94 186 Z" fill="#2a2e40" stroke="#05060a" stroke-width="1.5" />
        <rect x="66" y="170" width="8" height="20" fill="#120c08" stroke="#05060a" stroke-width="1.5" />
        <ellipse cx="61" cy="184" rx="8" ry="7" fill="#1c1f2c" stroke="#05060a" stroke-width="2" />
        <ellipse cx="79" cy="184" rx="8" ry="7" fill="#1c1f2c" stroke="#05060a" stroke-width="2" />
        <circle cx="70" cy="166" r="5" :fill="color" :filter="url('glow')" />

        <!-- horned helmet open around the face -->
        <path d="M44 50 C 30 40, 26 22, 32 8 C 36 24, 44 32, 54 38 Z" :fill="url('armor')" stroke="#05060a" stroke-width="2" />
        <path d="M96 50 C 110 40, 114 22, 108 8 C 104 24, 96 32, 86 38 Z" :fill="url('armor')" stroke="#05060a" stroke-width="2" />
        <path d="M32 8 C 36 24, 44 32, 54 38" fill="none" :stroke="RIM" stroke-width="1.8" opacity="0.9" />
        <path d="M40 60 C 40 30, 100 30, 100 60 L 100 90 C 92 102, 48 102, 40 90 Z" :fill="url('armor')" stroke="#05060a" stroke-width="2.5" />
        <path d="M40 60 C 40 36, 60 30, 70 30" fill="none" :stroke="RIM" stroke-width="2" opacity="0.85" />
        <circle cx="70" cy="66" r="18" fill="#000" />
        <circle cx="70" cy="66" r="16" fill="#8ea2d6" />
        <text x="70" y="72" text-anchor="middle" class="initials">{{ initials }}</text>
        <image :href="photo" x="54" y="50" width="32" height="32" preserveAspectRatio="xMidYMid slice" :clip-path="url('face')" class="face" />
        <circle cx="70" cy="66" r="16" :fill="url('shade')" />
        <!-- glowing visor slits -->
        <g class="eyes" :filter="url('glow')">
            <path d="M46 52 L 58 56" :stroke="color" stroke-width="3" stroke-linecap="round" />
            <path d="M94 52 L 82 56" :stroke="color" stroke-width="3" stroke-linecap="round" />
        </g>
    </svg>
</template>

<style scoped>
.guard-fig {
    overflow: visible;
}
.initials {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 14px;
    fill: #c9b8d8;
}
.face {
    filter: contrast(1.15) saturate(0.85) brightness(0.92);
}
.cape {
    transform-box: fill-box;
    transform-origin: 50% 0;
    animation: sway 4s ease-in-out infinite;
}
.eyes {
    animation: glare 3s ease-in-out infinite;
}
@keyframes sway {
    0%,
    100% {
        transform: skewX(0deg);
    }
    50% {
        transform: skewX(-3deg);
    }
}
@keyframes glare {
    0%,
    100% {
        opacity: 0.7;
    }
    50% {
        opacity: 1;
    }
}
@media (prefers-reduced-motion: reduce) {
    .cape,
    .eyes {
        animation: none;
    }
}
</style>
