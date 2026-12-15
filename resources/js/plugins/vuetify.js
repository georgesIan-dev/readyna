import '@mdi/font/css/materialdesignicons.css';
import 'vuetify/styles';
import { createVuetify } from 'vuetify';

// Same two looks as StopCheck v5: "aurora" (light) and "nebula" (dark). Remembered per browser.
export const THEME_KEY = 'tc2.theme';

function savedTheme() {
    try {
        const t = localStorage.getItem(THEME_KEY);
        if (t === 'aurora' || t === 'nebula') return t;
        return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'nebula' : 'aurora';
    } catch {
        return 'aurora';
    }
}

export default createVuetify({
    theme: {
        defaultTheme: savedTheme(),
        themes: {
            aurora: {
                dark: false,
                colors: {
                    primary: '#0284c7',
                    secondary: '#7c3aed',
                    background: '#f3f6fc',
                    surface: '#ffffff',
                    'surface-variant': '#e7edf8',
                    success: '#059669',
                    warning: '#d97706',
                    error: '#e11d48',
                    info: '#2563eb',
                    ongoing: '#2563eb',
                    notyet: '#d97706',
                    done: '#059669',
                },
                variables: { 'border-color': '#334155', 'border-opacity': 0.1 },
            },
            nebula: {
                dark: true,
                colors: {
                    primary: '#38bdf8',
                    secondary: '#a78bfa',
                    background: '#070b17',
                    surface: '#0f1629',
                    'surface-variant': '#1c2742',
                    'on-surface-variant': '#cbd5f5',
                    success: '#34d399',
                    warning: '#fbbf24',
                    error: '#fb7185',
                    info: '#60a5fa',
                    ongoing: '#60a5fa',
                    notyet: '#fbbf24',
                    done: '#34d399',
                },
                variables: { 'border-color': '#7dd3fc', 'border-opacity': 0.14 },
            },
        },
    },
    defaults: {
        VBtn: { variant: 'flat', rounded: 'lg', class: 'text-none' },
        VChip: { rounded: 'lg' },
        VCard: { rounded: 'xl', variant: 'flat', border: true },
        VTextField: { variant: 'outlined', density: 'compact', hideDetails: 'auto', rounded: 'lg' },
        VSelect: { variant: 'outlined', density: 'compact', hideDetails: 'auto', rounded: 'lg' },
    },
});
