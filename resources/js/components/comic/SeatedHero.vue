<script setup>
import { computed } from 'vue';

// The day's No.1 as a crowned hero-king seated on a dark throne with glowing lines:
// midnight suit with gold armour, a royal purple cape draped over the seat, a gold
// crown with laurels, their photo as the face and their rank in a hexagon emblem.
// An original design. viewBox 400 x 470.
const props = defineProps({
    photo: { type: String, default: '' },
    initials: { type: String, default: '' },
    rank: { type: String, default: 'S' },
    color: { type: String, default: '#ffc21a' }, // rank colour
});
const uid = Math.random().toString(36).slice(2, 8);
const id = (n) => `${n}-${uid}`;
const url = (n) => `url(#${n}-${uid})`;
const emblemSize = computed(() => (props.rank.length > 2 ? 17 : props.rank.length > 1 ? 21 : 26));
</script>

<template>
    <svg class="seated" viewBox="0 0 400 470" role="img" :aria-label="`No.1, rank ${rank}, on the throne holding a flame`">
        <defs>
            <linearGradient :id="id('throne')" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stop-color="#3a4566" />
                <stop offset="0.45" stop-color="#1d2338" />
                <stop offset="1" stop-color="#0b0e18" />
            </linearGradient>
            <linearGradient :id="id('suit')" x1="0" y1="0" x2="1" y2="0.3">
                <stop offset="0" stop-color="#4a4f6e" />
                <stop offset="0.45" stop-color="#232741" />
                <stop offset="1" stop-color="#0b0d18" />
            </linearGradient>
            <linearGradient :id="id('red')" x1="0" y1="0" x2="1" y2="0.3">
                <stop offset="0" stop-color="#fff0a6" />
                <stop offset="0.5" stop-color="#d79c1e" />
                <stop offset="1" stop-color="#6e4600" />
            </linearGradient>
            <linearGradient :id="id('cape')" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#7a35c9" />
                <stop offset="1" stop-color="#1e0938" />
            </linearGradient>
            <linearGradient :id="id('gold')" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#fff3b0" />
                <stop offset="0.5" stop-color="#f0b323" />
                <stop offset="1" stop-color="#8a5a00" />
            </linearGradient>
            <linearGradient :id="id('skin')" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stop-color="#f3cfaa" />
                <stop offset="1" stop-color="#c48b61" />
            </linearGradient>
            <filter :id="id('glow')" x="-1" y="-1" width="3" height="3">
                <feGaussianBlur stdDeviation="2.5" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
            <radialGradient :id="id('fireGlow')">
                <stop offset="0" stop-color="#ffb347" stop-opacity="0.75" />
                <stop offset="0.45" stop-color="#ff6a00" stop-opacity="0.3" />
                <stop offset="1" stop-color="#ff3d00" stop-opacity="0" />
            </radialGradient>
            <linearGradient :id="id('fireOuter')" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stop-color="#ff7a00" />
                <stop offset="0.6" stop-color="#ff3d00" />
                <stop offset="1" stop-color="#b3001b" stop-opacity="0.85" />
            </linearGradient>
            <linearGradient :id="id('fireMid')" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stop-color="#ffd23f" />
                <stop offset="1" stop-color="#ff8c00" />
            </linearGradient>
            <linearGradient :id="id('fireInner')" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stop-color="#ffffff" />
                <stop offset="1" stop-color="#ffe680" />
            </linearGradient>
            <clipPath :id="id('face')"><circle cx="200" cy="100" r="27" /></clipPath>
        </defs>

        <!-- Throne: dark stone with glowing lines -->
        <path d="M108 400 L 108 70 L 132 44 L 168 44 L 176 60 L 224 60 L 232 44 L 268 44 L 292 70 L 292 400 Z" :fill="url('throne')" stroke="#05070d" stroke-width="3" stroke-linejoin="round" />
        <path d="M128 380 L 128 84 L 144 66 L 256 66 L 272 84 L 272 380" fill="none" stroke="#05070d" stroke-width="3" />
        <g :filter="url('glow')" class="lines">
            <path d="M120 120 L 120 230 M 280 120 L 280 230 M 140 60 L 160 60 M 240 60 L 260 60" stroke="#4fd8ff" stroke-width="3" stroke-linecap="round" />
            <circle cx="120" cy="104" r="4" fill="#4fd8ff" />
            <circle cx="280" cy="104" r="4" fill="#4fd8ff" />
        </g>
        <!-- armrests -->
        <path d="M62 246 L 146 246 L 146 288 L 70 288 Z" :fill="url('throne')" stroke="#05070d" stroke-width="3" stroke-linejoin="round" />
        <rect x="66" y="286" width="32" height="120" :fill="url('throne')" stroke="#05070d" stroke-width="3" />
        <path d="M82 300 L 82 380" stroke="#4fd8ff" stroke-width="3" :filter="url('glow')" stroke-linecap="round" />
        <path d="M338 246 L 254 246 L 254 288 L 330 288 Z" fill="#141a2c" stroke="#05070d" stroke-width="3" stroke-linejoin="round" />
        <rect x="302" y="286" width="32" height="120" fill="#141a2c" stroke="#05070d" stroke-width="3" />
        <path d="M318 300 L 318 380" stroke="#4fd8ff" stroke-width="3" :filter="url('glow')" stroke-linecap="round" />
        <!-- steps -->
        <rect x="50" y="404" width="300" height="26" fill="#1d2338" stroke="#05070d" stroke-width="3" />
        <rect x="22" y="428" width="356" height="32" fill="#141a2c" stroke="#05070d" stroke-width="3" />

        <!-- Cape spread behind and draped over the seat -->
        <path class="cape" d="M134 140 C 96 240, 74 350, 62 432 L 338 432 C 326 350, 304 240, 266 140 Z" :fill="url('cape')" stroke="#2a1600" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M150 300 L 250 300 L 262 404 L 138 404 Z" :fill="url('cape')" stroke="#2a1600" stroke-width="2.5" />
        <path d="M168 318 C 164 350, 160 380, 156 402 M 232 318 C 236 350, 240 380, 244 402" fill="none" stroke="#2a1600" stroke-width="2.5" opacity="0.6" />

        <!-- Legs: thighs toward us, shins down, red boots -->
        <path d="M154 280 L 198 280 L 196 336 L 148 336 Z" :fill="url('suit')" stroke="#05060c" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M246 280 L 202 280 L 204 336 L 252 336 Z" :fill="url('suit')" stroke="#05060c" stroke-width="2.5" stroke-linejoin="round" />
        <ellipse cx="172" cy="336" rx="26" ry="10" fill="#33384f" stroke="#05060c" stroke-width="2.5" />
        <ellipse cx="228" cy="336" rx="26" ry="10" fill="#1d2032" stroke="#05060c" stroke-width="2.5" />
        <path d="M150 340 L 194 340 L 190 380 L 154 380 Z" :fill="url('suit')" stroke="#05060c" stroke-width="2.5" />
        <path d="M250 340 L 206 340 L 210 380 L 246 380 Z" :fill="url('suit')" stroke="#05060c" stroke-width="2.5" />
        <path d="M152 372 L 192 372 L 194 414 L 144 414 Z" :fill="url('red')" stroke="#2a1600" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M248 372 L 208 372 L 206 414 L 256 414 Z" :fill="url('red')" stroke="#2a1600" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M152 372 L 192 372 L 172 386 Z M 248 372 L 208 372 L 228 386 Z" :fill="url('gold')" stroke="#5a3a00" stroke-width="1.5" />

        <!-- Torso -->
        <path
            d="M166 124 C 150 130, 136 138, 128 150 C 136 176, 144 204, 150 232 C 154 252, 156 268, 156 284 C 180 292, 220 292, 244 284 C 244 268, 246 252, 250 232 C 256 204, 264 176, 272 150 C 264 138, 250 130, 234 124 Z"
            :fill="url('suit')"
            stroke="#05060c"
            stroke-width="2.5"
            stroke-linejoin="round"
        />
        <path d="M144 168 C 160 190, 184 194, 200 184 C 216 194, 240 190, 256 168" fill="none" stroke="#05060c" stroke-width="3" opacity="0.7" />
        <path d="M200 186 L 200 270 M 182 212 C 192 216, 208 216, 218 212 M 184 236 C 192 240, 208 240, 216 236 M 186 258 C 194 262, 206 262, 214 258" fill="none" stroke="#05060c" stroke-width="2.5" opacity="0.55" />
        <path d="M142 150 C 150 168, 162 178, 180 182" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity="0.18" />
        <!-- emblem: their rank in a hexagon; long names (Transcendent) on a ribbon across it -->
        <path d="M184 140 L 216 140 L 232 168 L 216 196 L 184 196 L 168 168 Z" :fill="url('gold')" stroke="#5a3a00" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M188 147 L 212 147 L 224 168 L 212 189 L 188 189 L 176 168 Z" :fill="color" stroke="#5a3a00" stroke-width="1.5" />
        <template v-if="rank.length > 3">
            <path d="M150 160 L 250 160 L 244 168 L 250 176 L 150 176 L 156 168 Z" fill="#3a0010" stroke="#ffd23f" stroke-width="1.5" />
            <text x="200" y="172.5" text-anchor="middle" class="emblem-long" font-size="12" textLength="84" lengthAdjust="spacingAndGlyphs">{{ rank.toUpperCase() }}</text>
        </template>
        <text v-else x="200" :y="168 + emblemSize * 0.36" text-anchor="middle" class="emblem" :font-size="emblemSize">{{ rank }}</text>
        <!-- belt -->
        <path d="M154 268 C 180 278, 220 278, 246 268 L 248 288 C 220 298, 180 298, 152 288 Z" :fill="url('red')" stroke="#2a1600" stroke-width="2" />
        <path d="M188 272 L 212 272 L 206 292 L 194 292 Z" :fill="url('gold')" stroke="#5a3a00" stroke-width="1.5" />

        <!-- Arms on the armrests, red gauntlets -->
        <ellipse cx="136" cy="150" rx="22" ry="22" :fill="url('suit')" stroke="#05060c" stroke-width="2.5" />
        <path d="M118 156 C 106 184, 100 212, 100 240 L 124 246 C 126 218, 134 192, 150 170 Z" :fill="url('suit')" stroke="#05060c" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M100 236 L 124 244 L 118 266 L 76 266 L 74 250 Z" :fill="url('red')" stroke="#2a1600" stroke-width="2.5" stroke-linejoin="round" />
        <ellipse cx="74" cy="258" rx="11" ry="10" :fill="url('red')" stroke="#2a1600" stroke-width="2.5" />
        <!-- Right arm raised: elbow out to the side, forearm up, open palm holding a living flame -->
        <ellipse cx="264" cy="150" rx="22" ry="22" fill="#1d2032" stroke="#05060c" stroke-width="2.5" />
        <path d="M272 134 C 296 148, 314 176, 320 202 L 298 214 C 290 194, 274 176, 252 168 Z" fill="#1d2032" stroke="#05060c" stroke-width="2.5" stroke-linejoin="round" />
        <circle cx="310" cy="206" r="14" fill="#1d2032" stroke="#05060c" stroke-width="2.5" />
        <path d="M298 210 L 322 212 L 334 146 L 310 142 Z" fill="#1d2032" stroke="#05060c" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M304 182 L 328 186 L 336 146 L 310 140 Z" :fill="url('red')" stroke="#2a1600" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M306 168 L 330 172" stroke="#5a3a00" stroke-width="1.5" />
        <!-- open hand, palm up, fingers curled round the flame -->
        <path d="M304 142 C 304 130, 312 126, 322 126 C 332 126, 340 130, 340 142 C 332 146, 312 146, 304 142 Z" :fill="url('red')" stroke="#2a1600" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M306 136 C 302 128, 304 120, 309 120 M 314 130 C 312 120, 316 115, 320 116 M 326 130 C 327 120, 332 116, 335 119 M 336 136 C 341 129, 344 124, 342 120" fill="none" stroke="#2a1600" stroke-width="5.5" stroke-linecap="round" />
        <path d="M306 136 C 302 128, 304 120, 309 120 M 314 130 C 312 120, 316 115, 320 116 M 326 130 C 327 120, 332 116, 335 119 M 336 136 C 341 129, 344 124, 342 120" fill="none" stroke="#d79c1e" stroke-width="3" stroke-linecap="round" />

        <!-- The flame, alive: glow, three flickering tongues, a white-hot core and rising embers -->
        <g class="fire" transform="translate(322 128) scale(1.35)">
            <circle class="fire-glow" cx="0" cy="-34" r="58" :fill="url('fireGlow')" />
            <path class="flame f-outer" :fill="url('fireOuter')" />
            <path class="flame f-mid" :fill="url('fireMid')" />
            <path class="flame f-inner" :fill="url('fireInner')" />
            <ellipse class="f-core" cx="0" cy="-8" rx="6" ry="9" fill="#fffbe6" />
            <circle v-for="n in 8" :key="n" class="ember" :class="`e${n}`" cx="0" cy="-20" :r="n % 3 === 0 ? 2.4 : 1.6" fill="#ffd36a" />
        </g>

        <!-- Neck, head (their photo), crown with laurels -->
        <path d="M188 116 L 212 116 L 214 134 L 186 134 Z" :fill="url('skin')" stroke="#6b3d1e" stroke-width="2" />
        <path d="M170 130 C 186 140, 214 140, 230 130 L 232 140 C 214 150, 186 150, 168 140 Z" :fill="url('red')" stroke="#2a1600" stroke-width="1.5" />
        <circle cx="200" cy="100" r="30" :fill="url('gold')" stroke="#5a3a00" stroke-width="2.5" />
        <circle cx="200" cy="100" r="27" fill="#f1c9a5" />
        <text x="200" y="109" text-anchor="middle" class="initials">{{ initials }}</text>
        <image :href="photo" x="173" y="73" width="54" height="54" preserveAspectRatio="xMidYMid slice" :clip-path="url('face')" />
        <g class="crown">
            <path d="M152 76 C 146 60, 150 42, 162 32 M 154 66 L 146 62 M 152 54 L 144 48 M 156 42 L 150 34" fill="none" :stroke="url('gold')" stroke-width="4" stroke-linecap="round" />
            <path d="M248 76 C 254 60, 250 42, 238 32 M 246 66 L 254 62 M 248 54 L 256 48 M 244 42 L 250 34" fill="none" :stroke="url('gold')" stroke-width="4" stroke-linecap="round" />
            <path d="M168 78 L 164 40 L 182 58 L 200 22 L 218 58 L 236 40 L 232 78 Z" :fill="url('gold')" stroke="#5a3a00" stroke-width="2.5" stroke-linejoin="round" />
            <path d="M168 78 L 232 78 L 232 70 L 168 70 Z" fill="#c78a10" stroke="#5a3a00" stroke-width="1.5" />
            <path d="M200 46 L 204 56 L 214 56 L 206 62 L 209 72 L 200 66 L 191 72 L 194 62 L 186 56 L 196 56 Z" :fill="color" stroke="#5a3a00" stroke-width="1.2" />
        </g>
    </svg>
