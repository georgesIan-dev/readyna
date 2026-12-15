<script setup>
import { computed, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useDay } from '@/stores/day';
import { useMonth } from '@/stores/month';
import { useCountUp } from '@/composables/useCountUp';
import { dayOfMonth, longDate, monthLabel, monthOf, weekdayLetter } from '@/dates';
import MonthBar from '@/components/MonthBar.vue';
import ErrorState from '@/components/ErrorState.vue';

const day = useDay();
const store = useMonth();
const router = useRouter();

const month = computed(() => monthOf(day.date));
watch(
    () => [month.value, day.version],
    (now, before) => store.load('tasks', now[0], !!before && before[1] !== now[1]),
    { immediate: true },
);
onMounted(() => day.loadMembers().catch(() => {}));

const data = computed(() => store.data.tasks[month.value] || null);
const error = computed(() => store.errors.tasks[month.value] || '');
const loading = computed(() => !!store.pending.tasks[month.value]);
const days = computed(() => data.value?.days || []);
const rows = computed(() => [...(data.value?.rows || [])].sort((a, b) => b.finished_total - a.finished_total || a.name.localeCompare(b.name)));

const daily = computed(() => days.value.map((d) => ({ date: d, n: data.value?.daily?.[d] ?? 0 })));
const dailyMax = computed(() => Math.max(1, ...daily.value.map((x) => x.n)));
const best = computed(() => daily.value.reduce((b, x) => (x.n > (b?.n ?? 0) ? x : b), null));
const activeDays = computed(() => daily.value.filter((x) => x.n > 0).length);

const finished = useCountUp(() => data.value?.totals.finished ?? 0, 1200);
const bestN = useCountUp(() => best.value?.n ?? 0);
const ongoing = useCountUp(() => data.value?.totals.ongoing ?? 0);
const pending = useCountUp(() => data.value?.totals.not_yet ?? 0);

const MEDAL = { 1: '#ffd700', 2: '#c9d1dc', 3: '#e3a46b' };

// Cell shade is relative to that person's own busiest day.
function cell(row, d) {
    const n = row.finished[d] ?? 0;
    if (!n) return {};
    const max = Math.max(...Object.values(row.finished));
    const a = 0.25 + 0.75 * Math.sqrt(n / max);
    return { background: `rgba(47, 111, 228, ${a.toFixed(2)})`, color: a > 0.55 ? '#fff' : '#111' };
}

const memberKey = (code) => day.members.find((m) => m.employee_code === code)?.key;
function openDay(d) {
    day.setDate(d);
    router.replace({ query: { view: undefined, date: d === day.today ? undefined : d } });
}
function openPerson(row) {
    const key = row.key || memberKey(row.employee_code);
    if (key) router.push({ name: 'member', params: { id: key }, query: { date: day.date } });
}
const pretty = (name) => name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const initials = (name) =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');
</script>

