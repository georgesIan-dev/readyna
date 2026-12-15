<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';

// Game lobby for the card games. Opens before the first round:
//  - Play with computer (the offline game),
//  - Create a room, or join one from the live list of open rooms (or by code),
// and once in a room: who is seated (empty seats are played by the computer) and, as host, Start.
const props = defineProps({
    online: { type: Object, required: true }, // from useOnline()
    title: { type: String, default: 'Play online' },
    first: { type: Boolean, default: false }, // opened on arrival: a choice is needed, so no close button
});
const emit = defineEmits(['computer']);
const open = defineModel({ type: Boolean, default: false });

const o = props.online;
const name = ref(o.name);
const code = ref(o.suggestedCode());
const copied = ref(false);
const nameEl = ref(null);
const room = computed(() => o.room);
const canGo = computed(() => name.value.trim().length > 0);
const openRooms = computed(() => (o.rooms ?? []).filter((r) => r.code !== room.value?.code));

// The room list is live only while the lobby is on screen and you are not in a room.
watch(
    () => open.value && !o.room,
    (watching) => (watching ? o.watchRooms() : o.unwatchRooms()),
    { immediate: true },
);
onBeforeUnmount(() => o.unwatchRooms());
// Rejoining a room on arrival failed (room gone, server down): show the lobby so a choice can be made.
watch(
    () => props.first && !o.room && (!!o.error || o.unreachable),
    (failed) => failed && (open.value = true),
);

watch(open, (v) => {
    if (v) {
        name.value = o.name;
        if (!o.room) code.value = o.suggestedCode() || code.value;
    }
});

function needName() {
    if (canGo.value) return false;
    nameEl.value?.focus();
    return true;
}
function create() {
    if (needName()) return;
    o.setName(name.value);
    o.create();
}
function join(c = code.value) {
    if (needName() || String(c).trim().length < 4) return;
    o.setName(name.value);
    o.join(c);
}
function vsComputer() {
    if (canGo.value) o.setName(name.value);
    open.value = false;
    emit('computer');
}
function start() {
    o.start();
    open.value = false;
}
async function copyLink() {
    try {
        await navigator.clipboard.writeText(o.inviteLink());
        copied.value = true;
        setTimeout(() => (copied.value = false), 1500);
    } catch {
        /* clipboard blocked: the code is on screen */
    }
}
</script>

