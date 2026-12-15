<script setup>
// Inline-SVG glyphs for Color Clash: the four elements plus the action icons.
defineProps({
    name: { type: String, required: true }, // ember | tide | grove | spark | skip | reverse | prism
});
</script>

<template>
    <svg viewBox="0 0 24 24" class="glyph" aria-hidden="true">
        <!-- Ember: flame -->
        <g v-if="name === 'ember'" fill="currentColor">
            <path d="M12.6 1.8c.6 3.6 4.9 5.6 4.9 11.1A5.5 5.5 0 0 1 6.5 13c0-3 1.7-4.6 2.3-7.3 1.3 1.3 2 2.7 2 4.6 1.3-2.2 1.9-5 1.8-8.5z" />
            <path d="M12 21a2.6 2.6 0 0 1-2.6-2.6c0-1.8 1.6-2.6 2-4.4 1.6 1.5 3.2 2.5 3.2 4.4A2.6 2.6 0 0 1 12 21z" fill="#fff" opacity=".55" />
        </g>
        <!-- Tide: waves -->
        <g v-else-if="name === 'tide'" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
            <path d="M2 9.5c2.5-3 4.5-3 7 0s4.5 3 7 0 4.5-3 6 0" />
            <path d="M2 15.5c2.5-3 4.5-3 7 0s4.5 3 7 0 4.5-3 6 0" opacity=".7" />
        </g>
        <!-- Grove: leaf -->
        <g v-else-if="name === 'grove'">
            <path d="M4.5 19.5C4 10.5 10 4 20.5 3.5 21 13.5 14 19.8 4.5 19.5z" fill="currentColor" />
            <path d="M4.5 19.5 15 9" stroke="#0b0f1a" stroke-width="1.6" stroke-linecap="round" opacity=".55" />
        </g>
        <!-- Spark: bolt -->
        <path v-else-if="name === 'spark'" d="M13.8 1.5 4.5 13.6h6.3l-1.6 8.9 9.8-12.6h-6.6z" fill="currentColor" stroke-linejoin="round" />
        <!-- Skip: arrow leaping over a bar -->
        <g v-else-if="name === 'skip'" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 17c2-9 13-9 16-1" />
            <path d="M15.5 16.5 19 16l.6-3.6" />
            <path d="M11 13.5v8" stroke-width="3" />
        </g>
        <!-- Reverse: two arrows chasing round -->
        <g v-else-if="name === 'reverse'" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
            <path d="M19.5 9.5A8 8 0 0 0 5 7.5" />
            <path d="M5 3.8v3.9h3.9" />
            <path d="M4.5 14.5A8 8 0 0 0 19 16.5" />
            <path d="M19 20.2v-3.9h-3.9" />
        </g>
        <!-- Prism: a faceted gem in the four colours -->
        <g v-else-if="name === 'prism'">
            <path d="M12 2 3 9.5 12 22z" fill="#ff5a2c" />
            <path d="M12 2l9 7.5L12 22z" fill="#2f8cff" />
            <path d="M3 9.5h18L12 22z" fill="#2bd67b" opacity=".85" />
            <path d="M7.5 9.5 12 2l4.5 7.5L12 22z" fill="#a45cff" opacity=".9" />
            <path d="M12 2 3 9.5 12 22l9-12.5z" fill="none" stroke="#fff" stroke-width=".8" opacity=".7" />
        </g>
    </svg>
</template>

<style scoped>
.glyph {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
}
</style>
