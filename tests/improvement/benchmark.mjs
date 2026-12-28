// Public app benchmark: one headed native Chrome client + three normal WS peers.
// No game imports, IPC, fixtures, endpoint patches, renderer hooks or synthetic DOM events.
import { chromium } from 'playwright-core';
import { WebSocket } from 'ws';
import assert from 'node:assert/strict';
import { readFile, writeFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import os from 'node:os';

assert.ok(process.env.GAME_URL && process.env.OUT && process.env.SOURCE_HASH && process.env.BUILD_MANIFEST, 'GAME_URL, OUT, SOURCE_HASH and BUILD_MANIFEST are required');
const base = new URL(process.env.GAME_URL);
assert.equal(base.protocol, 'http:', 'Use a local HTTP authority');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), 'Loopback only');
assert.ok(!base.search && !base.hash && !base.username && !base.password);
if (!base.pathname.endsWith('/')) base.pathname += '/';
const out = resolve(process.env.OUT);
assert.ok((await stat(out)).isDirectory(), 'OUT must be an existing output directory');
const stream = new URL('stream', base); stream.protocol = 'ws:';
const viewport = { width: 1280, height: 800 };
const warmupMs = 3000, sampleMs = 10000, roundCount = 3;
const sourceHash = process.env.SOURCE_HASH;
assert.match(sourceHash, /^[a-f0-9]{64}$/);
const buildManifest = JSON.parse(await readFile(resolve(process.env.BUILD_MANIFEST), 'utf8'));
const launchArgs = ['--enable-gpu', '--no-proxy-server', '--use-gl=angle', '--use-angle=metal', '--disable-software-rasterizer'];
delete process.env.DEBUG; delete process.env.PWDEBUG;
const startedAt = new Date().toISOString();
const healthResponse = await fetch(new URL('health', base), { signal: AbortSignal.timeout(5000) });
assert.equal(healthResponse.status, 200);
const health = await healthResponse.json();
assert.ok(health.ok && health.game === 'auric' && Number.isSafeInteger(health.version));
const version = health.version;
const four = s => s?.players?.length === 4 && new Set(s.players.map(p => p.slot)).size === 4 && s.players.every(p => p.online);
const playing = s => four(s) && s.phase === 'play' && !s.wait && !s.paused;
const percentile = (values, p) => {
  if (!values.length) return null;
  const a = [...values].sort((a, b) => a - b);
  return +a[Math.max(0, Math.ceil(a.length * p) - 1)].toFixed(3);
};
const distribution = values => ({ count: values.length, p50Ms: percentile(values, .50), p95Ms: percentile(values, .95), p99Ms: percentile(values, .99), maxMs: percentile(values, 1), meanMs: values.length ? +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(3) : null });
const dump = (name, data) => writeFile(join(out, name), JSON.stringify(data, null, 2) + '\n');
let browser, context, page, cdp, current, peerTimer, shuttingDown = false;
const rounds = [];
let systemGpu;
function check() { if (current?.fault && !current.cleanup) throw current.fault; }
async function until(label, predicate, ms = 10000) {
  const end = performance.now() + ms;
  do { check(); const value = predicate(); if (value) return value; await delay(20); } while (performance.now() < end);
  throw new Error(`Timed out: ${label}`);
}
function fault(message) {
  if (current && !current.cleanup && !current.fault) current.fault = new Error(message);
}
const hostPlayer = () => current?.host.state?.players.find(p => p.id === current.host.welcome?.id);
function receive(wire, payload, timestamp) {
  const bytes = Buffer.byteLength(payload);
  let m;
  try { m = JSON.parse(payload); } catch { fault('Unreadable public websocket packet'); return; }
  if (m.type === 'problem') fault(`Authority problem: ${m.message}`);
  if (m.type === 'welcome') wire.welcome = m;
  if (m.type === 'bye') wire.bye = true;
  if (m.type === 'state') {
    wire.state = m;
    if (m.phase === 'play' && m.wait) wire.firstWait ??= m;
    if (m.phase === 'play' && !m.wait) wire.firstRelease ??= m;
    if (wire.ws && wire.autoReady && m.wait) {
      const me = m.players.find(p => p.id === wire.welcome?.id);
      if (me && !me.ready) wire.send({ type: 'ready', epoch: m.epoch });
    }
  }
  if (wire !== current?.host || current.sampleStart === null || timestamp < current.sampleStart || timestamp > current.sampleEnd) return;
  current.rxBytes += bytes;
  if (m.type !== 'state') return;
  current.snapshotBytes += bytes;
  if (!playing(m)) current.invalidSnapshots++;
  const me = m.players.find(p => p.id === wire.welcome?.id);
  const previous = current.snapshots.at(-1);
  if (previous) current.snapshotGaps.push((timestamp - previous.timestamp) * 1000);
  current.snapshots.push({ timestamp, elapsedMs: +(1000 * (timestamp - current.sampleStart)).toFixed(3), tick: m.t, time: m.time, phase: m.phase, wait: m.wait, epoch: m.epoch, zone: m.zone, group: m.group, site: m.site, playersOnline: m.players.filter(p => p.online).length, playersAlive: m.players.filter(p => p.hp > 0).length, ready: m.players.filter(p => p.ready).length, mobs: m.mobs.length, liveMobs: m.mobs.filter(p => p.hp > 0 && !p.post).length, projectiles: m.shots.length, hazards: m.hazards.length, host: me && { x: me.x, y: me.y, z: me.z, hp: me.hp, shield: me.sh, shots: me.shots, kills: me.kills, damage: me.damage, gun: me.gun, ads: me.ads, reload: me.reload, ammo: me.ammo, ack: me.ack } });
}
function observeSent(payload, timestamp) {
  let m;
  try { m = JSON.parse(payload); } catch { fault('Unreadable browser command'); return; }
  if (m.type !== 'commands') current.host.controls.set(m.type, m);
  if (current.sampleStart === null || timestamp < current.sampleStart || timestamp > current.sampleEnd) return;
  current.txBytes += Buffer.byteLength(payload);
  if (m.type !== 'commands') return;
  for (const c of m.cmd) {
    current.commands.count++;
    for (const key of ['fire', 'held', 'ads', 'reload', 'dash', 'jump', 'skill']) if (c[key]) current.commands[key] = (current.commands[key] || 0) + 1;
    current.commands.guns[c.gun] = (current.commands.guns[c.gun] || 0) + 1;
    if (c.f || c.r) current.commands.movement++;
  }
}
function peer(seat, code) {
  const wire = { seat, n: 0, controls: new Map(), autoReady: false };
  const ws = wire.ws = new WebSocket(stream, { origin: base.origin, handshakeTimeout: 5000, followRedirects: false, agent: false, perMessageDeflate: true });
  wire.send = m => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
  ws.on('open', () => wire.send({ type: 'join', version, code, name: `Bench peer ${seat}`, hero: seat % 3 }));
  ws.on('message', raw => receive(wire, raw.toString(), performance.now() / 1000));
  ws.on('error', e => fault(`Peer ${seat}: ${e.message}`));
  ws.on('close', () => { if (!current?.cleanup) fault(`Peer ${seat} unexpectedly closed`); });
  return wire;
}
function startPeers() {
  for (const wire of current.peers) wire.yaw = wire.state.players.find(p => p.id === wire.welcome.id).yaw;
  peerTimer = setInterval(() => {
    if (!current || current.cleanup || current.fault) return;
    for (const wire of current.peers) {
      const s = wire.state, p = s?.players.find(p => p.id === wire.welcome?.id);
      if (!playing(s) || !p?.hp) continue;
      // Fixed 60-command/s timeline; no aim bot or imported pathfinding.
      const cmd = [0, 1].map(() => {
        const n = ++wire.n, sec = n / 60, cycle = sec % 4;
        return { n, yaw: wire.yaw, pitch: .05, gun: wire.seat % 3, at: s.t, f: 0, r: Math.floor(sec / 1.5) % 2 ? -.45 : .45, fire: cycle < 2.4, held: cycle < 2.4, ads: cycle < 2.4, reload: n % 240 === 150 };
      });
      wire.send({ type: 'commands', epoch: s.epoch, kit: p.kit, cmd });
    }
  }, 1000 / 30);
}
// Absolute offsets relative to warmup/sample start, identical in all rounds/targets.
// Early switches and ordinary defensive movement avoid calibration's late-switch/death overlap.
const warmInputs = [
  [0, 'keyDown', 's'], [10, 'key', 'Shift'], [900, 'keyUp', 's'],
  [950, 'keyDown', 'a'], [1750, 'keyUp', 'a'],
  [1800, 'keyDown', 'd'], [2600, 'keyUp', 'd'],
];
const inputs = [
  [0, 'key', '1'], [10, 'keyDown', 'a'], [30, 'key', 'Shift'],
  [50, 'mouseDown', 'left'], [350, 'mouseDown', 'right'],
  [850, 'mouseUp', 'left'], [870, 'mouseUp', 'right'], [950, 'key', '2'],
  [1300, 'mouseDown', 'left'], [1350, 'mouseDown', 'right'],
  [1750, 'keyUp', 'a'], [1800, 'keyDown', 'd'],
  [1900, 'mouseUp', 'left'], [1950, 'mouseUp', 'right'], [2000, 'key', '3'],
  [2350, 'mouseDown', 'left'], [2400, 'mouseDown', 'right'],
  [2800, 'mouseUp', 'left'], [2850, 'mouseUp', 'right'], [2900, 'key', '1'],
  [3200, 'key', 'r'], [3500, 'keyUp', 'd'], [3550, 'keyDown', 's'],
  [3600, 'key', 'Shift'], [4300, 'keyUp', 's'], [4350, 'keyDown', 'a'],
  [4500, 'key', 'f'], [4800, 'mouseDown', 'left'], [4850, 'mouseDown', 'right'],
  [5500, 'keyUp', 'a'], [5550, 'keyDown', 'd'],
  [6500, 'mouseUp', 'left'], [6520, 'mouseUp', 'right'],
  [6800, 'keyUp', 'd'], [6850, 'keyDown', 's'], [6900, 'key', 'Shift'],
  [7600, 'keyUp', 's'], [7650, 'keyDown', 'a'],
  [7900, 'mouseDown', 'left'], [7950, 'mouseDown', 'right'],
  [8700, 'keyUp', 'a'], [8750, 'keyDown', 'd'],
  [9400, 'mouseUp', 'left'], [9420, 'mouseUp', 'right'], [9600, 'keyUp', 'd'],
];
async function driveTimeline(timeline = inputs, durationMs = sampleMs, trace = current.inputTrace) {
  const began = performance.now();
  for (const [atMs, action, value] of timeline) {
    const wait = began + atMs - performance.now(); if (wait > 0) await delay(wait);
    check();
    const actualMs = performance.now() - began;
    if (action === 'key') await page.keyboard.press(value);
    if (action === 'keyDown') await page.keyboard.down(value);
    if (action === 'keyUp') await page.keyboard.up(value);
    if (action === 'mouseDown') await page.mouse.down({ button: value });
    if (action === 'mouseUp') await page.mouse.up({ button: value });
    trace.push({ atMs, actualMs: +actualMs.toFixed(3), action, value, finishedMs: +(performance.now() - began).toFixed(3) });
  }
  const rest = began + durationMs - performance.now(); if (rest > 0) await delay(rest);
}
async function timestamp() {
  const { metrics } = await cdp.send('Performance.getMetrics');
  return metrics.find(m => m.name === 'Timestamp').value;
}
async function assets() {
  await Promise.all(current.bodyJobs);
  const resources = current.resources.map(({ body, ...r }) => {
    const net = [...current.network.values()].filter(n => n.url === r.url);
    const record = net.find(n => !n.claimed); if (record) record.claimed = true;
    return { ...r, rawBytes: body?.length ?? null, gzipBytes: body ? gzipSync(body, { level: 8 }).length : null, sha256: body ? createHash('sha256').update(body).digest('hex') : null, transferBytesIncludingHttpHeaders: record?.encodedDataLength ?? null, fromDiskCache: record?.fromDiskCache ?? null, fromServiceWorker: record?.fromServiceWorker ?? null, gzipDefinition: 'gzip level 8 of decoded response body; hypothetical for formats not gzip-served' };
  });
  const unique = [...new Map(resources.map(r => [r.url, r])).values()].sort((a, b) => a.url.localeCompare(b.url));
  return { resources, unique, uniqueCount: unique.length, uniqueRawBytes: unique.reduce((a, r) => a + (r.rawBytes || 0), 0), uniqueGzipBytes: unique.reduce((a, r) => a + (r.gzipBytes || 0), 0), browserTransferBytesIncludingHttpHeaders: [...current.network.values()].reduce((a, r) => a + (r.encodedDataLength || 0), 0), bodyReadErrors: current.bodyReadErrors, note: 'Only actually requested local HTTP resources, including HTML, lazy chunks, images, sounds and fonts. No filesystem asset-size estimates. No separate measurement fetches.' };
}
async function leaveRoom() {
  clearInterval(peerTimer); peerTimer = null;
  if (!current) return;
  current.cleanup = true;
  if (page && !page.isClosed() && current.host.welcome && !current.host.bye) {
    for (const key of ['w', 'a', 's', 'd']) await page.keyboard.up(key).catch(() => {});
    await page.mouse.up({ button: 'left' }).catch(() => {});
    await page.mouse.up({ button: 'right' }).catch(() => {});
    const lobbyLeave = page.locator('#leave');
    if (await lobbyLeave.isVisible()) await lobbyLeave.click();
    else {
      await page.keyboard.press('Escape').catch(() => {});
      if (!(await page.locator('#quit').isVisible())) await page.locator('#menu').click({ timeout: 2000 }).catch(() => {});
      if (await page.locator('#quit').isVisible()) await page.locator('#quit').click();
    }
    await page.locator('#home').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    await until('browser leave acknowledgement', () => current.host.bye, 5000);
  }
  for (const wire of current.peers) wire.send({ type: 'leave' });
  for (const wire of current.peers) {
    if (wire.ws.readyState === WebSocket.OPEN) {
      await Promise.race([new Promise(resolveClose => { wire.ws.once('close', resolveClose); wire.ws.close(); }), delay(1000)]);
    }
    wire.ws.terminate();
  }
  current.roomLeft = !!current.host.bye;
}
async function runRound(index) {
  current = { index, cleanup: false, host: { controls: new Map() }, peers: [], network: new Map(), resources: [], bodyJobs: [], bodyReadErrors: [], errors: { page: [], console: [], assets: [], requests: [], contexts: [], sockets: [] }, sampleStart: null, sampleEnd: Infinity, rxBytes: 0, txBytes: 0, snapshotBytes: 0, snapshots: [], snapshotGaps: [], invalidSnapshots: 0, commands: { count: 0, guns: {}, movement: 0 }, inputTrace: [] };
  const cacheMode = index === 1 ? 'cold Chrome process/context and HTTP cache; server already running' : 'hot same Chrome process/context/page and HTTP cache; new natural room, new scene; shader/GPU cache may persist';
  console.log(`Round ${index}/${roundCount}: ${cacheMode}`);
  const navAt = performance.now();
  if (index === 1) await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  else await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#host:enabled').waitFor({ timeout: 45000 });
  current.menuReadyMs = performance.now() - navAt;
  await page.locator('#settings').click();
  await page.locator('[data-quality="high"]').click();
  assert.ok((await page.locator('[data-quality="high"]').getAttribute('class')).includes('chosen'));
  await page.locator('#done').click();
  await page.locator('#host').click();
  await until('real DOM room creation and welcome', () => current.host.welcome && current.host.state?.phase === 'lobby');
  for (let seat = 1; seat <= 3; seat++) current.peers.push(peer(seat, current.host.welcome.code));
  const all = [current.host, ...current.peers];
  await until('all sockets see four distinct online lobby seats', () => all.every(w => w.welcome && w.state?.phase === 'lobby' && four(w.state)));
  assert.equal(new Set(all.map(w => w.welcome.id)).size, 4);
  assert.ok(all.every(w => w.welcome.code === current.host.welcome.code));
  await page.locator('#start').click();
  await until('four-player frozen loading barrier', () => all.every(w => w.firstWait && four(w.firstWait)), 20000);
  const epoch = current.host.firstWait.epoch;
  // The app automatically readies after its own asset/GPU warming.
  await until('browser readiness, still held for the three peers', () => current.host.controls.get('ready')?.epoch === epoch && all.every(w => w.state.wait) && current.host.state.players.find(p => p.id === current.host.welcome.id)?.ready, 16000);
  current.gpu = await page.evaluate(() => {
    const canvas = document.querySelector('#scene'), gl = canvas.getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return { webgl2: !!gl && gl instanceof WebGL2RenderingContext, renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null, vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : null, version: gl?.getParameter(gl.VERSION), contextLost: gl?.isContextLost(), canvas: [canvas.width, canvas.height], viewport: [innerWidth, innerHeight], devicePixelRatio };
  });
  assert.ok(current.gpu.webgl2 && !current.gpu.contextLost);
  assert.match(current.gpu.renderer, /ANGLE.*Metal/i);
  assert.doesNotMatch(current.gpu.renderer, /swiftshader|llvmpipe|software/i);
  assert.deepEqual(current.gpu.viewport, [1280, 800]);
  assert.ok(all.every(w => !w.firstRelease && w.state.wait), 'Barrier must not open before peers are ready');
  for (const wire of current.peers) { wire.autoReady = true; wire.send({ type: 'ready', epoch }); }
  await until('all four released and ready', () => all.every(w => w.firstRelease && playing(w.firstRelease) && w.firstRelease.players.every(p => p.ready)), 10000);
  await page.locator('#play').waitFor({ state: 'visible' });
  await page.locator('#curtain').waitFor({ state: 'hidden' });
  await page.bringToFront();
  current.battleReadyMs = performance.now() - navAt;
  startPeers();
  const warmAt = performance.now();
  current.warmupTrace = [];
  await driveTimeline(warmInputs, warmupMs, current.warmupTrace); check();
  assert.ok(playing(current.host.state));
  current.warmupActualMs = performance.now() - warmAt;
  current.hostBefore = { ...hostPlayer(), ammo: [...hostPlayer().ammo] };
  const peerCounters = current.peers.map(w => ({ rx: w.ws._socket.bytesRead, tx: w.ws._socket.bytesWritten, n: w.n }));
  current.sampleStart = await timestamp(); current.sampleEnd = current.sampleStart + sampleMs / 1000;
  await page.evaluate(() => { const b = window.__baselineBench; b.frames = []; b.inactiveFrames = 0; b.hiddenFrames = 0; b.last = null; b.startedAt = performance.now(); b.sampling = true; });
  await driveTimeline();
  const stopped = await page.evaluate(() => { const b = window.__baselineBench; b.sampling = false; b.stoppedAt = performance.now(); return { frames: b.frames, inactiveFrames: b.inactiveFrames, hiddenFrames: b.hiddenFrames, startedAt: b.startedAt, stoppedAt: b.stoppedAt, quality: JSON.parse(localStorage.getItem('auric-profile-1')).quality, canvas: [document.querySelector('#scene').width, document.querySelector('#scene').height], hud: document.querySelector('#ping').textContent, gunHud: document.querySelector('#gun').textContent, objective: document.querySelector('#objective').textContent, pointerLocked: !!document.pointerLockElement, contextLostEvents: b.contextLostEvents }; });
  const sampleActualMs = stopped.stoppedAt - stopped.startedAt;
  current.hostAfter = { ...hostPlayer(), ammo: [...hostPlayer().ammo] };
  const peersMetrics = current.peers.map((w, i) => ({ seat: w.seat, extensions: w.ws.extensions, tcpRxBytes: w.ws._socket.bytesRead - peerCounters[i].rx, tcpTxBytes: w.ws._socket.bytesWritten - peerCounters[i].tx, commands: w.n - peerCounters[i].n, shots: w.state.players.find(p => p.id === w.welcome.id)?.shots }));
  const screenshot = join(out, `baseline-round${index}.png`);
  await page.screenshot({ path: screenshot, timeout: 15000 });
  const resourceResult = await assets();
  const frameGaps = stopped.frames.map(f => f.dtMs);
  const snapshots = current.snapshots;
  const shotDelta = current.hostAfter.shots - current.hostBefore.shots;
  const maxDisplacement = Math.max(0, ...snapshots.map(s => s.host ? Math.hypot(s.host.x - current.hostBefore.x, s.host.z - current.hostBefore.z) : 0));
  const validations = {
    requestedAssetsMatchFrozenBuild: resourceResult.unique.every(r => r.sha256 === buildManifest.files[new URL(r.url).pathname.slice(base.pathname.length) || 'index.html']), hardwareWebgl2Metal: true, qualityHigh: stopped.quality === 'high', fourSeatsThroughout: snapshots.length > 0 && snapshots.every(s => s.playersOnline === 4), allFourReadyThroughout: snapshots.length > 0 && snapshots.every(s => s.ready === 4), uninterruptedBattle: current.invalidSnapshots === 0 && stopped.inactiveFrames === 0 && stopped.hiddenFrames === 0,
    warmupAtLeast3Seconds: current.warmupActualMs >= warmupMs - 5, sampleAtLeast8Seconds: sampleActualMs >= 8000, hostAliveAtLeast80Percent: snapshots.filter(s => s.host?.hp > 0).length >= snapshots.length * .8, genuineAuthoritativeShots: shotDelta > 0, authoritativeMovement: maxDisplacement > .4, authoritativeReload: snapshots.some(s => s.host?.reload > 0), authoritativeAds: snapshots.some(s => s.host?.ads), authoritativeThreeSlots: new Set(snapshots.map(s => s.host?.gun)).size === 3, liveNaturalEnemies: snapshots.some(s => s.liveMobs > 0),
    zeroPageErrors: current.errors.page.length === 0, zeroConsoleErrors: current.errors.console.length === 0, zeroAssetErrors: current.errors.assets.length === 0 && current.errors.requests.length === 0 && current.bodyReadErrors.length === 0, zeroContextLoss: stopped.contextLostEvents === 0, zeroSocketErrors: current.errors.sockets.length === 0,
  };
  const sec = sampleActualMs / 1000;
  const result = {
    index, recordedAt: new Date().toISOString(), sourceHash, gameUrl: base.href, protocol: version, cacheMode, scenario: 'Natural opening encounter. Public create/start ignore seed; authority Run defaults to Date.now(). No fixed seed or identical enemy/loot layout is claimed.', workload: 'One native browser controlled by real Playwright mouse/keyboard, plus 3 public WS peers with fixed scripted inputs; no IPC or fixture. No completion/clear claim.', viewport, quality: stopped.quality, gpu: current.gpu,
    menuReadyMs: +current.menuReadyMs.toFixed(3), battleReadyMs: +current.battleReadyMs.toFixed(3), warmupActualMs: +current.warmupActualMs.toFixed(3), requestedSampleMs: sampleMs, sampleActualMs: +sampleActualMs.toFixed(3),
    raf: { ...distribution(frameGaps), averageFps: frameGaps.length ? +(1000 * frameGaps.length / frameGaps.reduce((a, b) => a + b, 0)).toFixed(3) : null, over50Ms: frameGaps.filter(x => x > 50).length, inactiveFrames: stopped.inactiveFrames, hiddenFrames: stopped.hiddenFrames, definition: 'Independent passive native requestAnimationFrame callback; display scheduling intervals, not GPU timer queries or render CPU time.', intervals: stopped.frames },
    snapshots: { ...distribution(current.snapshotGaps), count: snapshots.length, statesPerSec: +(snapshots.length / sec).toFixed(3), definition: 'CDP Network.webSocketFrameReceived monotonic browser timestamps, only the fixed 10-second sampling window.', gapsMs: current.snapshotGaps, timeline: snapshots },
    bandwidth: { browserDecodedRxBytes: current.rxBytes, browserDecodedTxBytes: current.txBytes, browserDecodedSnapshotBytes: current.snapshotBytes, browserDecodedRxKbitPerSec: +(current.rxBytes * 8 / sec / 1000).toFixed(3), browserDecodedTxKbitPerSec: +(current.txBytes * 8 / sec / 1000).toFixed(3), browserDecodedSnapshotsKbitPerSec: +(current.snapshotBytes * 8 / sec / 1000).toFixed(3), browserCompressedWireBytes: 'not available: CDP exposes decoded WS payloads, not permessage-deflate wire bytes', peers: peersMetrics.map(p => ({ ...p, tcpRxKbitPerSec: +(p.tcpRxBytes * 8 / sec / 1000).toFixed(3), tcpTxKbitPerSec: +(p.tcpTxBytes * 8 / sec / 1000).toFixed(3) })), definition: 'Browser application JSON bytes exclude WS/TCP framing. Peer socket bytesRead/bytesWritten include compressed WS framing on loopback TCP and are not the Chrome transport.' },
    renderObjects: 'not available: app exposes no public renderer/scene object-count API; no hooks inserted', serverActors: { min: Math.min(...snapshots.map(s => s.mobs)), peak: Math.max(...snapshots.map(s => s.mobs)), peakLiveCombatMobs: Math.max(...snapshots.map(s => s.liveMobs)), note: 'Network state actors, NOT rendered Three.js objects or draw calls' },
    playerEvidence: { hero: current.hostBefore.hero, alivePercent: +(100 * snapshots.filter(s => s.host?.hp > 0).length / snapshots.length).toFixed(3), shotDelta, maxDisplacement: +maxDisplacement.toFixed(3), shotsBefore: current.hostBefore.shots, shotsAfter: current.hostAfter.shots, damageAfter: current.hostAfter.damage, killsAfter: current.hostAfter.kills, hpAfter: current.hostAfter.hp, commands: current.commands }, warmupInputTrace: current.warmupTrace, inputTrace: current.inputTrace, resourceInventory: resourceResult,
    screen: { screenshot, canvas: stopped.canvas, hud: stopped.hud, gunHud: stopped.gunHud, objective: stopped.objective, pointerLocked: stopped.pointerLocked }, errors: current.errors, validations,
  };
  try { await leaveRoom(); } catch (e) { result.cleanupError = e.message; }
  result.roomLeft = current.roomLeft || false;
  result.passed = Object.values(validations).every(Boolean) && result.roomLeft && !result.cleanupError;
  await dump(`baseline-round${index}.json`, result);
  rounds.push(result);
  console.log(JSON.stringify({ round: index, passed: result.passed, raf95: result.raf.p95Ms, raf99: result.raf.p99Ms, snapshot95: result.snapshots.p95Ms, snapshot99: result.snapshots.p99Ms, rxKbitPerSec: result.bandwidth.browserDecodedRxKbitPerSec, shots: shotDelta, errors: result.errors, failedChecks: Object.entries(validations).filter(([, ok]) => !ok).map(([key]) => key), roomLeft: result.roomLeft }));
  check();
}
try {
  browser = await chromium.launch({ channel: 'chrome', headless: false, args: launchArgs });
  const systemSession = await browser.newBrowserCDPSession();
  systemGpu = (await systemSession.send('SystemInfo.getInfo')).gpu;
  await systemSession.detach();
  context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  page = await context.newPage();
  page.setDefaultTimeout(10000); page.setDefaultNavigationTimeout(45000);
  await page.addInitScript(() => {
    localStorage.setItem('auric-profile-1', JSON.stringify({ name: 'Baseline host', hero: 1, quality: 'high', stats: true, sensitivity: 100, fov: 74, shake: .72, vol: .75, music: .32, mute: false, tier: 0 }));
    const b = window.__baselineBench = { sampling: false, frames: [], last: null, inactiveFrames: 0, hiddenFrames: 0, contextLostEvents: 0 };
    document.addEventListener('webglcontextlost', () => b.contextLostEvents++, true);
    function observer(time) {
      if (b.sampling) {
        const active = !document.querySelector('#play')?.hidden && document.querySelector('#curtain')?.hidden;
        if (!active) b.inactiveFrames++;
        if (document.hidden) b.hiddenFrames++;
        if (active && !document.hidden) {
          if (b.last !== null) b.frames.push({ atMs: +(time - b.startedAt).toFixed(3), dtMs: +(time - b.last).toFixed(3) });
          b.last = time;
        } else b.last = null;
      } else b.last = null;
      requestAnimationFrame(observer);
    }
    requestAnimationFrame(observer);
  });
  cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable', { maxTotalBufferSize: 128 * 1024 * 1024, maxResourceBufferSize: 32 * 1024 * 1024 });
  await cdp.send('Performance.enable');
  cdp.on('Network.requestWillBeSent', e => {
    if (!current || e.request.url.startsWith('ws:')) return;
    current.network.set(e.requestId, { url: e.request.url, type: e.type });
  });
  cdp.on('Network.responseReceived', e => {
    const r = current?.network.get(e.requestId);
    if (r) Object.assign(r, { status: e.response.status, fromDiskCache: !!e.response.fromDiskCache, fromServiceWorker: !!e.response.fromServiceWorker });
  });
  cdp.on('Network.loadingFinished', e => {
    const r = current?.network.get(e.requestId); if (r) r.encodedDataLength = e.encodedDataLength;
  });
  cdp.on('Network.webSocketFrameReceived', e => { if (current) receive(current.host, e.response.payloadData, e.timestamp); });
  cdp.on('Network.webSocketFrameSent', e => { if (current) observeSent(e.response.payloadData, e.timestamp); });
  cdp.on('Network.webSocketFrameError', e => { if (current && !current.cleanup) { current.errors.sockets.push(e.errorMessage); fault(e.errorMessage); } });
  page.on('pageerror', e => { if (current) current.errors.page.push(e.message); });
  page.on('crash', () => fault('Browser page crashed'));
  page.on('console', msg => { if (current && msg.type() === 'error') current.errors.console.push(msg.text()); });
  page.on('requestfailed', request => { if (current && !current.cleanup) current.errors.requests.push({ url: request.url(), failure: request.failure() }); });
  page.on('response', response => {
    if (!current) return;
    const round = current, url = response.url();
    if (!url.startsWith(base.origin)) { fault('Unexpected nonlocal asset request'); return; }
    const headers = response.headers();
    const record = { url, status: response.status(), type: response.request().resourceType(), contentType: headers['content-type'], contentEncoding: headers['content-encoding'] || 'identity', servedContentLength: Number(headers['content-length']) || null };
    round.resources.push(record);
    if (response.status() >= 400) round.errors.assets.push({ url, status: response.status() });
    round.bodyJobs.push(response.body().then(body => { record.body = body; }).catch(e => { round.bodyReadErrors.push({ url, message: e.message }); }));
  });
  for (let i = 1; i <= roundCount; i++) await runRound(i);
} catch (e) {
  process.exitCode = 1;
  console.error(e.stack || e.message);
  await dump('baseline-failure.json', { at: new Date().toISOString(), stageRound: current?.index, error: e.message, stack: e.stack, errors: current?.errors, completedRounds: rounds.map(r => r.index) });
  if (page && !page.isClosed()) await page.screenshot({ path: join(out, 'baseline-failure.png'), timeout: 5000 }).catch(() => {});
} finally {
  shuttingDown = true;
  clearInterval(peerTimer);
  if (current && !current.roomLeft) await leaveRoom().catch(e => console.error('Cleanup:', e.message));
  for (const w of current?.peers || []) w.ws.terminate();
  await browser?.close();
  const summary = {
    startedAt, endedAt: new Date().toISOString(), gameUrl: base.href, sourceHash, buildHash: buildManifest.digest, health,
    environment: { platform: os.platform(), release: os.release(), arch: os.arch(), cpu: os.cpus()[0]?.model, logicalCpus: os.cpus().length, totalMemoryBytes: os.totalmem(), chromeVersion: browser?.version(), headed: true, launchArgs, gpu: systemGpu },
    methodology: { roundCount, warmupMs, sampleMs, viewport, quality: 'high', hostHero: 1, percentile: 'Nearest rank ceil(n*p)-1', fixedWarmupTimeline: warmInputs, fixedInputTimeline: inputs, workload: 'Hero 1, early weapon switches and ordinary defensive movement; inherited fixed input timeline, without changing game state.', peerTimeline: '60 numbered public commands/s in batches of 2 at 30Hz; fixed strafe/yaw/shot/reload schedule, no pathfinding/aim bot', seed: 'No public seed input; natural Date.now() room RNG; not completely identical scenarios', cache: 'Round 1 cold browser/HTTP; rounds 2 and 3 hot same process/context/page cache; server never restarted', rendererObjects: 'not available; no public interface', noFixturesOrIPC: true, appSourceUnmodified: true, serverPreserved: true, screenshotTiming: 'After each 10-second sample, excluded from RAF/snapshot window', instrumentation: 'Passive RAF observer and CDP Network events; local response bodies captured then gzip measured after sampling' },
    passed: rounds.length === roundCount && rounds.every(r => r.passed) && !process.exitCode,
    rounds: rounds.map(r => ({ index: r.index, passed: r.passed, cacheMode: r.cacheMode, sampleActualMs: r.sampleActualMs, raf: { p95Ms: r.raf.p95Ms, p99Ms: r.raf.p99Ms, averageFps: r.raf.averageFps }, snapshots: { p95Ms: r.snapshots.p95Ms, p99Ms: r.snapshots.p99Ms, count: r.snapshots.count }, rxKbitPerSec: r.bandwidth.browserDecodedRxKbitPerSec, resources: { uniqueCount: r.resourceInventory.uniqueCount, rawBytes: r.resourceInventory.uniqueRawBytes, gzipBytes: r.resourceInventory.uniqueGzipBytes, transferBytes: r.resourceInventory.browserTransferBytesIncludingHttpHeaders }, shots: r.playerEvidence.shotDelta, damageAfter: r.playerEvidence.damageAfter, serverActorsPeak: r.serverActors.peak, errors: r.errors, validations: r.validations, roomLeft: r.roomLeft, json: join(out, `baseline-round${r.index}.json`), screenshot: r.screen.screenshot })),
    limitations: ['Natural encounters vary despite identical inputs; no public RNG seed control.', 'RAF measures browser display scheduling, not GPU frame execution.', 'Rendered object/draw-call counts and Chrome compressed WS wire bytes unavailable without intrusive instrumentation.', 'Other local processes, browser windows, OS caches and thermal state are not controlled.'],
  };
  await dump('baseline-summary.json', summary);
  if (!summary.passed) process.exitCode = 1;
  console.log(JSON.stringify({ summary: join(out, 'baseline-summary.json'), passed: summary.passed, completedRounds: rounds.length, browserClosed: true, serverPreserved: true }));
}
