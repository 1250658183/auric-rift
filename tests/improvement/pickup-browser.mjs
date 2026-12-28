import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {dirname, isAbsolute, join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'

// Standalone acceptance only: no build, dependency installation, debug endpoint,
// browser game hooks, host socket sends, benchmark, or production-file changes.
// Run ONLY when main has finished implementation and prepared public assets.
// UI integration assumptions are checked at runtime, never silently bypassed.
const started = Date.now(), hardLimit = 150_000, workLimit = 137_000
const script = fileURLToPath(import.meta.url)
const repo = resolve(process.env.AURIC_ROOT || join(dirname(script), '../..'))
const importRepo = p => import(pathToFileURL(join(repo, p)).href)
const assumptions = [
  'Production PROTOCOL is 22; main has already prepared the matching public bundle.',
  'Escape opens pause; #spoils opens the manual list. One native E directly opens nearby comparison; #close returns to combat.',
  'Comparison uses .qm-inspect, .qm-offer rows identified by catalog text, an initially empty slot select, and 领取并替换.',
  'Gun 8 primary is burst; native V produces the grounded alt command/backstep-shot. RMB remains ADS.',
  'Touch has #stick, #pad [data-key="fire"], and an actual use button (data-key use/interact/loot/e); .qm-inspect is touchable.',
  'Native reload restores this page through application sessionStorage, without supplied tokens or client hooks.'
]

if (process.send && process.argv[2] === '--authority-child') {
  assert.equal(process.env.HOST, '127.0.0.1')
  assert.equal(process.env.PORT, '0')
  assert.equal(process.env.PREFIX, '/rift/')
  const deadline = Number(process.env.STAGE2_DEADLINE)
  assert.ok(deadline > Date.now() && deadline - Date.now() <= hardLimit)
  const timer = setTimeout(() => process.exit(1), deadline - Date.now())
  process.on('disconnect', () => process.exit(0))
  process.on('SIGTERM', () => {clearTimeout(timer); process.exit(0)})
  const {Run} = await importRepo('server/run.js')
  const {weaponId} = await importRepo('shared/weapons.js')
  const {cap} = await importRepo('shared/rules.js')
  const {lootState} = await importRepo('server/loot.js')
  let room, session = 0, fixtureSerial = 0, targetId
  const step = Run.prototype.step, event = Run.prototype.event
  const host = r => r.players.find(p => p.id === r.host)
  const emit = m => {if (process.connected) process.send(m)}
  function suppress(r) {
    // AUXILIARY ancillary spawn suppression, never encounter RNG or damage.
    r.queue = []; r.travel = []; r.nextSpawn = r.time + 160; r.next = r.time + 160
  }
  Run.prototype.event = function(type, body = {}) {
    const result = event.call(this, type, body)
    const p = host(this)
    if (this === room && body.by === p?.id && ['shot', 'hit', 'kill'].includes(type)) {
      const target = this.enemies.find(e => e.id === body.mob)
      emit({kind: 'authority', event: {type, ...body, t: this.t, time: this.time, epoch: this.epoch,
        kit: p.kit, catalog: weaponId(p), session, fixtureSerial,
        targetPose: target ? {x: target.x, y: target.y, z: target.z, hp: target.hp} : null}})
    }
    return result
  }
  Run.prototype.step = function(inputs) {
    if (this.online.length === 4 && this.phase === 'play') {
      if (room !== this) {room = this; session++; targetId = undefined}
      if (!this.wait && !this.paused) suppress(this)
    }
    const p = host(this), c = inputs.get(p?.id)
    const before = p && {reload: p.reload, ammo: p.ammo?.[p.gun]}
    const result = step.call(this, inputs)
    if (this === room && before && !before.reload && p.reload > 0)
      emit({kind: 'authority', event: {type: 'reload', t: this.t, epoch: this.epoch,
        kit: p.kit, catalog: weaponId(p), n: c?.n, viaR: c?.reload === true,
        empty: before.ammo === 0, span: p.reloadSpan, capacity: cap(p, p.gun), session, fixtureSerial}})
    return result
  }
  process.on('message', m => {
    const {seq, kind, action} = m || {}
    try {
      assert.ok(Number.isSafeInteger(seq) && seq > 0 && Date.now() < deadline)
      assert.ok(room && room.online.length === 4 && room.phase === 'play' && !room.wait && !room.paused,
        'IPC requires the actual advancing four-seat room')
      const p = host(room)
      if (kind === 'observe' && action === 'live') {
        const target = room.enemies.find(e => e.id === targetId)
        emit({kind: 'observed', seq, response: {session, epoch: room.epoch, t: room.t,
          time: room.time, kit: p.kit, catalog: weaponId(p), capacity: cap(p, p.gun), targetId,
          target: target ? {id: target.id, hp: target.hp, x: target.x, y: target.y, z: target.z} : null,
          host: {x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch},
          offers: lootState(p).offers, fourSeats: true}})
        return
      }
      assert.equal(kind, 'fixture')
      assert.ok(++fixtureSerial <= 8, 'bounded scenario fixture budget')
      suppress(room)
      assert.ok(!p.air && Math.abs(p.pitch) < .08, 'settle native grounded aim before target placement')
      let boundary
      if (action === 'elite') {
        // Reward-only seed. Do not replace Math.random, encounter or hit RNG.
        room.lootRand = () => .7
        room.enemies = []
        // Explicit optional survivability fixture; no position/yaw/commands,
        // kit, gear, ammo, cooldown, shield, reward, or enemy-AI manipulation.
        p.hp = 20_000; p.max = 20_000
        boundary = 'AUXILIARY: reward-only lootRand=.7, initial ancillary actors removed, attempted host HP/max=20000 (normal cycle may clamp), one true elite guard HP/max=80 and shield/armor=0; ancillary queue/travel/next spawning suppressed.'
      } else {
        assert.equal(action, 'weapon-target')
        assert.equal(weaponId(p), 8)
        boundary = 'AUXILIARY: one non-elite guard HP/max=12000 and shield/armor=0 along CURRENT authoritative yaw; ancillary spawning suppressed. Normal AI and real damage remain active.'
      }
      const origin = {x: p.x + Math.sin(p.yaw) * 8, z: p.z - Math.cos(p.yaw) * 8}
      // Native screenshots/mouse settling MUST precede this request. Never move
      // a player or inject aim to fit a precomputed target lane.
      const e = room.spawn('guard', action === 'elite', origin, true)
      Object.assign(e, {hp: action === 'elite' ? 80 : 12_000,
        max: action === 'elite' ? 80 : 12_000, sh: 0, ar: 0})
      targetId = e.id
      emit({kind: 'fixture-result', seq, action, response: {session, epoch: room.epoch,
        fixtureSerial, targetId, time: room.time, origin, hp: e.hp,
        aim: {yaw: p.yaw, pitch: p.pitch}, boundary}})
    } catch (e) {emit({kind: kind === 'observe' ? 'observed' : 'fixture-result', seq, action, error: String(e.message)})}
  })
  await importRepo('server/main.js')
} else {
  assert.ok(!process.send, 'authority must be forked by this driver')
  assert.equal(process.argv.length, 3, 'CLI: node stage2-browser.mjs --out=/absolute/NEWPATH')
  assert.match(process.argv[2], /^--out=\/.+/)
  const out = resolve(process.argv[2].slice('--out='.length))
  assert.ok(isAbsolute(out) && !existsSync(out) && statSync(dirname(out)).isDirectory(),
    'fresh output required, with an existing parent; nothing is overwritten')
  const dependency = createRequire(join(repo, 'package.json'))
  const {chromium} = dependency('playwright-core'), {WebSocket} = dependency('ws')
  const {PROTOCOL} = await importRepo('shared/rules.js')
  const {guns} = await importRepo('shared/weapons.js')
  assert.equal(PROTOCOL, 22, 'INTEGRATION ASSUMPTION: final protocol 22 must be ready')
  assert.equal(guns[8].primary, 'burst')
  const report = {status: 'running', protocol: PROTOCOL, assumptions, fixtures: [], inputs: [],
    authority: [], screenshots: [], privacy: [], ordering: [], sessions: [], errors: [],
    boundary: 'AUXILIARY targets/reward seed/initial ancillary actor removal/attempted high HP/ancillary spawn suppression, not an unaided manual full clear. No harm/fire/reward calls, player teleport, aim/command injection, debug endpoint, build or benchmark.',
    visualReview: 'REQUIRED: main must Read the actual PNGs; hardware Chrome/CDP touch is NOT a physical phone or FPS assertion.',
    unitSuiteBoundary: 'Expiry/scope/stale claims and depth/proc are delegated to the unit suite, not claimed as acceptance coverage.'}
  let child, browserServer, browser, base, stream, active, stage = 'boot', serial = 0, closing = false
  const sockets = new Set(), contexts = new Set(), pending = new Map(), secrets = new Set()
  const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex')
  const redact = value => {
    let s = String(value)
    for (const secret of secrets) if (secret) s = s.split(secret).join('[private]')
    return s.replace(/(?:https?|wss?):\/\/[^\s"'<>]+/g, '[endpoint]')
      .replace(/\b[a-f0-9]{48}\b/gi, '[private-seat-token]')
  }
  const note = e => {if (!closing) report.errors.push(redact(e))}
  const mark = s => {stage = s; console.log(`stage2: ${s}`)}
  const writeResult = () => {
    report.stage = stage; report.elapsedMs = Date.now() - started
    writeFileSync(join(out, 'results.json'), redact(JSON.stringify(report, null, 2)) + '\n')
  }
  // This watchdog runs through setup, navigation, screenshots and cleanup. Only
  // our BrowserServer process and child/socket handles are ever terminated.
  const watchdog = setTimeout(async () => {
    closing = true; report.status = 'failed'; report.failure = '150-second hard watchdog'
    for (const ws of sockets) ws.terminate()
    child?.kill('SIGKILL')
    try {writeResult()} catch {}
    if (browserServer) await Promise.race([browserServer.kill().catch(() => {}), delay(450)])
    process.exit(1)
  }, Math.max(1, hardLimit - 700 - (Date.now() - started)))
  function check() {
    assert.ok(Date.now() - started < workLimit, 'work deadline; reserve cleanup before 150 seconds')
    assert.deepEqual(report.errors, [], 'page, context, transport or authority error')
  }
  async function until(label, predicate, ms = 6000) {
    const end = Math.min(started + workLimit, Date.now() + ms)
    while (Date.now() < end) {check(); const v = await predicate(); if (v) return v; await delay(25)}
    throw Error(`INTEGRATION/ACCEPTANCE: timed out ${label}`)
  }
  const me = w => w.s?.players.find(p => p.id === w.welcome?.id)
  const playing = w => w.s?.phase === 'play' && !w.s.wait && !w.s.paused &&
    w.s.players.length === 4 && w.s.players.every(p => p.online)
  const ticks = async (w, n = 8) => {const t = w.s.t; await until('advancing native ticks', () => playing(w) && w.s.t >= t + n)}
  const copy = x => JSON.parse(JSON.stringify(x))
  const privateKeys = /^(?:gear|offers|affix|rarity|resonance|ammoRescue|backgroundReload|backgroundSpan)$/i
  function noPrivate(value) {
    if (!value || typeof value !== 'object') return
    for (const [k, v] of Object.entries(value)) {assert.ok(!privateKeys.test(k), `private public-player field: ${k}`); noPrivate(v)}
  }
  function wire(label) {
    return {label, index: 0, states: 0, inventoryOrder: new Map(), publicOrder: new Map(),
      commands: new Map(), actions: [], ready: [], closing: false, problems: [], inventories: []}
  }
  const inventoryKey = m => `${m.run}:${m.epoch}:${m.kit}`
  function receive(w, raw) {
    try {
      const m = JSON.parse(raw.toString()), order = ++w.index
      if (m.type === 'welcome') {w.welcome = m; secrets.add(m.token); secrets.add(m.code)}
      if (m.type === 'problem') {
        if (!w.edge) note(`${w.label}: unexpected protocol problem`)
        else w.problems.push({order, expectedForeignEdge: true})
      }
      if (m.type === 'inventory') {
        assert.ok(Array.isArray(m.offers) && m.offers.length <= 4, 'private physical offers max four')
        for (const offer of m.offers) {
          assert.ok(offer.id && offer.ground && ['x', 'y', 'z'].every(k => Number.isFinite(offer.ground[k])))
          assert.ok(Number.isFinite(offer.expires), 'physical offer has expiry')
          for (const k of ['gun', 'level', 'rarity', 'affix']) assert.ok(Number.isInteger(offer[k]), `offer ${k}`)
        }
        w.inv = m; w.inventories.push(copy(m))
        if (!w.inventoryOrder.has(inventoryKey(m))) w.inventoryOrder.set(inventoryKey(m), order)
      }
      if (m.type !== 'state') return
      w.s = m; w.states++
      for (const p of m.players) {
        noPrivate(p)
        if (p.loadout !== undefined) {
          assert.ok(Array.isArray(p.loadout) && p.loadout.length === 3 && p.loadout.every(Number.isInteger))
          assert.ok(Array.isArray(p.ammo) && p.ammo.length === 3 && p.ammo.every(Number.isFinite))
          assert.ok(Number.isInteger(p.kit) && p.gun >= 0 && p.gun <= 2, 'public gun is a slot')
        }
      }
      const p = me(w)
      if (p?.loadout) {
        const key = inventoryKey({...m, kit: p.kit})
        if (!w.publicOrder.has(key)) {
          const invOrder = w.inventoryOrder.get(key)
          assert.ok(invOrder !== undefined && invOrder < order,
            `${w.label}: inventory must precede first matching public kit snapshot`)
          w.publicOrder.set(key, {inventory: invOrder, public: order, kit: p.kit, epoch: m.epoch})
        }
      }
    } catch (e) {note(`${w.label}: ${e.message}`)}
  }
  async function ipc(kind, action) {
    check(); const seq = ++serial
    const m = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {pending.delete(seq); reject(Error(`IPC ${action} timeout`))}, 5000)
      pending.set(seq, {kind: kind === 'fixture' ? 'fixture-result' : 'observed',
        resolve: m => {clearTimeout(timer); resolve(m)}, reject: e => {clearTimeout(timer); reject(e)}})
      child.send({seq, kind, action}, e => {if (e) {pending.delete(seq); clearTimeout(timer); reject(Error('owned IPC send failure'))}})
    })
    if (kind === 'fixture') report.fixtures.push({action, ...m.response})
    return m.response
  }
  async function observe(s) {
    const v = await ipc('observe', 'live')
    if (s.authoritySession === undefined) s.authoritySession = v.session
    assert.equal(v.session, s.authoritySession, 'observation belongs to this real DOM-created room')
    assert.equal(v.epoch, s.w.s.epoch); assert.equal(v.fourSeats, true)
    return v
  }
  function attach(s, page) {
    page.setDefaultTimeout(6500); page.setDefaultNavigationTimeout(12000)
    page.on('pageerror', e => note(`pageerror: ${e.message}`))
    page.on('crash', () => note('owned page crashed'))
    page.on('console', m => {
      if (m.type() === 'error' || /WebGLProgram|shader.*(?:error|fail)|context.?lost|INVALID_(?:OPERATION|VALUE|ENUM)|GL_OUT_OF_MEMORY/i.test(m.text())) note(m.text().slice(0, 500))
    })
    page.on('requestfailed', r => {if (r.failure()?.errorText !== 'net::ERR_ABORTED') note(`requestfailed: ${new URL(r.url()).pathname}`)})
    page.on('response', r => {if (r.status() >= 400) note(`HTTP ${r.status()}: ${new URL(r.url()).pathname}`)})
    // Passive Playwright websocket observations, not a host transport API. No
    // wrapper, captured socket, route replacement or evaluate sends host input.
    page.on('websocket', ws => {
      if (ws.url() !== stream.href) {note('unexpected page websocket'); return}
      const w = wire(s.mobile ? 'touch-host' : 'desktop-host'); s.wires.push(w)
      ws.on('framereceived', ({payload}) => receive(w, payload))
      ws.on('framesent', ({payload}) => {
        try {
          const m = JSON.parse(payload.toString())
          if (m.type === 'ready') w.ready.push(m.epoch)
          if (m.type === 'commands') for (const c of m.cmd) {
            w.commands.set(c.n, {...c, epoch: m.epoch, kit: m.kit})
            if (w.commands.size > 9000) w.commands.delete(w.commands.keys().next().value)
          }
          else if (!['ping', 'join', 'host', 'create', 'start', 'ready'].includes(m.type)) w.actions.push(copy(m))
        } catch {note('invalid observed outgoing JSON')}
      })
      ws.on('socketerror', () => {if (!w.closing) note('owned page socket error')})
      ws.on('close', () => {if (!w.closing) note('unexpected owned page socket close')})
    })
  }
  async function peer(s, i) {
    const ws = new WebSocket(stream, {origin: base.origin}), w = wire(`peer-${i}`)
    sockets.add(ws); s.peers.push({ws, w})
    ws.on('message', b => receive(w, b))
    ws.on('error', () => {if (!w.closing) note('owned peer socket error')})
    ws.on('close', () => {if (!w.closing) note('unexpected owned peer disconnect')})
    await until('ordinary peer socket', () => ws.readyState === WebSocket.OPEN)
    ws.send(JSON.stringify({type: 'join', code: s.w.welcome.code, version: PROTOCOL, hero: i % 3, name: `验收席${i}`}))
    await until('ordinary peer lobby', () => w.welcome && w.s?.phase === 'lobby')
  }
  async function touch(s, type, points = []) {
    await s.cdp.send('Input.dispatchTouchEvent', {type, touchPoints: points.map(p => ({radiusX: 3, radiusY: 3, force: 1, ...p}))})
  }
  async function center(locator) {
    const b = await locator.boundingBox(); assert.ok(b, 'native target must be visible')
    return {x: b.x + b.width / 2, y: b.y + b.height / 2}
  }
  async function tap(s, locator) {
    await locator.scrollIntoViewIfNeeded()
    const q = await center(locator)
    await touch(s, 'touchStart', [{id: 7, ...q}])
    await delay(65); await touch(s, 'touchEnd')
  }
  async function activate(s, locator) {if (s.mobile) await tap(s, locator); else await locator.click()}
  async function telemetry(s) {
    return s.page.evaluate(() => ({...window.__stage2Passive, locked: !!document.pointerLockElement}))
  }
  async function mouse(s, type, button = 'none', delta) {
    const d = await telemetry(s)
    assert.ok(d.locked && d.anchor, 'native locked trusted cursor anchor required')
    const bit = button === 'left' ? 1 : button === 'right' ? 2 : 0
    if (type === 'mousePressed') s.buttons |= bit
    if (type === 'mouseReleased') s.buttons &= ~bit
    const q = {...d.anchor, ...delta}
    await s.cdp.send('Input.dispatchMouseEvent', {type, button, buttons: s.buttons,
      ...q, movementX: delta?.movementX || 0, movementY: delta?.movementY || 0,
      clickCount: type === 'mouseMoved' ? 0 : 1})
  }
  async function settle(s) {
    if (s.mobile) {await ticks(s.w); return}
    await mouse(s, 'mouseMoved'); await ticks(s.w, 12)
    // Genuine native mouse correction only, using passive public pose and the
    // user's actual sensitivity. No player/game aim assignment anywhere.
    for (let i = 0; i < 4 && Math.abs(me(s.w).pitch) > .02; i++) {
      const d = await telemetry(s), dy = Math.round(me(s.w).pitch / s.gain)
      await mouse(s, 'mouseMoved', 'none', {x: d.anchor.x, y: d.anchor.y + dy, movementY: dy})
      await ticks(s.w, 10)
    }
    assert.ok(Math.abs(me(s.w).pitch) < .08, 'native grounded sightline must be settled')
  }
  async function photo(s, name, details = {}) {
    check(); const file = `${s.mobile ? 'touch' : 'desktop'}-${name}.png`
    await s.page.screenshot({path: join(out, file), timeout: 4000,
      mask: [s.page.locator('#roomCode,#inviteURL,#code')]})
    report.screenshots.push({file, ...details, visualReview: 'MAIN_READ_REQUIRED'})
    // Screenshot pointer deltas are real and must settle BEFORE the next IPC
    // placement. Never reuse a yaw measured before a screenshot.
    if (!s.mobile && (await telemetry(s)).locked) await settle(s)
  }
  async function gpu(s) {
    const v = await s.page.evaluate(() => {
      const gl = document.querySelector('#scene')?.getContext('webgl2')
      const ext = gl?.getExtension('WEBGL_debug_renderer_info')
      return {webgl2: !!gl, lost: !gl || gl.isContextLost(),
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '',
        passiveLosses: window.__stage2Passive.losses}
    })
    assert.equal(v.webgl2, true); assert.equal(v.lost, false); assert.equal(v.passiveLosses, 0)
    assert.match(v.renderer, /ANGLE.*Metal/i); assert.doesNotMatch(v.renderer, /swiftshader|llvmpipe|software/i)
    return v
  }
  async function startSession(mobile) {
    const context = await browser.newContext({viewport: mobile ? {width: 390, height: 844} : {width: 1280, height: 800},
      hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1, serviceWorkers: 'block'})
    contexts.add(context)
    await context.route('**/*', route => {
      if (new URL(route.request().url()).origin === base.origin) return route.continue()
      note('external page request blocked'); return route.abort()
    })
    await context.addInitScript(() => {
      const d = window.__stage2Passive = {anchor: null, losses: 0, trusted: 0}
      document.addEventListener('mousemove', e => {
        if (e.isTrusted) {d.anchor = {x: e.clientX, y: e.clientY}; d.trusted++}
      }, {passive: true})
      document.addEventListener('webglcontextlost', () => {d.losses++}, {capture: true, passive: true})
    })
    const s = {context, mobile, peers: [], wires: [], buttons: 0}; active = s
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
    s.w = await until('native host lobby', () => s.wires.at(-1)?.s?.phase === 'lobby' && s.wires.at(-1))
    await Promise.all([1, 2, 3].map(i => peer(s, i)))
    await until('four real lobby seats', () => s.w.s.players.length === 4)
    if (mobile) await tap(s, s.page.locator('#start'))
    else {await s.page.mouse.move(640, 400); await s.page.locator('#start').press('Enter')}
    const frozen = await until('four-seat frozen barrier', () => s.w.s?.wait && {epoch: s.w.s.epoch, t: s.w.s.t})
    await until('native automatic or explicit host readiness', async () => {
      if (s.w.ready.includes(frozen.epoch)) return true
      if (await s.page.locator('#ready:enabled').isVisible()) {
        if (mobile) await tap(s, s.page.locator('#ready'))
        else await s.page.locator('#ready').press('Enter')
      }
      return s.w.ready.includes(frozen.epoch)
    }, 16000)
    await until('host ready, peers not ready, no advancing time', () => s.w.ready.includes(frozen.epoch) &&
      s.w.s.wait && s.w.s.t === frozen.t && me(s.w)?.ready)
    assert.ok(s.w.s.players.filter(p => p.id !== s.w.welcome.id).every(p => !p.ready))
    for (const {ws} of s.peers) ws.send(JSON.stringify({type: 'ready', epoch: frozen.epoch}))
    await until('actual four-seat ready release', () => playing(s.w) && s.w.s.t > frozen.t)
    await s.page.locator('#curtain').waitFor({state: 'hidden'})
    if (!mobile) {
      if (!(await telemetry(s)).locked) await s.page.keyboard.press('l')
      await s.page.waitForFunction(() => !!document.pointerLockElement)
      s.gain = await s.page.evaluate(() => .00205 * (JSON.parse(localStorage.getItem('auric-profile-1'))?.sensitivity ?? 100) * .01)
      assert.ok(s.gain > 0 && Number.isFinite(s.gain))
      await photo(s, 'native-lock-warmup'); await ticks(s.w, 18); await settle(s)
    }
    s.gpu = await gpu(s); await observe(s)
    assert.deepEqual(me(s.w).loadout, [0, 1, 2], 'production initKit stock0/1/2; not a fixture equip')
    assert.equal(me(s.w).gun, 0)
    report.sessions.push({mode: mobile ? 'touch' : 'desktop', gpu: s.gpu, viewport: mobile ? '390x844' : '1280x800',
      frozenBarrier: frozen, ordinaryPeers: 3, nativeHost: true})
    return s
  }
  function confirmed(s, type, after, predicate = () => true) {
    return report.authority.find(e => e.session === s.authoritySession && e.epoch === s.w.s.epoch &&
      e.type === type && e.t >= after && predicate(e))
  }
  async function correlate(s, e, key) {
    const c = await until(`captured native ${key} command/authority n`, () => s.w.commands.get(e.n))
    assert.equal(c[key], true); assert.equal(c.kit, e.kit); assert.equal(c.epoch, e.epoch)
    assert.equal(me(s.w).loadout[c.gun], e.catalog)
    report.inputs.push({mode: s.mobile ? 'touch' : 'desktop', action: key, n: c.n,
      epoch: c.epoch, kit: c.kit, catalog: e.catalog, authoritativeEvent: e.type,
      grounded: !me(s.w).air, session: e.session})
    return c
  }
  async function heldFire(s, operation, alternate = false) {
    if (!s.mobile) {
      if (alternate) {await s.page.keyboard.press('v'); return operation()}
      await mouse(s, 'mousePressed', 'left')
      try {return await operation()} finally {await mouse(s, 'mouseReleased', 'left')}
    }
    assert.equal(alternate, false, 'mobile flow exercises native use/compare, not an assumed alt control')
    const q = await center(s.page.locator('#pad [data-key="fire"]'))
    await touch(s, 'touchStart', [{id: 9, ...q}])
    try {return await operation()} finally {await touch(s, 'touchEnd')}
  }
  const distance = (w, offer) => Math.hypot(me(w).x - offer.ground.x, me(w).y - offer.ground.y, me(w).z - offer.ground.z)
  const inspection = s => s.page.locator('.qm-inspect:visible')
  const select = s => s.page.locator('select:visible')
  const claimButton = s => s.page.getByRole('button', {name: '领取并替换', exact: true})
  async function inspectButton(s, id) {
    const offer = s.w.inv.offers.find(o => o.id === id)
    assert.ok(offer, 'still-owned physical offer')
    const rows = s.page.locator('.qm-offer:visible').filter({hasText: guns[offer.gun].name})
    assert.equal(await rows.count(), 1, 'unambiguous actual offer catalog row')
    return rows.first()
  }
  async function closeSpoils(s) {
    const close = s.page.getByRole('button', {name: /^(关闭|返回战斗|返回|继续|×)$/})
    if (await close.count()) await activate(s, close.last())
    else await s.page.keyboard.press('Escape')
    await until('close actual spoils UI', async () => !(await inspection(s).count()) && !(await select(s).count()))
    if (!s.mobile) {
      if (!(await telemetry(s)).locked) await s.page.keyboard.press('l')
      await s.page.waitForFunction(() => !!document.pointerLockElement); await settle(s)
    }
  }
  async function walk(s, offer, away = false) {
    const before = {x: me(s.w).x, z: me(s.w).z}, end = Date.now() + 13_000
    while (Date.now() < end && (away ? distance(s.w, offer) < 3.2 : distance(s.w, offer) > 1.65)) {
      check()
      const p = me(s.w), dx = offer.ground.x - p.x, dz = offer.ground.z - p.z
      if (!s.mobile) {
        const targetYaw = Math.atan2(dx, -dz), delta = Math.atan2(Math.sin(targetYaw - p.yaw), Math.cos(targetYaw - p.yaw))
        if (Math.abs(delta) > .035) {
          const d = await telemetry(s), mx = Math.round(delta / s.gain)
          await mouse(s, 'mouseMoved', 'none', {x: d.anchor.x + mx, y: d.anchor.y, movementX: mx})
          await ticks(s.w, 5)
        }
        const key = away ? 's' : 'w'
        await s.page.keyboard.down(key)
        try {await delay(125)} finally {await s.page.keyboard.up(key)}
      } else {
        const q = await center(s.page.locator('#stick')), norm = Math.max(.01, Math.hypot(dx, dz)), sign = away ? -1 : 1
        const f = (dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw)) / norm * sign
        const r = (dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw)) / norm * sign
        await touch(s, 'touchStart', [{id: 1, ...q}])
        try {await touch(s, 'touchMove', [{id: 1, x: q.x + r * 34, y: q.y - f * 34}]); await delay(160)}
        finally {await touch(s, 'touchEnd')}
      }
      await ticks(s.w, 3)
    }
    await ticks(s.w, 8)
    assert.ok(away ? distance(s.w, offer) >= 3 : distance(s.w, offer) <= 2, 'native approach/backoff reaches physical range')
    const c = [...s.w.commands.values()].at(-1)
    assert.ok(c && Math.abs(c.f) < .01 && Math.abs(c.r) < .01 && !c.fire && !c.alt, 'release/settle before interaction')
    assert.ok(Math.hypot(me(s.w).x - before.x, me(s.w).z - before.z) > .15, 'actual authoritative movement, no teleport')
    report.inputs.push({action: away ? 'native-backoff' : 'native-approach', mode: s.mobile ? 'CDP-stick' : 'WASD',
      distance: distance(s.w, offer), releasedBeforeUse: true})
  }
  async function lootFlow(s) {
    mark(`${s.mobile ? 'touch' : 'desktop'} actual elite kill -> owned physical drop`)
    await settle(s)
    const initial = copy(s.w.inv), before = s.w.s.t + 1
    const fixture = await ipc('fixture', 'elite')
    assert.equal(fixture.session, s.authoritySession)
    const proof = await heldFire(s, async () => {
      const shot = await until('native stock0 authoritative shot', () => confirmed(s, 'shot', before, e => e.catalog === 0 && !e.alt))
      await correlate(s, shot, 'fire')
      const hit = await until('actual elite damage from gun', () => confirmed(s, 'hit', before, e => e.mob === fixture.targetId && e.source === 'gun' && e.d > 0))
      const offer = await until('real elite reward privately arrives', () => s.w.inv?.offers.find(o =>
        !initial.offers.some(old => old.id === o.id) && o.gun === 8 && o.level === 1 && o.rarity === 1 && o.affix === 3))
      return {shot, hit, offer: copy(offer)}
    })
    const live = await observe(s)
    assert.ok(!live.target || live.target.hp <= 0, 'real target was killed, not merely damaged')
    assert.ok(proof.offer.expires > live.time && proof.offer.expires <= live.time + 75.1)
    assert.ok(live.offers.some(o => o.id === proof.offer.id), 'physical offer is owned by the native host')
    assert.deepEqual(s.w.inv.gear, initial.gear, 'receiving drop never equips it')
    assert.equal(await inspection(s).count(), 0, 'drop must not auto-open comparison')
    assert.equal(await select(s).count(), 0, 'drop must not auto-open slot select')
    s.offer = proof.offer
    // Prove a genuine too-far interaction with the same still-owned drop. If
    // normal guard AI closed distance, back away using native movement first.
    if (distance(s.w, s.offer) < 3.2) await walk(s, s.offer, true)
    await photo(s, 'ground-weapon-pillar', {offerId: s.offer.id, ground: s.offer.ground, distance: distance(s.w, s.offer),
      source: 'REAL_NATIVE_ELITE_KILL', eliteTarget: fixture.targetId, shotN: proof.shot.n,
      actualHit: proof.hit.d, actualDamagePosition: proof.hit.targetPose, targetDeadObserved: true})
    if (!s.mobile) {
      await s.page.keyboard.press('e'); await ticks(s.w, 5)
      assert.equal(await select(s).count(), 0, 'too-far E must not open an actionable comparison')
      await s.page.keyboard.press('Escape')
      await s.page.locator('#spoils').click()
      await until('native pause manual spoils list', async () => (await s.page.locator('.qm-offer:visible').count()) > 0)
      const button = await inspectButton(s, s.offer.id)
      if (!await button.isDisabled()) await button.click()
      await photo(s, 'too-far-manual-list', {distance: distance(s.w, s.offer)})
      const claims = claimButton(s)
      assert.ok(await button.isDisabled() || (await claims.count()) > 0 && await claims.first().isDisabled() ||
        /靠近|过远|距离不足|too far/i.test(await s.page.locator('body').innerText()), 'manual list conveys out-of-range; no remote equip')
      assert.deepEqual(s.w.inv.gear, initial.gear); assert.equal(s.w.inv.kit, initial.kit)
      await closeSpoils(s)
    }
    await walk(s, s.offer)
    const kit = s.w.inv.kit
    if (!s.mobile) {
      await s.page.keyboard.press('e') // EXACTLY ONE E after native approach.
      await until('single native E comparison + slot select', async () => (await select(s).count()) > 0)
    } else {
      const use = s.page.locator('#pad [data-key="use"]:visible,#pad [data-key="interact"]:visible,#pad [data-key="loot"]:visible,#pad [data-key="e"]:visible')
      assert.equal(await use.count(), 1, 'INTEGRATION ASSUMPTION: exactly one native touch use button')
      await tap(s, use)
      await until('single native touch use directly opens comparison', async () => (await select(s).count()) > 0)
      report.inputs.push({action: 'single-CDP-use-inspection-only', viewport: '390x844', offerId: s.offer.id})
    }
    assert.equal(s.w.inv.kit, kit, 'E/use/compare is inspection only, not a claim')
    assert.deepEqual(s.w.inv.gear, initial.gear)
    await photo(s, 'near-comparison', {distance: distance(s.w, s.offer), offerId: s.offer.id, slotClaimed: false})
    if (!s.mobile) {
      await s.page.setViewportSize({width: 390, height: 844})
      const layout = await s.page.evaluate(() => ({overflow: document.documentElement.scrollWidth > innerWidth + 1,
        selects: [...document.querySelectorAll('select')].filter(e => e.getBoundingClientRect().width).map(e => {
          const r = e.getBoundingClientRect(); return {inside: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight}
        })}))
      assert.equal(layout.overflow, false); assert.ok(layout.selects.length && layout.selects.every(v => v.inside))
      await photo(s, 'narrow-comparison', {viewport: '390x844', nativeTouch: false})
      await s.page.setViewportSize({width: 1280, height: 800})
    }
    if (s.mobile) {
      await s.page.setViewportSize({width: 844, height: 390})
      await select(s).scrollIntoViewIfNeeded()
      await photo(s, 'landscape-comparison', {viewport: '844x390', nativeTouch: true})
    }
    assert.equal(await select(s).count(), 1, 'INTEGRATION ASSUMPTION: unambiguous comparison slot select')
    // macOS native select popup is outside CDP keyboard delivery; this step
    // uses Playwright's public DOM control, not a game or transport hook.
    assert.equal(await select(s).inputValue(), '-1', 'inspection leaves replacement slot empty')
    await select(s).selectOption('0')
    report.inputs.push({action: 'explicit-slot0', method: 'Playwright selectOption on actual select; not native popup keyboard', mode: s.mobile ? 'touch' : 'desktop'})
    assert.equal(await select(s).inputValue(), '0', 'explicit selected slot0')
    const actionStart = s.w.actions.length
    const confirm = claimButton(s)
    assert.equal(await confirm.count(), 1, 'INTEGRATION ASSUMPTION: explicit replace confirmation')
    assert.equal(await confirm.isDisabled(), false)
    await activate(s, confirm)
    await until('private claim and matching public kit/loadout', () => s.w.inv.kit !== kit &&
      s.w.inv.loadout[0] === 8 && s.w.inv.gear[0].gun === 8 && !s.w.inv.offers.some(o => o.id === s.offer.id) &&
      me(s.w).kit === s.w.inv.kit && me(s.w).loadout[0] === 8 && me(s.w).gun === 0)
    for (const k of ['gun', 'level', 'rarity', 'affix']) assert.equal(s.w.inv.gear[0][k], s.offer[k])
    s.claimFrames = s.w.actions.slice(actionStart)
    await photo(s, 'claimed-slot0', {catalog: 8, kit: s.w.inv.kit, offerId: s.offer.id, explicitClaim: true})
    if (await inspection(s).count() || await select(s).count()) await closeSpoils(s)
    else if (!s.mobile) {
      if (!(await telemetry(s)).locked) await s.page.keyboard.press('l')
      await s.page.waitForFunction(() => !!document.pointerLockElement); await settle(s)
    }
    await privacy(s)
  }
  async function privacy(s) {
    await ticks(s.w, 5)
    const hostIDs = new Set(s.w.inventories.flatMap(m => m.offers.map(o => o.id)))
    const all = [s.w, ...s.peers.map(p => p.w)]
    assert.equal(new Set(all.map(w => w.welcome.id)).size, 4)
    for (const w of all) {
      assert.ok(w.inv && w.publicOrder.size > 0, 'each of four seats receives its own private inventory first')
      if (w !== s.w) for (const m of w.inventories) {
        assert.ok(m.offers.every(o => !hostIDs.has(o.id)), 'foreign host offer never appears in peer inventory')
        assert.deepEqual(m.loadout, [0, 1, 2], 'idle peers never receive the claimed gun')
      }
      report.ordering.push({mode: s.mobile ? 'touch' : 'desktop', seat: w.label, inventoryBeforePublic: [...w.publicOrder.values()]})
    }
    // Optional authorized protocol edge derives the EXACT frame from a real UI
    // claim; no invented command schema. Prefer a remaining LIVE host offer so
    // this proves ownership, not merely rejection of an already-claimed ID.
    const remaining = s.w.inv.offers.find(o => o.id !== s.offer.id)
    const contains = (v, id) => v === id || v && typeof v === 'object' && Object.values(v).some(x => contains(x, id))
    const nativeClaim = s.claimFrames.find(m => contains(m, s.offer.id))
    let edge = 'not exercised: reward left no live foreign offer or UI frame did not identify its ID'
    if (remaining && nativeClaim) {
      const {ws, w} = s.peers[0], before = copy(w.inv), hostBefore = copy(s.w.inv)
      const replace = v => {
        if (v === s.offer.id) return remaining.id
        if (!v || typeof v !== 'object') return v
        if (Array.isArray(v)) return v.map(replace)
        return Object.fromEntries(Object.entries(v).map(([k, value]) => [k, replace(value)]))
      }
      const claim = replace(nativeClaim)
      assert.ok(!['commands', 'join', 'host', 'start', 'ready', 'ping'].includes(claim.type))
      claim.epoch = w.s.epoch; claim.kit = me(w).kit
      w.edge = true; ws.send(JSON.stringify(claim))
      const peerTick = w.s.t
      await until('foreign-ID edge processed through ordinary peer ticks', () => w.s.t >= peerTick + 12)
      assert.deepEqual(w.inv, before, 'foreign live offer cannot mutate peer inventory')
      assert.deepEqual(s.w.inv, hostBefore, 'foreign live offer cannot mutate owner inventory')
      assert.deepEqual(me(w).loadout, before.loadout); assert.equal(me(w).kit, before.kit)
      w.edge = false
      edge = 'live host offer ID replayed through the exact native claim schema with peer OWN epoch/kit; neither inventory mutated'
    }
    report.privacy.push({mode: s.mobile ? 'touch' : 'desktop', fourSeats: true,
      allPublicPlayersRecursivelyPrivateFree: true, noForeignOffersInAnyPeerInventory: true, edge})
  }
  async function weaponProof(s) {
    mark('desktop claimed gun8 actual primary, grounded V alt, tactical R')
    await settle(s); await ticks(s.w, 8)
    const fixture = await ipc('fixture', 'weapon-target')
    for (const alt of [false, true]) {
      await settle(s); await ticks(s.w, 8)
      const before = s.w.s.t + 1
      const startPosition = {x: me(s.w).x, z: me(s.w).z}, ammo = me(s.w).ammo[0]
      await heldFire(s, async () => {
        const shot = await until(`gun8 actual ${alt ? 'V alt' : 'primary'} shot`, () => confirmed(s, 'shot', before,
          e => e.catalog === 8 && !!e.alt === alt))
        const c = await correlate(s, shot, alt ? 'alt' : 'fire')
        assert.ok(!me(s.w).air, 'gun8 input is grounded')
        const hit = await until('real gun8 target hit', () => confirmed(s, 'hit', before,
          e => e.catalog === 8 && e.mob === fixture.targetId && e.source === 'gun' && e.d > 0 &&
          (e.n === undefined || e.n === shot.n)))
        await until('public gun8 ammo spent', () => me(s.w).ammo[0] < ammo)
        if (alt) await until('actual backstep displacement without movement input', () =>
          Math.hypot(me(s.w).x - startPosition.x, me(s.w).z - startPosition.z) > .2)
        if (alt) assert.ok(Math.abs(c.f) < .01 && Math.abs(c.r) < .01)
        report.inputs.push({action: alt ? 'gun8-backstep-shot-hit' : 'gun8-burst-hit', shotN: shot.n,
          targetId: fixture.targetId, damage: hit.d, authoritative: true})
        await photo(s, alt ? 'gun8-alt' : 'gun8-primary', {catalog: 8, shotN: shot.n, targetId: fixture.targetId, damage: hit.d})
      }, alt)
      await until('normal weapon recovery', () => me(s.w).refire <= .001 && !me(s.w).reload)
    }
    const before = s.w.s.t + 1, capacity = (await observe(s)).capacity
    assert.ok(Number.isFinite(capacity) && capacity > 0)
    assert.ok(me(s.w).ammo[0] > 0 && me(s.w).ammo[0] < capacity, 'actual tactical, not fabricated empty ammo')
    await s.page.keyboard.press('r')
    const e = await until('real normal R reload', () => confirmed(s, 'reload', before, e => e.catalog === 8 && e.viaR && !e.empty))
    await correlate(s, e, 'reload')
    assert.equal(e.capacity, capacity)
    await until('public tactical reload span', () => me(s.w).reload > 0 && Math.abs(me(s.w).reloadSpan - e.span) < .02)
    await photo(s, 'gun8-reload', {catalog: 8, n: e.n, span: e.span, capacity})
    await until('normal server reload refills claimed gun8', () => me(s.w).reload === 0 && me(s.w).ammo[0] === capacity)
  }
  async function reconnect(s) {
    mark('desktop native page.reload -> same sessionStorage seat/kit/ammo/gear')
    await ticks(s.w, 8)
    const old = s.w, baseline = {id: old.welcome.id, kit: me(old).kit, gun: me(old).gun,
      ammo: copy(me(old).ammo), loadout: copy(me(old).loadout), gear: copy(old.inv.gear)}
    old.closing = true
    await s.page.reload({waitUntil: 'domcontentloaded'})
    s.w = await until('native reload welcomed through app sessionStorage', () => {
      const w = s.wires.at(-1); return w !== old && w.welcome && w.inv && w.s && w
    })
    assert.equal(s.w.welcome.id, baseline.id, 'same seat; no token/code insertion')
    if (s.w.s.wait) {
      await until('native reconnect readiness', async () => {
        if (s.w.ready.includes(s.w.s.epoch)) return true
        if (await s.page.locator('#ready:enabled').isVisible()) await s.page.locator('#ready').press('Enter')
        return s.w.ready.includes(s.w.s.epoch)
      }, 16000)
      for (const {ws, w} of s.peers) ws.send(JSON.stringify({type: 'ready', epoch: w.s.epoch}))
    }
    await until('resumed four-seat advancing room', () => playing(s.w))
    await ticks(s.w, 5)
    assert.equal(me(s.w).kit, baseline.kit); assert.equal(me(s.w).gun, baseline.gun)
    assert.deepEqual(me(s.w).ammo, baseline.ammo); assert.deepEqual(me(s.w).loadout, baseline.loadout)
    assert.deepEqual(s.w.inv.gear, baseline.gear); assert.equal(s.w.inv.kit, baseline.kit)
    assert.ok(!s.w.inv.offers.some(o => o.id === s.offer.id), 'claimed ID stays absent after reconnect')
    await observe(s); await gpu(s)
    await photo(s, 'reconnect', {sameSeat: true, sameKitAmmoGear: true, claimedIDAbsent: true})
    await privacy(s)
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
    const bundle = digest(join(repo, 'public/game.js')); report.publicBundleSha256 = bundle
    child = fork(script, ['--authority-child'], {cwd: repo, execArgv: [],
      env: {...process.env, HOST: '127.0.0.1', PORT: '0', PREFIX: '/rift/', STAGE2_DEADLINE: String(started + hardLimit)},
      stdio: ['ignore', 'pipe', 'pipe', 'ipc']})
    let startup = ''
    child.stdout.on('data', b => {startup = (startup + b.toString()).slice(-5000)})
    child.stderr.on('data', b => note(`owned authority stderr: ${b.toString().slice(0, 500)}`))
    child.on('error', () => note('owned child spawn error'))
    child.on('exit', () => {
      if (!closing) {note('owned authority exited'); for (const p of pending.values()) p.reject(Error('owned authority exited')); pending.clear()}
    })
    child.on('message', m => {
      if (m.kind === 'authority') {if (report.authority.length < 6000) report.authority.push(m.event); else note('authority observation budget'); return}
      const p = pending.get(m.seq); if (!p) return; pending.delete(m.seq)
      if (m.kind !== p.kind) p.reject(Error('IPC boundary mismatch'))
      else if (m.error) p.reject(Error(redact(m.error)))
      else p.resolve(m)
    })
    const port = await until('actual child PORT=0 startup port', () => Number(startup.match(/port: (\d+)/)?.[1]), 12000)
    assert.ok(port > 0 && ![18435, 18436].includes(port), 'never reuse personal/local servers')
    base = new URL(`http://127.0.0.1:${port}/rift/`); stream = new URL('stream', base); stream.protocol = 'ws:'
    const health = await fetch(new URL('health', base), {signal: AbortSignal.timeout(4000)})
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
    await lootFlow(desktop); await weaponProof(desktop); await reconnect(desktop); await stopSession(desktop)
    const mobile = await startSession(true)
    await lootFlow(mobile); await gpu(mobile); await stopSession(mobile)
    assert.equal(digest(join(repo, 'public/game.js')), bundle, 'production bundle changed during acceptance')
    check(); report.status = 'passed'
    console.log('stage2: acceptance checks passed; actual screenshots require main Read')
  } catch (e) {
    report.status = 'failed'; report.failure = redact(e.message); process.exitCode = 1
    console.error(`stage2: FAILED at ${stage}: ${report.failure}`)
    if (active && !active.page.isClosed() && Date.now() - started < workLimit)
      try {await photo(active, 'failure')} catch {}
  } finally {
    closing = true
    for (const p of pending.values()) p.reject(Error('owned cleanup')); pending.clear()
    for (const ws of sockets) ws.terminate()
    for (const context of contexts) await bounded(context.close(), 700)
    if (browser) await bounded(browser.close(), 1000)
    if (browserServer) await bounded(browserServer.kill(), 1000)
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM'); await Promise.race([new Promise(done => child.once('exit', done)), delay(450)])
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
    }
    try {writeResult()} catch (e) {console.error(`stage2: results write failed: ${redact(e.message)}`); process.exitCode = 1}
    clearTimeout(watchdog)
    process.off('SIGINT', interrupt); process.off('SIGTERM', interrupt); process.off('SIGHUP', interrupt)
    console.log(`stage2: evidence ${join(out, 'results.json')}`)
  }
}
