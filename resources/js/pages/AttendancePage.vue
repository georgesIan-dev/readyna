<script setup>
import { computed, ref, watch } from 'vue';
import { useDay } from '@/stores/day';
import { longDate, shortDate } from '@/dates';
import MemberAvatar from '@/components/MemberAvatar.vue';
import RollCallPanel from '@/components/comic/RollCallPanel.vue';
import { useCountUp } from '@/composables/useCountUp';
import ErrorState from '@/components/ErrorState.vue';
import PageBackdrop from '@/components/PageBackdrop.vue';
import ViewSwitch from '@/components/ViewSwitch.vue';
import AttendanceMonth from '@/components/AttendanceMonth.vue';
import { useView } from '@/composables/useView';

const day = useDay();
const selected = ref(null);
const dialog = computed({
    get: () => selected.value !== null,
    set: (open) => {
        if (!open) selected.value = null;
    },
});

const load = (force = false) => day.load('attendance', force);
const view = useView();
watch(() => [day.date, day.version, view.value], () => view.value === 'day' && load(), { immediate: true });

const data = computed(() => day.current.attendance);
const members = computed(() => data.value?.members || []);
const q = computed(() => (day.isToday ? {} : { date: day.date }));
const time = (t) => (t ? t.slice(0, 5) : '—');

// The attendance server didn't answer at all (the app still lists everyone, with ok: false).
const serverDown = computed(() => members.value.length > 0 && members.value.every((m) => !m.ok));

// One status per person for the day.
function statusOf(m) {
    if (!m.ok) return 'failed';
    if (m.off) return 'off';
    if (m.absent === true) return 'absent';
    if (m.absent === false) return m.record.late ? 'late' : 'present';
    return 'none';
}
const STATUS = {
    present: { label: 'Present', color: 'success', icon: 'mdi-check-circle' },
    late: { label: 'Late', color: 'warning', icon: 'mdi-clock-alert' },
    absent: { label: 'Absent', color: 'error', icon: 'mdi-close-circle' },
    off: { label: 'Day off', color: 'grey', icon: 'mdi-sofa' },
    none: { label: 'No record', color: 'grey', icon: 'mdi-help-circle' },
    failed: { label: 'Not loaded', color: 'grey', icon: 'mdi-cloud-off-outline' },
};
const people = computed(() => members.value.map((m) => ({ ...m, status: statusOf(m) })));
const counts = computed(() => {
    const c = { present: 0, late: 0, absent: 0, off: 0, none: 0, failed: 0 };
    for (const p of people.value) c[p.status]++;
    return c;
});
const filter = ref('all');
const shown = computed(() => people.value.filter((p) => filter.value === 'all' || p.status === filter.value));

const inCount = computed(() => counts.value.present + counts.value.late);
const expected = computed(() => people.value.length - counts.value.off);
const wfhCount = computed(() => people.value.filter((p) => (p.status === 'present' || p.status === 'late') && p.record.work_from_home).length);
const shownIn = useCountUp(inCount);
const shownAbsent = useCountUp(() => counts.value.absent);

const FILTERS = [
    { value: 'all', label: 'EVERYONE', c: '#111' },
    { value: 'present', label: 'PRESENT', c: '#2bb35a' },
    { value: 'late', label: 'LATE', c: '#c26a00' },
    { value: 'absent', label: 'ABSENT', c: '#e3262b' },
    { value: 'off', label: 'DAY OFF', c: '#8a8a8a' },
    { value: 'none', label: 'NO RECORD', c: '#8a8a8a' },
];
</script>

