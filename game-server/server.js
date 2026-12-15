// Multiplayer room server for the hidden card games.
//
// One WebSocket per browser tab. A room holds one game (tongits | pusoy | clash) and a fixed
// number of seats; seats without a connected person are played by the computer. The server
// owns the real game state and sends every player a view in which they sit at seat 0 and
// cards they may not see are replaced by { id: <token>, hidden: true }.
//
// Client -> server (JSON):
//   { t: 'hello', clientId, name }        first message; clientId is kept in localStorage
//   { t: 'create', game }                  make a room, become its host
//   { t: 'join', code }                    join (or rejoin) a room; takes a free or computer seat
//   { t: 'start' } / { t: 'newRound' }     host only
//   { t: 'act', action }                   a move, in your own (rotated) seat numbers
//   { t: 'leave' }
//   { t: 'watch', game } / { t: 'unwatch' }  lobby: receive { t: 'rooms', game, rooms } now and on changes
// Server -> client:
//   { t: 'room', room }                    seats, host, game, your seat
//   { t: 'state', state, v }               full view (on join / new round)
//   { t: 'event', action, by, state, reveal, v }   one move: `by` = mover (your numbering),
//                                          `reveal` = { token: realId } for cards you now see
//   { t: 'error', message }
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { redact } from './games/common.js';
import tongits from './games/tongits.js';

const GAMES = { tongits };
for (const [key, file] of [
    ['pusoy', './games/pusoy.js'],
    ['clash', './games/clash.js'],
]) {
    try {
        GAMES[key] = (await import(file)).default;
    } catch (e) {
        if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
    }
}

const PORT = Number(process.env.PORT) || 8787;
const AI_DELAY = 750; // ms between computer moves, so every table can animate them
const AWAY_GRACE = 15000; // a disconnected player's turn is played by the computer after this
const ROOM_IDLE = 30 * 60 * 1000; // empty rooms are dropped after this
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const rooms = new Map(); // code -> room
const log = (...a) => console.log(new Date().toISOString(), ...a);

