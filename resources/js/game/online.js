// Online play for the hidden card games: one WebSocket to the game server (game-server/).
// The server owns the game; this keeps the room info and hands every server message to the page,
// one at a time, so the page can animate each move before the next one arrives.
import { reactive } from 'vue';

const KEY = 'tc2.online';

/**
 * Game server address: localStorage "tc2.gameServer" (handy for testing), else VITE_GAME_SERVER_URL
 * at build time, else port 8787 on this host.
 */
export function serverUrl() {
    let local = '';
    try {
        local = localStorage.getItem('tc2.gameServer') || '';
    } catch {
        /* no storage */
    }
    const env = local || import.meta.env.VITE_GAME_SERVER_URL;
    if (env) return env.replace(/^http/, 'ws');
    return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.hostname}:8787`;
}

function readStore() {
    try {
        return JSON.parse(localStorage.getItem(KEY) || '{}');
    } catch {
        return {};
    }
}
function writeStore(v) {
    try {
        localStorage.setItem(KEY, JSON.stringify(v));
    } catch {
        /* private window */
    }
}

/**
 * useOnline(game, onMessage)
 *   game: 'tongits' | 'pusoy' | 'clash'
 *   onMessage(msg): async; called in order for every { t: 'state' | 'event' } message.
 * Returns a reactive object: status, room, error, name, and create / join / start / newRound / act / leave.
 */
export function useOnline(game, onMessage) {
    const store = readStore();
    if (!store.clientId) {
        store.clientId = Math.random().toString(36).slice(2) + Date.now().toString(36);
        writeStore(store);
    }
    const o = reactive({
        status: 'off', // off | connecting | open | closed
        room: null, // { code, game, started, host, you, seats: [{ name, kind, online, host, you }] }
        error: '',
        name: store.name || '',
        active: false, // in a room
        rooms: null, // open rooms of this game while watching the lobby (null = not loaded yet)
        unreachable: false, // the game server could not be reached (several tries failed)
    });
    let watching = false;
    let ws = null;
    let queue = Promise.resolve();
    let pending = []; // messages to send once connected
    let retry = 0;
    let wanted = null; // room code to rejoin after a reconnect
    let stopped = false;

    function raw(msg) {
        if (ws?.readyState === 1) ws.send(JSON.stringify(msg));
        else pending.push(msg);
    }
    function connect() {
        if (ws && ws.readyState <= 1) return;
        stopped = false;
        o.status = 'connecting';
        ws = new WebSocket(serverUrl());
        ws.onopen = () => {
            o.status = 'open';
            o.error = '';
            retry = 0;
            o.unreachable = false;
            if (watching) ws.send(JSON.stringify({ t: 'watch', game }));
            ws.send(JSON.stringify({ t: 'hello', clientId: store.clientId, name: o.name || 'Player' }));
            if (wanted) ws.send(JSON.stringify({ t: 'join', code: wanted, game }));
            const out = pending;
            pending = [];
            out.forEach((m) => ws.send(JSON.stringify(m)));
        };
        ws.onmessage = (e) => {
            let msg;
            try {
                msg = JSON.parse(e.data);
            } catch {
                return;
            }
            if (msg.t === 'rooms') {
                if (msg.game === game) o.rooms = msg.rooms;
            } else if (msg.t === 'room') {
                o.room = msg.room;
                o.active = true;
                wanted = msg.room.code;
                store.lastRoom = { code: msg.room.code, game };
                writeStore(store);
            } else if (msg.t === 'error') {
                o.error = msg.message;
                if (/another tab|No room with that code|room is full|is playing/.test(msg.message)) {
                    store.lastRoom = null;
                    writeStore(store);
                    wanted = null;
                    o.active = false;
                    o.room = null;
                }
            }
            if (msg.t === 'state' || msg.t === 'event' || msg.t === 'error') {
                queue = queue.then(() => onMessage(msg)).catch((err) => console.error(err));
            }
        };
        ws.onclose = () => {
            o.status = 'closed';
            if (stopped) return;
            // reconnect with backoff; the server keeps our seat
            if (retry >= 2) o.unreachable = true;
            const ms = Math.min(8000, 500 * 2 ** retry++);
            setTimeout(() => !stopped && connect(), ms);
        };
    }

    return Object.assign(o, {
        connect,
        /** Lobby: keep o.rooms up to date with this game's rooms. */
        watchRooms() {
            watching = true;
            connect();
            if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'watch', game }));
        },
        unwatchRooms() {
            if (!watching) return;
            watching = false;
            if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'unwatch' }));
        },
        setName(name) {
            o.name = String(name || '').trim().slice(0, 16);
            store.name = o.name;
            writeStore(store);
        },
        create() {
            o.error = '';
            connect();
            raw({ t: 'hello', clientId: store.clientId, name: o.name || 'Player' });
            raw({ t: 'create', game });
        },
        join(code) {
            o.error = '';
            connect();
            wanted = String(code || '').toUpperCase().trim();
            raw({ t: 'hello', clientId: store.clientId, name: o.name || 'Player' });
            raw({ t: 'join', code: wanted, game });
        },
        start: () => raw({ t: 'start' }),
        newRound: () => raw({ t: 'newRound' }),
        act: (action) => raw({ t: 'act', action }),
        leave() {
            raw({ t: 'leave' });
            wanted = null;
            o.active = false;
            o.room = null;
            store.lastRoom = null;
            writeStore(store);
        },
        close() {
            stopped = true;
            ws?.close();
        },
        /** Room code to offer rejoining: from ?room= in the address, else the last room of this game. */
        suggestedCode() {
            const q = new URLSearchParams(location.search).get('room');
            if (q) return q.toUpperCase();
            return store.lastRoom?.game === game ? store.lastRoom.code : '';
        },
        inviteLink() {
            if (!o.room) return '';
            const u = new URL(location.href);
            u.searchParams.set('room', o.room.code);
            return u.toString();
        },
    });
}
