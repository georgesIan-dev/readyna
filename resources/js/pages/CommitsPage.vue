<script setup>
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import '@fontsource/bangers/400.css';
import { useDay } from '@/stores/day';
import { longDate, shortDate } from '@/dates';
import ErrorState from '@/components/ErrorState.vue';
import PageBackdrop from '@/components/PageBackdrop.vue';
import HeroPanel from '@/components/hero/HeroPanel.vue';
import { useCountUp } from '@/composables/useCountUp';

const day = useDay();
const router = useRouter();
const sort = ref('commits');

const load = (force = false) => day.load('commits', force);
watch(() => [day.date, day.version], () => load(), { immediate: true });

const members = computed(() => day.current.commits?.members || []);
const week = (m) => m.recent.reduce((s, r) => s + r.commits, 0);
// Most commits first; people we couldn't load go last.
const ranked = computed(() =>
    [...members.value].sort((a, b) => b.ok - a.ok || (b.commits ?? -1) - (a.commits ?? -1) || week(b) - week(a) || a.name.localeCompare(b.name)),
);
const rankOf = computed(() => Object.fromEntries(ranked.value.map((m, i) => [m.key, i + 1])));

// The podium shows the top 3 who committed (No.2, No.1, No.3 left to right).
const podium = computed(() => (sort.value === 'commits' ? ranked.value.filter((m) => m.ok && m.commits > 0).slice(0, 3) : []));
const podiumOrder = computed(() => {
    const [a, b, c] = podium.value;
    return [b, a, c].filter(Boolean);
});
const rest = computed(() => {
    if (sort.value === 'name') return [...members.value].sort((a, b) => a.name.localeCompare(b.name));
    const top = new Set(podium.value.map((m) => m.key));
    return ranked.value.filter((m) => !top.has(m.key));
});

const summary = computed(() => {
    const ok = members.value.filter((m) => m.ok);
    return {
        committed: ok.filter((m) => m.commits > 0).length,
        total: members.value.length,
        commits: ok.reduce((s, m) => s + m.commits, 0),
        week: ok.reduce((s, m) => s + week(m), 0),
        failed: members.value.length - ok.length,
    };
});
const weekStart = computed(() => members.value.find((m) => m.ok)?.recent[0]?.date);
const total = useCountUp(() => summary.value.commits, 1100);
const totalWeek = useCountUp(() => summary.value.week, 1300);

function open(m) {
    router.push({ name: 'member', params: { id: m.key }, query: day.isToday ? {} : { date: day.date } });
}
</script>

