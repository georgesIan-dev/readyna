<script setup>
import { computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useDay } from '@/stores/day';
import { isWeekend, longDate } from '@/dates';
import PageBackdrop from '@/components/PageBackdrop.vue';
import RankBadge from '@/components/comic/RankBadge.vue';
import WorshipScene from '@/components/comic/WorshipScene.vue';
import { RANKS, TRANSCENDENT_RULE, WEIGHTS, scoreRoster } from '@/power';
import { useCountUp } from '@/composables/useCountUp';

const day = useDay();
const router = useRouter();

function load() {
    day.load('commits');
    day.load('attendance');
    day.load('tasks');
}
watch(() => [day.date, day.version], load, { immediate: true });

const q = computed(() => (day.isToday ? {} : { date: day.date }));

// One row per team member: commits + attendance + tasks for the day, scored.
const roster = computed(() => {
    const commits = day.current.commits?.members || [];
    const attendance = Object.fromEntries((day.current.attendance?.members || []).map((a) => [a.key, a]));
    const tasks = Object.fromEntries((day.current.tasks?.rows || []).map((t) => [t.employee_code, t]));
    return commits.map((m) => ({ ...m, attendance: attendance[m.key] || null, task: tasks[m.employee_code] || null }));
});
const ranked = computed(() =>
    // Transcendent first, then by power.
    scoreRoster(roster.value).sort(
        (a, b) => !!b.rank.special - !!a.rank.special || b.power - a.power || (b.commits || 0) - (a.commits || 0) || a.name.localeCompare(b.name),
    ),
);
const champion = computed(() => (ranked.value[0]?.power > 0 ? ranked.value[0] : null));
const rest = computed(() => (champion.value ? ranked.value.slice(1) : ranked.value));
const rankCounts = computed(() => Object.fromEntries(RANKS.map((r) => [r.name, ranked.value.filter((p) => p.rank.name === r.name).length])));

// Headline numbers.
const kpi = computed(() => {
    const c = day.current.commits?.members;
    const a = day.current.attendance?.members;
    const t = day.current.tasks;
    return {
        commitsDown: !!c?.length && c.every((m) => !m.ok),
        attendanceDown: !!a?.length && a.every((m) => !m.ok),
        commits: c ? c.reduce((s, m) => s + (m.commits || 0), 0) : 0,
        committed: c ? c.filter((m) => m.ok && m.commits > 0).length : 0,
        team: c ? c.length : 0,
        present: a ? a.filter((m) => m.absent === false && !m.off).length : 0,
        expected: a ? a.filter((m) => !m.off).length : 0,
        cleared: t ? t.totals.finished_today : 0,
        active: t ? t.totals.ongoing : 0,
    };
});
const nCommits = useCountUp(() => kpi.value.commits, 1100);
const nPresent = useCountUp(() => kpi.value.present);
const nCleared = useCountUp(() => kpi.value.cleared, 1300);
const nActive = useCountUp(() => kpi.value.active);
const champPower = useCountUp(() => champion.value?.power ?? 0, 1400);

// What each person did, in words.
function attendanceLine(p) {
    const a = p.attendance;
    if (!a || !a.ok) return { text: 'No record', cls: 'grey' };
    if (a.off) return { text: 'Day off', cls: 'grey' };
    if (a.absent) return { text: a.record.leave_description || 'Absent', cls: 'red' };
    const t = (a.record.time_in || '').slice(0, 5);
    if (a.record.late) return { text: `Late ${t}`, cls: 'amber' };
    return { text: a.record.work_from_home ? `WFH ${t}` : `In ${t}`, cls: 'green' };
}

