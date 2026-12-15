<script setup>
// A manga-paper background that fills the whole window behind a page. Each page has
// its own tint so the three read as one series with different chapters.
const props = defineProps({
    kind: { type: String, required: true }, // 'manga' (Commits) | 'mission' (Tasks) | 'rollcall' (Attendance) | 'cover' (Overview, dark)
});
// The Overview cover is a night sky; the chapters are printed paper.
const dark = props.kind === 'cover';
</script>

<template>
    <div class="backdrop-page">
        <div class="backdrop" :class="`bd-${kind}`" aria-hidden="true">
            <span v-if="dark" class="rays" />
            <span v-if="dark" class="stars" />
        </div>
        <div class="backdrop-content" :class="{ dark }">
            <v-theme-provider :theme="dark ? 'nebula' : 'aurora'">
                <slot />
            </v-theme-provider>
        </div>
    </div>
</template>

<style scoped>
.backdrop {
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
}
.backdrop-content {
    position: relative;
    z-index: 1;
    color: #111;
}
.backdrop-content.dark {
    color: #f6f1e4;
}
/* Overview cover: a deep night sky with golden rays turning slowly behind everything. */
.bd-cover {
    overflow: hidden;
    background:
        radial-gradient(ellipse at 50% 18%, rgba(255, 196, 60, 0.28), transparent 55%),
        radial-gradient(ellipse at 50% 110%, rgba(120, 60, 220, 0.35), transparent 60%),
        linear-gradient(180deg, #0d0b26, #17103a 55%, #0a0820);
}
.rays {
    position: absolute;
    left: 50%;
    top: 18%;
    width: 2400px;
    height: 2400px;
    margin: -1200px 0 0 -1200px;
    background: repeating-conic-gradient(from 0deg, rgba(255, 205, 90, 0.09) 0 6deg, transparent 6deg 18deg);
    animation: turn 160s linear infinite;
}
.stars {
    position: absolute;
    inset: 0;
    background:
        radial-gradient(1.5px 1.5px at 12% 22%, #fff, transparent),
        radial-gradient(1px 1px at 28% 68%, #fff, transparent),
        radial-gradient(1.5px 1.5px at 44% 12%, #ffe9a8, transparent),
        radial-gradient(1px 1px at 63% 80%, #fff, transparent),
        radial-gradient(2px 2px at 77% 30%, #fff, transparent),
        radial-gradient(1px 1px at 88% 62%, #ffe9a8, transparent),
        radial-gradient(1.5px 1.5px at 6% 86%, #fff, transparent),
        radial-gradient(1px 1px at 93% 8%, #fff, transparent);
    background-size: 600px 600px;
    animation: twinkle 4s ease-in-out infinite;
}
@keyframes turn {
    to {
        transform: rotate(360deg);
    }
}
@keyframes twinkle {
    50% {
        opacity: 0.45;
    }
}
@media (prefers-reduced-motion: reduce) {
    .rays,
    .stars {
        animation: none;
    }
}
/* Secondary text follows this page's text colour, not the app's light/dark setting. */
.backdrop-content :deep(.muted) {
    color: inherit;
    opacity: 0.7;
}
/* Halftone dots and speed lines bursting from the top, on tinted paper. */
.bd-manga {
    background:
        radial-gradient(circle, rgba(0, 0, 0, 0.09) 1.2px, transparent 1.5px) 0 0 / 9px 9px,
        repeating-conic-gradient(from 0deg at 50% -10%, rgba(0, 0, 0, 0.045) 0 1.5deg, transparent 1.5deg 6deg),
        radial-gradient(ellipse at 50% 0%, #fff6c9 0%, transparent 55%),
        linear-gradient(180deg, #fbf6e6, #f3ead0);
}
.bd-mission {
    background:
        radial-gradient(circle, rgba(20, 50, 120, 0.1) 1.2px, transparent 1.5px) 0 0 / 9px 9px,
        repeating-conic-gradient(from 0deg at 50% -10%, rgba(20, 60, 140, 0.05) 0 1.5deg, transparent 1.5deg 6deg),
        radial-gradient(ellipse at 50% 0%, #e3f0ff 0%, transparent 55%),
        linear-gradient(180deg, #eef5ff, #dbe8f8);
}
.bd-rollcall {
    background:
        radial-gradient(circle, rgba(20, 90, 60, 0.1) 1.2px, transparent 1.5px) 0 0 / 9px 9px,
        repeating-conic-gradient(from 0deg at 50% -10%, rgba(20, 100, 60, 0.05) 0 1.5deg, transparent 1.5deg 6deg),
        radial-gradient(ellipse at 50% 0%, #e6fbef 0%, transparent 55%),
        linear-gradient(180deg, #f0fbf4, #dcf0e3);
}
</style>
