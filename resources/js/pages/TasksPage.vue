<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useDay } from '@/stores/day';
import { longDate, shortDate } from '@/dates';
import ErrorState from '@/components/ErrorState.vue';
import PageBackdrop from '@/components/PageBackdrop.vue';
import ViewSwitch from '@/components/ViewSwitch.vue';
import TasksMonth from '@/components/TasksMonth.vue';
import MissionCard from '@/components/comic/MissionCard.vue';
import { useView } from '@/composables/useView';
import { useCountUp } from '@/composables/useCountUp';

const day = useDay();
const router = useRouter();
const search = ref('');
const filter = ref('all');

const load = (force = false) => day.load('tasks', force);
const view = useView();
watch(() => [day.date, day.version, view.value], () => view.value === 'day' && load(), { immediate: true });
onMounted(() => day.loadMembers().catch(() => {}));

const data = computed(() => day.current.tasks);
// Most cleared first.
const ranked = computed(() =>
    [...(data.value?.rows || [])].sort((a, b) => b.finished_today - a.finished_today || b.ongoing - a.ongoing || a.name.localeCompare(b.name)),
);
const rankOf = computed(() => Object.fromEntries(ranked.value.map((r, i) => [r.employee_code, i + 1])));
const rows = computed(() => {
    const term = search.value.trim().toLowerCase();
    return ranked.value
        .filter((r) => !term || r.name.toLowerCase().includes(term) || r.employee_code.includes(term))
        .filter((r) => {
            if (filter.value === 'ongoing') return r.ongoing > 0;
            if (filter.value === 'idle') return r.not_yet + r.ongoing + r.finished_today === 0;
            if (filter.value === 'absent') return r.absent === true;
            return true;
        });
});
const scale = computed(() => Math.max(1, ...ranked.value.flatMap((r) => [r.finished_today, r.ongoing, r.not_yet])));

const totals = computed(() => data.value?.totals || { not_yet: 0, ongoing: 0, finished_today: 0 });
const cleared = useCountUp(() => totals.value.finished_today, 1100);
const active = useCountUp(() => totals.value.ongoing);
const pending = useCountUp(() => totals.value.not_yet);
const completion = computed(() => {
    const t = totals.value;
    const sum = t.not_yet + t.ongoing + t.finished_today;
    return sum ? Math.round((t.finished_today / sum) * 100) : 0;
});
const shownCompletion = useCountUp(completion);

const mvp = computed(() => (ranked.value[0]?.finished_today ? ranked.value[0] : null));
const pretty = (name) => name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

const FILTERS = [
    { value: 'all', label: 'ALL HEROES', c: '#111' },
    { value: 'ongoing', label: 'ON A MISSION', c: '#2f6fe4' },
    { value: 'idle', label: 'NO MISSIONS', c: '#8a8a8a' },
    { value: 'absent', label: 'ABSENT', c: '#e3262b' },
];

// People in the configured team link to their member page.
const keyByCode = computed(() => Object.fromEntries(day.members.map((m) => [m.employee_code, m.key])));
function open(row) {
    const key = keyByCode.value[row.employee_code];
    if (key) router.push({ name: 'member', params: { id: key }, query: day.isToday ? {} : { date: day.date } });
}
</script>

