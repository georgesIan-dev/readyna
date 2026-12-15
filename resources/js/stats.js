import { addDays, todayISO } from './dates.js';

/**
 * Commit stats from a calendar { "YYYY-MM-DD": count }.
 * Streaks count consecutive calendar days with at least one commit.
 * The current streak is still alive if today has no commit yet but yesterday did.
 */
export function commitStats(calendar, today = todayISO()) {
    const active = Object.keys(calendar).filter((d) => calendar[d] > 0).sort();
    const isActive = new Set(active);

    let total = 0;
    for (const d of active) total += calendar[d];

    let longest = 0;
    let run = 0;
    let prev = null;
    for (const d of active) {
        run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
        longest = Math.max(longest, run);
        prev = d;
    }

    let current = 0;
    let day = isActive.has(today) ? today : addDays(today, -1);
    while (isActive.has(day)) {
        current++;
        day = addDays(day, -1);
    }

    return { totalCommits: total, activeDays: active.length, longestStreak: longest, currentStreak: current };
}