<template>
    <v-dialog v-model="open" max-width="460" :persistent="first && !room" scrollable>
        <v-card rounded="xl" class="lobby">
            <div class="lobby-head">
                <v-icon>mdi-cards-playing-outline</v-icon>
                <span class="text-h6">{{ title }}</span>
                <v-spacer />
                <button v-if="!first || room" type="button" class="x" aria-label="Close" @click="open = false"><v-icon>mdi-close</v-icon></button>
            </div>

            <div class="lobby-body">
                <div v-if="o.error" class="err">{{ o.error }}</div>

                <!-- not in a room: choose how to play -->
                <template v-if="!room">
                    <v-text-field
                        ref="nameEl"
                        v-model="name"
                        label="Your name"
                        maxlength="16"
                        density="comfortable"
                        variant="outlined"
                        hide-details
                        class="mb-3"
                        prepend-inner-icon="mdi-account"
                    />
                    <div class="choices">
                        <button type="button" class="choice cpu" @click="vsComputer">
                            <v-icon size="28">mdi-robot-outline</v-icon>
                            <b>Play with computer</b>
                            <span>Just you against the computer</span>
                        </button>
                        <button type="button" class="choice host" :disabled="o.unreachable" @click="create">
                            <v-icon size="28">mdi-plus-circle-outline</v-icon>
                            <b>Create a room</b>
                            <span>Invite friends with a code</span>
                        </button>
                    </div>
                    <div v-if="!canGo" class="muted mt-2">Enter your name to play online.</div>

                    <div class="section">
                        <span>Open rooms</span>
                        <span v-if="o.rooms && openRooms.length" class="count">{{ openRooms.length }}</span>
                    </div>
                    <div v-if="o.unreachable" class="muted empty-rooms">
                        <v-icon size="20">mdi-wifi-off</v-icon> Online play isn't available right now: the game server can't be reached. You can still play with the computer.
                    </div>
                    <div v-else-if="o.rooms === null" class="muted empty-rooms"><v-progress-circular indeterminate size="18" width="2" /> Looking for rooms…</div>
                    <div v-else-if="!openRooms.length" class="muted empty-rooms">No rooms yet. Create one and send the code to your friends.</div>
                    <div v-else class="rooms">
                        <div v-for="r in openRooms" :key="r.code" class="room-row">
                            <div class="room-main">
                                <div class="room-top">
                                    <b class="rc">{{ r.code }}</b>
                                    <span class="chip" :class="r.started ? 'playing' : 'waiting'">{{ r.started ? 'Playing' : 'Waiting' }}</span>
                                </div>
                                <div class="room-who">
                                    <v-icon size="14">mdi-account-multiple</v-icon>
                                    {{ r.players.join(', ') }}
                                    <span class="muted">· {{ r.players.length }}/{{ r.seats }}</span>
                                </div>
                            </div>
                            <v-btn v-if="r.open" color="primary" variant="tonal" rounded="lg" :disabled="!canGo" @click="join(r.code)">Join</v-btn>
                            <span v-else class="muted">Full</span>
                        </div>
                    </div>

                    <div class="d-flex ga-2 mt-3">
                        <v-text-field
                            v-model="code"
                            label="Join with a code"
                            maxlength="4"
                            density="compact"
                            variant="outlined"
                            hide-details
                            class="code-in"
                            @update:model-value="(v) => (code = (v || '').toUpperCase())"
                            @keyup.enter="join()"
                        />
                        <v-btn variant="tonal" rounded="lg" :disabled="!canGo || code.trim().length < 4" @click="join()">Join</v-btn>
                    </div>
                    <p class="muted mt-3">Empty seats are played by the computer. You can also join a game that's already going: you take over a computer's seat.</p>
                </template>

                <!-- in a room -->
                <template v-else>
                    <div v-if="o.status === 'closed'" class="muted mb-2">Connection lost, reconnecting…</div>
                    <div class="code-box">
                        <div class="muted">Room code</div>
                        <div class="code">{{ room.code }}</div>
                        <v-btn size="small" variant="tonal" rounded="lg" :prepend-icon="copied ? 'mdi-check' : 'mdi-link-variant'" @click="copyLink">
                            {{ copied ? 'Link copied' : 'Copy invite link' }}
                        </v-btn>
                    </div>
                    <div class="seats">
                        <div v-for="(st, i) in room.seats" :key="i" class="seat" :class="{ me: st.you }">
                            <v-icon size="20">{{ st.kind === 'human' ? 'mdi-account' : 'mdi-robot-outline' }}</v-icon>
                            <span class="nm">{{ st.name }}<template v-if="st.you"> (you)</template></span>
                            <span v-if="st.host" class="chip host-chip">Host</span>
                            <span v-if="st.kind === 'human'" class="dot" :class="{ on: st.online }" :title="st.online ? 'Online' : 'Offline: the computer plays for them'" />
                        </div>
                    </div>
                    <div class="d-flex ga-2 mt-4">
                        <v-btn v-if="room.host && !room.started" color="primary" rounded="lg" size="large" class="flex-grow-1" prepend-icon="mdi-play" @click="start">Start game</v-btn>
                        <v-btn v-else-if="room.started" color="primary" rounded="lg" size="large" class="flex-grow-1" @click="open = false">Back to the table</v-btn>
                        <div v-else class="muted flex-grow-1 align-self-center">Waiting for the host to start…</div>
                        <v-btn variant="text" color="error" rounded="lg" @click="o.leave()">Leave</v-btn>
                    </div>
                </template>
            </div>
        </v-card>
    </v-dialog>
