// Puzzle Arrow: an arrow-maze puzzle on a round board.
//
// Each arrow is a bent line of grid cells; its last cell is the head and points in
// `dir`. Tapping an arrow slides it out along its body in the head's direction, but
// only if the straight ray from the head to the board's edge has no other arrow in it.
//
// Levels are built so they can always be solved: arrows are placed one at a time and
// an arrow is kept only if it can go first (its ray is clear of every arrow already on
// the board) or last (no other arrow's ray runs through it). So there is always an
// order that clears the board.
//
// Pure functions, no Vue, so they can be checked with Node.

export const DIRS = {
    up: [-1, 0],
    down: [1, 0],
    left: [0, -1],
    right: [0, 1],
};
const DIR_NAMES = Object.keys(DIRS);

/** Small seeded random number generator: the same seed gives the same level. */
export function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const key = (r, c) => `${r},${c}`;

/** Playable cells: a disc inside a size x size grid. */
export function circleMask(size) {
    const cells = new Set();
    const mid = (size - 1) / 2;
    const radius = size / 2 + 0.15;
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (Math.hypot(r - mid, c - mid) <= radius) cells.add(key(r, c));
        }
    }
    return cells;
}

/** How a level is shaped: grid size, how full, how long the arrows get. */
export function levelSettings(level) {
    const n = Math.max(1, Math.floor(level));
    // Lots of arrows from the start: a big board packed tight with mostly short
    // arrows (a few long ones), growing to a 28 x 28 disc.
    return {
        size: Math.min(28, 12 + Math.floor((n - 1) / 2)),
        fill: Math.min(0.97, 0.88 + n * 0.004),
        maxLen: Math.min(6, 4 + Math.floor(n / 15)),
        attempts: Math.min(30000, 9000 + n * 300),
    };
}

export function difficulty(level) {
    if (level < 6) return 'Easy';
    if (level < 16) return 'Normal';
    if (level < 36) return 'Hard';
    return 'Expert';
}

/** Cells from just past the head, in the head's direction, to the board edge. */
export function rayCells(arrow, size) {
    const [dr, dc] = DIRS[arrow.dir];
    const [hr, hc] = arrow.path[arrow.path.length - 1];
    const out = [];
    for (let r = hr + dr, c = hc + dc; r >= 0 && c >= 0 && r < size && c < size; r += dr, c += dc) out.push([r, c]);
    return out;
}

/** Map of cell -> arrow id for the arrows still on the board. */
export function occupancy(arrows) {
    const map = new Map();
    for (const a of arrows) for (const [r, c] of a.path) map.set(key(r, c), a.id);
    return map;
}

/** Index along the ray of the first cell held by another arrow, or -1 if the way is clear. */
export function firstBlock(arrow, occ, size) {
    const ray = rayCells(arrow, size);
    for (let i = 0; i < ray.length; i++) {
        const who = occ.get(key(ray[i][0], ray[i][1]));
        if (who !== undefined && who !== arrow.id) return i;
    }
    return -1;
}

export const canExit = (arrow, occ, size) => firstBlock(arrow, occ, size) === -1;

/** Arrows that could leave right now (for hints). */
export function findMovable(arrows, size) {
    const occ = occupancy(arrows);
    return arrows.filter((a) => canExit(a, occ, size));
}

/** Greedy check that the whole board can be cleared. */
export function solve(arrows, size) {
    let left = [...arrows];
    while (left.length) {
        const occ = occupancy(left);
        const next = left.find((a) => canExit(a, occ, size));
        if (!next) return false;
        left = left.filter((a) => a !== next);
    }
    return true;
}

/**
 * Build level `level`: { size, cells: Set of "r,c", arrows: [{ id, path, dir }] }.
 */
