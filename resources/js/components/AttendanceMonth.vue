<script setup>
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useDay } from '@/stores/day';
import { useMonth } from '@/stores/month';
import { useCountUp } from '@/composables/useCountUp';
import { dayOfMonth, longDate, monthLabel, monthOf, shortDate, weekdayLetter } from '@/dates';
import MonthBar from '@/components/MonthBar.vue';
import ErrorState from '@/components/ErrorState.vue';

const day = useDay();
const store = useMonth();
const router = useRouter();

const month = computed(() => monthOf(day.date));
watch(
    () => [month.value, day.version],
    (now, before) => store.load('attendance', now[0], !!before && before[1] !== now[1]),
    { immediate: true },
);

const data = computed(() => store.data.attendance[month.value] || null);
const error = computed(() => store.errors.attendance[month.value] || '');
const loading = computed(() => !!store.pending.attendance[month.value]);
const members = computed(() => data.value?.members || []);
const days = computed(() => data.value?.days || []);

// ---- Team totals ---------------------------------------------------------
const team = computed(() => {
    const t = { present: 0, late: 0, absent: 0, wfh: 0 };
    for (const m of members.value) for (const k of Object.keys(t)) t[k] += m.totals[k];
    return t;
});
const rate = computed(() => {
    const expected = team.value.present + team.value.absent;
    return expected ? Math.round((team.value.present / expected) * 100) : 0;
});
const workDays = computed(() => days.value.filter((d) => !offDays.value.has(d)).length);

const shownRate = useCountUp(rate);
const shownAbsent = useCountUp(() => team.value.absent);
const shownLate = useCountUp(() => team.value.late);
const shownWfh = useCountUp(() => team.value.wfh);
const shownWorkDays = useCountUp(workDays);

// SVG ring for the attendance rate.
const RING = 2 * Math.PI * 52;
const ringOffset = computed(() => RING * (1 - shownRate.value / 100));

// ---- Per person ------------------------------------------------------------
const minutes = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
};
const clock = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(Math.round(mins % 60)).padStart(2, '0')}`;

const people = computed(() =>
    members.value.map((m) => {
        const ins = Object.values(m.days)
            .filter((v) => v?.in && (v.s === 'in' || v.s === 'late'))
            .map((v) => minutes(v.in));
        const expected = m.totals.present + m.totals.absent;
        return {
            ...m,
            avgIn: ins.length ? ins.reduce((a, b) => a + b, 0) / ins.length : null,
            pct: expected ? Math.round((m.totals.present / expected) * 100) : 0,
            perfect: m.totals.absent === 0 && m.totals.late === 0 && m.totals.present > 0,
        };
    }),
);

// Earliest average time-in.
const earlyBirds = computed(() =>
    people.value
        .filter((p) => p.avgIn !== null)
        .sort((a, b) => a.avgIn - b.avgIn)
        .slice(0, 3),
);
const perfect = computed(() => people.value.filter((p) => p.perfect));

// Every absence this month, newest first.
const absences = computed(() => {
    const out = [];
    for (const m of members.value) {
        for (const [d, v] of Object.entries(m.days)) {
            if (v?.s === 'absent') out.push({ m, date: d, leave: v.leave || 'Absent' });
        }
    }
    return out.sort((a, b) => b.date.localeCompare(a.date) || a.m.name.localeCompare(b.m.name));
});
const showAllAbsences = ref(false);
const absencesShown = computed(() => (showAllAbsences.value ? absences.value : absences.value.slice(0, 6)));

// A day nobody worked (Sunday, holiday) is shaded in the grid.
const offDays = computed(() => {
    const set = new Set();
    for (const d of days.value) {
        if (members.value.length && members.value.every((m) => m.days[d]?.s === 'off')) set.add(d);
    }
    return set;
});

const ICON = { in: 'mdi-check-bold', late: 'mdi-clock-alert', absent: 'mdi-close-thick', off: '', none: '' };
const LABEL = { in: 'Present', late: 'Late', absent: 'Absent', off: 'Day off', none: 'No record' };
function tip(m, d) {
    const v = m.days[d];
    if (!v) return `${m.name} · ${shortDate(d)}: couldn't be loaded`;
    const parts = [LABEL[v.s]];
    if (v.in) parts.push(`in ${v.in}${v.out ? `, out ${v.out}` : ''}`);
    if (v.wfh) parts.push('WFH');
    if (v.leave && v.s !== 'in' && v.s !== 'late') parts.push(v.leave);
    return `${m.name} · ${longDate(d)}: ${parts.join(' · ')}`;
}

