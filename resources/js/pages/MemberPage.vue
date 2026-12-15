<script setup>
import { computed, ref, watch } from 'vue';
import { useDay } from '@/stores/day';
import { addDays, longDate, mediumDate, shortDate } from '@/dates';
import { commitStats } from '@/stats';
import MemberAvatar from '@/components/MemberAvatar.vue';
import CommitCalendar from '@/components/CommitCalendar.vue';
import AttendanceChip from '@/components/AttendanceChip.vue';
import TaskBar from '@/components/TaskBar.vue';
import ErrorState from '@/components/ErrorState.vue';

const props = defineProps({ id: { type: String, required: true } });
const day = useDay();
const range = ref(30);
const membersError = ref('');

async function loadMembers() {
    membersError.value = '';
    try {
        await day.loadMembers();
    } catch {
        membersError.value = 'Could not load the team list.';
    }
}
loadMembers();

const member = computed(() => day.members.find((m) => m.key === props.id) || null);
const calendar = computed(() => day.calendars[props.id] || null);
const calendarError = computed(() => day.calendarErrors[props.id] || '');

watch(() => [props.id, day.version], () => day.loadCalendar(props.id), { immediate: true });
watch(() => [day.date, day.version], () => {
    day.load('attendance');
    day.load('tasks');
}, { immediate: true });

const stats = computed(() => commitStats(calendar.value || {}, day.today));
const statCards = computed(() => [
    { label: 'Commits (year)', value: stats.value.totalCommits, icon: 'mdi-source-commit', color: 'primary' },
    { label: 'Active days', value: stats.value.activeDays, icon: 'mdi-calendar-check', color: 'success' },
    { label: 'Longest streak', value: stats.value.longestStreak, icon: 'mdi-fire', color: 'warning', unit: 'days' },
    { label: 'Current streak', value: stats.value.currentStreak, icon: 'mdi-lightning-bolt', color: 'info', unit: 'days' },
]);

// The chosen day for this person.
const commitsOnDay = computed(() => (calendar.value ? calendar.value[day.date] || 0 : null));
const attendance = computed(() => day.current.attendance?.members.find((m) => m.key === props.id) || null);
const task = computed(() => day.current.tasks?.rows.find((r) => r.employee_code === member.value?.employee_code) || null);

// Commit days in the chosen range, ending on the chosen day.
const history = computed(() => {
    if (!calendar.value) return [];
    const from = addDays(day.date, -(range.value - 1));
    return Object.entries(calendar.value)
        .filter(([d, n]) => n > 0 && d >= from && d <= day.date)
        .sort(([a], [b]) => (a < b ? 1 : -1))
        .map(([d, n]) => ({ date: d, count: n }));
});
const rangeTotal = computed(() => history.value.reduce((s, h) => s + h.count, 0));
const rangeMax = computed(() => Math.max(1, ...history.value.map((h) => h.count)));
const backTo = computed(() => ({ name: 'commits', query: day.isToday ? {} : { date: day.date } }));
</script>