// Things a lead would want to look at first.
const attention = computed(() => {
    const out = [];
    for (const m of ranked.value) {
        const a = m.attendance;
        if (a?.absent === true) {
            out.push({ m, tone: 'red', text: a.record.leave_description || 'Absent' });
        } else if (m.ok && m.commits === 0 && a?.absent === false && !a.off && !isWeekend(day.date)) {
            out.push({ m, tone: 'amber', text: day.isToday ? 'No commits yet today' : 'No commits this day' });
        }
    }
    return out;
});

const loadingAll = computed(() => !day.current.commits && !day.currentErrors.commits);
const open = (m) => router.push({ name: 'member', params: { id: m.key }, query: q.value });
const go = (name) => router.push({ name, query: q.value });
</script>

<template>
    <PageBackdrop kind="cover">
        <div class="c-motion">
            <!-- Masthead -->
            <header class="masthead">
                <div class="issue c-font">ISSUE · {{ longDate(day.date).toUpperCase() }}</div>
                <h1 class="logo">
                    <span class="logo-top c-font">THE HERO ASSOCIATION OF</span>
                    <span class="logo-main c-font">TEAM C2</span>
                    <span class="logo-sub c-font">DAILY POWER RANKINGS</span>
                </h1>

                <div class="medals">
                    <button type="button" class="medal m-commit" @click="go('commits')">
                        <span class="c-burst" style="--c: #ffd23f" />
                        <span class="m-text"><b>{{ nCommits }}</b>COMMITS</span>
                        <span class="m-sub">{{ kpi.commitsDown ? 'not loaded' : `${kpi.committed}/${kpi.team} pushed` }}</span>
                    </button>
                    <button type="button" class="medal m-present" @click="go('attendance')">
                        <span class="c-burst" style="--c: #3ecf6e" />
                        <span class="m-text"><b>{{ nPresent }}</b>PRESENT</span>
                        <span class="m-sub">{{ kpi.attendanceDown ? 'not loaded' : `of ${kpi.expected} expected` }}</span>
                    </button>
                    <button type="button" class="medal m-cleared" @click="go('tasks')">
                        <span class="c-burst" style="--c: #5aa2ff" />
                        <span class="m-text"><b>{{ nCleared }}</b>CLEARED</span>
                        <span class="m-sub">tasks finished</span>
                    </button>
                    <button type="button" class="medal m-active" @click="go('tasks')">
                        <span class="c-burst" style="--c: #ff8a3d" />
                        <span class="m-text"><b>{{ nActive }}</b>ACTIVE</span>
                        <span class="m-sub">tasks in progress</span>
                    </button>
                </div>
            </header>

            <div v-if="loadingAll" class="loading">
                <span class="loading-burst"><span class="c-burst" style="--c: #ffd23f" /></span>
                <span class="c-font loading-text">Measuring everyone's power…</span>
            </div>

            <template v-else>
                <!-- The team bows to the day's No.1 -->
                <WorshipScene v-if="champion" :champion="champion" :followers="rest" class="scene" @open="open" />

                <!-- Champion spotlight -->
                <section v-if="champion" class="champion" @click="open(champion)">
                    <span class="spot" aria-hidden="true" />
                    <span class="flash" aria-hidden="true" />
                    <div class="champ-photo">
                        <v-img :src="champion.photo" :alt="champion.name" cover class="champ-img" />
                        <span class="c-dots" aria-hidden="true" />
                    </div>
                    <div class="champ-info">
                        <span class="c-tag champ-tag">★ {{ day.isToday ? "TODAY'S" : "THE DAY'S" }} STRONGEST HERO</span>
                        <h2 class="champ-name c-font">{{ champion.name }}</h2>
                        <div class="champ-title">{{ champion.title }} · {{ champion.employee_code }}</div>
                        <div class="champ-stats">
                            <span class="chip c-commit"><b>{{ champion.ok ? champion.commits : '?' }}</b> commits</span>
                            <span class="chip c-cleared"><b>{{ champion.task?.finished_today ?? 0 }}</b> cleared</span>
                            <span class="chip" :class="`c-${attendanceLine(champion).cls}`">{{ attendanceLine(champion).text }}</span>
                        </div>
                    </div>
                    <div class="champ-rank">
                        <RankBadge :rank="champion.rank" :size="150" :delay="500" />
                        <div class="power c-font">POWER <b>{{ champPower }}</b></div>
                        <div class="rank-label c-font">{{ champion.rank.label.toUpperCase() }} CLASS</div>
                    </div>
                </section>

                <!-- Rank distribution -->
                <section class="ladder">
                    <div
                        v-for="(r, i) in [...RANKS].reverse()"
                        :key="r.name"
                        class="rung"
                        :class="{ empty: !rankCounts[r.name] }"
                        :style="{ '--c': r.color, '--d': `${200 + i * 60}ms` }"
                    >
                        <span class="rung-name c-font">{{ r.name }}</span>
                        <span class="rung-count">{{ rankCounts[r.name] }}</span>
                    </div>
                </section>

                <!-- Leaderboard -->
                <section class="board">
                    <div class="board-head">
                        <span class="c-tag">THE RANKINGS</span>
                    </div>
                    <div class="rows">
                        <button
                            v-for="(p, i) in rest"
                            :key="p.key"
                            type="button"
                            class="row c-panel"
                            :style="{ '--c': p.rank.color, '--d': `${300 + i * 70}ms`, '--w': `${p.power}%` }"
                            @click="open(p)"
                        >
                            <span class="pos c-font">{{ i + (champion ? 2 : 1) }}</span>
                            <RankBadge :rank="p.rank" :size="52" :delay="500 + i * 70" />
                            <span class="r-photo">
                                <v-img :src="p.photo" :alt="p.name" cover />
                            </span>
                            <span class="r-who">
                                <span class="r-name c-font">{{ p.name }}</span>
                                <span class="r-meter"><span class="r-fill" /></span>
                            </span>
                            <span class="r-power c-font">{{ p.power }}</span>
                            <span class="r-stats">
                                <span class="chip c-commit"><b>{{ p.ok ? p.commits : '?' }}</b> commits</span>
                                <span class="chip c-cleared"><b>{{ p.task?.finished_today ?? 0 }}</b> cleared</span>
                                <span class="chip" :class="`c-${attendanceLine(p).cls}`">{{ attendanceLine(p).text }}</span>
                            </span>
                        </button>
                    </div>
                </section>

                <!-- Alerts + how it works -->
                <section class="footer-panels">
                    <div class="c-panel alerts">
                        <span class="c-tag panel-tag" style="background: #e3262b">NEEDS ATTENTION</span>
                        <div v-if="!attention.length" class="all-good c-font">All clear! Nothing to flag.</div>
                        <button v-for="a in attention" :key="a.m.key" type="button" class="alert" :class="`a-${a.tone}`" @click="open(a.m)">
                            <span class="a-name c-font">{{ a.m.name }}</span>
                            <span class="a-text">{{ a.text }}</span>
                        </button>
                    </div>
                    <div class="c-panel how">
                        <span class="c-tag panel-tag" style="background: #7c3aed">HOW POWER WORKS</span>
                        <p>
                            Power (0–100) mixes <b>commits {{ WEIGHTS.commits }}%</b>, <b>tasks cleared {{ WEIGHTS.tasks }}%</b> and
                            <b>attendance {{ WEIGHTS.attendance }}%</b>, each compared with the team's best that day. Missing data
                            (GitLab down, day off) is left out instead of counting as zero.
                        </p>
                        <p class="ex-rule">
                            <b>Transcendent</b> is above SSS and isn't about power: push <b>{{ TRANSCENDENT_RULE.commits }}+ commits</b> and clear
                            <b>{{ TRANSCENDENT_RULE.tasks }}+ tasks</b> on the same day.
                        </p>
                        <div class="scale">
                            <span v-for="r in RANKS" :key="r.name" class="scale-item" :class="{ wide: r.special }">
                                <RankBadge :rank="r" :size="34" />
                                <small>{{ r.special ? `c + t` : `${r.min}+` }}</small>
                            </span>
                        </div>
                    </div>
                </section>
            </template>
        </div>
    </PageBackdrop>
