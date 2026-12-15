<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useRoute, useRouter } from 'vue-router';
import { useDisplay, useTheme } from 'vuetify';
import { NAV } from './router';
import { THEME_KEY } from './plugins/vuetify';
import { useNotify } from './stores/notify';
import { useDay } from './stores/day';
import { isISODate } from './dates';
import DateBar from './components/DateBar.vue';
import api from './api';

const { show, text, color, timeout } = storeToRefs(useNotify());
const day = useDay();
const route = useRoute();
const router = useRouter();
const theme = useTheme();
const { mdAndUp, lgAndUp, smAndDown } = useDisplay();

const isDark = computed(() => theme.global.current.value.dark);

function toggleTheme() {
    const next = isDark.value ? 'aurora' : 'nebula';
    theme.global.name.value = next;
    try {
        localStorage.setItem(THEME_KEY, next);
    } catch {
        /* private window: theme just isn't remembered */
    }
}

// Keep the chosen day in the address (?date=) so a link or refresh shows the same day.
watch(
    () => route.query.date,
    (q) => {
        if (isISODate(q) && q !== day.date) day.setDate(q);
    },
    { immediate: true },
);
watch(
    () => day.date,
    (d) => {
        const want = day.isToday ? undefined : d;
        if (route.query.date !== want) router.replace({ query: { ...route.query, date: want } });
    },
);

// Is the team data server up? Checked on load, on refresh, and every minute.
const dataServer = ref(null);
async function checkStatus() {
    try {
        dataServer.value = (await api.get('/status', { silent: true })).data.data_server;
    } catch {
        /* this app itself is unreachable; requests will say so */
    }
}
const serverHost = computed(() => (dataServer.value?.url || '').replace(/^https?:\/\//, ''));
watch(() => day.version, checkStatus, { immediate: true });
let statusTimer;
onMounted(() => (statusTimer = setInterval(checkStatus, 60000)));
onUnmounted(() => clearInterval(statusTimer));
watch(
    () => dataServer.value?.up,
    (up, was) => {
        // It came back: reload the day so the pages fill in.
        if (up && was === false) day.refresh();
    },
);

const dateQuery = computed(() => (day.isToday ? {} : { date: day.date }));
const navItems = computed(() => NAV.map((n) => ({ ...n, to: { name: n.name, query: dateQuery.value } })));
const activeNav = computed(() => route.meta.parent || route.name);
</script>

<template>
    <v-app>
        <v-app-bar flat border="b" :density="smAndDown ? 'compact' : 'comfortable'">
            <div class="d-flex align-center ga-3 pl-4 pr-2">
                <v-avatar color="primary" variant="tonal" rounded="lg" size="38">
                    <v-icon>mdi-radar</v-icon>
                </v-avatar>
                <div class="brand">
                    <div class="text-subtitle-1 font-weight-bold">Team C2</div>
                    <div class="text-caption text-medium-emphasis">Monitoring</div>
                </div>
            </div>

            <nav v-if="mdAndUp" class="d-flex align-center ga-1 ml-4">
                <template v-for="n in navItems" :key="n.name">
                    <!-- Wide screens: icon and name. Medium screens: icon only, name on hover. -->
                    <v-btn
                        v-if="lgAndUp"
                        :to="n.to"
                        :active="activeNav === n.name"
                        :prepend-icon="n.icon"
                        :variant="activeNav === n.name ? 'tonal' : 'text'"
                        :color="activeNav === n.name ? 'primary' : undefined"
                        rounded="lg"
                        class="nav-btn"
                        :text="n.title"
                    />
                    <v-btn
                        v-else
                        :to="n.to"
                        :active="activeNav === n.name"
                        :icon="n.icon"
                        :title="n.title"
                        :variant="activeNav === n.name ? 'tonal' : 'text'"
                        :color="activeNav === n.name ? 'primary' : undefined"
                        rounded="lg"
                    />
                </template>
            </nav>

            <v-spacer />

            <DateBar v-if="mdAndUp" class="mr-2" />
            <v-btn
                icon="mdi-refresh"
                variant="text"
                :loading="day.busy"
                title="Reload this day from the servers"
                @click="day.refresh()"
            />
            <v-btn
                :icon="isDark ? 'mdi-weather-sunny' : 'mdi-weather-night'"
                variant="text"
                class="mr-2"
                :title="isDark ? 'Light mode' : 'Dark mode'"
                @click="toggleTheme"
            />

            <template v-if="smAndDown" #extension>
                <DateBar class="mx-auto" compact />
            </template>
        </v-app-bar>

        <v-main>
            <div class="page-wrap">
                <v-alert
                    v-if="dataServer && !dataServer.up"
                    type="error"
                    variant="tonal"
                    icon="mdi-server-off"
                    class="mb-5"
                    title="The team data server is down"
                >
                    Nothing is answering at <b>{{ serverHost }}</b>, so commits and attendance can't be loaded.
                    <template v-if="dataServer.tasks_fallback">Tasks are still shown, read straight from SysDevRequest.</template>
                    Ask whoever runs that server to start it again; this page fills in by itself once it's back.
                </v-alert>
                <router-view v-slot="{ Component }">
                    <v-fade-transition mode="out-in">
                        <component :is="Component" :key="route.name" />
                    </v-fade-transition>
                </router-view>
            </div>
        </v-main>

        <v-bottom-navigation v-if="smAndDown" grow color="primary" :model-value="activeNav">
            <v-btn v-for="n in navItems" :key="n.name" :value="n.name" :to="n.to">
                <v-icon>{{ n.icon }}</v-icon>
                <span>{{ n.title }}</span>
            </v-btn>
        </v-bottom-navigation>

        <v-snackbar v-model="show" :color="color" :timeout="timeout" location="bottom right">
            {{ text }}
            <template #actions>
                <v-btn variant="text" icon="mdi-close" @click="show = false" />
            </template>
        </v-snackbar>
    </v-app>
</template>

<style>
.page-wrap {
    max-width: 1280px;
    margin: 0 auto;
    padding: 24px;
}
@media (max-width: 600px) {
    .page-wrap {
        padding: 16px;
    }
}
.nav-btn {
    letter-spacing: 0.02em;
}
.brand {
    line-height: 1.2;
}
.muted {
    color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.section-title {
    font-size: 0.78rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
</style>