<template>
    <PageBackdrop kind="manga">
        <div class="d-flex flex-wrap align-center justify-space-between ga-3 mb-4">
            <div>
                <div class="text-h5 font-weight-bold">Commits</div>
                <div class="muted">{{ longDate(day.date) }}</div>
            </div>
            <v-btn-toggle v-model="sort" mandatory density="compact" variant="outlined" divided rounded="lg" color="primary">
                <v-btn value="commits" prepend-icon="mdi-podium">Ranking</v-btn>
                <v-btn value="name" prepend-icon="mdi-sort-alphabetical-ascending">Name</v-btn>
            </v-btn-toggle>
        </div>

        <ErrorState v-if="day.currentErrors.commits && !members.length" :message="day.currentErrors.commits" @retry="load(true)" />

        <div v-else-if="!members.length" class="loading">
            <span class="loading-burst" />
            <span class="loading-text">Calling all heroes…</span>
        </div>

        <template v-else>
            <!-- Title banner -->
            <div class="banner">
                <div class="title-block">
                    <div class="kicker">Team C2 · {{ shortDate(day.date) }}</div>
                    <h2 class="title">COMMIT HERO RANKING</h2>
                </div>
                <div class="big-burst" :title="`${summary.commits} commits this day`">
                    <span class="bb-shape" aria-hidden="true" />
                    <span class="bb-text">
                        <span class="bb-num">{{ total }}</span>
                        <span class="bb-cap">commits {{ day.isToday ? 'today' : 'this day' }}!</span>
                    </span>
                </div>
                <div class="boxes">
                    <div class="box">
                        <b>{{ summary.committed }}/{{ summary.total }}</b>
                        heroes in action
                    </div>
                    <div class="box">
                        <b>{{ totalWeek }}</b>
                        in 7 days{{ weekStart ? ` (since ${shortDate(weekStart)})` : '' }}
                    </div>
                    <div v-if="summary.failed" class="box grey">
                        <b>{{ summary.failed }}</b>
                        offline
                    </div>
                </div>
            </div>

            <!-- Podium -->
            <div v-if="podiumOrder.length" :key="`podium-${day.date}`" class="podium">
                <div v-for="(m, i) in podiumOrder" :key="m.key" class="step" :class="`p${rankOf[m.key]}`">
                    <HeroPanel :member="m" :rank="rankOf[m.key]" :index="i" big @open="open" />
                    <div class="plinth"><span>{{ rankOf[m.key] }}</span></div>
                </div>
            </div>
            <div v-else-if="sort === 'commits'" class="speech">Nobody has pushed yet {{ day.isToday ? 'today' : 'this day' }}. The first commit takes No.1!</div>

            <!-- Everyone else -->
            <div v-if="rest.length" class="section-head">
                <span>{{ sort === 'name' ? 'ALL HEROES' : 'THE REST OF THE ROSTER' }}</span>
            </div>
            <div :key="`${day.date}-${sort}`" class="roster">
                <HeroPanel v-for="(m, i) in rest" :key="m.key" :member="m" :rank="rankOf[m.key]" :index="i + podiumOrder.length" @open="open" />
            </div>

            <div class="legend">
                <span><i class="l-gold" /> KA-BOOM!! = No.1</span>
                <span><i class="l-red" /> BOOM! 6+</span>
                <span><i class="l-orange" /> BAM! 3–5</span>
                <span><i class="l-blue" /> TAP! 1–2</span>
                <span><i class="l-grey" /> zzz… = none yet</span>
                <span>7-day power = commits over the last 7 days</span>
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
    width: 80px;
    height: 80px;
    background: #ffe14d;
    clip-path: polygon(50% 0, 61% 22%, 85% 10%, 78% 36%, 100% 42%, 80% 58%, 94% 82%, 68% 76%, 60% 100%, 47% 80%, 26% 96%, 26% 72%, 2% 74%, 18% 54%, 0 34%, 24% 30%, 18% 6%, 40% 20%);
    filter: drop-shadow(3px 3px 0 #111);
    animation: throb 0.8s ease-in-out infinite;
}
.loading-text {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.6rem;
    letter-spacing: 0.06em;
}

