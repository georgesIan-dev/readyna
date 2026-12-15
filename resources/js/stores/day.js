import { computed, reactive, ref } from 'vue';
import { defineStore } from 'pinia';
import api, { errorMessage } from '@/api';
import { addDays, todayISO } from '@/dates';

const URLS = { commits: '/commits', tasks: '/tasks', attendance: '/attendance' };

/**
 * The day every page is looking at, plus that day's data.
 * Answers are cached per date, so moving between pages (or back to a day
 * already seen) doesn't call the servers again until "Refresh" is pressed.
 */
export const useDay = defineStore('day', () => {
    const date = ref(todayISO());
    const today = ref(todayISO());
    const isToday = computed(() => date.value === today.value);

    // kind -> date -> response / error message; plus requests in flight per kind.
    const data = reactive({ commits: {}, tasks: {}, attendance: {} });
    const errors = reactive({ commits: {}, tasks: {}, attendance: {} });
    const pending = reactive({ commits: 0, tasks: 0, attendance: 0 });

    const members = ref([]);
    const calendars = reactive({});
    const calendarErrors = reactive({});
    const calendarPending = reactive({});

    // Bumped by refresh(); pages watch it to reload.
    const version = ref(0);

    function setDate(iso) {
        today.value = todayISO();
        date.value = iso > today.value ? today.value : iso;
    }
    const shift = (days) => setDate(addDays(date.value, days));
    const goToday = () => setDate(todayISO());

    async function load(kind, force = false) {
        const d = date.value;
        if (!force && data[kind][d]) return data[kind][d];
        pending[kind]++;
        delete errors[kind][d];
        try {
            const res = await api.get(URLS[kind], { params: { date: d }, silent: true });
            data[kind][d] = res.data;
            return res.data;
        } catch (e) {
            errors[kind][d] = errorMessage(e);
            return null;
        } finally {
            pending[kind]--;
        }
    }

    async function loadMembers() {
        if (members.value.length) return members.value;
        const res = await api.get('/members');
        members.value = res.data.members;
        return members.value;
    }

    async function loadCalendar(key, force = false) {
        if (!force && calendars[key]) return calendars[key];
        calendarPending[key] = true;
        delete calendarErrors[key];
        try {
            const res = await api.get(`/commits/${encodeURIComponent(key)}`, { silent: true });
            calendars[key] = res.data.calendar || {};
            return calendars[key];
        } catch (e) {
            calendarErrors[key] = errorMessage(e);
            return null;
        } finally {
            calendarPending[key] = false;
        }
    }

    // Forget what we have for the current day (and calendars) and let pages reload.
    function refresh() {
        for (const kind of Object.keys(data)) delete data[kind][date.value];
        for (const key of Object.keys(calendars)) delete calendars[key];
        today.value = todayISO();
        version.value++;
    }

    // Current day's answers, for templates.
    const current = computed(() => ({
        commits: data.commits[date.value] || null,
        tasks: data.tasks[date.value] || null,
        attendance: data.attendance[date.value] || null,
    }));
    const currentErrors = computed(() => ({
        commits: errors.commits[date.value] || '',
        tasks: errors.tasks[date.value] || '',
        attendance: errors.attendance[date.value] || '',
    }));
    const busy = computed(() => pending.commits + pending.tasks + pending.attendance > 0);

    return {
        date, today, isToday, version, members, calendars, calendarErrors, calendarPending,
        pending, current, currentErrors, busy,
        setDate, shift, goToday, load, loadMembers, loadCalendar, refresh,
    };
});
