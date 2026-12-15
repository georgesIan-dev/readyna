import { reactive } from 'vue';
import { defineStore } from 'pinia';
import api, { errorMessage } from '@/api';

const URLS = { tasks: '/tasks/month', attendance: '/attendance/month' };

/**
 * Month views (tasks and attendance), cached per month like the day store caches days.
 */
export const useMonth = defineStore('month', () => {
    const data = reactive({ tasks: {}, attendance: {} });
    const errors = reactive({ tasks: {}, attendance: {} });
    const pending = reactive({ tasks: {}, attendance: {} });

    async function load(kind, month, force = false) {
        if (!force && data[kind][month]) return data[kind][month];
        if (pending[kind][month]) return null;
        pending[kind][month] = true;
        delete errors[kind][month];
        try {
            const res = await api.get(URLS[kind], { params: { month }, silent: true });
            data[kind][month] = res.data;
            return res.data;
        } catch (e) {
            errors[kind][month] = errorMessage(e);
            return null;
        } finally {
            pending[kind][month] = false;
        }
    }

    return { data, errors, pending, load };
});
