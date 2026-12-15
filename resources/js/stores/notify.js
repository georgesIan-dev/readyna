import { ref } from 'vue';
import { defineStore } from 'pinia';

// Snackbar messages for the whole app.
export const useNotify = defineStore('notify', () => {
    const show = ref(false);
    const text = ref('');
    const color = ref('success');
    const timeout = ref(3000);

    function open(message, kind, ms) {
        text.value = message;
        color.value = kind;
        timeout.value = ms;
        show.value = true;
    }

    const success = (message) => open(message, 'success', 2500);
    const error = (message) => open(message, 'error', 6000);

    return { show, text, color, timeout, success, error };
});