export function generateLevel(level) {
    const { size, fill, maxLen, attempts } = levelSettings(level);
    const rand = mulberry32(level * 2654435761 + 12345);
    const cells = circleMask(size);
    const free = new Set(cells);
    const used = new Set();
    const inRays = new Set(); // cells some arrow's exit ray passes through
    const arrows = [];
    // An arrow fits if either
    //  - its ray is clear of every arrow already placed (it can leave before them), or
    //  - its body sits in nobody's ray (it can leave after them, once they are gone).
    // Either way the board stays solvable. Its ray must never cross its own body.
    const fits = (arrow) => {
        const ray = rayCells(arrow, size);
        const own = new Set(arrow.path.map(([r, c]) => key(r, c)));
        if (ray.some(([r, c]) => own.has(key(r, c)))) return false;
        if (!ray.some(([r, c]) => used.has(key(r, c)))) return true;
        return !arrow.path.some(([r, c]) => inRays.has(key(r, c)));
    };
    const place = (arrow) => {
        arrows.push(arrow);
        for (const [r, c] of arrow.path) {
            free.delete(key(r, c));
            used.add(key(r, c));
        }
        for (const [r, c] of rayCells(arrow, size)) inRays.add(key(r, c));
    };
    const target = Math.floor(cells.size * fill);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const mid = (size - 1) / 2;
    // Fill from the middle outward: inner arrows go first while their long rays are
    // still clear; outer arrows have short rays and fit in later.
    const startCell = () => {
        const list = [...free];
        if (!list.length) return null;
        let best = null;
        let bestScore = Infinity;
        for (let i = 0; i < 6; i++) {
            const k = pick(list);
            const [r, c] = k.split(',').map(Number);
            const score = Math.hypot(r - mid, c - mid) + rand() * size * 0.35;
            if (score < bestScore) {
                bestScore = score;
                best = [r, c];
            }
        }
        return best;
    };

    for (let tries = 0; tries < attempts && used.size < target; tries++) {
        const start = startCell();
        if (!start) break;
        const [sr, sc] = start;
        // Mostly short arrows with a few long ones packs the board tighter.
        const want = 2 + Math.floor(Math.pow(rand(), 2.2) * (maxLen - 1));
        const path = [[sr, sc]];
        const mine = new Set([key(sr, sc)]);
        let dir = pick(DIR_NAMES);

        // Random walk: mostly straight, sometimes turning.
        while (path.length < want) {
            const [r, c] = path[path.length - 1];
            const options = (rand() < 0.65 ? [dir, ...DIR_NAMES] : [...DIR_NAMES].sort(() => rand() - 0.5)).filter((d, i, a) => a.indexOf(d) === i);
            let moved = false;
            for (const d of options) {
                const [dr, dc] = DIRS[d];
                const k = key(r + dr, c + dc);
                if (free.has(k) && !mine.has(k)) {
                    path.push([r + dr, c + dc]);
                    mine.add(k);
                    dir = d;
                    moved = true;
                    break;
                }
            }
            if (!moved) break;
        }
        if (path.length < 2) continue;

        // The head points the way the last step went; its ray must be clear of
        // everything already placed and of its own body. If it isn't, shorten the
        // arrow from the head end until it is (keeping at least 2 cells).
        let placed = null;
        for (let len = path.length; len >= 2 && !placed; len--) {
            const body = path.slice(0, len);
            const [ar, ac] = body[len - 1];
            const [br, bc] = body[len - 2];
            const headDir = DIR_NAMES.find((d) => DIRS[d][0] === ar - br && DIRS[d][1] === ac - bc);
            const arrow = { id: arrows.length, path: body, dir: headDir };
            if (fits(arrow)) placed = arrow;
        }
        if (placed) place(placed);
    }

    // Fill the gaps: walk the leftover free cells and drop in short arrows wherever
    // one fits with a clear ray (2 cells, or 3 in a line when there is room).
    const gaps = [...free].sort(() => rand() - 0.5);
    for (const k of gaps) {
        if (!free.has(k)) continue;
        const [r, c] = k.split(',').map(Number);
        for (const d of [...DIR_NAMES].sort(() => rand() - 0.5)) {
            const [dr, dc] = DIRS[d];
            let body = null;
            for (const len of [3, 2]) {
                const cand = Array.from({ length: len }, (_, i) => [r + dr * i, c + dc * i]);
                if (!cand.every(([y, x]) => free.has(key(y, x)))) continue;
                const arrow = { id: arrows.length, path: cand, dir: d };
                if (fits(arrow)) {
                    body = arrow;
                    break;
                }
            }
            if (!body) continue;
            place(body);
            break;
        }
    }

    return { level, size, cells, arrows };
}
