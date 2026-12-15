// A person's "power" for the day (0-100) from commits, tasks cleared and attendance,
// and the E-to-SSS rank it earns (plus Transcendent, see TRANSCENDENT_RULE). A game flourish for
// the Overview, not a KPI.
//
//   commits   40%  - this day's commits, compared with the team's best that day
//   tasks     40%  - tasks finished this day, compared with the team's best that day
//   attendance 20% - present 100, late 60, absent 0
//
// Comparisons use a square root so one huge day doesn't flatten everyone else.
// A part we can't know (GitLab not loaded, day off, no record) is left out and the
// other parts are weighted up, so nobody is punished for missing data.

export const WEIGHTS = { commits: 40, tasks: 40, attendance: 20 };

// Transcendent sits above SSS and isn't earned by power: anyone who pushes at least this
// many commits AND clears at least this many tasks on the same day gets it.
export const TRANSCENDENT_RULE = { commits: 10, tasks: 150 };

export const RANKS = [
    { name: 'Transcendent', min: null, color: '#ff1f4b', label: 'Transcendent', special: true },
    { name: 'SSS', min: 95, color: '#ff4fd8', label: 'Legendary' },
    { name: 'SS', min: 88, color: '#ff3b3b', label: 'Mythic' },
    { name: 'S', min: 78, color: '#ffc21a', label: 'Elite' },
    { name: 'A', min: 65, color: '#b26bff', label: 'Ace' },
    { name: 'B', min: 50, color: '#3d8bff', label: 'Veteran' },
    { name: 'C', min: 35, color: '#22c55e', label: 'Skilled' },
    { name: 'D', min: 20, color: '#14b8a6', label: 'Rookie' },
    { name: 'E', min: 0, color: '#8b93a1', label: 'Recruit' },
];

// E to SSS by power. Transcendent is never given by power (see isTranscendent).
export const rankFor = (power) => RANKS.find((r) => !r.special && power >= r.min);
export const TRANSCENDENT = RANKS[0];

export const isTranscendent = (m) => !!m.ok && (m.commits || 0) >= TRANSCENDENT_RULE.commits && (m.task?.finished_today || 0) >= TRANSCENDENT_RULE.tasks;

const share = (n, max) => (max > 0 && n > 0 ? Math.sqrt(n / max) * 100 : 0);

function attendanceScore(a) {
    if (!a || !a.ok || a.off || a.absent === null) return null;
    if (a.absent) return 0;
    return a.record?.late ? 60 : 100;
}

/**
 * @param {Array} roster  [{ ok, commits, attendance, task }]
 * @returns {Array} same people with { power, rank, parts: { commits, tasks, attendance } }
 */
export function scoreRoster(roster) {
    const maxCommits = Math.max(0, ...roster.filter((m) => m.ok).map((m) => m.commits || 0));
    const maxTasks = Math.max(0, ...roster.map((m) => m.task?.finished_today || 0));
    const anyTasks = roster.some((m) => m.task);

    return roster.map((m) => {
        const parts = {
            commits: m.ok ? share(m.commits || 0, maxCommits) : null,
            tasks: anyTasks ? share(m.task?.finished_today || 0, maxTasks) : null,
            attendance: attendanceScore(m.attendance),
        };
        let sum = 0;
        let weight = 0;
        for (const [k, v] of Object.entries(parts)) {
            if (v === null) continue;
            sum += v * WEIGHTS[k];
            weight += WEIGHTS[k];
        }
        const power = weight ? Math.round(sum / weight) : 0;
        return { ...m, parts, power, rank: isTranscendent(m) ? TRANSCENDENT : rankFor(power) };
    });
}
