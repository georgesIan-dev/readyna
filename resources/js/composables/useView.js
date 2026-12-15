import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

// "day" or "month", kept in the link as ?view=month so it survives a refresh.
export function useView() {
    const route = useRoute();
    const router = useRouter();

    return computed({
        get: () => (route.query.view === 'month' ? 'month' : 'day'),
        set: (v) => router.replace({ query: { ...route.query, view: v === 'month' ? 'month' : undefined } }),
    });
}
