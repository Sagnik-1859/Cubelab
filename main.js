import * as THREE from 'three';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const HALF = Math.PI / 2;

/* ---------------- renderer / scene ---------------- */
const mount = $('#scene');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
catch (e) {
  mount.innerHTML = '<p style="padding:20px;color:#9cacc8;font:13px sans-serif">WebGL is not available in this browser, so the 3D cube cannot start.</p>';
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(mount.clientWidth, mount.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
mount.appendChild(renderer.domElement);
const el = renderer.domElement;
let dirty = true;                       // render only when something changed

scene.add(new THREE.HemisphereLight(0xdceaff, 0x26334d, 2.0));
const key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(5, 8, 7); scene.add(key);
const fill = new THREE.DirectionalLight(0x6e8dff, 1.2); fill.position.set(-5, -2, -5); scene.add(fill);

/* ---------------- cube model ---------------- */
const COLORS = { R: 0xe94b55, L: 0xff963e, U: 0xf5f5f0, D: 0xf0d447, F: 0x35c98b, B: 0x4285e8 };
const FACES = [['R', [1, 0, 0]], ['L', [-1, 0, 0]], ['U', [0, 1, 0]], ['D', [0, -1, 0]], ['F', [0, 0, 1]], ['B', [0, 0, -1]]];
const SP = 1.015, SIZE = .97;
const root = new THREE.Group(); scene.add(root);
const bodyMat = new THREE.MeshStandardMaterial({ color: 0x11151e, roughness: .42, metalness: .08 });
const bodyGeo = new THREE.BoxGeometry(SIZE, SIZE, SIZE), stickerGeo = new THREE.PlaneGeometry(.78, .78);
const stickerMats = Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, new THREE.MeshStandardMaterial({ color: c, roughness: .3, metalness: .02 })]));
const cubies = [], bodies = [], stickers = [];
const Z = new THREE.Vector3(0, 0, 1);

for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
  const g = new THREE.Group(); g.position.set(x * SP, y * SP, z * SP);
  const cubie = { mesh: g, coord: [x, y, z], home: [x, y, z] };
  const body = new THREE.Mesh(bodyGeo, bodyMat); body.userData.cubie = cubie; g.add(body);
  bodies.push(body); cubies.push(cubie);
  for (const [name, n] of FACES) {
    if (n[0] * x + n[1] * y + n[2] * z !== 1) continue;      // sticker only on outer faces
    const s = new THREE.Mesh(stickerGeo, stickerMats[name]);
    s.position.set(n[0] * .491, n[1] * .491, n[2] * .491);
    s.quaternion.setFromUnitVectors(Z, new THREE.Vector3(...n));
    s.userData.name = name; g.add(s); stickers.push(s);
  }
  root.add(g);
}

/* ---------------- camera (orbit with inertia) ---------------- */
let theta = .6657, phi = 1.0768, radius = 10.6, vTheta = 0, vPhi = 0, lastMoveT = 0;
function updateCamera() {
  camera.position.set(radius * Math.sin(phi) * Math.sin(theta), radius * Math.cos(phi), radius * Math.sin(phi) * Math.cos(theta));
  camera.lookAt(0, 0, 0); dirty = true;
}
function resize() {
  const w = mount.clientWidth, h = mount.clientHeight; if (!w || !h) return;
  camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h); dirty = true;
}
new ResizeObserver(resize).observe(mount);

