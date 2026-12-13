/* bt-core.js: the Backtrack Dojo's logic, shared by the exercise (index.html)
   and (later) the batch grader, so both build the same room, judge the same
   moves and give the same grade. Exposes window.BT.
   Needs dojo-core.js (window.DOJO) loaded first.

   The exercise: a robot vacuum cleans a room by depth-first search with
   backtracking, the algorithm of COMP 220 HW4. The room is a square grid with
   walls. The robot moves one square up, down, left or right (no diagonals).
   From its square it moves to any neighbouring open square it has not cleaned
   yet (the call goes deeper); when there is none, the call returns and the
   robot steps back to the square it came from. The search is over when the
   call on the start square returns.                                        */
(function (root) {
'use strict';
var D = root.DOJO;
var DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];   // up, right, down, left

/* ================= the room =================
   side: squares per side; cells are numbered row by row, cell = r * side + c.
   wall[cell], start, nb[cell] = open neighbours (up, right, down, left),
   reach[cell] = reachable from start, k = number of reachable squares.      */
function build(side, wall, start) {
  var N = side * side, nb = [], reach = new Array(N).fill(false), k = 0;
  for (var v = 0; v < N; v++) {
    var r = Math.floor(v / side), c = v % side, a = [];
    if (!wall[v]) DIRS.forEach(function (d) {
      var rr = r + d[0], cc = c + d[1];
      if (rr >= 0 && rr < side && cc >= 0 && cc < side && !wall[rr * side + cc]) a.push(rr * side + cc);
    });
    nb.push(a);
  }
  var q = [start]; reach[start] = true;
  while (q.length) { var u = q.shift(); k++; nb[u].forEach(function (w) { if (!reach[w]) { reach[w] = true; q.push(w); } }); }
  return { n: side, side: side, N: N, wall: wall, start: start, nb: nb, reach: reach, k: k,
           open: wall.filter(function (x) { return !x; }).length };
}
/* A seeded room: about a quarter of the squares are walls. Rooms are redrawn
   until the robot can reach most of the open floor, the search has a real
   choice to make (a square with three or more open neighbours) and at least
   two dead ends (so the robot must back up more than once).                 */
function generate(seedStr, side) {
  var rnd = D.mulberry32(D.hashStr('bt|' + seedStr + '|' + side)), N = side * side, best = null;
  for (var attempt = 0; attempt < 400; attempt++) {
    var wall = [];
    for (var i = 0; i < N; i++) wall.push(rnd() < 0.26);
    var opens = []; wall.forEach(function (w, i) { if (!w) opens.push(i); });
    if (opens.length < N * 0.6) continue;
    var G = build(side, wall, opens[Math.floor(rnd() * opens.length)]);
    if (!best) best = G;
    if (G.k < Math.max(6, Math.ceil(N * 0.55))) continue;
    var branch = 0, dead = 0;
    for (var v = 0; v < N; v++) if (G.reach[v]) { if (G.nb[v].length >= 3) branch++; if (G.nb[v].length === 1 && v !== G.start) dead++; }
    if (branch < 1 || dead < 2) continue;
    return G;
  }
  return best;
}
/* An instructor-written room: rows joined by dots, o = open floor, x = wall,
   s = the start square.   g=soox.oxoo.ooox.xooo                            */
function parseRoom(g) {
  var rows = String(g).toLowerCase().split('.').filter(Boolean), side = Math.max(2, Math.min(10, rows.length)), wall = [], start = -1;
  for (var r = 0; r < side; r++) for (var c = 0; c < side; c++) {
    var ch = (rows[r] || '').charAt(c) || 'x';
    wall.push(ch !== 'o' && ch !== 's');
    if (ch === 's' && start < 0) start = r * side + c;
  }
  if (start < 0) { start = wall.indexOf(false); if (start < 0) { start = 0; wall[0] = false; } }
  return build(side, wall, start);
}
function rc(G, v) { return { r: Math.floor(v / G.side), c: v % G.side }; }
/* squares are named like a spreadsheet: column letter, row number (B3) */
function name(G, v) { var p = rc(G, v); return String.fromCharCode(65 + p.c) + (p.r + 1); }
function adjacent(G, a, b) { var p = rc(G, a), q = rc(G, b); return Math.abs(p.r - q.r) + Math.abs(p.c - q.c) === 1; }

/* ================= the board, and the moves on it =================
   The page simulates the search alongside the student; every move is judged
   on the board as it stands, never against an answer key, so any valid
   depth-first order passes.

   Moves (op letter, payload):
     p v      the robot moves to square v (a new call: v goes on the stack)
     f [v]    the call on the robot's square returns: the robot steps back to
              the square below it on the stack (v, when given, must be that
              square). When the start square's call returns the search is over
     d        the student declares the search over (free mode only)
     r        start over
     e        end a self-test (test=1 links); the board does not change
     u        undo the previous move that changed the board
   A refused move is logged with an x in front (xp7, xf) and changes nothing.

   Two modes. STRICT (practice): a step the search would not take is refused
   with a reason. FREE (exam links, and a self-test until it ends): the page
   says nothing and lets wrong steps happen, as long as the robot could
   physically make them; replay marks each one as a mistake:
     early     stepped back while the square still had an uncleaned neighbour
               (those squares may end up never cleaned)
     revisit   drove onto a cleaned square that is not the one it came from
               (a wasted call: the square goes on the stack again)
     notover   declared the search over before the first call had returned
   Walls, jumps and diagonal moves are refused in both modes.
   Encoded as <seconds since previous>[x]<op><payload>, joined by _:
     3p1_2.4p6_4xf_0.8p7_2f ...   (seconds may carry one decimal)           */
function emptyState(G) {
  var vis = new Array(G.N).fill(false); vis[G.start] = true;
  return { stack: [G.start], vis: vis, done: false };
}
function clone(s) { return { stack: s.stack.slice(), vis: s.vis.slice(), done: s.done }; }
function top(s) { return s.stack.length ? s.stack[s.stack.length - 1] : -1; }
function below(s) { return s.stack.length > 1 ? s.stack[s.stack.length - 2] : -1; }
function freshNb(G, s, v) { return G.nb[v].filter(function (w) { return !s.vis[w]; }); }

/* Why a move is not allowed: { cat, msg } or null if it is.
   cat: over | wall | far | diag | revisit | early | notparent              */
function freeOf(q) { return !!(q.lock || q.per || q.test === '1'); }
/* in free mode: the kind of mistake an allowed move is, or null */
function mistake(G, s, op) {
  var t = top(s);
  if (op.op === 'p') return s.vis[op.v] ? 'revisit' : null;
  if (op.op === 'f') return freshNb(G, s, t).length ? 'early' : null;
  if (op.op === 'd') return s.stack.length > 1 || freshNb(G, s, t).length ? 'notover' : null;
  return null;
}
function judge(G, s, op, free) {
  if (op.op === 'r' || op.op === 'e') return null;
  if (s.done) return { cat: 'over', msg: 'The search is over: every call has returned.' };
  var t = top(s), v = op.v;
  if (op.op === 'p') {
    if (!(v >= 0 && v < G.N)) return { cat: 'far', msg: 'No such square.' };
    if (G.wall[v]) return { cat: 'wall', msg: name(G, v) + ' is a wall. The robot cannot go there.' };
    if (!adjacent(G, t, v)) {
      var p = rc(G, t), q = rc(G, v);
      if (Math.abs(p.r - q.r) === 1 && Math.abs(p.c - q.c) === 1) return { cat: 'diag', msg: 'No diagonal moves: the robot goes up, down, left or right.' };
      return { cat: 'far', msg: 'The robot is on ' + name(G, t) + ' and moves one square at a time; ' + name(G, v) + ' is not next to it.' };
    }
    if (s.vis[v] && !free) return { cat: 'revisit', msg: name(G, v) + ' has already been cleaned. The search only goes to squares it has not visited.' };
    return null;
  }
  if (op.op === 'f') {
    if (v != null && v !== below(s)) return { cat: 'notparent', msg: 'When a call returns, the robot steps back to the square it came from' + (below(s) >= 0 ? ' (' + name(G, below(s)) + ')' : '') + '.' };
    if (free && below(s) < 0) return { cat: 'notparent', msg: 'The robot is on the start square: there is no square to step back to.' };
    if (!free && freshNb(G, s, t).length) return { cat: 'early', msg: name(G, t) + ' still has a neighbor that has not been cleaned, so its call is not finished.' };
    return null;
  }
  if (op.op === 'd') return free ? null : { cat: 'far', msg: 'Unknown move.' };
  return { cat: 'far', msg: 'Unknown move.' };
}
function whyNot(G, s, op, free) { var j = judge(G, s, op, free); return j ? j.msg : null; }
/* The search is over when the robot has unwound all the way back to the
   start square and nothing around it is left to clean. No button says so:
   in strict mode the board stops there by itself (done); in free mode the
   page gives no sign, and a run counts as finished only if it ends in this
   state (so a student who wanders off again is no longer finished).        */
function atEnd(G, s) { return s.stack.length === 1 && s.stack[0] === G.start && !freshNb(G, s, G.start).length; }
function apply(G, s, op, free) {
  var t = clone(s);
  if (op.op === 'r') t = emptyState(G);
  else if (op.op === 'p') { t.stack.push(op.v); t.vis[op.v] = true; }
  else if (op.op === 'f') { t.stack.pop(); if (!t.stack.length || (!free && atEnd(G, t))) t.done = true; }
  else if (op.op === 'd') t.done = true;
  return t;
}
/* states[k] = board after the first k moves; why[k-1] = reason move k was
   refused (or null); cat[k-1] its category; undoable[k] = undo possible     */
function replay(G, ops, free) {
  var states = [emptyState(G)], why = [], cat = [], mark = [], undoable = [false], stack = [];
  free = !!free;
  ops.forEach(function (op) {
    var cur = states[states.length - 1], j = null;
    mark.push(null);
    if (op.op === 'e' && !op.x) { free = false; states.push(cur); why.push(null); cat.push(null); undoable.push(stack.length > 0); return; }
    if (op.op === 'u') { if (stack.length) states.push(stack.pop()); else { j = { cat: 'undo', msg: 'Nothing to undo.' }; states.push(cur); } }
    else if (op.x) { j = judge(G, cur, op, free) || { cat: 'other', msg: 'Refused.' }; states.push(cur); }
    else {
      j = judge(G, cur, op, free);
      if (j) { op.forged = true; states.push(cur); }          // only a hand-edited link gets here
      else { if (free) mark[mark.length - 1] = mistake(G, cur, op); stack.push(cur); states.push(apply(G, cur, op, free)); }
    }
    why.push(j ? j.msg : null); cat.push(j ? j.cat : null); undoable.push(stack.length > 0);
  });
  return { states: states, why: why, cat: cat, mark: mark, undoable: undoable, free: free };
}
function encodeOps(ops) {
  return ops.map(function (o) { return o.dt + (o.x ? 'x' : '') + o.op + (o.v != null && o.v >= 0 ? o.v : ''); }).join('_');
}
function decodeOps(str) {
  if (!str) return [];
  return String(str).split('_').map(function (tok) {
    var m = /^(\d+(?:\.\d)?)(x?)([pfdrue])(\d*)$/.exec(tok); if (!m) return null;
    var o = { dt: +m[1], op: m[3] };
    if (m[2]) o.x = true;
    if (m[4] !== '') o.v = +m[4];
    return o;
  }).filter(Boolean);
}
function describe(G, o) {
  return o.op === 'p' ? 'Move to ' + name(G, o.v)
    : o.op === 'f' ? 'Step back (the call returns)'
    : o.op === 'd' ? 'Declare the search over'
    : o.op === 'r' ? 'Start over' : o.op === 'e' ? 'End test' : 'Undo';
}
/* The moves among the first k that are still in force: not undone, not
   refused, and after the last surviving start-over.                        */
function liveMoves(ops, k) {
  var live = [];
  ops.slice(0, k).forEach(function (o, i) { if (o.op === 'e') return; if (o.op === 'u') live.pop(); else if (!o.x && !o.forged) live.push(i); });
  for (var li = live.length - 1; li >= 0; li--) if (ops[live[li]].op === 'r') { live = live.slice(li + 1); break; }
  return live;
}

/* ================= demo: a correct run =================
   Tries the neighbours in the order up, right, down, left.                 */
function demoRun(G) {
  var ops = [], vis = new Array(G.N).fill(false);
  function dfs(u) {
    vis[u] = true;
    G.nb[u].forEach(function (w) { if (!vis[w]) { ops.push({ op: 'p', v: w, dt: 2 }); dfs(w); ops.push({ op: 'f', dt: 2 }); } });
  }
  dfs(G.start);
  return ops;
}
var DEMO_FIELDS = ['demo', 's', 'n', 'g'];
var DEMO_SEALER = D.makeSealer([73, 95, 84, 79, 70, 68, 66, 89, 68, 73, 68, 95, 77, 72, 68, 78, 90, 67, 81, 71].map(function (c) { return String.fromCharCode(c ^ 0x2b); }).join(''), DEMO_FIELDS);
function demoLink(base, q) {
  var d = { demo: '1', s: q.s, n: q.n, g: q.g };
  var parts = []; DEMO_FIELDS.forEach(function (k) { if (d[k] !== undefined && d[k] !== null && d[k] !== '') parts.push(k + '=' + D.enc(d[k])); });
  return base + '#' + parts.join('&') + '&dz=' + DEMO_SEALER.seal(d);
}
function demoOk(q) {
  if (q.lock || q.per) return false;                           // never an exam room
  if (!q.g && /^[a-z0-9]{6}$/.test(q.s || '')) return true;    // practice seed
  var d = {}; DEMO_FIELDS.forEach(function (k) { d[k] = q[k]; });
  return q.dz === DEMO_SEALER.seal(d);
}

/* ================= links =================
   #s=<seed>&n=<side>[&g=<room>][&lock=1][&per=1][&r=..][&t0=..][&name=..]
    [&p=1][&at=..][&a=<moves>][&z=<seal>]     (same conventions as the KS Dojo)
   test=1: a self-test (Test me); sealed with a second key, like the KS Dojo. */
var SEAL_FIELDS = ['v', 's', 'n', 'g', 'lock', 'per', 'r', 't0', 'name', 'p', 'at', 'a'];
var FIELDS = ['v', 's', 'n', 'g', 'test', 'lock', 'per', 'r', 't0', 'name', 'p', 'at', 'a'];   // order in the link
var SEAL_KEY = [73, 74, 72, 64, 95, 89, 74, 72, 64, 85, 79, 68, 65, 68, 85, 93, 74, 72, 94, 94].map(function (c) { return String.fromCharCode(c ^ 0x2b); }).join('');
var SEALER = D.makeSealer(SEAL_KEY, SEAL_FIELDS), TEST_SEALER = D.makeSealer(SEAL_KEY + '|test', SEAL_FIELDS);
function seal(q) { return (q.test === '1' ? TEST_SEALER : SEALER).seal(q); }
function sealOk(q) { return !q.a && !q.p ? true : q.z === seal(q); }
function clampN(n) { return Math.max(4, Math.min(8, parseInt(n, 10) || 5)); }
function roomOf(q) {
  if (q.g) return parseRoom(q.g);
  return generate(D.graphSeedOf(q), clampN(q.n));
}

/* ================= grading =================
   Every move the board accepts is a correct step, so a finished run has
   cleaned every reachable square. The evidence is in how the student got
   there: refused moves by kind (above all 'early': stepping back while an
   uncleaned neighbour remains, and 'revisit' / 'notparent': not knowing
   where a returning call goes), undos, and where they paused.
   A full run is (k - 1) moves forward and (k - 1) steps back: 2(k - 1).     */
var CATS = ['early', 'notparent', 'revisit', 'far', 'diag', 'wall', 'over'];
var MISTAKES = ['early', 'revisit', 'notover'];
var MISTAKE_TEXT = { early: 'stepped back too soon', revisit: 'drove onto a cleaned square', notover: 'ended the search too soon' };
var CAT_TEXT = { early: 'stepped back too soon', notparent: 'stepped back to the wrong square', revisit: 'went to a cleaned square',
  far: 'jumped', diag: 'diagonal move', wall: 'into a wall', over: 'after the search was over' };
function analyze(link) {
  var q = D.readHash(link), G = roomOf(q), ops = decodeOps(q.a), R = replay(G, ops, freeOf(q)), S = R.states, fin = S[S.length - 1];
  var times = [0]; ops.forEach(function (o, i) { times.push(times[i] + o.dt); });
  var refused = {}, nRefused = 0, forged = 0, undos = 0, restarts = 0, moveWaits = [], backWaits = [], testEndAt = null, maxDepth = 1;
  CATS.forEach(function (c) { refused[c] = 0; });
  ops.forEach(function (o, i) {
    if (o.op === 'e' && !o.x && testEndAt === null) testEndAt = times[i + 1];
    if (o.forged) { forged++; return; }
    if (o.x) { nRefused++; var c = R.cat[i]; refused[c] = (refused[c] || 0) + 1; return; }
    if (o.op === 'u') { undos++; return; }
    if (o.op === 'r') { restarts++; return; }
    if (o.op === 'p') moveWaits.push(o.dt);
    if (o.op === 'f' || o.op === 'd') backWaits.push(o.dt);
    maxDepth = Math.max(maxDepth, S[i + 1].stack.length);
  });
  var live = liveMoves(ops, ops.length), steps = live.filter(function (i) { return ops[i].op === 'p' || ops[i].op === 'f' || ops[i].op === 'd'; }).length;
  var total = 2 * (G.k - 1), cleaned = fin.vis.filter(Boolean).length;
  var free0 = freeOf(q), over = fin.done || (free0 && atEnd(G, fin));   // finished: unwound back to the start
  // mistakes the page let happen (free mode): all of them, and those still in force
  var mistakes = {}, liveMistakes = {}, nMistakes = 0, nLiveMistakes = 0;
  MISTAKES.forEach(function (c) { mistakes[c] = 0; liveMistakes[c] = 0; });
  R.mark.forEach(function (c) { if (c) { mistakes[c]++; nMistakes++; } });
  live.forEach(function (i) { var c = R.mark[i]; if (c) { liveMistakes[c]++; nLiveMistakes++; } });
  // score: share of the reachable squares cleaned, times how direct the run
  // was (a correct search takes exactly 2(k - 1) steps; wasted moves lower it).
  // An unfinished run cannot score more than its share of the steps.
  var coverage = cleaned / G.k, efficiency = steps > total ? total / steps : 1;
  // Ending the search before the first call has returned (robot not unwound
  // back to the start) leaves part of the search undone: scale by the share
  // of a correct search's steps that were taken.
  var score = (over ? coverage : Math.min(coverage, steps / total)) * efficiency;
  if (over && liveMistakes.notover) score *= Math.min(1, steps / total);
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }
  var sig = function (list) { return list.map(function (o) { return (o.op === 'd' ? 'f' : o.op) + (o.op === 'p' ? o.v : ''); }).join(' '); };
  var matchesDemo = over && sig(live.map(function (i) { return ops[i]; })) === sig(demoRun(G));
  var gaps = live.slice(1).map(function (i) { return ops[i].dt; }), gm = mean(gaps), timingCV = null;
  if (gaps.length >= 15) timingCV = gm > 0 ? Math.sqrt(mean(gaps.map(function (d) { return (d - gm) * (d - gm); }))) / gm : 0;
  return {
    q: q, G: G, ops: ops, R: R, final: fin, times: times,
    sealOk: sealOk(q), forged: forged, test: q.test === '1', testEndAt: testEndAt,
    free: free0, done: over, perfect: over && cleaned === G.k && steps === total && !nLiveMistakes,
    steps: steps, total: total, cleaned: cleaned, k: G.k, missed: G.k - cleaned,
    coverage: coverage, efficiency: efficiency, score: score,
    mistakes: mistakes, nMistakes: nMistakes, liveMistakes: liveMistakes, nLiveMistakes: nLiveMistakes,
    refused: refused, nRefused: nRefused, undos: undos, restarts: restarts, maxDepth: maxDepth,
    meanMoveWait: mean(moveWaits), meanBackWait: mean(backWaits),
    matchesDemo: matchesDemo, timingCV: timingCV, timedMoves: gaps.length,
    seconds: times[times.length - 1],
    submitted: D.toDate(q.at), started: D.toDate(q.t0),
    total_s: q.t0 && q.at ? Math.max(0, Math.round((parseInt(q.at, 36) - parseInt(q.t0, 36)) / 1000)) : null
  };
}

root.BT = { generate: generate, parseRoom: parseRoom, roomOf: roomOf, clampN: clampN, build: build,
  rc: rc, name: name, adjacent: adjacent, top: top, below: below, freshNb: freshNb,
  emptyState: emptyState, atEnd: atEnd, freeOf: freeOf, mistake: mistake, MISTAKES: MISTAKES, MISTAKE_TEXT: MISTAKE_TEXT, judge: judge, whyNot: whyNot, apply: apply, replay: replay,
  encodeOps: encodeOps, decodeOps: decodeOps, describe: describe, liveMoves: liveMoves,
  FIELDS: FIELDS, seal: seal, sealOk: sealOk, analyze: analyze, CATS: CATS, CAT_TEXT: CAT_TEXT,
  demoRun: demoRun, demoLink: demoLink, demoOk: demoOk };
})(typeof window !== 'undefined' ? window : global);
