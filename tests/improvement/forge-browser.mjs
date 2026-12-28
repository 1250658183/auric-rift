import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {dirname, isAbsolute, join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'

const started = Date.now(), hardLimit = 150_000, workLimit = 137_000
const script = fileURLToPath(import.meta.url)
const repo = resolve(process.env.AURIC_ROOT || join(dirname(script), '../..'))
const importRepo = p => import(pathToFileURL(join(repo, p)).href)
const assumptions = [
  'PROTOCOL 22 and the matching prepared public bundle; catalog indices 0..35, common 0..18 + 25..35, hero awakening pairs 19..24, awakening max 3.',
  'Actual rider snapshots expose numeric rerolls (initially 2), offerRev, mods and options. Native choice/reroll frames carry exact run/epoch/rev.',
  'Actual visible forge buttons are #reroll, [data-choice="0".."2"] and #pick. A different UIAgent reroll ID is an explicit integration FAILURE, never a selector fallback.',
  'Visible cards show catalog name/category and offered rank; #skill shows the actual F awakening name/rank. Recognized rank label forms are checked, not inferred from a description or a max cap.',
  'AUXILIARY: at most FOUR independent-child room.forge(false) calls total. Each new room first sets group=2 as declared phase preparation; all offers come from the real Run.offer.',
  'AUXILIARY phases prove real GUI/authority behavior, NOT natural clear/build reachability. Natural reachability and seeded coverage belong to the separate unit seeds.',
  'Native page.reload uses only the application own sessionStorage reconnect. CDP touch is Chrome touch emulation, not a physical phone or an FPS claim.',
  'Touch tap scrollIntoViewIfNeeded is explicitly NON-FINGER preparation. Landscape modal scroll is a separate real CDP finger gesture.'
]
const copy = x => JSON.parse(JSON.stringify(x))
const rider = p => ({id: p.id, slot: p.slot, hero: p.hero, online: p.online, hp: p.hp,
  casts: p.casts, skill: p.skill, rerolls: p.rerolls, offerRev: p.offerRev,
  mods: copy(p.mods), options: copy(p.options), choice: p.choice})

if (process.send && process.argv[2] === '--authority-child') {
  assert.equal(process.env.HOST, '127.0.0.1')
  assert.equal(process.env.PORT, '0')
  assert.equal(process.env.PREFIX, '/rift/')
  const deadline = Number(process.env.STAGE3_DEADLINE)
  assert.ok(deadline > Date.now() && deadline - Date.now() <= hardLimit)
  const timer = setTimeout(() => process.exit(1), deadline - Date.now())
  process.on('disconnect', () => process.exit(0))
  process.on('SIGTERM', () => {clearTimeout(timer); process.exit(0)})
  const {Run} = await importRepo('server/run.js')
  const {PROTOCOL} = await importRepo('shared/rules.js')
  assert.equal(PROTOCOL, 22, 'INTEGRATION: authority must be stage3 PROTOCOL 22')
  const originalStep = Run.prototype.step, originalEvent = Run.prototype.event
  const originalOffer = Run.prototype.offer
  let room, nativeId, session = 0, totalForges = 0, lastSeq = 0, offerAudit = null, currentInput = null
  const prepared = new WeakSet(), forgeCounts = new WeakMap()
  const host = r => r.players.find(p => p.id === nativeId)
  const emit = m => {if (process.connected) process.send(m)}
  const state = () => ({session, run: room.run, epoch: room.epoch, t: room.t,
    phase: room.phase, group: room.group, cleared: room.cleared,
    wait: !!room.wait, paused: !!room.paused, fourSeats: room.online.length === 4,
    hostId: nativeId, leaderId: room.host, players: room.players.map(rider)})

  // Read-only, pass-through observations in THIS owned child only. No enemy,
  // spawn, HP, RNG, command, player position, cooldown or build manipulation.
  Run.prototype.event = function(type, body = {}) {
    const result = originalEvent.call(this, type, body)
    if (this === room && type === 'ability' && body.by === nativeId) {
      emit({kind: 'authority', event: {type, ...body, session, run: this.run,
        epoch: this.epoch, t: this.t, time: this.time,
        n: currentInput?.room === this ? currentInput.n : undefined,
        caster: rider(host(this))}})
    }
    return result
  }
  Run.prototype.offer = function(p, refresh = false) {
    const result = originalOffer.call(this, p, refresh)
    if (this === room) {
      const trace = {type: 'natural-offer', session, run: this.run, epoch: this.epoch,
        t: this.t, group: this.group, cleared: this.cleared, rider: rider(p)}
      if (offerAudit) offerAudit.push(trace)
      emit({kind: 'authority', event: trace})
    }
    return result
  }
  Run.prototype.step = function(inputs) {
    if (this.online.length === 4 && this.phase === 'play' && !this.wait && !this.paused && room !== this) {
      room = this; nativeId = this.host; session++
    }
    const p = this === room ? host(this) : null, c = inputs.get(p?.id)
    const before = p?.casts
    currentInput = p ? {room: this, n: c?.n} : null
    let result
    try {result = originalStep.call(this, inputs)} finally {currentInput = null}
    if (p && p.casts > before) emit({kind: 'authority', event: {type: 'cast-step',
      session, run: this.run, epoch: this.epoch, t: this.t, n: c?.n,
      viaF: c?.skill === true, before, after: p.casts, caster: rider(p)}})
    return result
  }
  process.on('message', m => {
    const {seq, kind, action} = m || {}
    const responseKind = kind === 'auxiliary' ? 'auxiliary-result' : 'observed'
    try {
      assert.ok(Number.isSafeInteger(seq) && seq > lastSeq && Date.now() < deadline)
      lastSeq = seq
      assert.ok(room && room.online.length === 4 && room.players.length === 4,
        'IPC requires the actual native-host + three-normal-peer room')
      assert.equal(m.hostId, nativeId, 'IPC native seat scope')
      assert.equal(m.run, room.run, 'IPC run scope')
      assert.equal(m.epoch, room.epoch, 'IPC epoch scope')
      if (kind === 'observe' && action === 'live') {
        emit({kind: responseKind, seq, response: state()}); return
      }
      assert.equal(kind, 'auxiliary'); assert.equal(action, 'forge')
      assert.ok(room.phase === 'play' && !room.wait && !room.paused && room.t > 0,
        'AUXILIARY forge requires a real advancing four-seat play phase')
      assert.ok(totalForges < 4, 'AUXILIARY global maximum FOUR forge calls, including touch')
      const before = state(), phasePreparation = !prepared.has(room)
      if (phasePreparation) {
        // The ONLY direct room-field write: explicitly approved initial phase
        // preparation, not a natural passage/clear. Never repeated in this room.
        room.group = 2
        prepared.add(room)
      }
      totalForges++
      forgeCounts.set(room, (forgeCounts.get(room) || 0) + 1)
      offerAudit = []
      try {
        // The ONLY active authority call. No choose/reroll/advance/offer call here.
        room.forge(false)
        assert.equal(room.phase, 'forge'); assert.equal(room.cleared, false)
        assert.equal(offerAudit.length, 4, 'real Run.forge must naturally call Run.offer for all four seats')
        assert.deepEqual(offerAudit.map(e => e.rider.id).sort((a, b) => a - b),
          room.players.map(p => p.id).sort((a, b) => a - b))
        emit({kind: responseKind, seq, response: {before, after: state(), totalForges,
          roomForges: forgeCounts.get(room), phasePreparation, naturalOffers: offerAudit,
          boundary: 'AUXILIARY ONLY: real four-seat play -> room.forge(false); first group=2 is phase preparation. All four real Run.offer calls observed. No direct options/mods/rerolls/offerRev edits; no choose/reroll/advance call; NOT natural build reachability.'}})
      } finally {offerAudit = null}
    } catch (e) {emit({kind: responseKind, seq, error: String(e.message)})}
  })
  await importRepo('server/main.js')
} else {
  assert.ok(!process.send, 'authority must be forked by this independent driver')
  assert.equal(process.argv.length, 3, 'CLI: node stage3-browser.mjs --out=/absolute/NEWPATH')
  assert.match(process.argv[2], /^--out=\/.+/)
  const out = resolve(process.argv[2].slice('--out='.length))
  assert.ok(isAbsolute(out) && !existsSync(out) && statSync(dirname(out)).isDirectory(),
    'fresh OUT required with an existing parent; no overwriting')
  const report = {status: 'running', assumptions, protocol: null, auxiliary: [], inputs: [],
    authority: [], screenshots: [], sessions: [], checks: [], errors: [],
    boundary: 'AUXILIARY phase preparation only, at most four real room.forge(false) calls; not a natural full clear or natural build-reachability proof. No client game hooks/native-host socket sends/supplied reconnect tokens.',
    unitSeedsBoundary: 'Separate unit seeds cover natural offer/build reachability, full catalog coverage, stale/foreign scope rejection and over-cap rejection. These are NOT claimed by this real-browser script.',
    visualReview: 'MAIN_READ_REQUIRED for EVERY actual PNG, including failures. Automated runtime success is not a completed visual review; authoring is not execution.',
    touchBoundary: 'Chrome CDP touch, not a physical phone. Tap scrollIntoViewIfNeeded is declared NON-FINGER preparation; landscape scroll is separately native.'}
  let child, browserServer, browser, base, stream, active, stage = 'boot', serial = 0, closing = false
  let chromium, WebSocket, PROTOCOL, boons
  const sockets = new Set(), contexts = new Set(), pending = new Map(), secrets = new Set()
  const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex')
  const redact = value => {
    let s = String(value)
    for (const secret of secrets) if (secret) s = s.split(String(secret)).join('[private]')
    return s.replace(/(?:https?|wss?):\/\/[^\s"'<>]+/g, '[endpoint]')
      .replace(/\b[a-f0-9]{48}\b/gi, '[private-seat-token]')
  }
  const note = e => {if (!closing) report.errors.push(redact(e))}
  const mark = s => {stage = s; console.log(`stage3: ${s}`)}
  const writeResult = () => {
    report.stage = stage; report.elapsedMs = Date.now() - started
    writeFileSync(join(out, 'results.json'), redact(JSON.stringify(report, null, 2)) + '\n')
  }
  async function photo(s, name, details = {}, failure = false, timeout = 4000) {
    if (!failure) check()
    const file = `${s.mobile ? 'touch' : 'desktop'}-${name}.png`
    await s.page.screenshot({path: join(out, file), timeout,
      mask: [s.page.locator('#roomCode,#inviteURL,#code')]})
    report.screenshots.push({file, ...details, visualReview: 'MAIN_READ_REQUIRED', actualPage: true})
  }
  // Covers boot/navigation/IPC/screenshots/cleanup. The 1s final reserve lets
  // us attempt a REAL failure PNG and owned cleanup before the 150s hard exit.
  const watchdog = setTimeout(async () => {
    closing = true; report.status = 'failed'; report.failure = '150-second hard watchdog'
    for (const ws of sockets) ws.terminate()
    child?.kill('SIGKILL')
    if (active && !active.page.isClosed()) {
      try {await photo(active, 'watchdog-failure', {failure: report.failure}, true, 500)}
      catch {report.failurePhotoUnavailable = 'Real watchdog screenshot attempt failed; no fabricated image.'}
    }
    try {writeResult()} catch {}
    if (browserServer) await Promise.race([browserServer.kill().catch(() => {}), delay(350)])
    process.exit(1)
  }, Math.max(1, hardLimit - 1000 - (Date.now() - started)))
  const hardExit = setTimeout(() => {
    closing = true; report.status = 'failed'; report.failure = '150-second hard exit'
    for (const ws of sockets) ws.terminate()
    child?.kill('SIGKILL')
    // Only the BrowserServer process spawned below; no process-name/global kill.
    browserServer?.process()?.kill('SIGKILL')
    try {writeResult()} catch {}
    process.exit(1)
  }, Math.max(1, hardLimit - (Date.now() - started)))
  function check() {
    assert.ok(Date.now() - started < workLimit, 'work deadline; reserve cleanup before 150 seconds')
    assert.deepEqual(report.errors, [], 'page/context/transport/authority observation error')
  }
  async function until(label, predicate, ms = 6000) {
    const end = Math.min(started + workLimit, Date.now() + ms)
    while (Date.now() < end) {check(); const v = await predicate(); if (v) return v; await delay(25)}
    throw Error(`INTEGRATION/ACCEPTANCE: timed out ${label}`)
  }
  const me = w => w.s?.players.find(p => p.id === w.welcome?.id)
  const playing = w => w.s?.phase === 'play' && !w.s.wait && !w.s.paused &&
    w.s.players.length === 4 && w.s.players.every(p => p.online)
  const ticks = async (w, n = 5) => {
    const t = w.s.t
    await until('advancing real native ticks', () => playing(w) && w.s.t >= t + n)
  }
  const awakening = n => Number.isInteger(n) && n >= 19 && n <= 24
  const common = n => Number.isInteger(n) && (n >= 0 && n <= 18 || n >= 25 && n <= 35)
  const paths = hero => [19 + hero * 2, 20 + hero * 2]
  function legal(p, n) {
    if (!Number.isInteger(n) || !boons[n] || p.mods[n] >= boons[n].max) return false
    if (common(n)) return boons[n].hero === undefined
    if (!awakening(n) || !paths(p.hero).includes(n) || boons[n].hero !== p.hero) return false
    return paths(p.hero).every(other => other === n || p.mods[other] === 0)
  }
  function validateRider(p, phase) {
    assert.ok(Number.isInteger(p.hero) && p.hero >= 0 && p.hero <= 2)
    assert.ok(Number.isSafeInteger(p.rerolls) && p.rerolls >= 0 && p.rerolls <= 2,
      'actual rider rerolls must expose the persistent 0..2 budget')
    assert.ok(Number.isSafeInteger(p.offerRev) && p.offerRev >= 0, 'actual rider offerRev must be exposed')
    assert.ok(Array.isArray(p.mods) && p.mods.length === 36, 'actual rider mods must cover catalog 0..35')
    p.mods.forEach((rank, n) => {
      assert.ok(Number.isSafeInteger(rank) && rank >= 0 && rank <= boons[n].max, `actual mod ${n} rank/cap`)
      if (awakening(n)) assert.ok(!rank || paths(p.hero).includes(n), 'no foreign hero awakening mod')
    })
    assert.ok(paths(p.hero).filter(n => p.mods[n] > 0).length <= 1, 'two awakening routes are exclusive')
    assert.ok(Array.isArray(p.options), 'actual options array')
    assert.ok(Object.hasOwn(p, 'choice'), 'actual choice field')
    if (phase === 'forge') {
      assert.equal(p.options.length, 3, 'real three-card offer')
      assert.equal(new Set(p.options).size, 3, 'no duplicates WITHIN an offer; cross-reroll overlap is legal')
      for (const n of p.options) assert.ok(legal(p, n), `illegal real option ${n} for hero/rank/route/cap`)
      assert.ok(p.choice === null || p.options.includes(p.choice), 'choice belongs to this actual offer')
    }
  }
  function scope(w) {
    const p = me(w)
    assert.ok(p && Number.isSafeInteger(w.s.run) && Number.isSafeInteger(w.s.epoch), 'real run/epoch scope')
    return {run: w.s.run, epoch: w.s.epoch, rev: p.offerRev}
  }
  function wire(label) {
    return {label, index: 0, states: 0, actions: [], ready: [], commands: new Map(), history: [], closing: false}
  }
  function receive(w, raw) {
    try {
      const m = JSON.parse(raw.toString()), order = ++w.index
      if (m.type === 'welcome') {
        w.welcome = m
        secrets.add(m.token); secrets.add(m.code)
        assert.ok(Number.isSafeInteger(m.id), 'real welcomed seat ID')
      }
      if (m.type === 'problem') note(`${w.label}: unexpected real protocol problem`)
      if (m.type !== 'state') return
      secrets.add(m.code); w.s = m; w.states++
      assert.ok(Array.isArray(m.players) && m.players.length <= 4)
      if (m.phase === 'lobby') return
      assert.ok(Number.isSafeInteger(m.run) && m.run > 0 && Number.isSafeInteger(m.epoch), 'snapshot run/epoch')
      for (const p of m.players) validateRider(p, m.phase)
      w.history.push({order, run: m.run, epoch: m.epoch, phase: m.phase, t: m.t,
        players: m.players.map(rider)})
      if (w.history.length > 1200) w.history.shift()
    } catch (e) {note(`${w.label}: ${e.message}`)}
  }
  function observeNativeFrame(w, payload) {
    try {
      const m = JSON.parse(payload.toString())
      if (m.type === 'ready') w.ready.push(m.epoch)
      if (m.type === 'commands') {
        assert.ok(Array.isArray(m.cmd), 'actual native commands array')
        for (const c of m.cmd) w.commands.set(c.n, {...c, epoch: m.epoch, kit: m.kit})
        while (w.commands.size > 9000) w.commands.delete(w.commands.keys().next().value)
      }
      if (!['choice', 'reroll'].includes(m.type)) return
      const p = me(w), expected = scope(w)
      assert.equal(w.s.phase, 'forge', 'native choice/reroll only in the actual forge')
      for (const key of ['run', 'epoch', 'rev']) {
        assert.ok(Number.isSafeInteger(m[key]), `native ${m.type} missing numeric ${key}`)
        assert.equal(m[key], expected[key], `native ${m.type} stale/wrong ${key}`)
      }
      assert.equal(p.choice, null, 'native action before authoritative choice')
      if (m.type === 'choice') assert.ok(p.options.includes(m.n) && legal(p, m.n), 'native legal choice ID')
      else assert.ok(p.rerolls > 0, 'native reroll only with a remaining real budget')
      w.actions.push({type: m.type, frame: copy(m), observedScope: expected,
        before: rider(p), trustedInputOnly: true})
    } catch (e) {note(`${w.label}: observed outgoing ${e.message}`)}
  }
  function attach(s, page) {
    page.setDefaultTimeout(6500); page.setDefaultNavigationTimeout(12000)
    page.on('pageerror', e => note(`pageerror: ${e.message}`))
    page.on('crash', () => note('owned page crashed'))
    page.on('console', m => {
      if (m.type() === 'error' || /WebGLProgram|shader.*(?:error|fail)|context.?lost|INVALID_(?:OPERATION|VALUE|ENUM)|GL_OUT_OF_MEMORY/i.test(m.text())) note(m.text().slice(0, 500))
    })
    page.on('requestfailed', r => {
      if (r.failure()?.errorText !== 'net::ERR_ABORTED') note(`requestfailed: ${new URL(r.url()).pathname}`)
    })
    page.on('response', r => {if (r.status() >= 400) note(`HTTP ${r.status()}: ${new URL(r.url()).pathname}`)})
    // Passive Playwright observation ONLY: never capture/use the host WebSocket
    // to send, replace its implementation, intercept frames or invoke game code.
    page.on('websocket', ws => {
      if (ws.url() !== stream.href) {note('unexpected page websocket'); return}
      const w = wire(s.mobile ? 'touch-host' : 'desktop-host'); s.wires.push(w)
      ws.on('framereceived', ({payload}) => receive(w, payload))
      ws.on('framesent', ({payload}) => observeNativeFrame(w, payload))
      ws.on('socketerror', () => {if (!w.closing) note('owned page socket error')})
      ws.on('close', () => {if (!w.closing) note('unexpected owned page socket close')})
    })
  }
  async function ipc(kind, action, s) {
    check(); const seq = ++serial
    const m = await new Promise((resolveMessage, reject) => {
      const timer = setTimeout(() => {pending.delete(seq); reject(Error(`owned IPC ${action} timeout`))}, 5000)
      pending.set(seq, {kind: kind === 'auxiliary' ? 'auxiliary-result' : 'observed',
        resolve: v => {clearTimeout(timer); resolveMessage(v)},
        reject: e => {clearTimeout(timer); reject(e)}})
      child.send({seq, kind, action, run: s.w.s.run, epoch: s.w.s.epoch, hostId: s.w.welcome.id}, e => {
        if (e) {pending.delete(seq); clearTimeout(timer); reject(Error('owned IPC send failure'))}
      })
    })
    return m.response
  }
  async function observe(s) {
    const v = await ipc('observe', 'live', s)
    if (s.authoritySession === undefined) s.authoritySession = v.session
    assert.equal(v.session, s.authoritySession, 'actual DOM-created room identity')
    assert.equal(v.run, s.w.s.run); assert.equal(v.epoch, s.w.s.epoch)
    assert.equal(v.hostId, s.w.welcome.id); assert.equal(v.fourSeats, true)
    return v
  }
  async function peer(s, i) {
    const ws = new WebSocket(stream, {origin: base.origin}), w = wire(`peer-${i}`)
    sockets.add(ws); s.peers.push({ws, w})
    ws.on('message', b => receive(w, b))
    ws.on('error', () => {if (!w.closing) note('owned normal peer socket error')})
    ws.on('close', () => {if (!w.closing) note('unexpected owned normal peer disconnect')})
    await until('normal peer socket', () => ws.readyState === WebSocket.OPEN)
    // Only normal peer handles send. No host WS handle exists in this driver.
    ws.send(JSON.stringify({type: 'join', code: s.w.welcome.code, version: PROTOCOL,
      hero: i % 3, name: `验收席${i}`}))
    await until('normal peer welcomed lobby', () => w.welcome && w.s?.phase === 'lobby')
  }
  async function telemetry(s) {
    return s.page.evaluate(() => ({...window.__stage3Passive, locked: !!document.pointerLockElement}))
  }
  async function touch(s, type, points = []) {
    await s.cdp.send('Input.dispatchTouchEvent', {type,
      touchPoints: points.map(p => ({radiusX: 3, radiusY: 3, force: 1, ...p}))})
  }
  async function center(s, locator) {
    const b = await locator.boundingBox(), v = await s.page.evaluate(() => ({w: innerWidth, h: innerHeight}))
    assert.ok(b && b.width > 0 && b.height > 0, 'native target must be rendered')
    const q = {x: b.x + b.width / 2, y: b.y + b.height / 2}
    assert.ok(q.x > 0 && q.x < v.w && q.y > 0 && q.y < v.h, 'native target center must be on screen')
    return q
  }
  async function activate(s, locator) {
    assert.equal(await locator.count(), 1, 'one actual native target')
    assert.equal(await locator.isVisible(), true); assert.equal(await locator.isEnabled(), true)
    const target = await locator.evaluate(el => el.id ? `#${el.id}` : `[data-choice="${el.dataset.choice}"]`)
    const before = (await telemetry(s)).seq
    if (s.mobile) {
      // NON-FINGER preparation is NOT counted as the native scroll proof below.
      await locator.scrollIntoViewIfNeeded()
      const q = await center(s, locator)
      report.inputs.push({mode: 'touch', target, method: 'CDP touchStart/touchEnd',
        nonFingerScrollPreparation: 'scrollIntoViewIfNeeded; not a finger scroll', point: q})
      await touch(s, 'touchStart', [{id: 7, ...q}]); await delay(65); await touch(s, 'touchEnd')
    } else {
      await locator.click()
      report.inputs.push({mode: 'desktop', target, method: 'native Playwright mouse click'})
    }
    await until(`trusted native click ${target}`, async () => (await telemetry(s)).events.some(e =>
      e.seq > before && e.type === 'click' && e.trusted && e.target === target))
  }
  async function gpu(s) {
    const v = await s.page.evaluate(() => {
      const gl = document.querySelector('#scene')?.getContext('webgl2')
      const ext = gl?.getExtension('WEBGL_debug_renderer_info')
      return {webgl2: !!gl, lost: !gl || gl.isContextLost(),
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '',
        passiveLosses: window.__stage3Passive.losses, passiveFrames: window.__stage3Passive.frames}
    })
    assert.equal(v.webgl2, true); assert.equal(v.lost, false); assert.equal(v.passiveLosses, 0)
    assert.match(v.renderer, /ANGLE.*Metal/i); assert.doesNotMatch(v.renderer, /swiftshader|llvmpipe|software/i)
    return v
  }
  async function hostReady(s, epoch) {
    let activated = false
    await until('native automatic or visible readiness', async () => {
      if (s.w.ready.includes(epoch)) return true
      if (!activated && await s.page.locator('#ready:enabled').isVisible()) {
        activated = true
        if (s.mobile) await activate(s, s.page.locator('#ready'))
        else await s.page.locator('#ready').press('Enter')
      }
      return s.w.ready.includes(epoch)
    }, 16000)
  }
  async function startSession(mobile) {
    mark(`${mobile ? 'touch' : 'desktop'} real four-seat startSession`)
    const context = await browser.newContext({viewport: mobile ? {width: 390, height: 844} : {width: 1280, height: 800},
      hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1, serviceWorkers: 'block'})
    contexts.add(context)
    await context.route('**/*', route => {
      if (new URL(route.request().url()).origin === base.origin) return route.continue()
      note('external page request blocked'); return route.abort()
    })
    await context.addInitScript(() => {
      // Pure passive DOM/RAF instrumentation. Does not access application state,
      // change controls, wrap a game API, read/write storage or send a message.
      const d = window.__stage3Passive = {seq: 0, events: [], losses: 0, frames: 0, lastRaf: 0, maxGap: 0}
      for (const type of ['click', 'touchstart', 'touchend', 'keydown']) document.addEventListener(type, e => {
        const el = e.target instanceof Element ? e.target.closest('#host,#start,#ready,#reroll,#pick,[data-choice]') : null
        d.events.push({seq: ++d.seq, type, trusted: e.isTrusted, key: e.key,
          target: el ? el.id ? `#${el.id}` : `[data-choice="${el.dataset.choice}"]` : null})
        if (d.events.length > 500) d.events.shift()
      }, {capture: true, passive: true})
      document.addEventListener('webglcontextlost', () => {d.losses++}, {capture: true, passive: true})
      const observeFrame = t => {
        if (d.lastRaf) d.maxGap = Math.max(d.maxGap, t - d.lastRaf)
        d.lastRaf = t; d.frames++; requestAnimationFrame(observeFrame)
      }
      requestAnimationFrame(observeFrame)
    })
    const s = {context, mobile, peers: [], wires: []}; active = s
    s.page = await context.newPage(); s.cdp = await context.newCDPSession(s.page)
    attach(s, s.page); await s.page.bringToFront(); await s.page.goto(base.href)
    assert.equal(await s.page.evaluate(() => matchMedia('(pointer:coarse)').matches), mobile)
    if (!mobile) {
      await s.cdp.send('Emulation.clearDeviceMetricsOverride')
      const {windowId, bounds} = await s.cdp.send('Browser.getWindowForTarget')
      const size = await s.page.evaluate(() => ({width: innerWidth, height: innerHeight}))
      await s.cdp.send('Browser.setWindowBounds', {windowId, bounds: {
        width: bounds.width + 1280 - size.width, height: bounds.height + 800 - size.height}})
      await s.page.waitForFunction(() => innerWidth === 1280 && innerHeight === 800)
      await s.page.mouse.move(640, 400)
    }
    await activate(s, s.page.locator('#host'))
    s.w = await until('native host welcomed lobby', () => {
      const w = s.wires.at(-1); return w?.welcome && w.s?.phase === 'lobby' && w
    })
    await Promise.all([1, 2, 3].map(i => peer(s, i)))
    await until('four real lobby seats', () => s.w.s.players.length === 4 && s.w.s.players.every(p => p.online))
    if (mobile) await activate(s, s.page.locator('#start'))
    else {await s.page.mouse.move(640, 400); await s.page.locator('#start').press('Enter')}
    const frozen = await until('actual frozen four-seat barrier', () => s.w.s.wait && {epoch: s.w.s.epoch, t: s.w.s.t})
    await hostReady(s, frozen.epoch)
    await until('host ready without peer/time advance', () => s.w.ready.includes(frozen.epoch) &&
      s.w.s.wait && s.w.s.t === frozen.t && me(s.w)?.ready)
    assert.ok(s.w.s.players.filter(p => p.id !== s.w.welcome.id).every(p => !p.ready))
    for (const {ws} of s.peers) ws.send(JSON.stringify({type: 'ready', epoch: frozen.epoch}))
    await until('four-seat ready release', () => playing(s.w) && s.w.s.t > frozen.t && s.peers.every(p => playing(p.w)))
    await s.page.locator('#curtain').waitFor({state: 'hidden'})
    if (!mobile) {
      if (!(await telemetry(s)).locked) await s.page.keyboard.press('l')
      await s.page.waitForFunction(() => !!document.pointerLockElement)
    }
    await ticks(s.w); await observe(s)
    for (const p of s.w.s.players) {
      assert.equal(p.rerolls, 2, 'real new-run rider budget begins at two')
      assert.ok(p.mods.every(n => n === 0), 'real fresh room has no prewritten build')
    }
    s.gpu = await gpu(s)
    await photo(s, 'four-seat-start', {fourRealSeats: true, auxiliaryNotYetUsed: true})
    report.sessions.push({mode: mobile ? 'touch' : 'desktop', nativeHost: true, ordinaryPeers: 3,
      session: s.authoritySession, viewport: mobile ? '390x844' : '1280x800', gpu: s.gpu, frozenBarrier: frozen})
    return s
  }
  async function required(s, selector) {
    const locator = s.page.locator(selector)
    if (await locator.count() !== 1 || !await locator.isVisible()) {
      const candidates = await s.page.locator('button:visible').evaluateAll(nodes => nodes
        .filter(el => /刷新|重掷|重抽|reroll/i.test(el.textContent || ''))
        .map(el => ({id: el.id || null, text: (el.textContent || '').trim().slice(0, 100)})))
      report.checks.push({mode: s.mobile ? 'touch' : 'desktop', missingRequiredSelector: selector, actualRerollCandidates: candidates})
      throw Error(`INTEGRATION: required actual ${selector} missing/nonunique/hidden; UIAgent IDs must be reconciled by main. NO silent selector/protocol bypass.`)
    }
    return locator
  }
  const escapeRE = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  function rankLabel(text, rank, name) {
    // Do NOT accept an arbitrary digit in damage text, cooldown or "max 3".
    const n = String(rank), roman = ['I', 'II', 'III'][rank - 1], unicode = ['Ⅰ', 'Ⅱ', 'Ⅲ'][rank - 1]
    const explicit = new RegExp(`(?:\\b(?:Lv\\.?|Rank|R)\\s*${n}\\b|(?:等级|等級|层数|層數|阶位|階位|升至|升级至)\\s*${n}|${n}\\s*(?:阶|階|级|級|层|層)|${n}\\s*[/／]\\s*[1-3]|(?:^|[\\s·：:])(?:${roman}|${unicode})(?=$|[\\s·/／：:]))`, 'iu')
    const besideName = new RegExp(`${escapeRE(name)}\\s*[·|：:]\\s*${n}(?=$|\\s|[/／])`, 'u')
    return explicit.test(text) || besideName.test(text)
  }
  async function inspectCards(s, label) {
    await until('real forge dialog and three rendered choices', async () =>
      s.w.s.phase === 'forge' && await s.page.locator('#curtain[data-mode="forge"]').isVisible() &&
      await s.page.locator('[data-choice]:visible').count() === 3)
    const p = me(s.w), beforeScope = scope(s.w), cards = s.page.locator('[data-choice]:visible'), visible = []
    validateRider(p, 'forge')
    for (let i = 0; i < 3; i++) {
      const card = cards.nth(i), n = p.options[i], b = boons[n], rank = p.mods[n] + 1
      assert.equal(await card.getAttribute('data-choice'), String(i), 'data-choice is the real option INDEX')
      const text = (await card.innerText()).replace(/\s+/g, ' ').trim()
      assert.ok(text.includes(b.name) && text.includes(b.category), `actual card ${n} name/category mismatch`)
      assert.ok(rankLabel(text, rank, b.name), `INTEGRATION: card ${n} must visibly label offered rank ${rank}: ${text}`)
      visible.push({index: i, id: n, name: b.name, category: b.category,
        family: common(n) ? 'common 0..18 + 25..35' : 'legal hero awakening 19..24', rank, max: b.max, actualText: text})
    }
    const reroll = await required(s, '#reroll'), pick = await required(s, '#pick')
    assert.equal(await reroll.isDisabled(), p.rerolls === 0, 'actual reroll disabled iff real budget zero')
    assert.equal(await pick.isEnabled(), p.choice === null, 'actual confirmation follows authoritative choice')
    assert.deepEqual(scope(s.w), beforeScope, 'card inspection must stay on one real offer revision')
    report.checks.push({mode: s.mobile ? 'touch' : 'desktop', label, scope: beforeScope,
      rider: rider(p), cards: visible, actualRerollDisabled: await reroll.isDisabled()})
    return visible
  }
  async function forge(s, label) {
    mark(`${s.mobile ? 'touch' : 'desktop'} AUXILIARY forge ${label}`)
    await until('real play before auxiliary forge', () => playing(s.w))
    const before = await observe(s), v = await ipc('auxiliary', 'forge', s)
    assert.equal(v.before.session, s.authoritySession); assert.equal(v.after.session, s.authoritySession)
    assert.equal(v.totalForges, report.auxiliary.length + 1); assert.ok(v.totalForges <= 4)
    assert.equal(v.phasePreparation, v.roomForges === 1, 'group=2 preparation only on the first forge of each room')
    assert.equal(v.after.cleared, false); assert.equal(v.naturalOffers.length, 4)
    for (const p of v.after.players) {
      const old = before.players.find(q => q.id === p.id)
      validateRider(p, 'forge')
      assert.equal(p.rerolls, old.rerolls, 'AUXILIARY phase does NOT replenish rerolls')
      assert.deepEqual(p.mods, old.mods, 'AUXILIARY phase does NOT grant/write mods')
      assert.notEqual(p.offerRev, old.offerRev, 'real Run.offer produces a new revision')
      const audit = v.naturalOffers.find(e => e.rider.id === p.id)
      assert.ok(audit); assert.deepEqual(audit.rider.options, p.options)
      assert.equal(audit.rider.offerRev, p.offerRev)
    }
    report.auxiliary.push({label, ...v})
    const offered = v.after.players.find(p => p.id === s.w.welcome.id)
    await until('actual snapshot of naturally generated auxiliary offer', () => s.w.s.phase === 'forge' &&
      me(s.w).offerRev === offered.offerRev && s.peers.every(({w}) => w.s.phase === 'forge' &&
        me(w).offerRev === v.after.players.find(p => p.id === w.welcome.id).offerRev))
    assert.deepEqual(me(s.w).options, offered.options)
    await inspectCards(s, `${label}-initial-real-three-cards`)
    await photo(s, `${label}-three-cards`, {scope: scope(s.w), auxiliary: true, naturalOffer: true,
      rankAndClassification: 'Actual visible labels checked; MAIN_READ_REQUIRED'})
  }
  async function reroll(s, label) {
    mark(`${s.mobile ? 'touch' : 'desktop'} native #reroll ${label}`)
    const old = rider(me(s.w)), oldScope = scope(s.w), count = s.w.actions.filter(a => a.type === 'reroll').length
    assert.ok(old.rerolls > 0)
    await activate(s, await required(s, '#reroll'))
    const action = await until('one native scoped reroll frame', () => {
      const frames = s.w.actions.filter(a => a.type === 'reroll')
      assert.ok(frames.length <= count + 1, 'one native tap/click sends one reroll')
      return frames.length === count + 1 && frames.at(-1)
    })
    assert.deepEqual(action.observedScope, oldScope)
    await until('real reroll budget decrement and new offer revision', () =>
      me(s.w).rerolls === old.rerolls - 1 && me(s.w).offerRev !== old.offerRev)
    const p = me(s.w)
    assert.equal(s.w.s.run, oldScope.run); assert.equal(s.w.s.epoch, oldScope.epoch)
    assert.equal(p.choice, null); assert.deepEqual(p.mods, old.mods)
    validateRider(p, 'forge')
    await inspectCards(s, label)
    report.inputs.push({mode: s.mobile ? 'touch' : 'desktop', action: 'native-reroll', frame: action.frame,
      beforeBudget: old.rerolls, afterBudget: p.rerolls, beforeRev: old.offerRev, afterRev: p.offerRev,
      options: copy(p.options), withinOfferUnique: true, crossRerollOverlapAllowed: true})
    await photo(s, label, {scope: scope(s.w), realBudget: p.rerolls, actualDisabled: p.rerolls === 0})
  }
  async function selectCard(s, n, expectedRank) {
    const p = me(s.w), index = p.options.indexOf(n), count = s.w.actions.filter(a => a.type === 'choice').length
    assert.ok(index >= 0 && legal(p, n), 'requested route must REALLY exist in this revision; no reroll/seed bypass')
    assert.equal(p.mods[n] + 1, expectedRank)
    const card = await required(s, `[data-choice="${index}"]`)
    await activate(s, card)
    await until('real selected card highlight', async () => card.evaluate(el =>
      el.classList.contains('chosen') || el.getAttribute('aria-pressed') === 'true'))
    assert.equal(s.w.actions.filter(a => a.type === 'choice').length, count, 'selection alone must not submit')
    assert.equal(me(s.w).choice, null)
    assert.equal(await (await required(s, '#pick')).isEnabled(), true)
    report.checks.push({mode: s.mobile ? 'touch' : 'desktop', selectedRealOption: n,
      index, offeredRank: expectedRank, scope: scope(s.w), awaitingNativePick: true})
  }
  async function confirm(s, n, expectedRank, label) {
    mark(`${s.mobile ? 'touch' : 'desktop'} native #pick ${label}`)
    const old = rider(me(s.w)), oldScope = scope(s.w), count = s.w.actions.filter(a => a.type === 'choice').length
    await activate(s, await required(s, '#pick'))
    const action = await until('one native scoped choice frame', () => {
      const frames = s.w.actions.filter(a => a.type === 'choice')
      assert.ok(frames.length <= count + 1, 'one native confirmation sends one choice')
      return frames.length === count + 1 && frames.at(-1)
    })
    assert.equal(action.frame.n, n); assert.deepEqual(action.observedScope, oldScope)
    await until('real host.choice updates before peers vote', () => s.w.s.phase === 'forge' && me(s.w).choice === n)
    assert.equal(me(s.w).offerRev, old.offerRev); assert.equal(me(s.w).rerolls, old.rerolls)
    assert.deepEqual(me(s.w).mods, old.mods, 'rank is granted by natural advance, not the choice handler')
    report.inputs.push({mode: s.mobile ? 'touch' : 'desktop', action: 'native-choice-confirmed',
      frame: action.frame, actualHostChoice: me(s.w).choice, expectedRank, scope: oldScope})
    await photo(s, `${label}-host-choice`, {actualHostChoice: n, peerChoicesNotYetSent: true, scope: oldScope})
    const peers = []
    for (const {ws, w} of s.peers) {
      assert.equal(w.s.phase, 'forge'); assert.equal(w.s.run, oldScope.run); assert.equal(w.s.epoch, oldScope.epoch)
      const p = me(w), pick = p.options[0]
      validateRider(p, 'forge'); assert.equal(p.choice, null); assert.ok(legal(p, pick))
      const frame = {type: 'choice', ...scope(w), n: pick, route: 1}
      const expectedMods = copy(p.mods); expectedMods[pick]++
      peers.push({label: w.label, w, frame, expectedMods, beforeBudget: p.rerolls, beforeRev: p.offerRev})
      ws.send(JSON.stringify(frame))
    }
    const expectedMods = copy(old.mods); expectedMods[n]++
    await until('NATURAL four-real-choice auto advance', () => playing(s.w) &&
      me(s.w).mods[n] === expectedRank && peers.every(p => playing(p.w) &&
        me(p.w).mods[p.frame.n] === p.expectedMods[p.frame.n]))
    assert.deepEqual(me(s.w).mods, expectedMods, 'natural advance grants exactly the chosen rank')
    assert.equal(me(s.w).rerolls, old.rerolls); assert.equal(me(s.w).offerRev, old.offerRev)
    for (const p of peers) {
      assert.deepEqual(me(p.w).mods, p.expectedMods, 'each NORMAL peer gets its own real public choice')
      assert.equal(me(p.w).rerolls, p.beforeBudget); assert.equal(me(p.w).offerRev, p.beforeRev)
    }
    report.checks.push({mode: s.mobile ? 'touch' : 'desktop', label, naturalAutoAdvance: true,
      auxiliaryAdvanceCall: false, host: rider(me(s.w)), peerChoiceFrames: peers.map(p => ({label: p.label, frame: p.frame}))})
    await s.page.locator('#curtain').waitFor({state: 'hidden'})
    if (awakening(n)) {
      const other = paths(me(s.w).hero).find(id => id !== n)
      assert.equal(me(s.w).mods[other], 0, 'other hero route stays absent, including through natural advance')
      await hudRank(s, n, expectedRank)
    }
    await photo(s, `${label}-natural-advance`, {actualRank: expectedRank, realBudget: me(s.w).rerolls,
      offerRevision: me(s.w).offerRev, naturalAdvance: true})
  }
  async function hudRank(s, n, rank) {
    const skill = await required(s, s.mobile ? '[data-key="skill"]' : '#skill'), name = boons[n].name
    const text = await until('actual HUD F name and grade', async () => {
      const visible = (await skill.innerText()).replace(/\s+/g, ' ').trim()
      const value = s.mobile ? await skill.getAttribute('aria-label') : visible
      if (s.mobile) assert.equal(await skill.locator('.awakeningRank').innerText(), ['', 'I', 'II', 'III'][rank])
      return value?.includes(name) && rankLabel(value, rank, name) && value
    })
    report.checks.push({mode: s.mobile ? 'touch' : 'desktop', actualHUDF: text,
      awakening: n, actualRank: rank, cap: boons[n].max})
  }
  async function fProof(s, n) {
    mark('desktop real native F -> caster casts / authoritative ability')
    await until('living ready F caster in real play', () => playing(s.w) && me(s.w).hp > 0 && me(s.w).skill <= 0)
    if (!(await telemetry(s)).locked) await s.page.keyboard.press('l')
    await s.page.waitForFunction(() => !!document.pointerLockElement)
    const before = rider(me(s.w)), run = s.w.s.run, epoch = s.w.s.epoch, t = s.w.s.t
    const inputSeq = (await telemetry(s)).seq
    await s.page.keyboard.press('f')
    await until('trusted actual F key event', async () => (await telemetry(s)).events.some(e =>
      e.seq > inputSeq && e.type === 'keydown' && e.trusted && e.key?.toLowerCase() === 'f'))
    const cast = await until('real Run.step caster casts increment', () => report.authority.find(e =>
      e.type === 'cast-step' && e.session === s.authoritySession && e.run === run && e.epoch === epoch &&
      e.t >= t && e.viaF && e.before === before.casts && e.after === before.casts + 1))
    const command = await until('passively observed actual native F command n', () => s.w.commands.get(cast.n))
    assert.equal(command.skill, true); assert.equal(command.epoch, epoch)
    const ability = await until('actual authoritative F ability event', () => report.authority.find(e =>
      e.type === 'ability' && e.session === s.authoritySession && e.run === run && e.epoch === epoch &&
      e.by === s.w.welcome.id && e.n === cast.n))
    await until('actual public caster casts update', () => me(s.w).casts === before.casts + 1)
    assert.equal(me(s.w).mods[n], 3); assert.deepEqual(me(s.w).mods, before.mods)
    await hudRank(s, n, 3)
    report.inputs.push({mode: 'desktop', action: 'native-F', n: cast.n, run, epoch,
      casterCastsBefore: before.casts, casterCastsAfter: me(s.w).casts, ability: copy(ability),
      actualAwakening: n, actualRank: 3})
    await photo(s, 'rank3-real-F-ability', {n: cast.n, authoritativeAbilityObserved: true,
      actualCasterCasts: me(s.w).casts, actualRank: 3})
  }
  async function reconnect(s) {
    mark('desktop actual page.reload reconnect: same seat/mods/rerolls/offer revision')
    const old = s.w, p = me(old), baseline = {id: old.welcome.id, slot: p.slot, hero: p.hero,
      run: old.s.run, epoch: old.s.epoch, mods: copy(p.mods), rerolls: p.rerolls,
      offerRev: p.offerRev, options: copy(p.options), casts: p.casts}
    old.closing = true
    // No token/code arguments, storage manipulation, evaluate join or app call.
    await s.page.reload({waitUntil: 'domcontentloaded'})
    s.w = await until('own application sessionStorage native reload welcome', () => {
      const w = s.wires.at(-1)
      return w !== old && w?.welcome && w.s && w.s.phase !== 'lobby' && me(w)?.mods && w
    })
    assert.equal(s.w.welcome.id, baseline.id, 'native application reconnect keeps the same seat')
    if (s.w.s.wait) {
      const epoch = s.w.s.epoch
      await hostReady(s, epoch)
      for (const {ws, w} of s.peers) ws.send(JSON.stringify({type: 'ready', epoch: w.s.epoch}))
    }
    await until('resumed actual four-seat room', () => playing(s.w)); await ticks(s.w)
    const after = me(s.w)
    assert.equal(s.w.s.run, baseline.run); assert.equal(after.slot, baseline.slot); assert.equal(after.hero, baseline.hero)
    assert.deepEqual(after.mods, baseline.mods); assert.equal(after.rerolls, baseline.rerolls)
    assert.equal(after.offerRev, baseline.offerRev); assert.deepEqual(after.options, baseline.options)
    assert.equal(after.casts, baseline.casts)
    await observe(s); await gpu(s)
    report.checks.push({mode: 'desktop', nativePageReload: true, suppliedTokens: false,
      sameSeatModsBudgetRevision: true, before: baseline, after: rider(after), epochAfter: s.w.s.epoch})
    await photo(s, 'native-reconnect', {sameSeatModsBudgetRevision: true, suppliedTokens: false})
  }
  async function touchLayout(s, label) {
    const v = await s.page.evaluate(() => {
      const panel = document.querySelector('#panel'), curtain = document.querySelector('#curtain')
      const rect = panel?.getBoundingClientRect()
      const controls = [...document.querySelectorAll('[data-choice],#reroll,#pick')].filter(el => el.getClientRects().length)
      return {width: innerWidth, height: innerHeight, coarse: matchMedia('(pointer:coarse)').matches,
        documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth,
        panel: panel && {left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
          scrollWidth: panel.scrollWidth, clientWidth: panel.clientWidth,
          scrollHeight: panel.scrollHeight, clientHeight: panel.clientHeight, scrollTop: panel.scrollTop,
          role: panel.getAttribute('role'), modal: panel.getAttribute('aria-modal'), contained: curtain?.contains(panel)},
        controls: controls.map(el => {const r = el.getBoundingClientRect(); return {
          target: el.id ? `#${el.id}` : `[data-choice="${el.dataset.choice}"]`, width: r.width, height: r.height,
          left: r.left, right: r.right, inPanel: panel?.contains(el)}})}
    })
    assert.equal(v.coarse, true); assert.ok(v.panel && v.panel.contained)
    assert.equal(v.panel.role, 'dialog'); assert.equal(v.panel.modal, 'true')
    assert.ok(v.documentWidth <= v.width + 1 && v.bodyWidth <= v.width + 1, 'no page horizontal overflow')
    assert.ok(v.panel.scrollWidth <= v.panel.clientWidth + 1, 'no modal horizontal overflow')
    assert.ok(v.panel.left >= -1 && v.panel.right <= v.width + 1 && v.panel.top >= -1 && v.panel.bottom <= v.height + 1,
      'actual modal hierarchy stays within touch viewport')
    assert.equal(v.controls.length, 5, 'three cards plus real reroll and confirmation controls')
    for (const c of v.controls) {
      assert.equal(c.inPanel, true, 'touch forge controls belong to the modal')
      assert.ok(c.width >= 44 && c.height >= 44, `${c.target} real touch target must be at least 44x44 CSS px`)
      assert.ok(c.left >= -1 && c.right <= v.width + 1, `${c.target} no horizontal clipping`)
    }
    report.checks.push({mode: 'touch', label, realLayout: v, minimumControls: '44x44 CSS px', noHorizontalOverflow: true})
    return v
  }
  async function fingerScroll(s) {
    mark('touch 844x390 actual CDP finger modal scroll; no programmatic scroll substitute')
    const layout = await touchLayout(s, 'landscape-before-finger-scroll'), panel = s.page.locator('#panel')
    assert.ok(layout.panel.scrollHeight > layout.panel.clientHeight + 8, 'landscape acceptance requires an actually scrollable modal')
    const b = await panel.boundingBox(), before = await panel.evaluate(el => el.scrollTop)
    const remaining = layout.panel.scrollHeight - layout.panel.clientHeight - before
    const forward = remaining > 8, x = Math.min(b.x + b.width - 24, layout.width - 24)
    const low = Math.min(b.y + b.height - 30, layout.height - 30), high = Math.max(b.y + 30, 30)
    assert.ok(low - high > 60, 'native finger has a real in-panel vertical lane')
    const startY = forward ? low : high, endY = forward ? high : low
    await touch(s, 'touchStart', [{id: 11, x, y: startY}])
    try {
      for (let i = 1; i <= 7; i++) {
        await touch(s, 'touchMove', [{id: 11, x, y: startY + (endY - startY) * i / 7}]); await delay(22)
      }
    } finally {await touch(s, 'touchEnd')}
    const after = await until('actual finger changes modal scrollTop', async () => {
      const top = await panel.evaluate(el => el.scrollTop)
      return Math.abs(top - before) > 4 && {top}
    })
    report.inputs.push({mode: 'touch', action: 'native-landscape-modal-scroll', method: 'CDP touchStart/7 touchMove/touchEnd',
      beforeScrollTop: before, afterScrollTop: after.top, programmaticScrollUsedForThisProof: false})
    await touchLayout(s, 'landscape-after-finger-scroll')
    await photo(s, 'landscape-native-scroll', {viewport: '844x390', actualFingerScroll: true,
      actualBudget: me(s.w).rerolls, actualOfferRev: me(s.w).offerRev})
  }
  async function desktopFlow(s) {
    await forge(s, 'rank1')
    await reroll(s, 'reroll-budget-2-to-1')
    await reroll(s, 'reroll-budget-1-to-0-disabled')
    const p = me(s.w), n = p.options.find(id => awakening(id) && legal(p, id))
    assert.ok(n !== undefined, 'INTEGRATION: final REAL offer must contain a legal hero awakening; do not assume rail or manufacture it')
    const other = paths(p.hero).find(id => id !== n)
    assert.equal(p.mods[n], 0); assert.equal(p.mods[other], 0); assert.equal(boons[n].max, 3)
    report.checks.push({mode: 'desktop', dynamicallyChosenAwakening: n, hero: p.hero,
      notAssumedRail: true, otherRoute: other, otherRouteInitiallyAbsent: true})
    for (let rank = 1; rank <= 3; rank++) {
      if (rank > 1) await forge(s, `rank${rank}`)
      assert.equal(me(s.w).rerolls, 0, 'later auxiliary offers MUST NOT restore exhausted real budget')
      assert.equal(me(s.w).mods[other], 0)
      assert.ok(me(s.w).options.includes(n), `INTEGRATION: real offer must include OWN route upgrade to rank ${rank}; no extra forge or injected option`)
      await selectCard(s, n, rank)
      await confirm(s, n, rank, `rank${rank}`)
      assert.equal(me(s.w).mods[n], rank); assert.equal(me(s.w).mods[other], 0)
    }
    assert.equal(me(s.w).mods[n], 3); assert.equal(boons[n].max, 3)
    report.checks.push({mode: 'desktop', rank3ReachedThroughThreeNativeChoices: true,
      awakening: n, cap: 3, otherRouteMods: me(s.w).mods[other],
      fourthForgeOrOverCapAttempt: 'NOT exercised here; reserved fourth auxiliary call is touch, over-cap rejection belongs to unit seeds.'})
    await fProof(s, n); await reconnect(s)
  }
  async function mobileFlow(s) {
    await forge(s, 'portrait-rank1')
    await touchLayout(s, 'portrait-390x844-real-three-cards')
    await reroll(s, 'portrait-native-reroll-2-to-1')
    await touchLayout(s, 'portrait-after-native-reroll')
    const p = me(s.w), n = p.options.find(id => awakening(id) && legal(p, id)) ?? p.options[0]
    assert.ok(legal(p, n), 'touch uses a real legal offered card, not a fabricated route')
    const rank = p.mods[n] + 1
    await selectCard(s, n, rank)
    await photo(s, 'portrait-native-selected-card', {viewport: '390x844', actualOption: n, actualBudget: p.rerolls})
    const before = rider(me(s.w)), oldScope = scope(s.w)
    await s.page.setViewportSize({width: 844, height: 390})
    await s.page.waitForFunction(() => innerWidth === 844 && innerHeight === 390)
    assert.deepEqual(scope(s.w), oldScope); assert.equal(me(s.w).rerolls, 1)
    assert.deepEqual(me(s.w).options, before.options); assert.deepEqual(me(s.w).mods, before.mods)
    await fingerScroll(s)
    // Confirm in LANDSCAPE through a real native tap, not DOM click/evaluate.
    const selected = await required(s, `[data-choice="${me(s.w).options.indexOf(n)}"]`)
    assert.equal(await selected.evaluate(el => el.classList.contains('chosen') || el.getAttribute('aria-pressed') === 'true'), true,
      'orientation/finger scroll must preserve actual selection')
    await confirm(s, n, rank, 'landscape-native-confirm')
    assert.equal(me(s.w).rerolls, 1, 'orientation + native confirmation + natural advance preserve remaining budget')
    assert.equal(me(s.w).offerRev, before.offerRev)
    await gpu(s)
    report.checks.push({mode: 'touch', nativePortraitStartRerollSelect: true, nativeLandscapeScrollConfirm: true,
      preservedBudget: 1, preservedOfferRev: before.offerRev, actualCard: n, actualRank: rank})
  }
  async function stopSession(s) {
    s.wires.forEach(w => {w.closing = true})
    for (const {ws, w} of s.peers) {w.closing = true; ws.terminate(); sockets.delete(ws)}
    await s.cdp.detach().catch(() => {}); await s.context.close(); contexts.delete(s.context); active = null
  }
  const bounded = async (promise, ms) => {await Promise.race([promise.catch(() => {}), delay(ms)])}
  const interrupt = () => {note('driver interrupted'); child?.kill('SIGTERM')}
  process.on('SIGINT', interrupt); process.on('SIGTERM', interrupt); process.on('SIGHUP', interrupt)
  try {
    mkdirSync(out)
    const dependency = createRequire(join(repo, 'package.json'))
    ;({chromium} = dependency('playwright-core')); ({WebSocket} = dependency('ws'))
    ;({PROTOCOL, boons} = await importRepo('shared/rules.js'))
    report.protocol = PROTOCOL
    assert.equal(PROTOCOL, 22, 'INTEGRATION: main must prepare stage3 PROTOCOL 22; this driver never builds')
    assert.equal(boons.length, 36, 'stage3 common 0..18 + 25..35 and awakenings 19..24')
    for (let n = 0; n < 36; n++) {
      const b = boons[n]
      assert.ok(b && typeof b.name === 'string' && typeof b.category === 'string' && Number.isSafeInteger(b.max) && b.max > 0)
      if (awakening(n)) {assert.equal(b.max, 3); assert.equal(b.hero, Math.floor((n - 19) / 2))}
      else {assert.ok(common(n)); assert.equal(b.hero, undefined)}
    }
    const bundle = digest(join(repo, 'public/game.js')); report.publicBundleSha256 = bundle
    child = fork(script, ['--authority-child'], {cwd: repo, execArgv: [],
      env: {...process.env, HOST: '127.0.0.1', PORT: '0', PREFIX: '/rift/', STAGE3_DEADLINE: String(started + hardLimit)},
      stdio: ['ignore', 'pipe', 'pipe', 'ipc']})
    let startup = ''
    child.stdout.on('data', b => {startup = (startup + b.toString()).slice(-5000)})
    child.stderr.on('data', b => note(`owned authority stderr: ${b.toString().slice(0, 500)}`))
    child.on('error', () => note('owned child spawn error'))
    child.on('exit', () => {
      if (!closing) {note('owned authority exited'); for (const p of pending.values()) p.reject(Error('owned authority exited')); pending.clear()}
    })
    child.on('message', m => {
      if (m.kind === 'authority') {
        if (report.authority.length < 6000) report.authority.push(m.event)
        else note('authority passive observation budget')
        return
      }
      const p = pending.get(m.seq); if (!p) return; pending.delete(m.seq)
      if (m.kind !== p.kind) p.reject(Error('owned IPC boundary mismatch'))
      else if (m.error) p.reject(Error(redact(m.error)))
      else p.resolve(m)
    })
    const port = await until('actual owned PORT0 startup port', () => Number(startup.match(/port: (\d+)/)?.[1]), 12000)
    assert.ok(port > 0 && ![18435, 18436].includes(port), 'never reuse a personal/local server')
    base = new URL(`http://127.0.0.1:${port}/rift/`); stream = new URL('stream', base); stream.protocol = 'ws:'
    const health = await fetch(new URL('health', base), {signal: AbortSignal.timeout(4000), redirect: 'error'})
    assert.equal(health.status, 200); assert.deepEqual(await health.json(), {game: 'auric', version: 22, ok: true})
    browserServer = await chromium.launchServer({host: '127.0.0.1', port: 0, headless: false, timeout: 14000,
      executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false, args: [
        '--use-gl=angle', '--use-angle=metal', '--enable-gpu', '--disable-software-rasterizer', '--disable-background-networking',
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
        '--proxy-server=http://127.0.0.1:1', `--proxy-bypass-list=<-loopback>;127.0.0.1:${port}`, '--no-first-run'
      ]})
    browser = await chromium.connect(browserServer.wsEndpoint(), {timeout: 10000})
    const desktop = await startSession(false)
    await desktopFlow(desktop); await stopSession(desktop)
    const mobile = await startSession(true)
    await mobileFlow(mobile); await stopSession(mobile)
    assert.equal(report.auxiliary.length, 4, 'exactly three desktop + one touch AUXILIARY phases')
    assert.deepEqual(report.auxiliary.map(a => a.phasePreparation), [true, false, false, true])
    assert.equal(report.inputs.filter(i => i.action === 'native-reroll').length, 3, 'two desktop + at least one touch real rerolls')
    assert.equal(report.inputs.filter(i => i.action === 'native-choice-confirmed').length, 4)
    assert.equal(digest(join(repo, 'public/game.js')), bundle, 'prepared production bundle changed during acceptance')
    check(); report.status = 'passed'
    console.log('stage3: runtime checks passed; EVERY actual PNG still requires MAIN_READ_REQUIRED review')
  } catch (e) {
    report.status = 'failed'; report.failure = redact(e.message); process.exitCode = 1
    console.error(`stage3: FAILED at ${stage}: ${report.failure}`)
    // Failure screenshots bypass check(): a recorded page/protocol error must
    // NOT prevent saving the real failure UI. No substitute/synthetic image.
    if (active && !active.page.isClosed()) {
      try {await photo(active, 'failure', {failure: report.failure}, true)}
      catch (photoError) {report.failurePhotoUnavailable = redact(`Real screenshot attempt failed: ${photoError.message}`)}
    } else report.failurePhotoUnavailable = 'No live page at failure (e.g. boot integration prerequisite); no fabricated image.'
  } finally {
    closing = true
    for (const p of pending.values()) p.reject(Error('owned cleanup')); pending.clear()
    for (const ws of sockets) ws.terminate()
    for (const context of contexts) await bounded(context.close(), 700)
    if (browser) await bounded(browser.close(), 1000)
    if (browserServer) {
      await bounded(browserServer.kill(), 1000)
      const ownedChrome = browserServer.process()
      if (ownedChrome && ownedChrome.exitCode === null && ownedChrome.signalCode === null) ownedChrome.kill('SIGKILL')
    }
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM'); await Promise.race([new Promise(done => child.once('exit', done)), delay(450)])
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
    }
    try {writeResult()} catch (e) {console.error(`stage3: results write failed: ${redact(e.message)}`); process.exitCode = 1}
    clearTimeout(watchdog); clearTimeout(hardExit)
    process.off('SIGINT', interrupt); process.off('SIGTERM', interrupt); process.off('SIGHUP', interrupt)
    console.log(`stage3: evidence ${join(out, 'results.json')}`)
  }
}