</template>

<style scoped>
.seated {
    overflow: visible;
}
.emblem {
    font-family: 'Bangers', 'Impact', sans-serif;
    fill: #fff;
    stroke: #3a2400;
    stroke-width: 1px;
}
.emblem-long {
    font-family: 'Bangers', 'Impact', sans-serif;
    fill: #ffd23f;
    letter-spacing: 0.04em;
}
.initials {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 24px;
    fill: #5a3a00;
}
.lines {
    animation: pulse 2.4s ease-in-out infinite;
}
.cape {
    transform-box: fill-box;
    transform-origin: 50% 0;
    animation: drape 5s ease-in-out infinite;
}
.crown {
    transform-box: fill-box;
    transform-origin: 50% 100%;
    animation: crown 3s ease-in-out infinite;
}
@keyframes pulse {
    0%,
    100% {
        opacity: 0.7;
    }
    50% {
        opacity: 1;
    }
}
@keyframes drape {
    0%,
    100% {
        transform: scaleX(1);
    }
    50% {
        transform: scaleX(1.03);
    }
}
@keyframes crown {
    0%,
    100% {
        transform: translateY(0);
    }
    50% {
        transform: translateY(-2px);
    }
}
/* ---- The living flame in No.1's hand ----
   Each tongue's shape morphs (animated `d`) and sways from its base at the palm;
   the three layers run at different speeds so the fire never repeats the same way. */
