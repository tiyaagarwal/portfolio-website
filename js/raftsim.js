// The real raftsim (github.com/tiyaagarwal/raftsim at 0ebcb72), types and comments removed, plus onSend and onDrop hooks so the page can draw messages.
function sortedByKey (map ) {
return [...map].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}
class KvStore {
#data = new Map ();
#sessions = new Map ();
get(key ) {
return this.#data.get(key);
}
has(key ) {
return this.#data.has(key);
}
get size() {
return this.#data.size;
}
lastSeq(client ) {
return this.#sessions.get(client) ?? 0;
}
apply(command ) {
if (command.kind === "noop" || command.kind === "config") return "noop";
const { session } = command;
if (session !== undefined) {
if (session.seq <= this.lastSeq(session.client)) return "duplicate";
this.#sessions.set(session.client, session.seq);
}
if (command.kind === "set") {
this.#data.set(command.key, command.value);
} else {
this.#data.set(command.key, (this.#data.get(command.key) ?? "") + command.value);
}
return "applied";
}
entries() {
return sortedByKey(this.#data);
}
snapshot() {
return { data: this.entries(), sessions: sortedByKey(this.#sessions) };
}
restore(snapshot ) {
this.#data.clear();
this.#sessions.clear();
for (const [key, value] of snapshot.data) this.#data.set(key, value);
for (const [client, seq] of snapshot.sessions) this.#sessions.set(client, seq);
}
}

class InvariantViolation extends Error {
invariant ;
constructor(invariant , detail ) {
super(`${invariant} violated: ${detail}`);
this.name = "InvariantViolation";
this.invariant = invariant;
}
}
function sameEntry(a , b ) {
if (a.term !== b.term || a.command.kind !== b.command.kind) return false;
if (a.command.kind === "noop" || b.command.kind === "noop") return true;
if (a.command.kind === "config" || b.command.kind === "config") {
return a.command.kind === "config" && b.command.kind === "config" && a.command.members.join() === b.command.members.join();
}
return a.command.id === b.command.id && a.command.key === b.command.key && a.command.value === b.command.value;
}
function describe(e ) {
if (e === undefined) return "<missing>";
const c = e.command;
if (c.kind === "noop") return `noop@t${e.term}`;
if (c.kind === "config") return `config[${c.members.join(",")}]@t${e.term}`;
return `${c.kind}(${c.key}${c.kind === "set" ? "=" : "+="}${c.value})@t${e.term}`;
}
class SafetyChecker {
leaders = new Map ();
committed = new Map ();
#lastApplied = new Map ();
#configs ;
constructor(initialMembers = []) {
this.#configs = [[...initialMembers].sort((a, b) => a - b)];
}
get committedConfig() {
return this.#configs.at(-1) ;
}
#reference = new KvStore();
#referenceIndex = 0;
nodeStarted(node ) {
this.#lastApplied.set(node, 0);
}
leaderElected(node , term , log , election ) {
if (election !== undefined) {
const { members, votes } = election;
const counted = [...votes].filter((v) => members.includes(v));
if (counted.length < Math.floor(members.length / 2) + 1) {
throw new InvariantViolation(
"ConfigSafety",
`node ${node} won term ${term} with votes from [${[...votes].join(",")}] under configuration [${members.join(",")}]`,
);
}
}
const existing = this.leaders.get(term);
if (existing !== undefined && existing !== node) {
throw new InvariantViolation("ElectionSafety", `nodes ${existing} and ${node} both won term ${term}`);
}
this.leaders.set(term, node);
for (const [index, entry] of this.committed) {
if (index <= log.snapshotIndex) continue; // compacted: only committed entries are ever folded away
const mine = log.get(index);
if (mine === undefined || !sameEntry(mine, entry)) {
throw new InvariantViolation(
"LeaderCompleteness",
`node ${node} won term ${term} without committed index ${index} ` +
`(has ${describe(mine)}, committed ${describe(entry)})`,
);
}
}
}
entryCommitted(node , index , entry ) {
const prior = this.committed.get(index);
if (prior === undefined) {
this.committed.set(index, entry);
if (entry.command.kind === "config") this.#configCommitted(index, entry.command.members);
} else if (!sameEntry(prior, entry)) {
throw new InvariantViolation(
"StateMachineSafety",
`node ${node} committed ${describe(entry)} at index ${index}, but ${describe(prior)} was already committed there`,
);
}
}
#configCommitted(index , members ) {
const before = this.committedConfig;
const added = members.filter((m) => !before.includes(m));
const removed = before.filter((m) => !members.includes(m));
if (added.length + removed.length !== 1 || members.length === 0) {
throw new InvariantViolation(
"ConfigSafety",
`configuration [${members.join(",")}] committed at index ${index} follows [${before.join(",")}]: ` +
`+${added.length}/-${removed.length} servers instead of exactly one`,
);
}
this.#configs.push([...members]);
}
entryApplied(node , index , entry ) {
const last = this.#lastApplied.get(node) ?? 0;
if (index !== last + 1) {
throw new InvariantViolation("AppliedInOrder", `node ${node} applied index ${index} after ${last}`);
}
this.#lastApplied.set(node, index);
const committed = this.committed.get(index);
if (committed === undefined || !sameEntry(committed, entry)) {
throw new InvariantViolation(
"StateMachineSafety",
`node ${node} applied ${describe(entry)} at index ${index}; committed entry is ${describe(committed)}`,
);
}
}
snapshotLoaded(node , index , snapshot ) {
const last = this.#lastApplied.get(node) ?? 0;
if (index < last) {
throw new InvariantViolation("AppliedInOrder", `node ${node} loaded a snapshot at ${index} after applying ${last}`);
}
if (JSON.stringify(snapshot) !== JSON.stringify(this.#replayTo(index).snapshot())) {
throw new InvariantViolation(
"SnapshotIntegrity",
`node ${node} loaded a snapshot at index ${index} that differs from replaying the committed log`,
);
}
this.#lastApplied.set(node, index);
}
#replayTo(index ) {
if (index < this.#referenceIndex) {
this.#reference = new KvStore();
this.#referenceIndex = 0;
}
while (this.#referenceIndex < index) {
const entry = this.committed.get(++this.#referenceIndex);
if (entry === undefined) {
throw new InvariantViolation("SnapshotIntegrity", `snapshot covers index ${this.#referenceIndex}, never committed`);
}
this.#reference.apply(entry.command);
}
return this.#reference;
}
checkLogs(logs ) {
const ids = [...logs.keys()];
for (let x = 0; x < ids.length; x++) {
for (let y = x + 1; y < ids.length; y++) {
const a = logs.get(ids[x] ) ;
const b = logs.get(ids[y] ) ;
const bottom = Math.max(a.snapshotIndex, b.snapshotIndex);
let top = Math.min(a.lastIndex, b.lastIndex);
while (top > bottom && a.termAt(top) !== b.termAt(top)) top--;
for (let i = bottom + 1; i <= top; i++) {
if (!sameEntry(a.get(i) , b.get(i) )) {
throw new InvariantViolation(
"LogMatching",
`nodes ${ids[x]} and ${ids[y]} agree on term at index ${top} but differ at index ${i} ` +
`(${describe(a.get(i))} vs ${describe(b.get(i))})`,
);
}
}
}
}
}
}

class RaftLog {
#snapshotIndex ;
#snapshotTerm ;
#entries ;
constructor(entries = [], snapshotIndex = 0, snapshotTerm = 0) {
this.#entries = [...entries];
this.#snapshotIndex = snapshotIndex;
this.#snapshotTerm = snapshotTerm;
}
get snapshotIndex() {
return this.#snapshotIndex;
}
get snapshotTerm() {
return this.#snapshotTerm;
}
get firstIndex() {
return this.#snapshotIndex + 1;
}
get lastIndex() {
return this.#snapshotIndex + this.#entries.length;
}
get lastTerm() {
return this.#entries.at(-1)?.term ?? this.#snapshotTerm;
}
entries() {
return this.#entries;
}
get(index ) {
return index <= this.#snapshotIndex ? undefined : this.#entries[index - this.#snapshotIndex - 1];
}
termAt(index ) {
if (index === this.#snapshotIndex) return this.#snapshotTerm;
return this.get(index)?.term;
}
slice(from , limit ) {
if (from < this.firstIndex) throw new RangeError(`index ${from} is compacted (first is ${this.firstIndex})`);
const start = from - this.firstIndex;
return this.#entries.slice(start, start + limit);
}
append(entry ) {
this.#entries.push(entry);
return this.lastIndex;
}
truncateFrom(index ) {
if (index < this.firstIndex) throw new RangeError(`cannot truncate into the snapshot at ${this.#snapshotIndex}`);
if (index <= this.lastIndex) this.#entries.length = index - this.firstIndex;
}
compactTo(index ) {
if (index <= this.#snapshotIndex) return;
const term = this.termAt(index);
if (term === undefined) throw new RangeError(`cannot compact to ${index}: log ends at ${this.lastIndex}`);
this.#entries = this.#entries.slice(index - this.#snapshotIndex);
this.#snapshotIndex = index;
this.#snapshotTerm = term;
}
installSnapshot(index , term ) {
if (index <= this.#snapshotIndex) return;
if (this.termAt(index) === term) return this.compactTo(index);
this.#entries = [];
this.#snapshotIndex = index;
this.#snapshotTerm = term;
}
}

function before(a , b ) {
return a.time < b.time || (a.time === b.time && a.seq < b.seq);
}
class Simulator {
#now = 0;
#seq = 0;
#processed = 0;
#heap = [];
get now() {
return this.#now;
}
get processed() {
return this.#processed;
}
get pending() {
return this.#heap.length;
}
schedule(delay , fn ) {
if (!Number.isFinite(delay) || delay < 0) throw new RangeError(`invalid delay ${delay}`);
const ev = { time: this.#now + delay, seq: this.#seq++, fn, cancelled: false };
this.#push(ev);
return () => {
ev.cancelled = true;
};
}
runUntil(time ) {
for (;;) {
const top = this.#heap[0];
if (top === undefined || top.time > time) break;
this.#pop();
if (top.cancelled) continue;
this.#now = top.time;
this.#processed++;
top.fn();
}
if (time > this.#now) this.#now = time;
}
#push(ev ) {
const h = this.#heap;
h.push(ev);
let i = h.length - 1;
while (i > 0) {
const parent = (i - 1) >> 1;
if (!before(h[i] , h[parent] )) break;
[h[i], h[parent]] = [h[parent] , h[i] ];
i = parent;
}
}
#pop() {
const h = this.#heap;
const last = h.pop();
if (last === undefined || h.length === 0) return;
h[0] = last;
let i = 0;
for (;;) {
const l = 2 * i + 1;
const r = l + 1;
let m = i;
if (l < h.length && before(h[l] , h[m] )) m = l;
if (r < h.length && before(h[r] , h[m] )) m = r;
if (m === i) break;
[h[i], h[m]] = [h[m] , h[i] ];
i = m;
}
}
}

class Rng {
#state ;
constructor(seed ) {
let s = (seed ^ 0x9e3779b9) >>> 0;
s = Math.imul(s ^ (s >>> 16), 0x85ebca6b) >>> 0;
s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35) >>> 0;
this.#state = (s ^ (s >>> 16)) >>> 0;
}
next() {
this.#state = (this.#state + 0x6d2b79f5) >>> 0;
let t = this.#state;
t = Math.imul(t ^ (t >>> 15), t | 1);
t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
int(min , maxExclusive ) {
if (maxExclusive <= min) throw new RangeError(`empty range [${min}, ${maxExclusive})`);
return min + Math.floor(this.next() * (maxExclusive - min));
}
chance(p ) {
return this.next() < p;
}
pick (items ) {
if (items.length === 0) throw new RangeError("pick from empty array");
return items[this.int(0, items.length)] ;
}
shuffle (items ) {
const out = [...items];
for (let i = out.length - 1; i > 0; i--) {
const j = this.int(0, i + 1);
[out[i], out[j]] = [out[j] , out[i] ];
}
return out;
}
}

const SNAPSHOT_RETRY_HEARTBEATS = 4;
const DEFAULT_RAFT_CONFIG = Object.freeze({
electionTimeoutMin: 150,
electionTimeoutMax: 300,
heartbeatInterval: 50,
maxBatch: 64,
batchDelay: 0,
snapshotThreshold: 0,
preVote: false,
checkQuorum: false,
unsafeCommitPreviousTerms: false,
unsafeLocalReads: false,
unsafeSnapshotWithoutSessions: false,
unsafeMultiServerChanges: false,
});
class RaftNode {
id ;
kv = new KvStore();
#members = [];
#peers = [];
#configIndex = 0;
#initialMembers ;
#state ;
#host ;
#config ;
#role = "follower";
#leaderId = null;
#commitIndex = 0;
#lastApplied = 0;
#votes = new Set ();
#preVotes = null;
#leaderLease = null;
#responsive = new Set ();
#quorumTimer = null;
#transfer = null;
#readRound = 0;
#snapshotInFlight = new Map ();
#pendingReads = [];
#ackedRound = new Map ();
#nextIndex = new Map ();
#matchIndex = new Map ();
#electionTimer = null;
#heartbeatTimer = null;
#flushTimer = null;
#stopped = false;
constructor(id , peers , state , host , config ) {
if (peers.includes(id)) throw new Error("peers must not include the node itself");
if (config.electionTimeoutMin <= config.heartbeatInterval) {
throw new Error("election timeout must exceed the heartbeat interval");
}
if (config.batchDelay < 0) throw new Error("batch delay must not be negative");
this.id = id;
this.#initialMembers = [...(state.initialMembers ?? [id, ...peers])].sort((a, b) => a - b);
this.#state = state;
this.#host = host;
this.#config = config;
this.#recomputeConfig();
}
get role() {
return this.#role;
}
get term() {
return this.#state.currentTerm;
}
get leaderId() {
return this.#leaderId;
}
get commitIndex() {
return this.#commitIndex;
}
get lastApplied() {
return this.#lastApplied;
}
get log() {
return this.#state.log;
}
get lastLogIndex() {
return this.#state.log.lastIndex;
}
get members() {
return this.#members;
}
start() {
const { snapshot, log } = this.#state;
if (snapshot !== null) this.#loadSnapshot(log.snapshotIndex, snapshot);
this.#resetElectionTimer();
}
stop() {
this.#stopped = true;
this.#electionTimer?.();
this.#heartbeatTimer?.();
this.#electionTimer = null;
this.#heartbeatTimer = null;
this.#leaderLease?.();
this.#quorumTimer?.();
this.#cancelFlush();
this.#endTransfer();
this.#pendingReads = [];
}
propose(command ) {
if (this.#stopped || this.#role !== "leader") return { ok: false, leaderHint: this.#leaderId };
if (this.#transfer !== null) return { ok: false, leaderHint: this.#transfer.target };
const term = this.#state.currentTerm;
const index = this.#state.log.append(Object.freeze({ term, command }));
this.#replicate();
this.#advanceCommit();
return { ok: true, index, term };
}
read(done ) {
if (this.#stopped || this.#role !== "leader") return done({ ok: false, leaderHint: this.#leaderId });
if (this.#config.unsafeLocalReads) return done({ ok: true, readIndex: this.#commitIndex });
this.#pendingReads.push({ round: this.#readRound + 1, done });
this.#serveReads();
}
transferLeadership(target ) {
if (this.#stopped || this.#role !== "leader" || this.#transfer !== null) return false;
if (!this.#peers.includes(target)) return false;
const cancel = this.#setTimer(this.#config.electionTimeoutMax, () => {
this.#transfer = null;
});
this.#transfer = { target, cancel };
if (this.#matchIndex.get(target) === this.lastLogIndex) this.#sendTimeoutNow(target);
else this.#sendAppend(target);
return true;
}
receive(msg ) {
if (this.#stopped) return;
if (
(msg.type === "RequestVote" || msg.type === "PreVote") &&
this.#members.length > 0 &&
!this.#members.includes(msg.candidate)
) {
return;
}
const prospective = msg.type === "PreVote" || (msg.type === "PreVoteReply" && msg.granted);
if (!prospective && msg.term > this.#state.currentTerm) this.#becomeFollower(msg.term);
switch (msg.type) {
case "RequestVote":
return this.#onRequestVote(msg);
case "RequestVoteReply":
return this.#onRequestVoteReply(msg);
case "AppendEntries":
return this.#onAppendEntries(msg);
case "AppendEntriesReply":
return this.#onAppendEntriesReply(msg);
case "InstallSnapshot":
return this.#onInstallSnapshot(msg);
case "PreVote":
return this.#onPreVote(msg);
case "PreVoteReply":
return this.#onPreVoteReply(msg);
case "TimeoutNow":
return this.#onTimeoutNow(msg);
}
}
#onRequestVote(m ) {
const s = this.#state;
let granted = false;
if (m.term === s.currentTerm && (s.votedFor === null || s.votedFor === m.candidate)) {
if (this.#isUpToDate(m.lastLogIndex, m.lastLogTerm)) {
s.votedFor = m.candidate;
granted = true;
this.#resetElectionTimer();
}
}
this.#host.send(m.candidate, { type: "RequestVoteReply", term: s.currentTerm, from: this.id, granted });
}
#onRequestVoteReply(m ) {
if (this.#role !== "candidate" || m.term !== this.#state.currentTerm || !m.granted) return;
if (!this.#members.includes(m.from)) return;
this.#votes.add(m.from);
if (this.#votes.size >= this.#majority()) this.#becomeLeader();
}
#isUpToDate(lastLogIndex , lastLogTerm ) {
const mine = this.#state.log.lastTerm;
return lastLogTerm > mine || (lastLogTerm === mine && lastLogIndex >= this.lastLogIndex);
}
#onPreVote(m ) {
const term = this.#state.currentTerm;
const granted =
m.term > term &&
this.#role !== "leader" &&
this.#leaderLease === null &&
this.#isUpToDate(m.lastLogIndex, m.lastLogTerm);
this.#host.send(m.candidate, { type: "PreVoteReply", term, forTerm: m.term, from: this.id, granted });
}
#onPreVoteReply(m ) {
if (this.#preVotes === null || m.forTerm !== this.#state.currentTerm + 1 || !m.granted) return;
if (!this.#members.includes(m.from)) return;
this.#preVotes.add(m.from);
if (this.#preVotes.size >= this.#majority()) this.#startElection();
}
#onTimeoutNow(m ) {
if (m.term !== this.#state.currentTerm || this.#role === "leader") return;
this.#startElection();
}
#sendTimeoutNow(target ) {
this.#host.send(target, { type: "TimeoutNow", term: this.#state.currentTerm, leader: this.id });
}
#endTransfer() {
this.#transfer?.cancel();
this.#transfer = null;
}
#onAppendEntries(m ) {
if (m.term < this.#state.currentTerm) return this.#replyToLeader(m, false, 0, 0);
this.#acceptLeader(m.term, m.leader);
const log = this.#state.log;
let { prevLogIndex, prevLogTerm, entries } = m;
if (prevLogIndex < log.snapshotIndex) {
entries = entries.slice(log.snapshotIndex - prevLogIndex);
prevLogIndex = log.snapshotIndex;
prevLogTerm = log.snapshotTerm;
}
if (prevLogIndex > log.lastIndex) return this.#replyToLeader(m, false, 0, log.lastIndex + 1);
const localPrevTerm = this.#termAt(prevLogIndex);
if (localPrevTerm !== prevLogTerm) {
let i = prevLogIndex;
while (i > this.#commitIndex + 1 && this.#termAt(i - 1) === localPrevTerm) i--;
return this.#replyToLeader(m, false, 0, i);
}
let configTouched = false;
for (let k = 0; k < entries.length; k++) {
const index = prevLogIndex + 1 + k;
const entry = entries[k] ;
if (index <= log.lastIndex) {
if (this.#termAt(index) === entry.term) continue; // already have it (duplicate / reordered RPC)
if (index <= this.#commitIndex) {
throw new InvariantViolation(
"StateMachineSafety",
`node ${this.id} was asked to overwrite its committed index ${index}`,
);
}
log.truncateFrom(index); // drop the conflicting suffix
configTouched ||= index <= this.#configIndex;
}
log.append(entry);
configTouched ||= entry.command.kind === "config";
}
if (configTouched) this.#recomputeConfig();
const matchIndex = prevLogIndex + entries.length;
if (m.leaderCommit > this.#commitIndex) {
this.#setCommitIndex(Math.min(m.leaderCommit, matchIndex));
}
this.#replyToLeader(m, true, matchIndex, 0);
}
#onInstallSnapshot(m ) {
if (m.term < this.#state.currentTerm) return this.#replyToLeader(m, false, 0, 0);
this.#acceptLeader(m.term, m.leader);
if (m.lastIncludedIndex > this.#commitIndex) {
this.#state.log.installSnapshot(m.lastIncludedIndex, m.lastIncludedTerm);
this.#state.snapshot = m.snapshot;
this.#state.snapshotMembers = [...m.members];
this.#recomputeConfig();
this.#loadSnapshot(m.lastIncludedIndex, m.snapshot);
}
this.#replyToLeader(m, true, m.lastIncludedIndex, 0);
}
#acceptLeader(term , leader ) {
if (this.#role !== "follower") this.#becomeFollower(term);
this.#leaderId = leader;
this.#preVotes = null;
this.#leaderLease?.();
this.#leaderLease = this.#setTimer(this.#config.electionTimeoutMin, () => {
this.#leaderLease = null;
});
this.#resetElectionTimer();
}
#replyToLeader(m , success , matchIndex , hint ) {
this.#host.send(m.leader, {
type: "AppendEntriesReply",
term: this.#state.currentTerm,
from: this.id,
success,
matchIndex,
hint,
readRound: m.readRound,
});
}
#onAppendEntriesReply(m ) {
if (this.#role !== "leader" || m.term !== this.#state.currentTerm) return;
this.#responsive.add(m.from);
this.#ackedRound.set(m.from, Math.max(m.readRound, this.#ackedRound.get(m.from) ?? 0));
const match = this.#matchIndex.get(m.from) ?? 0;
const next = this.#nextIndex.get(m.from) ?? this.lastLogIndex + 1;
if (m.success) {
if (m.matchIndex >= this.#state.log.snapshotIndex) this.#snapshotInFlight.delete(m.from);
if (m.matchIndex > match) {
this.#matchIndex.set(m.from, m.matchIndex);
this.#nextIndex.set(m.from, Math.max(next, m.matchIndex + 1));
this.#advanceCommit();
}
if ((this.#nextIndex.get(m.from) ?? 0) <= this.lastLogIndex) this.#sendAppend(m.from);
else if (this.#transfer?.target === m.from && this.#matchIndex.get(m.from) === this.lastLogIndex) {
this.#sendTimeoutNow(m.from);
}
return this.#serveReads();
}
const backedOff = Math.max(match + 1, Math.min(next - 1, m.hint > 0 ? m.hint : next - 1), 1);
this.#nextIndex.set(m.from, backedOff);
const awaitingSnapshot = backedOff < this.#state.log.firstIndex && this.#snapshotInFlight.has(m.from);
if (!awaitingSnapshot) this.#sendAppend(m.from);
this.#serveReads();
}
#onElectionTimeout() {
this.#electionTimer = null;
if (this.#role === "leader") return;
if (!this.#members.includes(this.id) && !(this.#members.length > 0 && this.#configIndex > this.#commitIndex)) {
return this.#resetElectionTimer();
}
if (this.#config.preVote) this.#startPreVote();
else this.#startElection();
}
#startPreVote() {
this.#leaderId = null;
this.#preVotes = new Set(this.#members.includes(this.id) ? [this.id] : []);
this.#resetElectionTimer();
if (this.#preVotes.size >= this.#majority()) return this.#startElection();
const term = this.#state.currentTerm + 1;
const { lastIndex: lastLogIndex, lastTerm: lastLogTerm } = this.#state.log;
for (const peer of this.#peers) {
this.#host.send(peer, { type: "PreVote", term, candidate: this.id, lastLogIndex, lastLogTerm });
}
}
#startElection() {
this.#preVotes = null;
const s = this.#state;
s.currentTerm++;
s.votedFor = this.id;
this.#role = "candidate";
this.#leaderId = null;
this.#votes = new Set(this.#members.includes(this.id) ? [this.id] : []);
this.#resetElectionTimer();
if (this.#votes.size >= this.#majority()) return this.#becomeLeader();
const { lastIndex: lastLogIndex, lastTerm: lastLogTerm } = s.log;
for (const peer of this.#peers) {
this.#host.send(peer, { type: "RequestVote", term: s.currentTerm, candidate: this.id, lastLogIndex, lastLogTerm });
}
}
#becomeFollower(term ) {
const s = this.#state;
if (term > s.currentTerm) {
s.currentTerm = term;
s.votedFor = null;
}
const wasLeader = this.#role === "leader";
this.#preVotes = null;
this.#role = "follower";
if (wasLeader) {
this.#leaderId = null;
this.#heartbeatTimer?.();
this.#heartbeatTimer = null;
this.#quorumTimer?.();
this.#quorumTimer = null;
this.#cancelFlush();
this.#endTransfer();
}
if (this.#electionTimer === null) this.#resetElectionTimer();
if (wasLeader) this.#failReads();
}
#becomeLeader() {
this.#role = "leader";
this.#leaderId = this.id;
this.#electionTimer?.();
this.#electionTimer = null;
this.#nextIndex.clear();
this.#matchIndex.clear();
this.#ackedRound.clear();
for (const peer of this.#peers) this.#trackPeer(peer);
this.#snapshotInFlight.clear();
if (!this.#config.unsafeCommitPreviousTerms) {
this.#state.log.append(Object.freeze({ term: this.#state.currentTerm, command: { kind: "noop" } }));
}
this.#host.onLeader?.(this.id, this.#state.currentTerm, this.#state.log, {
members: this.#members,
votes: this.#votes,
});
this.#broadcastAppend();
if (this.#config.checkQuorum) this.#scheduleQuorumCheck();
this.#advanceCommit();
}
#scheduleQuorumCheck() {
this.#responsive.clear();
this.#quorumTimer = this.#setTimer(this.#config.electionTimeoutMax, () => {
if (this.#role !== "leader") return;
if (this.#countSelf() + this.#responsive.size >= this.#majority()) return this.#scheduleQuorumCheck();
this.#leaderId = null;
this.#becomeFollower(this.#state.currentTerm);
});
}
#replicate() {
if (this.#config.batchDelay <= 0) {
for (const peer of this.#peers) this.#sendAppend(peer);
return;
}
this.#flushTimer ??= this.#setTimer(this.#config.batchDelay, () => {
this.#flushTimer = null;
if (this.#role === "leader") for (const peer of this.#peers) this.#sendAppend(peer);
});
}
#cancelFlush() {
this.#flushTimer?.();
this.#flushTimer = null;
}
#broadcastAppend() {
this.#cancelFlush(); // the broadcast carries everything the flush would have
for (const peer of this.#peers) this.#sendAppend(peer);
this.#heartbeatTimer?.();
this.#heartbeatTimer = this.#setTimer(this.#config.heartbeatInterval, () => {
this.#heartbeatTimer = null;
if (this.#role !== "leader") return;
this.#expireSnapshots();
this.#broadcastAppend();
});
}
#sendAppend(peer ) {
const next = this.#nextIndex.get(peer) ?? this.lastLogIndex + 1;
const { log, snapshot } = this.#state;
if (next < log.firstIndex && snapshot !== null) {
if (this.#snapshotInFlight.has(peer)) return this.#sendEntries(peer, log.firstIndex, 0);
this.#snapshotInFlight.set(peer, SNAPSHOT_RETRY_HEARTBEATS);
this.#host.send(peer, {
type: "InstallSnapshot",
term: this.#state.currentTerm,
leader: this.id,
lastIncludedIndex: log.snapshotIndex,
lastIncludedTerm: log.snapshotTerm,
snapshot,
members: this.#configAt(log.snapshotIndex),
readRound: this.#readRound,
});
return;
}
this.#sendEntries(peer, next, this.#config.maxBatch);
}
#sendEntries(peer , next , limit ) {
const prevLogIndex = next - 1;
this.#host.send(peer, {
type: "AppendEntries",
term: this.#state.currentTerm,
leader: this.id,
prevLogIndex,
prevLogTerm: this.#termAt(prevLogIndex),
entries: this.#state.log.slice(next, limit),
leaderCommit: this.#commitIndex,
readRound: this.#readRound,
});
}
#expireSnapshots() {
for (const [peer, left] of this.#snapshotInFlight) {
if (left > 1) this.#snapshotInFlight.set(peer, left - 1);
else this.#snapshotInFlight.delete(peer);
}
}
#advanceCommit() {
const term = this.#state.currentTerm;
for (let n = this.lastLogIndex; n > this.#commitIndex; n--) {
if (this.#termAt(n) !== term && !this.#config.unsafeCommitPreviousTerms) break;
let replicas = this.#countSelf();
for (const peer of this.#peers) if ((this.#matchIndex.get(peer) ?? 0) >= n) replicas++;
if (replicas >= this.#majority()) {
this.#setCommitIndex(n);
return;
}
}
}
#setCommitIndex(index ) {
if (index <= this.#commitIndex) return;
for (let i = this.#commitIndex + 1; i <= index; i++) {
this.#host.onCommit?.(this.id, i, this.#state.log.get(i) );
}
this.#commitIndex = index;
while (this.#lastApplied < this.#commitIndex) {
this.#lastApplied++;
const entry = this.#state.log.get(this.#lastApplied) ;
this.kv.apply(entry.command);
this.#host.onApply?.(this.id, this.#lastApplied, entry);
}
this.#maybeCompact();
this.#stepDownIfRemoved();
}
proposeConfig(members ) {
const refuse = (reason ) => ({
ok: false,
reason,
leaderHint: this.#leaderId,
});
if (this.#stopped || this.#role !== "leader") return refuse("not-leader");
if (this.#transfer !== null) return refuse("transferring");
const unsafe = this.#config.unsafeMultiServerChanges;
if (this.#configIndex > this.#commitIndex && !unsafe) return refuse("in-progress");
if (this.#termAt(this.#commitIndex) !== this.#state.currentTerm) return refuse("not-ready");
const next = [...new Set(members)].sort((a, b) => a - b);
const added = next.filter((m) => !this.#members.includes(m));
const removed = this.#members.filter((m) => !next.includes(m));
if (next.length === 0 || (added.length + removed.length !== 1 && !unsafe)) return refuse("invalid");
const term = this.#state.currentTerm;
const index = this.#state.log.append(Object.freeze({ term, command: { kind: "config", members: next } }));
this.#recomputeConfig();
for (const peer of this.#peers) this.#sendAppend(peer);
this.#advanceCommit();
return { ok: true, index, term };
}
addServer(server ) {
return this.proposeConfig([...this.#members, server]);
}
removeServer(server ) {
return this.proposeConfig(this.#members.filter((m) => m !== server));
}
#configAt(index ) {
const { log } = this.#state;
for (let i = Math.min(index, log.lastIndex); i >= log.firstIndex; i--) {
const command = (log.get(i) ).command;
if (command.kind === "config") return command.members;
}
return this.#state.snapshotMembers ?? this.#initialMembers;
}
#recomputeConfig() {
const { log } = this.#state;
this.#configIndex = 0;
for (let i = log.lastIndex; i >= log.firstIndex; i--) {
if ((log.get(i) ).command.kind === "config") {
this.#configIndex = i;
break;
}
}
this.#members = this.#configAt(log.lastIndex);
this.#peers = this.#members.filter((m) => m !== this.id);
if (this.#role !== "leader") return;
for (const peer of [...this.#nextIndex.keys()]) {
if (this.#peers.includes(peer)) continue;
this.#nextIndex.delete(peer);
this.#matchIndex.delete(peer);
this.#ackedRound.delete(peer);
this.#snapshotInFlight.delete(peer);
this.#responsive.delete(peer);
}
for (const peer of this.#peers) if (!this.#nextIndex.has(peer)) this.#trackPeer(peer);
}
#trackPeer(peer ) {
this.#nextIndex.set(peer, this.lastLogIndex + 1);
this.#matchIndex.set(peer, 0);
this.#ackedRound.set(peer, 0);
}
#stepDownIfRemoved() {
if (this.#role !== "leader" || this.#members.includes(this.id) || this.#configIndex > this.#commitIndex) return;
this.#leaderId = null;
this.#becomeFollower(this.#state.currentTerm);
}
#maybeCompact() {
const threshold = this.#config.snapshotThreshold;
const { log } = this.#state;
if (threshold <= 0 || this.#lastApplied - log.snapshotIndex < threshold) return;
const full = this.kv.snapshot();
const snapshot = this.#config.unsafeSnapshotWithoutSessions ? { ...full, sessions: [] } : full;
this.#state.snapshot = snapshot;
this.#state.snapshotMembers = this.#configAt(this.#lastApplied);
log.compactTo(this.#lastApplied);
this.#host.onSnapshot?.(this.id, this.#lastApplied, snapshot);
}
#loadSnapshot(index , snapshot ) {
this.kv.restore(snapshot);
this.#commitIndex = index;
this.#lastApplied = index;
this.#host.onSnapshot?.(this.id, index, snapshot);
}
#serveReads() {
if (this.#role !== "leader" || this.#pendingReads.length === 0) return;
const newest = (this.#pendingReads.at(-1) ).round;
if (newest > this.#readRound && this.#roundConfirmed(this.#readRound)) {
this.#readRound++;
this.#broadcastAppend();
}
if (this.#termAt(this.#commitIndex) !== this.#state.currentTerm) return;
const ready = [];
while (this.#pendingReads.length > 0 && this.#roundConfirmed((this.#pendingReads[0] ).round)) {
ready.push(this.#pendingReads.shift() );
}
const readIndex = this.#commitIndex;
for (const r of ready) r.done({ ok: true, readIndex });
}
#roundConfirmed(round ) {
if (round > this.#readRound) return false; // not started yet
let acks = this.#countSelf();
for (const peer of this.#peers) if ((this.#ackedRound.get(peer) ?? 0) >= round) acks++;
return acks >= this.#majority();
}
#failReads() {
const failed = this.#pendingReads;
this.#pendingReads = [];
for (const r of failed) r.done({ ok: false, leaderHint: this.#leaderId });
}
#termAt(index ) {
return this.#state.log.termAt(index) ?? -1;
}
#majority() {
return Math.floor(this.#members.length / 2) + 1;
}
#countSelf() {
return this.#members.includes(this.id) ? 1 : 0;
}
#setTimer(delay , fn ) {
return this.#host.setTimer(delay, () => {
if (!this.#stopped) fn();
});
}
#resetElectionTimer() {
this.#electionTimer?.();
const { electionTimeoutMin: min, electionTimeoutMax: max } = this.#config;
const delay = min + Math.floor(this.#host.random() * (max - min + 1));
this.#electionTimer = this.#setTimer(delay, () => this.#onElectionTimeout());
}
}

const DEFAULT_NETWORK = Object.freeze({
minDelay: 1,
maxDelay: 20,
dropRate: 0,
duplicateRate: 0,
});
class Cluster {
sim = new Simulator();
rng ;
ids ;
checker ;
network ;
raftConfig ;
#storage = new Map ();
#nodes = new Map ();
#group = new Map ();
#checkEvery ;
#trace ;
#delivered = 0;
#messagesSent = 0;
#installsDelivered = 0;
#compactedIndex = 0;
constructor(opts ) {
if (!Number.isInteger(opts.size) || opts.size < 1) throw new RangeError("cluster size must be >= 1");
this.rng = new Rng(opts.seed);
this.network = { ...DEFAULT_NETWORK, ...opts.network };
this.raftConfig = { ...DEFAULT_RAFT_CONFIG, ...opts.raft };
this.#checkEvery = opts.checkEvery ?? 50;
this.#trace = opts.trace;
this.ids = Array.from({ length: opts.size }, (_, i) => i + 1);
this.checker = new SafetyChecker(this.ids);
for (const id of this.ids) {
this.#storage.set(id, {
currentTerm: 0,
votedFor: null,
log: new RaftLog(),
snapshot: null,
initialMembers: [...this.ids],
snapshotMembers: null,
});
this.#startNode(id);
}
}
get now() {
return this.sim.now;
}
get messagesSent() {
return this.#messagesSent;
}
get installsDelivered() {
return this.#installsDelivered;
}
get compactedIndex() {
return this.#compactedIndex;
}
node(id ) {
return this.#nodes.get(id) ?? null;
}
isUp(id ) {
return this.node(id) !== null;
}
upNodes() {
return this.ids.map((id) => this.node(id)).filter((n) => n !== null);
}
leader() {
let best = null;
for (const n of this.upNodes()) {
if (n.role === "leader" && (best === null || n.term > best.term)) best = n;
}
return best;
}
logOf(id ) {
return (this.#storage.get(id) ).log;
}
propose(command ) {
const leader = this.leader();
if (leader === null) return { ok: false, leaderHint: null, node: null };
return { ...leader.propose(command), node: leader.id };
}
spawn() {
const id = Math.max(...this.ids) + 1;
this.ids.push(id);
this.#storage.set(id, {
currentTerm: 0,
votedFor: null,
log: new RaftLog(),
snapshot: null,
initialMembers: [],
snapshotMembers: null,
});
this.#startNode(id);
this.#log(`n${id} spawned`);
return id;
}
members() {
return this.leader()?.members ?? null;
}
crash(id ) {
const node = this.node(id);
if (node === null) throw new Error(`node ${id} is already down`);
node.stop();
this.#nodes.set(id, null);
this.#log(`n${id} crashed`);
}
restart(id ) {
if (this.isUp(id)) throw new Error(`node ${id} is already up`);
this.#startNode(id);
this.#log(`n${id} restarted`);
}
partition(...groups ) {
this.#group.clear();
groups.forEach((g, i) => g.forEach((id) => this.#group.set(id, i)));
let next = groups.length;
for (const id of this.ids) if (!this.#group.has(id)) this.#group.set(id, next++);
this.#log(`partition ${groups.map((g) => `[${g.join(",")}]`).join(" ")}`);
}
heal() {
this.#group.clear();
this.#log("network healed");
}
runFor(ticks ) {
this.sim.runUntil(this.sim.now + ticks);
this.checkLogs();
}
runUntil(pred , maxTicks , step = 10) {
const deadline = this.sim.now + maxTicks;
while (!pred()) {
if (this.sim.now >= deadline) return false;
this.sim.runUntil(Math.min(deadline, this.sim.now + step));
}
this.checkLogs();
return true;
}
checkLogs() {
const logs = new Map ();
for (const id of this.ids) logs.set(id, this.logOf(id));
this.checker.checkLogs(logs);
}
#startNode(id ) {
const peers = ((this.#storage.get(id) ).initialMembers ?? []).filter((p) => p !== id);
const node = new RaftNode(id, peers, this.#storage.get(id) , this.#host(id), this.raftConfig);
this.#nodes.set(id, node);
this.checker.nodeStarted(id);
node.start();
}
#host(id ) {
return {
random: () => this.rng.next(),
send: (to, msg) => this.#send(id, to, msg),
setTimer: (delay, fn) => this.sim.schedule(delay, fn),
onLeader: (node, term, log, election) => {
this.#log(`n${node} became leader of term ${term}`);
this.checker.leaderElected(node, term, log, election);
},
onCommit: (node, index, entry) => this.checker.entryCommitted(node, index, entry),
onApply: (node, index, entry) => this.checker.entryApplied(node, index, entry),
onSnapshot: (node, index, snapshot) => {
this.#log(`n${node} snapshot at index ${index}`);
this.#compactedIndex = Math.max(this.#compactedIndex, index);
this.checker.snapshotLoaded(node, index, snapshot);
},
};
}
#connected(a , b ) {
return this.#group.size === 0 || this.#group.get(a) === this.#group.get(b);
}
#send(from , to , msg ) {
this.#messagesSent++;
const net = this.network;
if (!this.#connected(from, to) || this.rng.chance(net.dropRate)) { this.onDrop?.(from, to, msg); return; }
const copies = this.rng.chance(net.duplicateRate) ? 2 : 1;
for (let c = 0; c < copies; c++) {
const delay = this.rng.int(net.minDelay, net.maxDelay + 1);
this.onSend?.(from, to, msg, delay);
this.sim.schedule(delay, () => this.#deliver(from, to, msg));
}
}
#deliver(from , to , msg ) {
if (!this.#connected(from, to)) return;
const node = this.node(to);
if (node === null) return;
if (msg.type === "InstallSnapshot") this.#installsDelivered++;
node.receive(msg);
if (++this.#delivered % this.#checkEvery === 0) this.checkLogs();
}
#log(line ) {
this.#trace?.(`[t=${String(this.sim.now).padStart(6)}] ${line}`);
}
}
export{Cluster};
