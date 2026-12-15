// Path prefix the app is served under (e.g. "/overview" behind the Apache alias,
// "" under `php artisan serve`). Taken from VITE_BASE_URL in .env.
const raw = import.meta.env.VITE_BASE_URL || '/';
export const BASE_PATH = new URL(raw, window.location.origin).pathname.replace(/\/+$/, '');