<template>
    <div>
        <v-btn variant="text" prepend-icon="mdi-arrow-left" class="mb-3 ml-n2" :to="backTo">Commits</v-btn>

        <ErrorState v-if="membersError" :message="membersError" @retry="loadMembers" />

        <v-card v-else-if="day.members.length && !member" class="pa-8 text-center">
            <v-icon size="40" class="muted">mdi-account-question-outline</v-icon>
            <div class="text-h6 mt-2">No team member called “{{ props.id }}”</div>
        </v-card>

        <template v-else-if="member">
            <v-card class="pa-5 mb-5 hero">
                <div class="d-flex flex-wrap align-center ga-5">
                    <MemberAvatar :photo="member.photo" :name="member.name" :size="88" />
                    <div class="flex-grow-1">
                        <div class="text-h4 font-weight-bold">{{ member.name }}</div>
                        <div class="muted">{{ member.title }} · Employee {{ member.employee_code }}</div>
                    </div>
                    <div class="day-box">
                        <div class="section-title mb-2">{{ day.isToday ? 'Today' : mediumDate(day.date) }}</div>
                        <div class="d-flex flex-wrap align-center ga-2">
                            <v-chip
                                v-if="commitsOnDay !== null"
                                :color="commitsOnDay ? 'success' : undefined"
                                variant="tonal"
                                prepend-icon="mdi-source-commit"
                                size="small"
                            >
                                {{ commitsOnDay }} {{ commitsOnDay === 1 ? 'commit' : 'commits' }}
                            </v-chip>
                            <AttendanceChip v-if="attendance" :absent="attendance.absent" :off="attendance.off" :leave="attendance.record.leave_description || ''" :time-in="attendance.record.time_in || ''" :failed="!attendance.ok" />
                        </div>
                        <TaskBar v-if="task" class="mt-3" :not-yet="task.not_yet" :ongoing="task.ongoing" :finished="task.finished_today" />
                        <div v-else-if="day.current.tasks" class="text-caption muted mt-2">Not on the task list this day</div>
                    </div>
                </div>
            </v-card>

            <ErrorState v-if="calendarError" :message="calendarError" @retry="day.loadCalendar(props.id, true)" />

            <v-skeleton-loader v-else-if="!calendar" type="card, card" />

            <template v-else>
                <v-row class="mb-1">
                    <v-col v-for="s in statCards" :key="s.label" cols="6" md="3">
                        <v-card class="pa-4 fill-height">
                            <div class="d-flex align-center justify-space-between">
                                <div class="section-title">{{ s.label }}</div>
                                <v-icon :color="s.color" size="20">{{ s.icon }}</v-icon>
                            </div>
                            <div class="text-h4 font-weight-bold mt-1">
                                {{ s.value }}<span v-if="s.unit" class="text-body-1 muted"> {{ s.unit }}</span>
                            </div>
                        </v-card>
                    </v-col>
                </v-row>

                <div class="section-title mb-2 mt-2">Past year · click a day to view it</div>
                <v-card class="pa-4 mb-5">
                    <CommitCalendar :calendar="calendar" :today="day.today" :selected="day.date" @select="day.setDate($event)" />
                </v-card>

                <div class="d-flex flex-wrap align-center justify-space-between ga-2 mb-2">
                    <div class="section-title">
                        Activity · {{ rangeTotal }} commits on {{ history.length }} days up to {{ shortDate(day.date) }}
                    </div>
                    <v-btn-toggle v-model="range" mandatory density="compact" variant="outlined" divided rounded="lg" color="primary">
                        <v-btn :value="7">7 days</v-btn>
                        <v-btn :value="30">30 days</v-btn>
                        <v-btn :value="90">90 days</v-btn>
                    </v-btn-toggle>
                </div>
                <v-card>
                    <div v-if="!history.length" class="pa-6 text-center muted">No commits in this period.</div>
                    <v-list v-else density="compact" class="py-1">
                        <v-list-item v-for="h in history" :key="h.date" :active="h.date === day.date" color="primary" @click="day.setDate(h.date)">
                            <div class="hist-row">
                                <div class="text-body-2">{{ longDate(h.date) }}</div>
                                <div class="hist-track">
                                    <div class="hist-bar" :style="{ width: `${(h.count / rangeMax) * 100}%` }" />
                                </div>
                                <div class="text-body-2 font-weight-bold text-right">{{ h.count }}</div>
                            </div>
                        </v-list-item>
                    </v-list>
                </v-card>
            </template>
        </template>

        <v-skeleton-loader v-else type="card, card" />
    </div>
</template>

<style scoped>
.hero {
    background: linear-gradient(120deg, rgba(var(--v-theme-primary), 0.1), rgba(var(--v-theme-secondary), 0.06)) !important;
}
.day-box {
    min-width: 220px;
}
.hist-row {
    display: grid;
    grid-template-columns: minmax(170px, 240px) 1fr 32px;
    align-items: center;
    gap: 12px;
}
.hist-track {
    height: 8px;
    border-radius: 4px;
    background: rgba(var(--v-theme-on-surface), 0.06);
    overflow: hidden;
}
.hist-bar {
    height: 100%;
    border-radius: 4px;
    background: rgb(var(--v-theme-success));
}
@media (max-width: 599px) {
    .hist-row {
        grid-template-columns: 1fr 60px 28px;
    }
}
</style>