<template>
    <PageBackdrop kind="rollcall">
        <div class="d-flex flex-wrap align-center justify-space-between ga-3 mb-4">
            <div>
                <div class="text-h5 font-weight-bold">Attendance</div>
                <div class="muted">{{ view === 'month' ? 'Monthly monitoring' : longDate(day.date) }}</div>
            </div>
            <ViewSwitch />
        </div>

        <AttendanceMonth v-if="view === 'month'" />

        <template v-else>

        <ErrorState v-if="day.currentErrors.attendance && !data" :message="day.currentErrors.attendance" @retry="load(true)" />

        <ErrorState
            v-else-if="serverDown"
            message="The attendance server isn't answering right now, so nobody's time-in can be shown. Try again in a moment."
            @retry="load(true)"
        />

        <div v-else-if="!data" class="loading c-motion">
            <span class="loading-burst"><span class="c-burst" style="--c: #3ecf6e" /></span>
            <span class="c-font loading-text">Calling the roll…</span>
        </div>

        <div v-else :key="data.date" class="c-motion">
            <!-- Banner -->
            <div class="banner c-panel">
                <div class="title-block">
                    <span class="c-tag kicker">TEAM C2 · {{ shortDate(data.date) }}</span>
                    <h2 class="c-title title" style="--c: #3ecf6e">ROLL CALL!</h2>
                    <div class="c-font headline">
                        <template v-if="expected === 0">Day off for the whole team!</template>
                        <template v-else-if="counts.absent === 0">Everyone's here! {{ inCount }}/{{ expected }}</template>
                        <template v-else>{{ inCount }} of {{ expected }} heroes answered!</template>
                    </div>
                </div>
                <div class="bursts">
                    <div class="burst">
                        <span class="c-burst" style="--c: #3ecf6e" />
                        <span class="b-text"><b>{{ shownIn }}</b>PRESENT</span>
                    </div>
                    <div class="burst">
                        <span class="c-burst" style="--c: #e3262b" />
                        <span class="b-text"><b>{{ shownAbsent }}</b>ABSENT</span>
                    </div>
                    <div class="c-box mini" style="--c: #c26a00"><b>{{ counts.late }}</b>late</div>
                    <div class="c-box mini" style="--c: #2f6fe4"><b>{{ wfhCount }}</b>from home</div>
                </div>
            </div>

            <!-- Filters -->
            <div class="filters" role="group" aria-label="Filter by status">
                <button
                    v-for="f in FILTERS"
                    v-show="f.value === 'all' || counts[f.value] || f.value === 'present' || f.value === 'absent'"
                    :key="f.value"
                    type="button"
                    class="c-btn"
                    :class="{ active: filter === f.value }"
                    :style="{ '--c': f.c }"
                    :aria-pressed="filter === f.value"
                    @click="filter = f.value"
                >
                    {{ f.label }} · {{ f.value === 'all' ? people.length : counts[f.value] }}
                </button>
            </div>

            <div v-if="!shown.length" class="speech c-font">Nobody here this day.</div>
            <!-- Keyed by filter so the panels smash in again when it changes. -->
            <div v-else :key="filter" class="roster">
                <RollCallPanel v-for="(p, i) in shown" :key="p.key" :person="p" :index="i" @open="selected = p" />
            </div>

            <div class="legend">
                <span><i style="background: #3ecf6e" /> Present</span>
                <span><i style="background: #ffb03a" /> Late</span>
                <span><i style="background: #5aa2ff" /> Work from home</span>
                <span><i style="background: #e3262b" /> Absent (with the reason)</span>
                <span><i style="background: #bbb" /> Day off</span>
                <span>Click anyone for their time in and out</span>
            </div>
        </div>

        <v-dialog v-model="dialog" max-width="460">
            <v-card v-if="selected" class="pa-2">
                <v-card-text>
                    <div class="d-flex align-center ga-4">
                        <MemberAvatar :photo="selected.photo" :name="selected.name" :size="64" />
                        <div class="flex-grow-1">
                            <div class="text-h6">{{ selected.name }}</div>
                            <div class="text-caption muted">{{ selected.title }} · {{ selected.employee_code }}</div>
                        </div>
                        <v-chip :color="STATUS[selected.status].color" :prepend-icon="STATUS[selected.status].icon" variant="flat" size="small">
                            {{ STATUS[selected.status].label }}
                        </v-chip>
                    </div>
                    <v-alert v-if="!selected.ok" type="warning" variant="tonal" density="compact" class="mt-4" text="The attendance server didn't answer for this person." />
                    <v-table density="compact" class="mt-4 bg-transparent">
                        <tbody>
                            <tr><td class="muted">Date</td><td>{{ longDate(data.date) }}</td></tr>
                            <tr><td class="muted">Department</td><td>{{ selected.record.department }}</td></tr>
                            <tr><td class="muted">Section</td><td>{{ selected.record.section }}</td></tr>
                            <tr><td class="muted">Team</td><td>{{ selected.record.team }}</td></tr>
                            <tr><td class="muted">Time in</td><td>{{ time(selected.record.time_in) }}<span v-if="selected.record.late" class="text-warning"> (late)</span></td></tr>
                            <tr><td class="muted">Time out</td><td>{{ time(selected.record.time_out) }}</td></tr>
                            <tr v-if="selected.record.work_from_home"><td class="muted">Work from home</td><td>Yes</td></tr>
                            <tr v-if="selected.record.leave_description"><td class="muted">{{ selected.off ? 'Day' : 'Leave type' }}</td><td>{{ selected.record.leave_description }}</td></tr>
                        </tbody>
                    </v-table>
                </v-card-text>
                <v-card-actions>
                    <v-btn variant="text" color="primary" :to="{ name: 'member', params: { id: selected.key }, query: q }">Open profile</v-btn>
                    <v-spacer />
                    <v-btn variant="tonal" @click="dialog = false">Close</v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>
        </template>
    </PageBackdrop>
