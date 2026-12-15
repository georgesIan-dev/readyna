import { onUnmounted, ref, watch } from 'vue';

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * A number that counts up to `source()` whenever it changes (ease-out, ~0.9 s).
 * Jumps straight there for people who ask for reduced motion.
 */
export function useCountUp(source, duration = 900) {
    const shown = ref(0);
    let frame = 0;

    watch(
        source,
        (to) => {
            cancelAnimationFrame(frame);
            const target = Number(to) || 0;
            if (reduceMotion()) {
                shown.value = target;
                return;
            }
            const from = 0;
            const start = performance.now();
            const step = (now) => {
                const t = Math.min(1, (now - start) / duration);
                shown.value = Math.round(from + (target - from) * (1 - Math.pow(1 - t, 3)));
                if (t < 1) frame = requestAnimationFrame(step);
            };
            frame = requestAnimationFrame(step);
        },
        { immediate: true },
    );
    onUnmounted(() => cancelAnimationFrame(frame));

    return shown;
}