// Hovering a row or a column lights it up.
const hoverRow = ref(null);
const hoverCol = ref(null);

function openDay(d) {
    day.setDate(d);
    router.replace({ query: { view: undefined, date: d === day.today ? undefined : d } });
}
function openPerson(m) {
    router.push({ name: 'member', params: { id: m.key }, query: { date: day.date } });
}

const initials = (name) =>
    (name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');
const MEDALS = ['🥇', '🥈', '🥉'];
</script>

<template>
    <div class="c-motion">
        <div class="d-flex flex-wrap align-center justify-space-between ga-2 mb-4">
            <MonthBar />
            <div class="legend">
                <span><i class="s-in" /> Present</span>
                <span><i class="s-late" /> Late</span>
                <span><i class="s-absent" /> Absent</span>
                <span><i class="s-off" /> Day off</span>
                <span><i class="s-none" /> No record</span>
                <span><v-icon size="13">mdi-home</v-icon> WFH</span>
            </div>
        </div>

        <ErrorState v-if="error && !data" :message="error" @retry="store.load('attendance', month, true)" />

        <div v-else-if="!data" class="loading">
            <span class="loading-burst"><span class="c-burst" style="--c: #3ecf6e" /></span>
            <span class="c-font loading-text">Opening the roll book…</span>
            <span class="fine">The first time takes a few seconds: every day of the month is fetched.</span>
        </div>

        <div v-else :key="month">
            <v-progress-linear v-if="loading" indeterminate color="#2bb35a" class="mb-2" />

            <!-- Headline -->
            <div class="banner c-panel">
                <div class="title-block">
                    <span class="c-tag kicker">TEAM C2 · {{ monthLabel(month).toUpperCase() }}</span>
                    <h2 class="c-title title" style="--c: #3ecf6e">ROLL BOOK</h2>
                    <div class="c-font headline">{{ shownWorkDays }} work days so far</div>
                </div>
                <div class="stats">
                    <div class="ring-wrap">
                        <svg viewBox="0 0 120 120" class="ring" aria-hidden="true">
                            <circle cx="60" cy="60" r="52" class="ring-bg" />
                            <circle cx="60" cy="60" r="52" class="ring-fg" :stroke-dasharray="RING" :stroke-dashoffset="ringOffset" />
                        </svg>
                        <span class="ring-text"><b>{{ shownRate }}%</b>attendance</span>
                    </div>
                    <div class="burst">
                        <span class="c-burst" style="--c: #e3262b" />
                        <span class="b-text"><b>{{ shownAbsent }}</b>ABSENCES</span>
                    </div>
                    <div class="c-box mini" style="--c: #c26a00"><b>{{ shownLate }}</b>late arrivals</div>
                    <div class="c-box mini" style="--c: #2f6fe4"><b>{{ shownWfh }}</b>WFH days</div>
                </div>
            </div>

            <div v-if="data.failed?.length" class="c-box warn">
                Couldn't load {{ data.failed.length }} day(s): {{ data.failed.map(shortDate).join(', ') }}. Press refresh to try again.
            </div>

            <!-- The roll book -->
            <div class="panel c-panel">
                <span class="c-tag head">WHO ANSWERED EACH DAY</span>
                <div v-if="!days.length" class="c-font empty">Nothing recorded for this month yet.</div>
                <div v-else class="grid-wrap">
                    <table class="grid" @mouseleave="hoverRow = hoverCol = null">
                        <thead>
                            <tr>
                                <th class="sticky name-col text-left">HERO</th>
                                <th
                                    v-for="d in days"
                                    :key="d"
                                    class="day-col"
                                    :class="{ shade: offDays.has(d), today: d === day.today, lit: hoverCol === d }"
                                    @mouseenter="hoverCol = d"
                                >
                                    <div class="wd">{{ weekdayLetter(d) }}</div>
                                    <div>{{ dayOfMonth(d) }}</div>
                                </th>
                                <th class="score-col">MONTH</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(p, r) in people" :key="p.key" :class="{ lit: hoverRow === p.key }" @mouseenter="hoverRow = p.key">
                                <td class="sticky name-col">
                                    <button type="button" class="person" @click="openPerson(p)">
                                        <span class="mini-photo">
                                            <v-img :src="p.photo" :alt="p.name" cover>
                                                <template #error><span class="mini-initials">{{ initials(p.name) }}</span></template>
                                            </v-img>
                                        </span>
                                        <span class="person-name">{{ p.name }}</span>
                                        <v-icon v-if="p.perfect" size="16" color="#e3a400" title="Perfect attendance">mdi-star</v-icon>
                                    </button>
                                </td>
                                <td
                                    v-for="(d, c) in days"
                                    :key="d"
                                    class="day-col"
                                    :class="{ shade: offDays.has(d), today: d === day.today, lit: hoverCol === d }"
                                    @mouseenter="hoverCol = d"
                                >
                                    <button
                                        type="button"
                                        class="cell"
                                        :class="p.days[d] ? `s-${p.days[d].s}` : 's-failed'"
                                        :style="{ '--d': `${c * 20 + r * 40}ms` }"
                                        :title="tip(p, d)"
                                        :aria-label="tip(p, d)"
                                        @click="openDay(d)"
                                    >
                                        <v-icon v-if="p.days[d]?.wfh" size="11">mdi-home</v-icon>
                                        <v-icon v-else-if="p.days[d] && ICON[p.days[d].s]" size="11">{{ ICON[p.days[d].s] }}</v-icon>
                                    </button>
                                </td>
                                <td class="score-col">
                                    <div class="score">
                                        <div class="bar"><span :style="{ width: `${p.pct}%`, '--d': `${600 + r * 60}ms` }" /></div>
                                        <span class="pct">{{ p.pct }}%</span>
                                    </div>
                                    <div class="mini-totals">
                                        <span title="Days present">{{ p.totals.present }} in</span>
                                        <span v-if="p.totals.late" class="amber" title="Days late">{{ p.totals.late }} late</span>
                                        <span v-if="p.totals.absent" class="red" title="Days absent">{{ p.totals.absent }} abs</span>
                                        <span v-if="p.totals.wfh" class="blue" title="Days worked from home">{{ p.totals.wfh }} wfh</span>
                                    </div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Highlights -->
            <div class="panels">
                <div class="c-panel side" style="--i: 0">
                    <span class="c-tag head" style="background: #e3a400">EARLY BIRDS</span>
                    <div class="fine mb-2">Earliest average time-in this month</div>
                    <div v-if="!earlyBirds.length" class="fine">No time-ins yet.</div>
                    <div v-for="(p, i) in earlyBirds" :key="p.key" class="podium-row">
                        <span class="medal">{{ MEDALS[i] }}</span>
                        <span class="mini-photo lg">
                            <v-img :src="p.photo" :alt="p.name" cover>
                                <template #error><span class="mini-initials">{{ initials(p.name) }}</span></template>
                            </v-img>
                        </span>
                        <span class="podium-name">{{ p.name }}</span>
                        <span class="podium-time">{{ clock(p.avgIn) }}</span>
                    </div>
                </div>

                <div class="c-panel side" style="--i: 1">
                    <span class="c-tag head" style="background: #2bb35a">PERFECT ATTENDANCE</span>
                    <div class="fine mb-2">Never absent, never late</div>
                    <div v-if="!perfect.length" class="fine">Nobody yet this month.</div>
                    <div class="badges">
                        <button v-for="(p, i) in perfect" :key="p.key" type="button" class="badge" :style="{ '--i': i }" @click="openPerson(p)">
                            <span class="badge-photo">
                                <v-img :src="p.photo" :alt="p.name" cover>
                                    <template #error><span class="mini-initials">{{ initials(p.name) }}</span></template>
                                </v-img>
                                <span class="badge-star">★</span>
                            </span>
                            <span class="badge-name">{{ p.name }}</span>
                        </button>
                    </div>
                </div>

                <div class="c-panel side" style="--i: 2">
                    <span class="c-tag head" style="background: #e3262b">ABSENCE LOG · {{ absences.length }}</span>
                    <div class="fine mb-2">Newest first — click one to open that day</div>
                    <div v-if="!absences.length" class="fine">Nobody was absent this month!</div>
                    <div class="timeline">
                        <button v-for="a in absencesShown" :key="a.m.key + a.date" type="button" class="entry" @click="openDay(a.date)">
                            <span class="entry-date">{{ shortDate(a.date) }}</span>
                            <span class="entry-name">{{ a.m.name }}</span>
                            <span class="entry-stamp">{{ a.leave }}</span>
                        </button>
                    </div>
                    <button v-if="absences.length > 6" type="button" class="c-btn more" @click="showAllAbsences = !showAllAbsences">
                        {{ showAllAbsences ? 'SHOW FEWER' : `SHOW ALL ${absences.length}` }}
                    </button>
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
    gap: 12px;
    padding: 60px 0;
    text-align: center;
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
.fine {
    font-size: 0.8rem;
    font-weight: 600;
    opacity: 0.7;
}
.warn {
    margin-bottom: 20px;
    font-weight: 600;
}

/* Banner */
.banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px 28px;
    margin-bottom: 30px;
    padding: 16px 22px;
    transform: rotate(-0.5deg);
    animation: c-slam 0.5s cubic-bezier(0.25, 1.6, 0.45, 1) both;
}
.title-block {
    flex: 1 1 260px;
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
    margin-top: 6px;
    font-size: 1.3rem;
}
.stats {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-left: auto;
}
.ring-wrap {
    position: relative;
    width: 118px;
    height: 118px;
    animation: c-pop 0.5s cubic-bezier(0.3, 1.8, 0.5, 1) 0.25s both;
}
.ring {
    width: 100%;
    height: 100%;
    transform: rotate(-90deg);
    filter: drop-shadow(3px 3px 0 #111);
}
.ring-bg {
    fill: #fff;
    stroke: #f6b5b5;
    stroke-width: 14;
}
.ring-fg {
    fill: none;
    stroke: #3ecf6e;
    stroke-width: 14;
    transition: stroke-dashoffset 0.1s linear;
}
.ring-text {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.75rem;
    letter-spacing: 0.06em;
}
.ring-text b {
    font-weight: 400;
    font-size: 1.9rem;
    line-height: 1;
}
.burst {
    position: relative;
    width: 116px;
    height: 116px;
    display: flex;
    align-items: center;
    justify-content: center;
    animation: c-pop 0.5s cubic-bezier(0.3, 1.8, 0.5, 1) 0.4s both;
}
.b-text {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.8rem;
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
.mini {
    font-size: 0.8rem;
    font-weight: 600;
    animation: c-pop 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) 0.55s both;
}

/* Roll book */
.panel {
    position: relative;
    margin-bottom: 30px;
    padding: 30px 8px 10px;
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
    letter-spacing: 0.05em;
    padding: 6px 1px;
    border-bottom: 3px solid #111;
}
.grid td {
    padding: 3px 1px;
    border-bottom: 1.5px dashed rgba(0, 0, 0, 0.18);
}
.wd {
    opacity: 0.6;
}
.sticky {
    position: sticky;
    left: 0;
    z-index: 1;
    background: #fffdf6;
}
.name-col {
    min-width: 170px;
    padding-left: 8px !important;
    padding-right: 8px !important;
}
.day-col {
    text-align: center;
    min-width: 27px;
    transition: background 0.15s ease;
}
.shade {
    background: rgba(0, 0, 0, 0.05);
}
.lit,
tr.lit td {
    background: #fff3a8;
}
th.today {
    color: #e3262b;
}
.person {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    text-align: left;
    color: inherit;
}
.person-name {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.05rem;
    letter-spacing: 0.03em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.person:hover .person-name {
    color: #2bb35a;
}
.mini-photo {
    flex: none;
    width: 28px;
    height: 28px;
    border: 2px solid #111;
    background: #ddd;
    overflow: hidden;
}
.mini-photo.lg {
    width: 40px;
    height: 40px;
}
.mini-initials {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-size: 0.65rem;
    font-weight: 700;
}
.cell {
    width: 21px;
    height: 21px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #111;
    border: 2px solid #111;
    cursor: pointer;
    animation: c-pop 0.3s cubic-bezier(0.3, 1.6, 0.5, 1) var(--d) both;
    transition: transform 0.12s ease;
}
.cell:hover {
    transform: scale(1.35) rotate(-6deg);
    position: relative;
    z-index: 2;
}
.s-in {
    background: #3ecf6e;
}
.s-late {
    background: #ffb03a;
}
.s-absent {
    background: #e3262b;
    color: #fff;
}
.s-off {
    background: #e2e2e2;
    border-color: #999;
}
.s-none {
    background: #fff;
    border-style: dashed;
    border-color: #999;
}
.s-failed {
    background: repeating-linear-gradient(45deg, #ccc 0 3px, #fff 3px 6px);
    border-color: #999;
}
.score-col {
    min-width: 150px;
    padding: 3px 10px !important;
}
.score {
    display: flex;
    align-items: center;
    gap: 6px;
}
.bar {
    flex: 1;
    height: 12px;
    border: 2px solid #111;
    background: #f6b5b5;
    overflow: hidden;
}
.bar span {
    display: block;
    height: 100%;
    background: repeating-linear-gradient(-45deg, #3ecf6e 0 6px, #2bb35a 6px 12px);
    transform-origin: left;
    animation: c-grow-x 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) var(--d) both;
}
.pct {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1rem;
    min-width: 38px;
    text-align: right;
}
.mini-totals {
    display: flex;
    gap: 8px;
    font-size: 0.7rem;
    font-weight: 700;
}
.amber {
    color: #c26a00;
}
.red {
    color: #e3262b;
}
.blue {
    color: #2f6fe4;
}

/* Highlights */
.panels {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 26px;
}
.side {
    position: relative;
    padding: 26px 16px 14px;
    animation: c-smash 0.5s cubic-bezier(0.25, 1.6, 0.45, 1) calc(0.4s + var(--i) * 120ms) both;
}
.podium-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 0;
    border-bottom: 2px dashed rgba(0, 0, 0, 0.2);
}
.medal {
    font-size: 1.3rem;
}
.podium-name {
    flex: 1;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.1rem;
    letter-spacing: 0.03em;
}
.podium-time {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.4rem;
    color: #e3a400;
    -webkit-text-stroke: 0.6px #111;
}
.badges {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
}
.badge {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: 72px;
    color: inherit;
    animation: c-pop 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) calc(0.9s + var(--i) * 110ms) both;
}
.badge-photo {
    position: relative;
    width: 52px;
    height: 52px;
    border: 3px solid #111;
    box-shadow: 3px 3px 0 #111;
    background: #ddd;
}
.badge-star {
    position: absolute;
    right: -10px;
    top: -10px;
    width: 22px;
    height: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.8rem;
    background: #ffd700;
    border: 2px solid #111;
    border-radius: 50%;
    animation: c-throb 1.6s ease-in-out infinite;
}
.badge-name {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.85rem;
    letter-spacing: 0.03em;
    text-align: center;
    line-height: 1.1;
}
.timeline {
    display: flex;
    flex-direction: column;
    gap: 4px;
}
.entry {
    display: grid;
    grid-template-columns: 50px 1fr auto;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 4px 6px;
    text-align: left;
    color: inherit;
    border: 2px solid transparent;
}
.entry:hover {
    border-color: #111;
    background: #fff7c9;
}
.entry-date {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.95rem;
}
.entry-name {
    font-weight: 700;
    font-size: 0.85rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.entry-stamp {
    padding: 0 6px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.85rem;
    letter-spacing: 0.04em;
    color: #fff;
    background: #e3262b;
    border: 2px solid #111;
    transform: rotate(-3deg);
    white-space: nowrap;
}
.more {
    margin-top: 10px;
    font-size: 0.9rem;
}

/* Legend (on the page, not on a panel) */
.legend {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 0.75rem;
    font-weight: 600;
}
.legend i {
    display: inline-block;
    width: 13px;
    height: 13px;
    margin-right: 4px;
    vertical-align: -2px;
    border: 2px solid #111;
}
@media (max-width: 960px) {
    .panels {
        grid-template-columns: 1fr;
    }
    .stats {
        margin-left: 0;
    }
}
</style>