.flame {
    transform-origin: 0 0;
    mix-blend-mode: screen;
}
.f-outer {
    d: path('M0 0 C -26 -2, -30 -28, -17 -46 C -15 -36, -9 -34, -7 -38 C -11 -56, -2 -74, 9 -88 C 7 -70, 15 -62, 19 -50 C 21 -58, 25 -60, 27 -66 C 36 -42, 28 -4, 0 0 Z');
    animation:
        outer-shape 0.7s ease-in-out infinite alternate,
        sway 1.3s ease-in-out infinite alternate;
}
.f-mid {
    d: path('M0 0 C -18 -2, -21 -22, -11 -36 C -9 -28, -5 -27, -4 -30 C -6 -44, 0 -56, 7 -66 C 6 -52, 12 -46, 14 -38 C 16 -43, 18 -45, 19 -48 C 25 -30, 19 -3, 0 0 Z');
    animation:
        mid-shape 0.5s ease-in-out infinite alternate,
        sway 0.9s ease-in-out -0.4s infinite alternate;
}
.f-inner {
    d: path('M0 -1 C -11 -3, -13 -18, -5 -30 C -3 -23, 1 -25, 3 -36 C 10 -26, 13 -6, 0 -1 Z');
    animation: inner-shape 0.35s ease-in-out infinite alternate;
}
.f-core {
    animation: core 0.25s ease-in-out infinite alternate;
}
.fire-glow {
    animation: glow 0.6s ease-in-out infinite alternate;
}
.ember {
    opacity: 0;
    animation: ember 1.8s ease-out infinite;
}
.e1 { --dx: -14px; --dy: -96px; animation-delay: 0s; }
.e2 { --dx: 12px; --dy: -110px; animation-delay: 0.25s; }
.e3 { --dx: -4px; --dy: -124px; animation-delay: 0.5s; }
.e4 { --dx: 20px; --dy: -88px; animation-delay: 0.75s; }
.e5 { --dx: -22px; --dy: -104px; animation-delay: 1s; }
.e6 { --dx: 6px; --dy: -118px; animation-delay: 1.2s; }
.e7 { --dx: -10px; --dy: -84px; animation-delay: 1.45s; }
.e8 { --dx: 16px; --dy: -128px; animation-delay: 1.65s; }
@keyframes outer-shape {
    to {
        d: path('M0 0 C -28 -4, -26 -32, -12 -50 C -12 -40, -6 -38, -3 -44 C -6 -62, 4 -78, 14 -92 C 10 -74, 18 -64, 21 -54 C 24 -60, 27 -63, 31 -68 C 38 -44, 26 -2, 0 0 Z');
    }
}
@keyframes mid-shape {
    to {
        d: path('M0 0 C -20 -3, -18 -26, -7 -40 C -7 -32, -3 -30, -1 -34 C -3 -48, 4 -58, 11 -68 C 8 -54, 14 -48, 15 -40 C 17 -44, 20 -46, 22 -50 C 26 -30, 17 -2, 0 0 Z');
    }
}
@keyframes inner-shape {
    to {
        d: path('M0 -1 C -12 -4, -10 -20, -2 -33 C -1 -26, 3 -27, 6 -38 C 12 -26, 12 -5, 0 -1 Z');
    }
}
@keyframes sway {
    from {
        transform: skewX(-5deg) scale(0.97, 1.02);
    }
    to {
        transform: skewX(5deg) scale(1.03, 0.96);
    }
}
@keyframes core {
    from {
        opacity: 0.75;
        transform: scale(0.9);
    }
    to {
        opacity: 1;
        transform: scale(1.1);
    }
}
@keyframes glow {
    from {
        opacity: 0.7;
    }
    to {
        opacity: 1;
    }
}
@keyframes ember {
    0% {
        opacity: 0;
        transform: translate(0, 0) scale(1);
    }
    15% {
        opacity: 1;
    }
    100% {
        opacity: 0;
        transform: translate(var(--dx), var(--dy)) scale(0.3);
    }
}
.f-core {
    transform-box: fill-box;
    transform-origin: 50% 100%;
}

@media (prefers-reduced-motion: reduce) {
    .lines,
    .cape,
    .crown {
        animation: none;
    }
}
</style>