/* ---------------- moves ---------------- */
const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
// [axis, layer, quarter-turns about +axis for the clockwise (unprimed) move]
const MOVES = { R: [0, 1, -1], L: [0, -1, 1], M: [0, 0, 1], U: [1, 1, -1], D: [1, -1, 1], E: [1, 0, 1], F: [2, 1, -1], B: [2, -1, 1], S: [2, 0, -1] };
const amountOf = m => m.endsWith("'") ? -1 : m.endsWith('2') ? 2 : 1;
const invert = m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : m[0] + "'";
function parse(m) { const [axis, layer, d] = MOVES[m[0]]; return { axis, layer, q: amountOf(m) * d }; }
function notationFor(axis, layer, q) {
  for (const [k, [a, l, d]] of Object.entries(MOVES)) if (a === axis && l === layer) {
    const amt = q * d; return Math.abs(amt) === 2 ? k + '2' : amt > 0 ? k : k + "'";
  }
}
const tween = (from, to, dur, fn) => new Promise(res => {
  const t0 = performance.now();
  (function f(now) {
    const t = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - t, 3);
    fn(from + (to - from) * e); dirty = true;
    t < 1 ? requestAnimationFrame(f) : res();
  })(t0);
});
function startPivot(axis, layer) {
  const pivot = new THREE.Group(); root.add(pivot);
  const set = cubies.filter(c => c.coord[axis] === layer);
  set.forEach(c => pivot.attach(c.mesh));
  return { pivot, set };
}
const _m = new THREE.Matrix4();
function endPivot(p) {
  p.set.forEach(c => {
    const m = c.mesh; root.attach(m);
    c.coord = m.position.toArray().map(v => Math.round(v / SP) || 0);         // snap away float drift
    m.position.set(...c.coord.map(v => v * SP));
    _m.makeRotationFromQuaternion(m.quaternion); _m.fromArray(_m.elements.map(Math.round));
    m.quaternion.setFromRotationMatrix(_m);
  });
  root.remove(p.pivot); dirty = true;
}

let busy = false, history = [], scrambledPending = false;
const queue = [];
function enqueue(m, rec = true, fast = false) { queue.push({ m, rec, fast }); if (!busy) runQueue(); }
async function runQueue() {
  busy = true;
  while (queue.length) {
    const { m, rec, fast } = queue.shift();
    const { axis, layer, q } = parse(m);
    const p = startPivot(axis, layer);
    const dur = (fast ? 60 : queue.length > 2 ? 70 : 150) * (Math.abs(q) === 2 ? 1.4 : 1);
    await tween(0, q * HALF, dur, a => p.pivot.quaternion.setFromAxisAngle(AX[axis], a));
    endPivot(p);
    if (rec) recordMove(m);
  }
  busy = false; checkSolved();
}
function recordMove(m) {
  const f = m[0], a = amountOf(m) === -1 ? 3 : amountOf(m), last = history[history.length - 1];
  if (last && last[0] === f) {                       // merge R R -> R2, R R' -> nothing
    const t = (amountOf(last) === -1 ? 3 : amountOf(last)) + a; history.pop();
    const r = t % 4; if (r) history.push(f + ['', '', '2', "'"][r]);
  } else history.push(m);
  updateHistory();
  if (scrambledPending && !timer.running) startTimer();
  scrambledPending = false;
}
function undo() {
  if (busy || !history.length) return;
  const m = history.pop(); updateHistory(); enqueue(invert(m), false);
}
function updateHistory() {
  $('#moveCount').textContent = history.length;
  $('#historyLabel').textContent = `${history.length} move${history.length === 1 ? '' : 's'}`;
  const h = $('#history'); h.innerHTML = '';
  if (!history.length) { h.innerHTML = '<span class="empty-state">Your moves will appear here.</span>'; return; }
  history.slice(-36).forEach(m => { const s = document.createElement('span'); s.className = 'history-token'; s.textContent = m; h.appendChild(s); });
}
function isSolved() {
  const seen = {}, q = new THREE.Quaternion(), n = new THREE.Vector3();
  for (const s of stickers) {
    n.copy(Z).applyQuaternion(s.getWorldQuaternion(q)).round();
    const k = n.toArray().join(','); seen[k] ??= s.userData.name;
    if (seen[k] !== s.userData.name) return false;
  }
  return true;
}
function checkSolved() { if (timer.running && history.length && isSolved()) stopTimer(true); }

