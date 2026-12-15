import { createRouter, createWebHistory } from 'vue-router';
import { BASE_PATH } from './basePath';

// Old app tabs (?tab=...) → new pages.
const OLD_TABS = { team: 'commits', individual: 'commits', tasks: 'tasks', teamTask: 'tasks', attendance: 'attendance' };

export const NAV = [
    { name: 'overview', title: 'Overview', icon: 'mdi-view-dashboard-outline' },
    { name: 'commits', title: 'Commits', icon: 'mdi-source-commit' },
    { name: 'tasks', title: 'Tasks', icon: 'mdi-format-list-checks' },
    { name: 'attendance', title: 'Attendance', icon: 'mdi-account-check-outline' },
];

export default createRouter({
    history: createWebHistory(`${BASE_PATH}/`),
    scrollBehavior: () => ({ top: 0 }),
    routes: [
        {
            path: '/',
            name: 'overview',
            component: () => import('./pages/OverviewPage.vue'),
            meta: { title: 'Overview' },
            beforeEnter: (to) => {
                const target = OLD_TABS[to.query.tab];
                return target ? { name: target, query: { ...to.query, tab: undefined } } : true;
            },
        },
        { path: '/commits', name: 'commits', component: () => import('./pages/CommitsPage.vue'), meta: { title: 'Commits' } },
        { path: '/tasks', name: 'tasks', component: () => import('./pages/TasksPage.vue'), meta: { title: 'Tasks' } },
        { path: '/attendance', name: 'attendance', component: () => import('./pages/AttendancePage.vue'), meta: { title: 'Attendance' } },
        {
            path: '/members/:id',
            name: 'member',
            component: () => import('./pages/MemberPage.vue'),
            meta: { title: 'Team member', parent: 'commits' },
            props: true,
        },
        // Hidden game: not in NAV, no link anywhere; only opens by typing /puzzlearrow.
        { path: '/puzzlearrow', name: 'puzzlearrow', component: () => import('./pages/PuzzleArrowPage.vue'), meta: { title: 'Puzzle Arrow' } },
        // Hidden card games against the computer, same rule: only by typing the address.
        { path: '/win', name: 'tongits', component: () => import('./pages/TongitsPage.vue'), meta: { title: 'Tong-its' } },
        { path: '/2per', name: 'pusoy', component: () => import('./pages/PusoyPage.vue'), meta: { title: 'Pusoy' } },
        { path: '/one', name: 'uno', component: () => import('./pages/ColorClashPage.vue'), meta: { title: 'Color Clash' } },
        { path: '/TEAMC2', redirect: '/' },
        { path: '/:pathMatch(.*)*', redirect: '/' },
    ],
});
