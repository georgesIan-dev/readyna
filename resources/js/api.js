import axios from 'axios';
import { BASE_PATH } from './basePath';
import { useNotify } from './stores/notify';

// One axios instance for the whole app.
const api = axios.create({
    baseURL: `${BASE_PATH}/api`,
    headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    timeout: 60000,
});

export function errorMessage(error) {
    const data = error?.response?.data;
    if (data?.errors) return Object.values(data.errors).flat().join(' ');
    if (data?.message) return data.message;
    if (error?.code === 'ECONNABORTED') return 'The server took too long to answer.';
    return error?.message || 'Something went wrong.';
}

// Every failed request shows a message, unless the caller passes { silent: true }.
api.interceptors.response.use(
    (r) => r,
    (error) => {
        if (!error.config?.silent) useNotify().error(errorMessage(error));
        return Promise.reject(error);
    },
);

export default api;