<template>
    <div class="c-motion">
        <div class="mb-4">
            <MonthBar />
        </div>

        <ErrorState v-if="error && !data" :message="error" @retry="store.load('tasks', month, true)" />

        <div v-else-if="!data" class="loading">
            <span class="loading-burst"><span class="c-burst" style="--c: #5aa2ff" /></span>
            <span class="c-font loading-text">Reading the mission log…</span>
        </div>

        <div v-else :key="month">
            <v-progress-linear v-if="loading" indeterminate color="#2f6fe4" class="mb-2" />

            <!-- Headline -->
            <div class="banner c-panel">
                <div class="title-block">
                    <span class="c-tag kicker">TEAM C2 · {{ monthLabel(month).toUpperCase() }}</span>
                    <h2 class="c-title title" style="--c: #5aa2ff">MISSION LOG</h2>
                </div>
                <div class="stats">
                    <div class="burst">
                        <span class="c-burst" style="--c: #3ecf6e" />
                        <span class="b-text"><b>{{ finished }}</b>CLEARED</span>
                    </div>
                    <div class="c-box stat" style="--c: #e3a400">
                        <b>{{ bestN }}</b>
                        best day{{ best ? ` · ${longDate(best.date)}` : '' }}
                    </div>
                    <div class="c-box stat" style="--c: #2f6fe4">
                        <b>{{ ongoing }}</b>
                        active now
                    </div>
                    <div class="c-box stat" style="--c: #f07a12">
                        <b>{{ pending }}</b>
                        pending now
                    </div>
                    <div class="c-box stat" style="--c: #111">
                        <b>{{ activeDays }}</b>
                        days with clears
                    </div>
                </div>
            </div>

            <!-- Chart -->
            <div class="panel c-panel">
                <span class="c-tag head">MISSIONS CLEARED PER DAY</span>
                <div v-if="!days.length" class="c-font empty">Nothing recorded this month yet.</div>
                <div v-else class="chart">
                    <button
                        v-for="(x, i) in daily"
                        :key="x.date"
                        type="button"
                        class="bar-col"
                        :class="{ today: x.date === day.today, top: best && x.date === best.date }"
                        :title="`${longDate(x.date)}: ${x.n} cleared`"
                        @click="openDay(x.date)"
                    >
                        <span class="bar-n">{{ x.n || '' }}</span>
                        <span class="bar" :style="{ height: `${Math.max(x.n ? 4 : 0, (x.n / dailyMax) * 100)}%`, '--d': `${500 + i * 30}ms` }" />
                        <span class="bar-d">{{ dayOfMonth(x.date) }}</span>
                    </button>
                </div>
            </div>

            <!-- Per hero -->
            <div class="panel c-panel">
                <span class="c-tag head">HERO RANKING · CLEARED PER DAY</span>
                <div v-if="days.length" class="grid-wrap">
                    <table class="grid">
                        <thead>
                            <tr>
                                <th class="sticky name-col text-left">HERO</th>
                                <th v-for="d in days" :key="d" class="day-col" :class="{ today: d === day.today }">
                                    <div class="wd">{{ weekdayLetter(d) }}</div>
                                    <div>{{ dayOfMonth(d) }}</div>
                                </th>
                                <th class="num">TOTAL</th>
                                <th class="num">ACTIVE</th>
                                <th class="num">PENDING</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(r, ri) in rows" :key="r.employee_code">
                                <td class="sticky name-col">
                                    <button type="button" class="person" @click="openPerson(r)">
                                        <span class="pos" :style="{ background: MEDAL[ri + 1] || '#fff' }">{{ ri + 1 }}</span>
                                        <span class="mini">
                                            <v-img :src="r.photo" :alt="r.name" cover>
                                                <template #error><span class="mini-initials">{{ initials(r.name) }}</span></template>
                                            </v-img>
                                        </span>
                                        <span class="pname">{{ pretty(r.name) }}</span>
                                    </button>
                                </td>
                                <td v-for="(d, c) in days" :key="d" class="day-col" :class="{ today: d === day.today }">
                                    <button
                                        type="button"
                                        class="cell"
                                        :style="{ ...cell(r, d), '--d': `${600 + c * 16 + ri * 40}ms` }"
                                        :title="`${r.name} · ${longDate(d)}: ${r.finished[d] ?? 0} cleared`"
                                        @click="openDay(d)"
                                    >
                                        {{ r.finished[d] || '' }}
                                    </button>
                                </td>
                                <td class="num total">{{ r.finished_total }}</td>
                                <td class="num">{{ r.ongoing }}</td>
                                <td class="num">{{ r.not_yet }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    </div>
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
    margin-bottom: 26px;
    padding: 16px 22px;
    transform: rotate(-0.5deg);
    animation: c-slam 0.5s cubic-bezier(0.25, 1.6, 0.45, 1) both;
}
.kicker {
    font-size: 1rem;
    background: #2f6fe4;
}
.title {
    margin-top: 4px;
    font-size: clamp(2.2rem, 4.6vw, 3.4rem);
}
.stats {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-left: auto;
}
.burst {
    position: relative;
    width: 124px;
    height: 124px;
    display: flex;
    align-items: center;
    justify-content: center;
    animation: c-pop 0.5s cubic-bezier(0.3, 1.8, 0.5, 1) 0.3s both;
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
    font-size: 2.1rem;
    color: #fff;
    -webkit-text-stroke: 1.5px #111;
    text-shadow: 3px 3px 0 #111;
}
.stat {
    font-size: 0.8rem;
    font-weight: 600;
    animation: c-pop 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) 0.45s both;
}
.panel {
    position: relative;
    margin-bottom: 26px;
    padding: 30px 16px 14px;
    animation: c-smash 0.5s cubic-bezier(0.25, 1.6, 0.45, 1) 0.2s both;
}
.head {
    position: absolute;
    top: -14px;
    left: 14px;
    font-size: 1.1rem;
}
.empty {
    padding: 30px;
    text-align: center;
    font-size: 1.3rem;
}
.chart {
    display: flex;
    align-items: stretch;
    gap: 4px;
    height: 200px;
    overflow-x: auto;
}
.bar-col {
    flex: 1 0 22px;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    gap: 3px;
    cursor: pointer;
    color: inherit;
}
.bar-col:hover .bar {
    background: #ffd23f;
}
.bar {
    width: 70%;
    max-width: 26px;
    background: #5aa2ff;
    border: 2.5px solid #111;
    border-bottom: 0;
    box-shadow: 3px 0 0 #111;
    transform-origin: bottom;
    animation: c-grow-y 0.6s cubic-bezier(0.3, 1.4, 0.5, 1) var(--d) both;
}
.top .bar {
    background: #3ecf6e;
}
.today .bar {
    background: #ffd23f;
}
.bar-n {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.8rem;
}
.bar-d {
    width: 100%;
    text-align: center;
    font-size: 0.72rem;
    font-weight: 700;
    border-top: 3px solid #111;
}
.grid-wrap {
    overflow-x: auto;
}
.grid {
    border-collapse: collapse;
    width: 100%;
    font-size: 0.8rem;
}
.grid th {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-weight: 400;
    font-size: 0.85rem;
    letter-spacing: 0.06em;
    padding: 6px 1px;
    border-bottom: 3px solid #111;
}
.grid td {
    padding: 3px 1px;
    border-bottom: 1.5px dashed rgba(0, 0, 0, 0.2);
}
.grid tbody tr:hover td {
    background: #fff7c9;
}
.wd {
    opacity: 0.6;
}
th.today {
    color: #e3262b;
}
.sticky {
    position: sticky;
    left: 0;
    z-index: 1;
    background: #fffdf6;
}
.name-col {
    min-width: 210px;
    padding-left: 6px !important;
}
.person {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    color: inherit;
    text-align: left;
}
.pos {
    flex: none;
    width: 24px;
    height: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.95rem;
    border: 2px solid #111;
}
.mini {
    flex: none;
    width: 30px;
    height: 30px;
    border: 2px solid #111;
    background: #ddd;
    overflow: hidden;
}
.mini-initials {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-size: 0.6rem;
    font-weight: 700;
}
.pname {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.05rem;
    letter-spacing: 0.03em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.person:hover .pname {
    color: #2f6fe4;
}
.day-col {
    text-align: center;
    min-width: 28px;
}
.cell {
    width: 26px;
    height: 22px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.72rem;
    border: 1.5px solid rgba(0, 0, 0, 0.25);
    cursor: pointer;
    animation: c-pop 0.3s cubic-bezier(0.3, 1.6, 0.5, 1) var(--d) both;
    transition: transform 0.1s ease;
}
.cell:hover {
    transform: scale(1.3);
    border-color: #111;
}
.num {
    text-align: right;
    padding-right: 10px !important;
    min-width: 58px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1rem;
}
.total {
    color: #2bb35a;
    -webkit-text-stroke: 0.5px #111;
    font-size: 1.15rem;
}
@media (max-width: 760px) {
    .stats {
        margin-left: 0;
    }
}
</style>