/* ---------------- touch / mouse: turn layers, orbit, pinch ---------------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const toScreen = v => { const q = v.clone().project(camera), r = el.getBoundingClientRect(); return new THREE.Vector2(q.x * r.width / 2, -q.y * r.height / 2); };
function pick(x, y) {
  const r = el.getBoundingClientRect();
  ndc.set((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(bodies, false)[0]; if (!hit) return null;
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld), a = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)], i = a.indexOf(Math.max(...a));
  const nn = new THREE.Vector3(); nn.setComponent(i, Math.sign(n.getComponent(i)));
  return { cubie: hit.object.userData.cubie, n: nn, point: hit.point.clone() };
}

const pts = new Map();
let mode = null, down = null, turning = null, pinchD = 0;
const pinchDist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };

el.addEventListener('pointerdown', e => {
  el.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  $('#sceneHint').classList.add('hide');
  if (pts.size === 2) { if (mode !== 'turning') { mode = 'pinch'; down = null; pinchD = pinchDist(); } return; }
  if (pts.size > 2) return;
  const hit = busy ? null : pick(e.clientX, e.clientY);
  down = { x: e.clientX, y: e.clientY, hit };
  mode = hit ? 'pending' : 'orbit'; vTheta = vPhi = 0;
});

el.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (mode === 'pinch' && pts.size === 2) {
    const d = pinchDist(); radius = clamp(radius * pinchD / d, 7, 16); pinchD = d; updateCamera(); return;
  }
  if (!down || pts.size !== 1) return;
  if (mode === 'pending' && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) beginTurn(e);
  if (mode === 'turning') updateTurn(e);
  else if (mode === 'orbit') {
    vTheta = -dx * .008; vPhi = dy * .008; lastMoveT = performance.now();
    theta += vTheta; phi = clamp(phi + vPhi, .25, Math.PI - .25); updateCamera();
  }
});

function beginTurn(e) {
  const { n, cubie, point } = down.hit, d = [e.clientX - down.x, e.clientY - down.y], p0 = toScreen(point);
  let best = null;
  for (const a of AX) {                                   // the two face directions a finger could slide along
    if (Math.abs(a.dot(n)) > .5) continue;
    const sd = toScreen(point.clone().add(a)).sub(p0), dot = sd.x * d[0] + sd.y * d[1];
    if (!best || Math.abs(dot) > Math.abs(best.dot)) best = { a, sd, dot };
  }
  const sign = Math.sign(best.dot) || 1, t = best.a.clone().multiplyScalar(sign);
  const rotAxis = new THREE.Vector3().crossVectors(n, t);   // turning about n x t moves the face along t
  const axis = [rotAxis.x, rotAxis.y, rotAxis.z].findIndex(v => Math.abs(v) > .5);
  const layer = cubie.coord[axis], sdir = best.sd.clone().multiplyScalar(sign);
  turning = { axis, layer, rotAxis, ppu: sdir.length(), dir: sdir.clone().normalize(), axisSign: Math.sign(rotAxis.getComponent(axis)), angle: 0, v: 0, lastAlong: 0, lastT: performance.now(), ...startPivot(axis, layer) };
  mode = 'turning'; busy = true;
}
function updateTurn(e) {
  const t = turning, along = (e.clientX - down.x) * t.dir.x + (e.clientY - down.y) * t.dir.y, now = performance.now();
  t.angle = clamp(along / (t.ppu * 1.6), -Math.PI, Math.PI);
  t.pivot.quaternion.setFromAxisAngle(t.rotAxis, t.angle); dirty = true;
  if (now - t.lastT > 8) { t.v = (along - t.lastAlong) / (now - t.lastT); t.lastAlong = along; t.lastT = now; }
}
async function finishTurn() {
  const t = turning; let q = Math.round(t.angle / HALF);
  if (q === 0 && Math.abs(t.v) > .45 && Math.abs(t.angle) > .08) q = Math.sign(t.v);   // quick flick = one turn
  await tween(t.angle, q * HALF, 150, a => t.pivot.quaternion.setFromAxisAngle(t.rotAxis, a));
  endPivot(t); turning = null;
  if (q) recordMove(notationFor(t.axis, t.layer, q * t.axisSign));
  busy = false; checkSolved();
}
function endPointer(e) {
  pts.delete(e.pointerId);
  if (mode === 'turning') { if (pts.size === 0) { mode = null; down = null; finishTurn(); } return; }
  if (pts.size === 0) { if (performance.now() - lastMoveT > 70) vTheta = vPhi = 0; mode = null; down = null; }
  else { mode = null; down = null; }
}
el.addEventListener('pointerup', endPointer); el.addEventListener('pointercancel', endPointer);
el.addEventListener('wheel', e => { e.preventDefault(); radius = clamp(radius + e.deltaY * .008, 7, 16); updateCamera(); }, { passive: false });

/* ---------------- buttons, keyboard, tools ---------------- */
const moveButtons = $('#moveButtons');
['R', 'R′', 'U', 'U′', 'L', 'L′', 'D', 'D′', 'F', 'F′', 'B', 'B′'].forEach(label => {
  const b = document.createElement('button'); b.className = 'move-btn'; b.textContent = label; b.setAttribute('aria-label', `Turn ${label}`);
  b.addEventListener('click', () => enqueue(label.replace('′', "'"))); moveButtons.appendChild(b);
});
let lastMove = null;
window.addEventListener('keydown', e => {
  if (e.target.matches('input,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toUpperCase();
  if (k.length === 1 && 'RULDFB'.includes(k)) { e.preventDefault(); lastMove = k + (e.shiftKey ? "'" : ''); enqueue(lastMove); }
  else if (e.key === '2' && lastMove) enqueue(lastMove);                      // 2 = repeat last turn (gives a double turn)
  else if (e.key === 'Backspace') { e.preventDefault(); undo(); }
  else if (e.key === 'Escape') $('#helpModal').hidden = true;
});
$('#undoBtn').onclick = undo;
$('#scrambleBtn').onclick = () => {
  if (busy) return;
  history = []; updateHistory(); resetTimer(); scrambledPending = true;
  const axisOf = { R: 0, L: 0, U: 1, D: 1, F: 2, B: 2 }; let last = -1;
  for (let i = 0; i < 22; i++) {
    let f; do { f = 'RULDFB'[Math.random() * 6 | 0]; } while (axisOf[f] === last);
    last = axisOf[f]; enqueue(f + ['', "'", '2'][Math.random() * 3 | 0], false, true);
  }
};
$('#resetCubeBtn').onclick = () => {
  if (busy) return;
  cubies.forEach(c => { c.coord = [...c.home]; c.mesh.position.set(...c.home.map(v => v * SP)); c.mesh.quaternion.identity(); });
  history = []; scrambledPending = false; updateHistory(); resetTimer(); dirty = true;
};

/* ---------------- timer (auto-starts after scramble, stops when solved) ---------------- */
const timer = { running: false };
let startAt = 0, elapsed = 0, raf = 0, best = 0;
try { best = Number(localStorage.getItem('cubelab-best') || 0); } catch {}
const timerEl = $('#timer'), startBtn = $('#startBtn');
const fmt = ms => { const c = Math.floor(ms / 10) % 100, s = Math.floor(ms / 1000) % 60, m = Math.floor(ms / 60000); return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`; };
const showBest = () => $('#bestTime').textContent = best ? fmt(best) : '—';
function tick() { if (!timer.running) return; elapsed = performance.now() - startAt; timerEl.textContent = fmt(elapsed); raf = requestAnimationFrame(tick); }
function startTimer() { if (timer.running) return; timer.running = true; startAt = performance.now() - elapsed; startBtn.textContent = 'Stop timer'; tick(); }
function stopTimer(solved) {
  if (!timer.running) return;
  timer.running = false; cancelAnimationFrame(raf); elapsed = performance.now() - startAt; timerEl.textContent = fmt(elapsed); startBtn.textContent = 'Start timer';
  if (solved) {
    const nb = !best || elapsed < best;
    if (nb) { best = elapsed; try { localStorage.setItem('cubelab-best', best); } catch {} showBest(); }
    toast(`Solved in ${fmt(elapsed)}${nb ? ' · new best!' : ''}`);
  }
}
function resetTimer() { timer.running = false; cancelAnimationFrame(raf); elapsed = 0; timerEl.textContent = '00:00.00'; startBtn.textContent = 'Start timer'; }
startBtn.onclick = () => timer.running ? stopTimer(false) : startTimer();
$('#resetTimer').onclick = resetTimer;
showBest();

let toastT = 0;
function toast(msg) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200);
}

/* ---------------- help modal + main loop ---------------- */
const modal = $('#helpModal');
$('#helpBtn').onclick = () => modal.hidden = false;
$('#closeHelp').onclick = () => modal.hidden = true;
modal.addEventListener('click', e => { if (e.target === modal) modal.hidden = true; });

updateCamera(); resize(); updateHistory();
(function loop() {
  requestAnimationFrame(loop);
  if (mode !== 'orbit' && (Math.abs(vTheta) > 2e-4 || Math.abs(vPhi) > 2e-4)) {     // orbit inertia
    theta += vTheta; phi = clamp(phi + vPhi, .25, Math.PI - .25); vTheta *= .92; vPhi *= .92; updateCamera();
  }
  if (dirty) { dirty = false; renderer.render(scene, camera); }
})();