</template>

<style scoped>
.lobby {
    padding: 16px 16px 12px;
}
.lobby-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
}
.lobby-body {
    overflow-y: auto;
    padding-top: 8px; /* room for the outlined field's floating label */
}
.x {
    border: 0;
    background: none;
    cursor: pointer;
    color: inherit;
}
.err {
    margin-bottom: 10px;
    padding: 8px 10px;
    border-radius: 8px;
    background: rgba(209, 32, 58, 0.12);
    color: #c0182f;
    font-size: 0.88rem;
}
.muted {
    font-size: 0.85rem;
    opacity: 0.7;
}
.choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
}
.choice {
    display: grid;
    justify-items: center;
    gap: 4px;
    padding: 14px 8px;
    border-radius: 14px;
    border: 1px solid rgba(127, 127, 127, 0.25);
    background: rgba(127, 127, 127, 0.06);
    color: inherit;
    cursor: pointer;
    text-align: center;
    transition:
        transform 0.12s ease,
        background 0.12s ease;
}
.choice:hover:not(:disabled) {
    transform: translateY(-2px);
}
.choice:disabled {
    opacity: 0.45;
    cursor: default;
}
.choice b {
    font-size: 0.95rem;
}
.choice span {
    font-size: 0.75rem;
    opacity: 0.7;
}
.choice.cpu {
    background: rgba(63, 209, 122, 0.12);
    border-color: rgba(63, 209, 122, 0.5);
}
.choice.host {
    background: rgba(47, 111, 228, 0.12);
    border-color: rgba(47, 111, 228, 0.5);
}
.section {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 16px 0 8px;
    font-weight: 700;
    font-size: 0.9rem;
}
.count {
    min-width: 20px;
    padding: 0 6px;
    border-radius: 10px;
    background: #2f6fe4;
    color: #fff;
    font-size: 0.72rem;
    text-align: center;
}
.empty-rooms {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px;
    border-radius: 10px;
    border: 1px dashed rgba(127, 127, 127, 0.35);
}
.rooms {
    display: grid;
    gap: 6px;
    max-height: 260px;
    overflow-y: auto;
}
.room-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 10px;
    background: rgba(127, 127, 127, 0.07);
}
.room-main {
    flex: 1;
    min-width: 0;
}
.room-top {
    display: flex;
    align-items: center;
    gap: 8px;
}
.rc {
    letter-spacing: 0.15em;
}
.room-who {
    font-size: 0.82rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.chip {
    font-size: 0.68rem;
    font-weight: 700;
    padding: 1px 8px;
    border-radius: 10px;
}
.chip.waiting {
    background: rgba(63, 209, 122, 0.2);
    color: #1d8a4c;
}
.chip.playing {
    background: rgba(255, 179, 0, 0.22);
    color: #a26a00;
}
.host-chip {
    background: #ffd23f;
    color: #1b2347;
}
.code-in :deep(input) {
    letter-spacing: 0.3em;
    font-weight: 800;
    text-transform: uppercase;
}
.code-box {
    display: grid;
    justify-items: center;
    gap: 6px;
    padding: 12px;
    border-radius: 12px;
    background: rgba(127, 127, 127, 0.08);
}
.code {
    font-size: 2.2rem;
    font-weight: 900;
    letter-spacing: 0.25em;
    line-height: 1;
}
.seats {
    display: grid;
    gap: 6px;
    margin-top: 12px;
}
.seat {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 10px;
    background: rgba(127, 127, 127, 0.06);
}
.seat.me {
    outline: 2px solid rgba(63, 120, 230, 0.5);
}
.nm {
    flex: 1;
    font-weight: 600;
}
.dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: #9aa3b8;
}
.dot.on {
    background: #3fd17a;
}
@media (max-width: 380px) {
    .choices {
        grid-template-columns: 1fr;
    }
}
</style>