</template>

<style scoped>
.loading {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    padding: 70px 0;
}
.loading-burst {
    position: relative;
    width: 80px;
    height: 80px;
    animation: c-throb 0.8s ease-in-out infinite;
}
.loading-text {
    font-size: 1.6rem;
}
.banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px 28px;
    margin-bottom: 24px;
    padding: 16px 22px;
    transform: rotate(-0.6deg);
    animation: c-slam 0.5s cubic-bezier(0.25, 1.6, 0.45, 1) both;
}
.title-block {
    flex: 1 1 300px;
}
.kicker {
    font-size: 1rem;
    background: #2bb35a;
}
.title {
    margin-top: 4px;
    font-size: clamp(2.4rem, 5vw, 3.8rem);
}
.headline {
    margin-top: 8px;
    font-size: 1.4rem;
}
.bursts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-left: auto;
}
.burst {
    position: relative;
    width: 116px;
    height: 116px;
    display: flex;
    align-items: center;
    justify-content: center;
    animation: c-pop 0.5s cubic-bezier(0.3, 1.8, 0.5, 1) 0.3s both;
}
.burst + .burst {
    animation-delay: 0.42s;
}
.b-text {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.85rem;
    letter-spacing: 0.06em;
    line-height: 0.95;
    transform: rotate(-6deg);
}
.b-text b {
    font-weight: 400;
    font-size: 2.4rem;
    color: #fff;
    -webkit-text-stroke: 1.5px #111;
    text-shadow: 3px 3px 0 #111;
}
.mini {
    font-size: 0.8rem;
    font-weight: 600;
    animation: c-pop 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) 0.55s both;
}
.filters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 26px;
}
.speech {
    max-width: 560px;
    margin: 0 auto 28px;
    padding: 14px 20px;
    text-align: center;
    font-size: 1.4rem;
    background: #fff;
    border: 4px solid #111;
    border-radius: 30px;
    box-shadow: 6px 6px 0 #111;
}
.roster {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(215px, 1fr));
    gap: 30px 26px;
}
.legend {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 18px;
    margin-top: 30px;
    font-size: 0.78rem;
    font-weight: 600;
}
.legend i {
    display: inline-block;
    width: 14px;
    height: 14px;
    margin-right: 5px;
    vertical-align: -2px;
    border: 2px solid #111;
}
@media (max-width: 760px) {
    .bursts {
        margin-left: 0;
    }
}
@media (max-width: 600px) {
    .roster {
        grid-template-columns: repeat(auto-fill, minmax(155px, 1fr));
        gap: 22px 16px;
    }
}
</style>