/* Banner */
.banner {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 18px 28px;
    margin-bottom: 30px;
    padding: 16px 22px;
    background: #fff;
    border: 4px solid #111;
    box-shadow: 8px 8px 0 #111;
    transform: rotate(-0.6deg);
    animation: slam 0.5s cubic-bezier(0.25, 1.6, 0.45, 1) both;
}
.kicker {
    display: inline-block;
    padding: 0 8px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1rem;
    letter-spacing: 0.1em;
    color: #fff;
    background: #e3262b;
    transform: skew(-12deg);
}
.title {
    margin: 2px 0 0;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-weight: 400;
    font-size: clamp(2rem, 4.4vw, 3.4rem);
    line-height: 1;
    letter-spacing: 0.04em;
    color: #ffd23f;
    -webkit-text-stroke: 2px #111;
    text-shadow: 4px 4px 0 #111;
}
.big-burst {
    position: relative;
    width: 150px;
    height: 150px;
    display: flex;
    align-items: center;
    justify-content: center;
    animation: burst-in 0.5s cubic-bezier(0.3, 1.8, 0.5, 1) 0.25s both;
}
.bb-shape {
    position: absolute;
    inset: 0;
    background: #e3262b;
    clip-path: polygon(50% 0, 61% 22%, 85% 10%, 78% 36%, 100% 42%, 80% 58%, 94% 82%, 68% 76%, 60% 100%, 47% 80%, 26% 96%, 26% 72%, 2% 74%, 18% 54%, 0 34%, 24% 30%, 18% 6%, 40% 20%);
    filter: drop-shadow(4px 4px 0 #111);
    animation: throb 1.6s ease-in-out 1s infinite;
}
.bb-text {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 0.9;
    transform: rotate(-6deg);
    color: #fff;
}
.bb-num {
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 3.3rem;
    -webkit-text-stroke: 1.5px #111;
    text-shadow: 3px 3px 0 #111;
}
.bb-cap {
    max-width: 96px;
    text-align: center;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 0.9rem;
    letter-spacing: 0.05em;
}
.boxes {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-left: auto;
}
.box {
    padding: 6px 12px;
    font-weight: 600;
    font-size: 0.85rem;
    background: #fff7c9;
    border: 3px solid #111;
    box-shadow: 4px 4px 0 #111;
}
.box b {
    display: block;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-weight: 400;
    font-size: 1.9rem;
    line-height: 1;
    color: #2f6fe4;
    -webkit-text-stroke: 1px #111;
}
.box.grey b {
    color: #8a8a8a;
}

/* Podium */
.podium {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: end;
    gap: 26px;
    max-width: 980px;
    margin: 0 auto 34px;
}
.step {
    display: flex;
    flex-direction: column;
}
.plinth {
    margin-top: 14px;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    border: 4px solid #111;
    box-shadow: 6px 6px 0 #111;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 2.6rem;
    color: #fff;
    -webkit-text-stroke: 1.5px #111;
    transform-origin: bottom;
    animation: rise 0.6s cubic-bezier(0.3, 1.4, 0.5, 1) 0.2s both;
}
.p1 .plinth {
    height: 110px;
    background: linear-gradient(180deg, #ffe36b, #e6a800);
}
.p2 .plinth {
    height: 74px;
    background: linear-gradient(180deg, #f2f4f7, #a9b1bd);
}
.p3 .plinth {
    height: 50px;
    background: linear-gradient(180deg, #f3b989, #b8692c);
}
.speech {
    max-width: 560px;
    margin: 0 auto 34px;
    padding: 14px 20px;
    text-align: center;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.4rem;
    letter-spacing: 0.04em;
    background: #fff;
    border: 4px solid #111;
    border-radius: 30px;
    box-shadow: 6px 6px 0 #111;
}

/* Roster */
.section-head {
    margin-bottom: 16px;
}
.section-head span {
    display: inline-block;
    padding: 2px 14px;
    font-family: 'Bangers', 'Impact', sans-serif;
    font-size: 1.3rem;
    letter-spacing: 0.08em;
    color: #fff;
    background: #111;
    transform: skew(-12deg);
}
.roster {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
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
.l-gold {
    background: #ffd700;
}
.l-red {
    background: #e3262b;
}
.l-orange {
    background: #f07a12;
}
.l-blue {
    background: #2f6fe4;
}
.l-grey {
    background: #bbb;
}

@keyframes slam {
    from {
        opacity: 0;
        transform: rotate(-6deg) scale(1.3);
    }
    to {
        opacity: 1;
        transform: rotate(-0.6deg) scale(1);
    }
}
@keyframes burst-in {
    from {
        opacity: 0;
        transform: scale(0) rotate(-60deg);
    }
    to {
        opacity: 1;
        transform: none;
    }
}
@keyframes throb {
    0%,
    100% {
        transform: scale(1) rotate(0);
    }
    50% {
        transform: scale(1.08) rotate(6deg);
    }
}
@keyframes rise {
    from {
        transform: scaleY(0);
    }
    to {
        transform: scaleY(1);
    }
}
@media (max-width: 760px) {
    .podium {
        grid-template-columns: 1fr;
    }
    .step.p1 {
        order: -1;
    }
    .plinth {
        display: none;
    }
    .boxes {
        margin-left: 0;
    }
}
@media (max-width: 600px) {
    .roster {
        grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
        gap: 22px 16px;
    }
}
@media (prefers-reduced-motion: reduce) {
    .loading-burst,
    .banner,
    .big-burst,
    .bb-shape,
    .plinth {
        animation: none;
    }
}
</style>