</template>

<style scoped>
/* ---- Masthead ---- */
.masthead {
    position: relative;
    text-align: center;
    margin-bottom: 30px;
}
.issue {
    display: inline-block;
    padding: 2px 14px;
    font-size: 0.95rem;
    color: #1a1033;
    background: #ffd23f;
    border: 3px solid #111;
    transform: skew(-10deg);
    animation: c-pop 0.4s ease both;
}
.logo {
    margin: 10px 0 18px;
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 0.9;
}
.logo-top,
.logo-sub {
    font-size: clamp(1rem, 2vw, 1.4rem);
    letter-spacing: 0.3em;
    color: #ffe9a8;
    text-shadow: 0 0 12px rgba(255, 200, 80, 0.6);
}
.logo-main {
    font-size: clamp(4rem, 11vw, 8.5rem);
    letter-spacing: 0.05em;
    background: linear-gradient(180deg, #fff6c9 0%, #ffd23f 45%, #e08a00 55%, #ffd23f 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    -webkit-text-stroke: 3px #111;
    filter: drop-shadow(6px 6px 0 #111) drop-shadow(0 0 28px rgba(255, 190, 60, 0.55));
    animation: logo-in 0.8s cubic-bezier(0.25, 1.6, 0.45, 1) 0.1s both;
}
.medals {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px 22px;
}
.medal {
    position: relative;
    width: 150px;
    height: 150px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    color: #111;
    animation: c-pop 0.5s cubic-bezier(0.3, 1.8, 0.5, 1) both;
    transition: transform 0.15s ease;
}
.medal:hover {
    transform: scale(1.08) rotate(-4deg);
}
.m-present {
    animation-delay: 0.1s;
}
.m-cleared {
    animation-delay: 0.2s;
}
.m-active {
    animation-delay: 0.3s;
}
.m-text {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.95rem;
    letter-spacing: 0.08em;
    line-height: 0.9;
    transform: rotate(-6deg);
}
.m-text b {
    font-weight: 400;
    font-size: 2.6rem;
    color: #fff;
    -webkit-text-stroke: 1.5px #111;
    text-shadow: 3px 3px 0 #111;
}
.m-sub {
    position: relative;
    max-width: 64%;
    text-align: center;
    line-height: 1.1;
    margin-top: 2px;
    font-size: 0.68rem;
    font-weight: 700;
    transform: rotate(-6deg);
}

.loading {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    padding: 50px 0;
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

/* ---- Worship scene ---- */
.scene {
    max-width: 1100px;
    margin: -6px auto 18px;
}
/* ---- Champion ---- */
.champion {
    position: relative;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 26px;
    margin: 0 auto 34px;
    max-width: 1100px;
    padding: 22px 28px;
    color: #111;
    background:
        repeating-conic-gradient(from 0deg at 82% 50%, rgba(255, 190, 0, 0.16) 0 5deg, transparent 5deg 14deg),
        linear-gradient(135deg, #fffaf0, #fff1c2);
    border: 5px solid #111;
    box-shadow:
        10px 10px 0 #111,
        0 0 60px rgba(255, 200, 80, 0.45);
    cursor: pointer;
    overflow: hidden;
    animation: c-smash 0.7s cubic-bezier(0.25, 1.5, 0.45, 1) 0.35s both;
}
.spot {
    position: absolute;
    left: 50%;
    top: -60%;
    width: 60%;
    height: 220%;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.6), transparent 70%);
    transform: translateX(-50%) rotate(18deg);
    pointer-events: none;
}
.flash {
    position: absolute;
    inset: 0;
    background: #fff;
    opacity: 0;
    pointer-events: none;
    animation: flash 0.6s ease-out 0.9s both;
}
.champ-photo {
    position: relative;
    width: 190px;
    height: 190px;
    border: 5px solid #111;
    box-shadow: 6px 6px 0 #111;
    overflow: hidden;
    transform: rotate(-3deg);
    background: #ddd;
}
.champ-img {
    width: 100%;
    height: 100%;
}
.champ-info {
    position: relative;
    min-width: 0;
}
.champ-tag {
    font-size: 1.05rem;
    color: #111;
    background: #ffd23f;
    border: 2px solid #111;
}
.champ-name {
    margin: 8px 0 0;
    font-size: clamp(2.4rem, 5vw, 4rem);
    line-height: 0.95;
    color: #fff;
    -webkit-text-stroke: 2px #111;
    text-shadow: 5px 5px 0 #111;
}
.champ-title {
    margin-top: 6px;
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    opacity: 0.65;
}
.champ-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 14px;
}
.champ-rank {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
}
.power {
    font-size: 1.2rem;
    letter-spacing: 0.1em;
}
.power b {
    font-weight: 400;
    font-size: 2.4rem;
    color: #ff4fd8;
    -webkit-text-stroke: 1.5px #111;
    text-shadow: 3px 3px 0 #111;
}
.rank-label {
    padding: 0 10px;
    font-size: 0.95rem;
    color: #fff;
    background: #111;
}

/* ---- Rank ladder ---- */
.ladder {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin-bottom: 28px;
}
.rung {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 12px 4px 10px;
    background: rgba(255, 255, 255, 0.08);
    border: 2px solid var(--c);
    box-shadow: 0 0 12px color-mix(in srgb, var(--c) 50%, transparent);
    animation: c-pop 0.4s ease var(--d) both;
}
.rung.empty {
    opacity: 0.35;
    box-shadow: none;
}
.rung-name {
    font-size: 1.3rem;
    color: var(--c);
    text-shadow: 0 0 8px color-mix(in srgb, var(--c) 70%, transparent);
}
.rung-count {
    font-weight: 700;
}

/* ---- Leaderboard ---- */
.board {
    max-width: 1100px;
    margin: 0 auto 34px;
}
.board-head {
    margin-bottom: 14px;
}
.board-head .c-tag {
    font-size: 1.4rem;
    color: #111;
    background: #ffd23f;
    border: 2px solid #111;
}
.rows {
    display: flex;
    flex-direction: column;
    gap: 14px;
}
.row {
    display: grid;
    color: #111;
    grid-template-columns: 34px 52px 52px minmax(140px, 1fr) 52px auto;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 10px 14px;
    text-align: left;
    cursor: pointer;
    border-left: 10px solid var(--c);
    animation: slide 0.5s cubic-bezier(0.25, 1.4, 0.45, 1) var(--d) both;
    transition:
        transform 0.15s ease,
        box-shadow 0.15s ease;
}
.row:hover {
    transform: translate(-3px, -3px);
    box-shadow:
        10px 10px 0 #111,
        0 0 20px color-mix(in srgb, var(--c) 60%, transparent);
}
.pos {
    font-size: 1.8rem;
    text-align: center;
}
.r-photo {
    width: 52px;
    height: 52px;
    border: 3px solid #111;
    overflow: hidden;
    background: #ddd;
}
.r-who {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
}
.r-name {
    font-size: 1.45rem;
    line-height: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.r-meter {
    height: 12px;
    border: 2.5px solid #111;
    background: #eee;
    overflow: hidden;
}
.r-fill {
    display: block;
    width: var(--w);
    height: 100%;
    background: repeating-linear-gradient(-45deg, var(--c) 0 7px, color-mix(in srgb, var(--c) 70%, #fff) 7px 14px);
    transform-origin: left;
    animation:
        c-grow-x 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) calc(var(--d) + 0.3s) both,
        c-stripes 0.9s linear infinite;
}
.r-power {
    font-size: 2rem;
    text-align: center;
    color: var(--c);
    -webkit-text-stroke: 1.2px #111;
}
.r-stats {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 6px;
    max-width: 320px;
}
.chip {
    padding: 2px 8px;
    font-size: 0.75rem;
    font-weight: 700;
    color: #111;
    border: 2px solid #111;
    white-space: nowrap;
}
.chip b {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-weight: 400;
    font-size: 1rem;
}
.c-commit {
    background: #fff1a8;
}
.c-cleared {
    background: #cfe3ff;
}
.c-green {
    background: #bff0cf;
}
.c-amber {
    background: #ffe0b0;
}
.c-red {
    color: #fff;
    background: #e3262b;
}
.c-grey {
    background: #e2e2e2;
}

/* ---- Footer panels ---- */
.footer-panels {
    display: grid;
    grid-template-columns: 1fr 1.3fr;
    gap: 26px;
    max-width: 1100px;
    margin: 0 auto;
}
.alerts,
.how {
    position: relative;
    color: #111;
    padding: 28px 16px 14px;
    animation: c-smash 0.5s cubic-bezier(0.25, 1.6, 0.45, 1) 0.8s both;
}
.panel-tag {
    position: absolute;
    top: -14px;
    left: 14px;
    font-size: 1.1rem;
}
.all-good {
    font-size: 1.3rem;
    color: #2bb35a;
}
.alert {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    width: 100%;
    margin-bottom: 6px;
    padding: 4px 10px;
    color: #111;
    text-align: left;
    border: 2.5px solid #111;
}
.a-red {
    background: #ffd2d2;
}
.a-amber {
    background: #fff0c9;
}
.a-name {
    font-size: 1.1rem;
}
.a-text {
    font-size: 0.8rem;
    font-weight: 700;
}
.how p {
    margin: 0 0 12px;
    font-size: 0.88rem;
    line-height: 1.5;
}
.scale {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
}
.scale-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
}
.scale-item.wide {
    padding: 0 26px;
}
.scale-item small {
    font-weight: 700;
    font-size: 0.68rem;
    white-space: nowrap;
}
.ex-rule {
    padding: 6px 10px;
    color: #fff;
    background: linear-gradient(90deg, #1a0006, #6b0014);
    border: 2.5px solid #111;
    box-shadow: 3px 3px 0 #111;
}
.ex-rule b {
    color: #ffd23f;
}

@keyframes logo-in {
    0% {
        opacity: 0;
        transform: scale(2.2) rotate(-6deg);
    }
    70% {
        opacity: 1;
        transform: scale(0.95) rotate(1deg);
    }
    100% {
        transform: none;
    }
}
@keyframes flash {
    0% {
        opacity: 0.9;
    }
    100% {
        opacity: 0;
    }
}
@keyframes slide {
    from {
        opacity: 0;
        transform: translateX(-60px) skewX(-8deg);
    }
    to {
        opacity: 1;
        transform: none;
    }
}
@media (max-width: 960px) {
    .champion {
        grid-template-columns: 1fr;
        justify-items: center;
        text-align: center;
    }
    .champ-stats {
        justify-content: center;
    }
    .row {
        grid-template-columns: 30px 46px 46px minmax(0, 1fr) 46px;
    }
    .r-stats {
        grid-column: 1 / -1;
        justify-content: flex-start;
        max-width: none;
    }
    .footer-panels {
        grid-template-columns: 1fr;
    }
}
@media (max-width: 600px) {
    .medal {
        width: 120px;
        height: 120px;
    }
    .champ-photo {
        width: 140px;
        height: 140px;
    }
    .row {
        grid-template-columns: 26px 44px minmax(0, 1fr) 40px;
        gap: 10px;
    }
    .r-photo {
        display: none;
    }
}
</style>