function newCode() {
    let code;
    do code = Array.from(randomBytes(4), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
    while (rooms.has(code));
    return code;
}
const cleanName = (n) => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player';

// ---------------------------------------------------------------- room helpers

function makeRoom(game, host) {
    const adapter = GAMES[game];
    const room = {
        code: newCode(),
        game,
        adapter,
        hostId: host.clientId,
        seats: Array.from({ length: adapter.seats }, () => null), // { clientId, name, ws } | null (computer)
        state: null,
        v: 0,
        tokens: new Map(),
        timer: null,
        touched: Date.now(),
        created: Date.now(),
    };
    rooms.set(room.code, room);
    return room;
}

const seatOf = (room, clientId) => room.seats.findIndex((s) => s?.clientId === clientId);
const online = (seat) => !!seat?.ws && seat.ws.readyState === 1;
const seatNames = (room) => room.seats.map((s, i) => s?.name ?? `Computer ${room.seats.slice(0, i + 1).filter((x) => !x).length}`);

function token(room, id) {
    let t = room.tokens.get(id);
    if (!t) room.tokens.set(id, (t = `x${randomBytes(5).toString('hex')}`));
    return t;
}

/** What `seat` sees: rotated so they are seat 0, with hidden cards swapped for tokens. */
function viewFor(room, seat, state = room.state) {
    const hidden = room.adapter.hiddenIds(state, seat);
    const v = room.adapter.rotate(state, seat);
    return { view: redact(v, hidden, (id) => token(room, id)), hidden };
}

function send(ws, msg) {
    if (ws?.readyState === 1) ws.send(JSON.stringify(msg));
}

function roomInfo(room, seat) {
    const n = room.seats.length;
    const names = seatNames(room);
    // listed from the viewer's seat on, like the table
    const order = Array.from({ length: n }, (_, k) => (seat + k) % n);
    return {
        code: room.code,
        game: room.game,
        started: !!room.state,
        host: room.seats[seat]?.clientId === room.hostId,
        you: seat,
        seats: order.map((i) => ({
            name: names[i],
            kind: room.seats[i] ? 'human' : 'computer',
            online: room.seats[i] ? online(room.seats[i]) : true,
            host: room.seats[i]?.clientId === room.hostId,
            you: i === seat,
        })),
    };
}

function broadcastRoom(room) {
    room.seats.forEach((s, i) => s && send(s.ws, { t: 'room', room: roomInfo(room, i) }));
    notifyLobby(room.game);
}

// ---------------------------------------------------------------- lobby: open rooms per game

const watchers = new Map(); // game -> Set of sockets looking at that game's lobby

/** Rooms of `game` that someone is in, newest first. */
function listRooms(game) {
    return [...rooms.values()]
        .filter((r) => r.game === game && r.seats.some(online))
        .sort((a, b) => b.created - a.created)
        .map((r) => {
            const names = seatNames(r);
            const host = r.seats.findIndex((s) => s?.clientId === r.hostId);
            return {
                code: r.code,
                host: host >= 0 ? names[host] : names[r.seats.findIndex(Boolean)] ?? '',
                players: r.seats.filter(Boolean).map((s) => s.name),
                seats: r.seats.length,
                open: r.seats.some((s) => !s),
                started: !!r.state,
            };
        });
}

const lobbyTimer = new Map();
/** Send the room list to everyone watching `game` (batched, at most every 300 ms). */
function notifyLobby(game) {
    if (lobbyTimer.has(game) || !watchers.get(game)?.size) return;
    lobbyTimer.set(
        game,
        setTimeout(() => {
            lobbyTimer.delete(game);
            const msg = { t: 'rooms', game, rooms: listRooms(game) };
            for (const ws of watchers.get(game) ?? []) send(ws, msg);
        }, 300),
    );
}
function unwatch(ws) {
    if (ws.me.watching) watchers.get(ws.me.watching)?.delete(ws);
    ws.me.watching = null;
}

function sendState(room, seat) {
    const s = room.seats[seat];
    if (!s || !room.state) return;
    send(s.ws, { t: 'state', state: viewFor(room, seat).view, v: room.v });
}

// ---------------------------------------------------------------- moves

/** Apply a move by `seat` (absolute) and send it to every player. */
function applyMove(room, seat, action) {
    const ad = room.adapter;
    const before = room.seats.map((_, i) => ad.hiddenIds(room.state, i));
    room.state = ad.apply(room.state, seat, structuredClone(action)) ?? room.state;
    room.v++;
    room.touched = Date.now();
    room.seats.forEach((s, i) => {
        if (!s) return;
        const { view, hidden } = viewFor(room, i);
        const reveal = {};
        for (const id of before[i]) if (!hidden.has(id)) reveal[token(room, id)] = id;
        const a = ad.rotateAction(action, i);
        send(s.ws, { t: 'event', action: a, by: (seat - i + room.seats.length) % room.seats.length, state: view, reveal, v: room.v });
    });
    pump(room);
}

/** Schedule the computer for whoever the game waits on, if that seat has no player online. */
function pump(room) {
    clearTimeout(room.timer);
    room.timer = null;
    if (!room.state) return;
    const w = room.adapter.waitingOn(room.state);
    if (!w) return;
    const s = room.seats[w.seat];
    if (s && online(s)) return; // a person is playing that seat
    const v = room.v;
    room.timer = setTimeout(
        () => {
            if (room.v !== v || !room.state) return;
            const now = room.adapter.waitingOn(room.state);
            if (!now || now.seat !== w.seat) return;
            try {
                applyMove(room, w.seat, room.adapter.aiMove(room.state, w.seat));
            } catch (e) {
                log(`[${room.code}] computer move failed:`, e.message);
            }
        },
        // optional adapter hook: a game may ask for a longer pause (Color Clash: time to call / catch "Last card!")
        s ? AWAY_GRACE : (room.adapter.aiDelay?.(room.state, w.seat) ?? AI_DELAY),
    );
}

function startRound(room) {
    room.tokens = new Map();
    room.state = room.adapter.newGame(room.state, seatNames(room));
    room.v++;
    room.seats.forEach((_, i) => sendState(room, i));
    broadcastRoom(room);
    pump(room);
}

// ---------------------------------------------------------------- connections

function onMessage(ws, msg) {
    const me = ws.me;
    if (msg.t === 'hello') {
        me.clientId = String(msg.clientId || randomBytes(8).toString('hex')).slice(0, 64);
        me.name = cleanName(msg.name);
        return;
    }
    if (msg.t === 'watch') {
        // lobby: get the open rooms of one game now and whenever they change
        unwatch(ws);
        if (!GAMES[msg.game]) return;
        me.watching = msg.game;
        if (!watchers.has(msg.game)) watchers.set(msg.game, new Set());
        watchers.get(msg.game).add(ws);
        return send(ws, { t: 'rooms', game: msg.game, rooms: listRooms(msg.game) });
    }
    if (msg.t === 'unwatch') return unwatch(ws);
    if (!me.clientId) return send(ws, { t: 'error', message: 'Say hello first.' });

    if (msg.t === 'create') {
        if (!GAMES[msg.game]) return send(ws, { t: 'error', message: 'That game has no online mode yet.' });
        leave(ws);
        const room = makeRoom(msg.game, me);
        room.seats[0] = { clientId: me.clientId, name: me.name, ws };
        me.room = room;
        log(`[${room.code}] created (${room.game}) by ${me.name}`);
        return broadcastRoom(room);
    }

    if (msg.t === 'join') {
        const room = rooms.get(String(msg.code || '').toUpperCase().trim());
        if (!room) return send(ws, { t: 'error', message: 'No room with that code.' });
        if (msg.game && msg.game !== room.game) return send(ws, { t: 'error', message: `That room is playing ${room.game}.` });
        if (me.room !== room) leave(ws);
        let seat = seatOf(room, me.clientId);
        if (seat >= 0) {
            const old = room.seats[seat].ws;
            if (old && old !== ws) {
                old.me.room = null;
                send(old, { t: 'error', message: 'You opened this room in another tab.' });
            }
            room.seats[seat].ws = ws;
            room.seats[seat].name = me.name;
        } else {
            seat = room.seats.findIndex((s) => !s); // a free seat, or a computer's seat mid-game
            if (seat < 0) return send(ws, { t: 'error', message: 'This room is full.' });
            room.seats[seat] = { clientId: me.clientId, name: me.name, ws };
            if (room.state) room.adapter.setName?.(room.state, seat, me.name);
        }
        me.room = room;
        room.touched = Date.now();
        log(`[${room.code}] ${me.name} sits at seat ${seat}`);
        broadcastRoom(room);
        sendState(room, seat);
        return pump(room);
    }

    const room = me.room;
    if (!room) return send(ws, { t: 'error', message: 'You are not in a room.' });
    const seat = seatOf(room, me.clientId);
    if (seat < 0) return send(ws, { t: 'error', message: 'You are not in a room.' });
    const isHost = me.clientId === room.hostId;

    switch (msg.t) {
        case 'start':
        case 'newRound':
            if (!isHost) return send(ws, { t: 'error', message: 'Only the host can start a round.' });
            if (msg.t === 'start' && room.state && !room.adapter.over(room.state)) return;
            return startRound(room);
        case 'act': {
            if (!room.state) return send(ws, { t: 'error', message: 'The round has not started.' });
            try {
                applyMove(room, seat, room.adapter.unrotateAction(msg.action, seat));
            } catch (e) {
                send(ws, { t: 'error', message: e.message, resync: true });
                sendState(room, seat);
            }
            return;
        }
        case 'leave':
            return leave(ws);
    }
}

/** Leave the current room: the seat goes back to the computer. */
function leave(ws) {
    const room = ws.me.room;
    if (!room) return;
    ws.me.room = null;
    const seat = seatOf(room, ws.me.clientId);
    if (seat < 0) return;
    room.seats[seat] = null;
    if (room.state) room.adapter.setName?.(room.state, seat, seatNames(room)[seat]);
    if (room.hostId === ws.me.clientId) room.hostId = room.seats.find(Boolean)?.clientId ?? null;
    log(`[${room.code}] ${ws.me.name} left`);
    if (!room.seats.some(Boolean)) {
        clearTimeout(room.timer);
        rooms.delete(room.code);
        notifyLobby(room.game);
        return;
    }
    broadcastRoom(room);
    pump(room);
}

const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*' });
    res.end(`tc2 game server: ${rooms.size} room(s)\n`);
});
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

wss.on('connection', (ws) => {
    ws.me = { clientId: null, name: 'Player', room: null };
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    ws.on('message', (data) => {
        let msg;
        try {
            msg = JSON.parse(data);
        } catch {
            return;
        }
        try {
            onMessage(ws, msg);
        } catch (e) {
            log('message failed:', e);
            send(ws, { t: 'error', message: 'Server error.' });
        }
    });
    ws.on('close', () => {
        unwatch(ws);
        const room = ws.me.room;
        if (!room) return;
        broadcastRoom(room); // shows the seat as offline; the computer covers after a grace period
        pump(room);
    });
});

// Keep connections alive behind proxies (Render closes idle sockets) and drop stale rooms.
setInterval(() => {
    for (const ws of wss.clients) {
        if (!ws.isAlive) {
            ws.terminate();
            continue;
        }
        ws.isAlive = false;
        ws.ping();
    }
    for (const [code, room] of rooms) {
        if (!room.seats.some(online) && Date.now() - room.touched > ROOM_IDLE) {
            clearTimeout(room.timer);
            rooms.delete(code);
            notifyLobby(room.game);
        }
    }
}, 25000);

server.listen(PORT, () => log(`game server on :${PORT} (games: ${Object.keys(GAMES).join(', ')})`));
