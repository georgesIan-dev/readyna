// Dates are passed around as "YYYY-MM-DD" strings (the format the servers use).
// Arithmetic is done in UTC so daylight-saving changes never shift a day.

export function todayISO() {
    return isoFromLocal(new Date());
}

export function toISO(utcDate) {
    return utcDate.toISOString().slice(0, 10);
}

export function fromISO(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
}

export function isISODate(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && toISO(fromISO(value)) === value;
}

export function addDays(iso, days) {
    const d = fromISO(iso);
    d.setUTCDate(d.getUTCDate() + days);
    return toISO(d);
}

// Date pickers work with local-midnight Date objects.
export function isoFromLocal(d) {
    return toISO(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
}

export function localFromISO(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
}

function fmt(iso, options) {
    return fromISO(iso).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
}

export const longDate = (iso) => fmt(iso, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
export const mediumDate = (iso) => fmt(iso, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
export const shortDate = (iso) => fmt(iso, { month: 'short', day: 'numeric' });
export const weekdayLetter = (iso) => fmt(iso, { weekday: 'narrow' });

export function isWeekend(iso) {
    const day = fromISO(iso).getUTCDay();
    return day === 0 || day === 6;
}

// Months are "YYYY-MM".
export const monthOf = (iso) => iso.slice(0, 7);

export function addMonths(month, n) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    return d.toISOString().slice(0, 7);
}

export function lastDayOfMonth(month) {
    const [y, m] = month.split('-').map(Number);
    return toISO(new Date(Date.UTC(y, m, 0)));
}

export const monthLabel = (month) => fmt(`${month}-01`, { month: 'long', year: 'numeric' });
export const dayOfMonth = (iso) => Number(iso.slice(8, 10));