<template>
    <PageBackdrop kind="mission">
        <div class="d-flex flex-wrap align-center justify-space-between ga-3 mb-4">
            <div>
                <div class="text-h5 font-weight-bold">Tasks</div>
                <div class="muted">{{ view === 'month' ? 'Monthly monitoring' : longDate(day.date) }}</div>
            </div>
            <ViewSwitch />
        </div>

        <TasksMonth v-if="view === 'month'" />

        <template v-else>
            <ErrorState v-if="day.currentErrors.tasks && !data" :message="day.currentErrors.tasks" @retry="load(true)" />

            <div v-else-if="!data" class="loading c-motion">
                <span class="loading-burst"><span class="c-burst" style="--c: #5aa2ff" /></span>
                <span class="c-font loading-text">Assembling the missions…</span>
            </div>

            <div v-else :key="data.date" class="c-motion">
                <!-- Banner -->
                <div class="banner c-panel">
                    <div class="title-block">
                        <span class="c-tag kicker">TEAM C2 · {{ shortDate(data.date) }}</span>
                        <h2 class="c-title title" style="--c: #5aa2ff">MISSION BOARD</h2>
                        <div class="meter">
                            <span class="c-font m-label">TEAM PROGRESS</span>
                            <span class="m-track"><span class="m-fill" :style="{ width: `${completion}%` }" /></span>
                            <span class="c-font m-val">{{ shownCompletion }}%</span>
                        </div>
                    </div>
                    <div class="bursts">
                        <div class="burst b1">
                            <span class="c-burst" style="--c: #3ecf6e" />
                            <span class="b-text"><b>{{ cleared }}</b>CLEARED!</span>
                        </div>
                        <div class="burst b2">
                            <span class="c-burst" style="--c: #5aa2ff" />
                            <span class="b-text"><b>{{ active }}</b>ACTIVE</span>
                        </div>
                        <div class="burst b3">
                            <span class="c-burst" style="--c: #ffb03a" />
                            <span class="b-text"><b>{{ pending }}</b>PENDING</span>
                        </div>
                    </div>
                </div>

                <!-- MVP shout-out -->
                <div v-if="mvp" class="mvp-row">
                    <div class="mvp-photo c-panel">
                        <v-img :src="mvp.photo" :alt="mvp.name" cover class="mvp-img" />
                        <span class="c-dots" aria-hidden="true" />
                    </div>
                    <div class="bubble">
                        <span class="c-font bubble-name">{{ pretty(mvp.name) }}</span>
                        <span class="c-font bubble-text">"I cleared {{ mvp.finished_today }} mission{{ mvp.finished_today === 1 ? '' : 's' }} {{ day.isToday ? 'today' : 'that day' }}!"</span>
                    </div>
                    <span class="c-tag mvp-tag">★ MVP</span>
                </div>
                <div v-else class="speech c-font">No missions cleared yet {{ day.isToday ? 'today' : 'that day' }}. Who'll be first?</div>

                <div v-if="!data.attendance_ok" class="c-box warn">Some attendance couldn't be loaded; those heroes show NO RECORD.</div>

                <!-- Controls -->
                <div class="controls">
                    <label class="search">
                        <v-icon size="20">mdi-magnify</v-icon>
                        <input v-model="search" type="search" placeholder="Search hero name or ID" />
                    </label>
                    <div class="filters" role="group" aria-label="Filter heroes">
                        <button
                            v-for="f in FILTERS"
                            :key="f.value"
                            type="button"
                            class="c-btn"
                            :class="{ active: filter === f.value }"
                            :style="{ '--c': f.c }"
                            :aria-pressed="filter === f.value"
                            @click="filter = f.value"
                        >
                            {{ f.label }}
                        </button>
                    </div>
                </div>

                <!-- Hero files -->
                <div v-if="!rows.length" class="speech c-font">No heroes match.</div>
                <div v-else :key="filter" class="files">
                    <MissionCard
                        v-for="(r, i) in rows"
                        :key="r.employee_code"
                        :row="r"
                        :rank="rankOf[r.employee_code]"
                        :index="i"
                        :scale="scale"
                        @open="open"
                    />
                </div>

                <div class="legend">
                    <span><i style="background: #3ecf6e" /> Cleared = finished {{ day.isToday ? 'today' : 'that day' }}</span>
                    <span><i style="background: #5aa2ff" /> Active = in progress</span>
                    <span><i style="background: #ffb03a" /> Pending = not started</span>
                    <span>No. = place by missions cleared</span>
                </div>
            </div>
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
    gap: 18px 30px;
    margin-bottom: 26px;
    padding: 16px 22px;
    transform: rotate(-0.6deg);
    animation: c-slam 0.5s cubic-bezier(0.25, 1.6, 0.45, 1) both;
}
.title-block {
    flex: 1 1 320px;
}
.kicker {
    font-size: 1rem;
    background: #2f6fe4;
}
.title {
    margin-top: 4px;
    font-size: clamp(2.2rem, 4.8vw, 3.6rem);
}
.meter {
    display: grid;
    grid-template-columns: auto 1fr 56px;
    align-items: center;
    gap: 10px;
    margin-top: 12px;
}
.m-label {
    font-size: 1rem;
}
.m-track {
    height: 20px;
    border: 3px solid #111;
    background: #fff;
    box-shadow: 3px 3px 0 #111;
    overflow: hidden;
}
.m-fill {
    display: block;
    height: 100%;
    background: repeating-linear-gradient(-45deg, #3ecf6e 0 9px, #2bb35a 9px 18px);
    transform-origin: left;
    animation:
        c-grow-x 1s cubic-bezier(0.2, 0.8, 0.2, 1) 0.4s both,
        c-stripes 0.8s linear infinite;
}
.m-val {
    font-size: 1.6rem;
    text-align: right;
}
.bursts {
    display: flex;
    gap: 6px;
}
.burst {
    position: relative;
    width: 118px;
    height: 118px;
    display: flex;
    align-items: center;
    justify-content: center;
    animation: c-pop 0.5s cubic-bezier(0.3, 1.8, 0.5, 1) 0.3s both;
}
.b2 {
    animation-delay: 0.42s;
}
.b3 {
    animation-delay: 0.54s;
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
    font-size: 2.3rem;
    color: #fff;
    -webkit-text-stroke: 1.5px #111;
    text-shadow: 3px 3px 0 #111;
}

.mvp-row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 18px;
    max-width: 760px;
    margin: 0 auto 28px;
}
.mvp-photo {
    position: relative;
    flex: none;
    width: 110px;
    height: 110px;
    overflow: hidden;
    transform: rotate(-3deg);
    animation: c-smash 0.5s cubic-bezier(0.25, 1.6, 0.45, 1) 0.5s both;
}
.mvp-img {
    width: 100%;
    height: 100%;
}
.bubble {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
    padding: 12px 20px;
    background: #fff;
    border: 4px solid #111;
    border-radius: 40px;
    box-shadow: 6px 6px 0 #111;
    animation: c-pop 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) 0.75s both;
}
.bubble::before {
    content: '';
    position: absolute;
    left: -22px;
    top: 50%;
    margin-top: -12px;
    border: 12px solid transparent;
    border-right: 18px solid #111;
}
.bubble-name {
    font-size: 1rem;
    color: #2f6fe4;
}
.bubble-text {
    font-size: clamp(1.3rem, 2.4vw, 1.8rem);
    line-height: 1.1;
}
.mvp-tag {
    position: absolute;
    left: -10px;
    top: -14px;
    font-size: 1.1rem;
    color: #111;
    background: #ffd700;
    border: 2px solid #111;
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
.warn {
    margin-bottom: 20px;
    font-weight: 600;
}
.controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-bottom: 26px;
}
.search {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    min-width: 250px;
    background: #fff;
    border: 3px solid #111;
    box-shadow: 3px 3px 0 #111;
}
.search input {
    flex: 1;
    border: 0;
    outline: none;
    background: transparent;
    font-size: 0.95rem;
    font-weight: 600;
    color: #111;
}
.filters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}
.files {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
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
        width: 100%;
        justify-content: space-around;
    }
    .burst {
        width: 96px;
        height: 96px;
    }
    .mvp-photo {
        width: 80px;
        height: 80px;
    }
}
@media (max-width: 600px) {
    .files {
        grid-template-columns: 1fr;
    }
}
</style>
