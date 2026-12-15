// Helpers shared by the game adapters: seat rotation and hiding cards a viewer may not see.

/** Seat index as seen from `k` (k becomes 0). null / undefined stay as they are. */
export const rot = (i, k, n) => (i == null || i < 0 ? i : (((i - k) % n) + n) % n);
/** Seat index back from a view rotated by k. */
export const unrot = (i, k, n) => (i == null || i < 0 ? i : (i + k) % n);
/** Array indexed by seat, reordered so seat k comes first. */
export const rotArr = (arr, k) => (Array.isArray(arr) ? arr.map((_, i) => arr[(i + k) % arr.length]) : arr);

/**
 * Deep copy of `value` where every card whose id is in `hidden` becomes { id: token, hidden: true }.
 * `token(id)` gives the stable stand-in id for a hidden card.
 */
export function redact(value, hidden, token) {
    if (Array.isArray(value)) return value.map((v) => redact(v, hidden, token));
    if (value && typeof value === 'object') {
        if (typeof value.id === 'string' && hidden.has(value.id)) return { id: token(value.id), hidden: true };
        const out = {};
        for (const [k, v] of Object.entries(value)) out[k] = redact(v, hidden, token);
        return out;
    }
    return value;
}

export const ids = (cards) => (cards ?? []).map((c) => c.id);
export const clone = (v) => structuredClone(v);
