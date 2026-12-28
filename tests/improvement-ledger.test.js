import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validateLedger } from '../scripts/improvement-check.mjs';

const script = fileURLToPath(new URL('../scripts/improvement-check.mjs', import.meta.url));
const digest = value => createHash('sha256').update(value).digest('hex');
const manifestDigest = files => digest(Object.keys(files).sort().map(name => `${name}\0${files[name]}\n`).join(''));
const emptyLedger = () => ({ schemaVersion: 1, roundLimit: 3, completedRounds: 0, issues: [] });

function temporaryProject(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'auric-ledger-test-'));
  // No shared paths or recursive removal outside this exclusively owned directory.
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function fixture(t, state = 'accepted') {
  const root = temporaryProject(t);
  const write = (relative, content) => {
    const filename = path.join(root, relative);
    mkdirSync(path.dirname(filename), { recursive: true });
    writeFileSync(filename, content);
  };
  const docs = {
    issueDocument: 'docs/improvement/issues/ARL-0001.md',
    requirementsDocument: 'docs/improvement/requirements/ARL-0001.md',
    devlogDocument: 'docs/improvement/devlog/ARL-0001.md',
    acceptanceDocument: 'docs/improvement/acceptance/ARL-0001/final.md',
  };
  for (const document of Object.values(docs)) write(document, 'Fixture only: ordinary password, secret, token and roomCode words are not credentials.\n');
  const evidence = ['proof/improvement/ARL-0001/evidence/record.txt'];
  write(evidence[0], 'Synthetic fixture evidence, not real gameplay acceptance.\n');
  // Current tree deliberately differs from the frozen source: it must not be hashed.
  write('src/foo.js', 'current tree, not the frozen version\n');
  const version = {};
  for (const [kind, files] of [
    ['source', { 'src/z.js': 'frozen z\n', 'src/foo.js': 'frozen source\n' }],
    ['build', { 'assets/game.js': 'frozen build\n' }],
  ]) {
    const snapshotRoot = `proof/improvement/ARL-0001/${kind}`;
    const hashes = {};
    for (const [filename, content] of Object.entries(files)) {
      write(`${snapshotRoot}/${filename}`, content);
      hashes[filename] = digest(content);
    }
    const manifest = { schemaVersion: 1, root: snapshotRoot, digest: manifestDigest(hashes), files: hashes };
    const filename = `proof/improvement/ARL-0001/${kind}-manifest.json`;
    write(filename, JSON.stringify(manifest));
    version[`${kind}Manifest`] = filename;
    version[`${kind}Hash`] = manifest.digest;
  }
  const issue = {
    id: 'ARL-0001', round: 1, title: 'Synthetic ledger fixture', state, owner: 'combat',
    ...docs,
    history: [{ at: '2026-12-28T10:00:00Z', state, reason: 'Synthetic metadata test' }],
    criteria: [{ id: 'AC1', description: 'First frozen criterion' }, { id: 'AC2', description: 'Second frozen criterion' }],
    developer: 'auric-developer', version, evidence,
    reviews: ['regression', 'combat', 'buildcraft'].map(role => {
      const document = `docs/improvement/acceptance/ARL-0001/${role}.md`;
      write(document, 'Synthetic independent review fixture only.\n');
      return {
        role, document, verdict: 'pass', sourceHash: version.sourceHash, buildHash: version.buildHash,
        checks: ['AC1', 'AC2'].map(criterion => ({ criterion, result: 'pass', evidence: [...evidence] })),
      };
    }),
  };
  if (['blocked', 'deferred', 'rejected', 'rework'].includes(state)) issue.reason = 'Recorded reason, no real acceptance claim';
  const ledger = { ...emptyLedger(), issues: [issue] };
  const changeManifest = (kind, mutate) => {
    const filename = version[`${kind}Manifest`];
    const data = JSON.parse(readFileSync(path.join(root, filename), 'utf8'));
    mutate(data);
    write(filename, JSON.stringify(data));
    return data;
  };
  return { root, write, ledger, issue, changeManifest };
}

function invalid(f, pattern) {
  const errors = validateLedger(f.root, f.ledger);
  assert.ok(errors.length > 0, 'invalid fixture must not pass');
  assert.ok(errors.every(error => typeof error === 'string'));
  if (pattern) assert.match(errors.join('\n'), pattern);
}

function fingerprint(root) {
  const rows = [];
  const visit = directory => {
    for (const name of readdirSync(directory).sort()) {
      const filename = path.join(directory, name);
      const stat = statSync(filename);
      rows.push([path.relative(root, filename), stat.mtimeMs, stat.mode, stat.size, stat.isFile() ? digest(readFileSync(filename)) : null]);
      if (stat.isDirectory()) visit(filename);
    }
  };
  visit(root);
  return rows;
}

function cli(root) {
  return spawnSync(process.execPath, [script, root], { encoding: 'utf8', shell: false, timeout: 10000 });
}

test('empty ledger is valid and synchronous', t => {
  const result = validateLedger(temporaryProject(t), emptyLedger());
  assert.deepEqual(result, []);
  assert.ok(Array.isArray(result));
});

test('complete synthetic accepted fixture validates without changing any files', t => {
  const f = fixture(t);
  f.write('docs/improvement/backlog.json', JSON.stringify(f.ledger));
  const before = fingerprint(f.root);
  assert.deepEqual(validateLedger(f.root, f.ledger), []);
  const result = cli(f.root);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /not gameplay or issue acceptance/);
  assert.deepEqual(fingerprint(f.root), before);
});

test('version binds frozen roots, not subsequent edits to the current tree', t => {
  const f = fixture(t);
  f.write('src/foo.js', 'a second current-tree change\n');
  assert.deepEqual(validateLedger(f.root, f.ledger), []);
});

test('safe evidence outside the issue evidence list and a third researcher are allowed', t => {
  const f = fixture(t);
  f.write('proof/improvement/shared/extra.txt', 'safe project-local fixture evidence');
  f.issue.reviews[1].role = 'encounter';
  f.issue.reviews[1].checks[0].evidence = ['proof/improvement/shared/extra.txt'];
  assert.deepEqual(validateLedger(f.root, f.ledger), []);
});

test('ledger schema and completion bounds are enforced', async t => {
  const changes = [
    ['schemaVersion', 2], ['roundLimit', 4], ['completedRounds', -1], ['completedRounds', 4],
    ['completedRounds', 0.5], ['completedRounds', '1'], ['issues', null], ['issues', {}],
  ];
  for (const [key, value] of changes) await t.test(`${key}=${JSON.stringify(value)}`, st => {
    const ledger = { ...emptyLedger(), [key]: value };
    assert.ok(validateLedger(temporaryProject(st), ledger).length > 0);
  });
  for (const value of [null, [], 'ledger']) await t.test(`nonobject ${JSON.stringify(value)}`, st => {
    assert.ok(validateLedger(temporaryProject(st), value).length > 0);
  });
  await t.test('completedRounds=3', st => {
    assert.deepEqual(validateLedger(temporaryProject(st), { ...emptyLedger(), completedRounds: 3 }), []);
  });
});

test('duplicate ID is rejected', t => {
  const f = fixture(t);
  f.ledger.issues.push(structuredClone(f.issue));
  invalid(f, /duplicate ID/);
});

test('issue fields and history cannot be malformed', async t => {
  const changes = [
    ['id', 'ARL-1'], ['round', 0], ['round', 4], ['round', 1.5], ['round', '1'],
    ['state', 'done'], ['owner', 'auric-developer'], ['title', ' '],
    ['history', []], ['history', null], ['history', [null]],
    ['history', [{ at: 'not-a-date', state: 'accepted', reason: 'Reason' }]],
    ['history', [{ at: '2026-12-28T10:00:00Z', state: 'ready', reason: 'Reason' }]],
    ['history', [{ at: '2026-12-28T10:00:00Z', state: 'unknown', reason: 'Reason' }]],
    ['history', [{ at: '2026-12-28T10:00:00Z', state: 'accepted', reason: '' }]],
  ];
  for (const [key, value] of changes) await t.test(`${key}=${JSON.stringify(value)}`, st => {
    const f = fixture(st);
    f.issue[key] = value;
    invalid(f);
  });
  await t.test('null issue', st => {
    const f = fixture(st);
    f.ledger.issues = [null];
    invalid(f, /issue must be an object/);
  });
});

test('early proposed, blocked, rejected and deferred do not require fake acceptance assets', async t => {
  for (const state of ['proposed', 'blocked', 'rejected', 'deferred']) await t.test(state, st => {
    const f = fixture(st, state);
    for (const key of ['requirementsDocument', 'criteria', 'developer', 'devlogDocument', 'version', 'evidence', 'acceptanceDocument', 'reviews']) delete f.issue[key];
    assert.deepEqual(validateLedger(f.root, f.ledger), []);
    if (state !== 'proposed') {
      delete f.issue.reason;
      invalid(f, /reason/);
    }
  });
});

test('each active state requires frozen requirements and unique criteria', async t => {
  for (const state of ['ready', 'implementing', 'verifying', 'accepted', 'rework']) {
    for (const key of ['requirementsDocument', 'criteria']) await t.test(`${state} missing ${key}`, st => {
      const f = fixture(st, state);
      delete f.issue[key];
      invalid(f, new RegExp(key));
    });
  }
  for (const criteria of [[], null, [null], [{ id: 'AC0', description: 'bad' }], [{ id: 'AC1', description: '' }], [{ id: 'AC1', description: 'one' }, { id: 'AC1', description: 'two' }]]) {
    await t.test(`criteria=${JSON.stringify(criteria)}`, st => {
      const f = fixture(st, 'ready');
      f.issue.criteria = criteria;
      invalid(f, /criteria/);
    });
  }
});

test('implementation states require developer and devlog; rework needs a reason', async t => {
  for (const state of ['implementing', 'verifying', 'accepted', 'rework']) {
    for (const key of ['developer', 'devlogDocument']) await t.test(`${state} missing ${key}`, st => {
      const f = fixture(st, state);
      delete f.issue[key];
      invalid(f, new RegExp(key));
    });
  }
  await t.test('wrong developer', st => {
    const f = fixture(st, 'implementing');
    f.issue.developer = 'combat';
    invalid(f, /developer/);
  });
  await t.test('rework is not acceptance', st => {
    const f = fixture(st, 'rework');
    delete f.issue.version;
    delete f.issue.evidence;
    delete f.issue.acceptanceDocument;
    f.issue.reviews[0].verdict = 'fail';
    assert.deepEqual(validateLedger(f.root, f.ledger), []);
    delete f.issue.reason;
    invalid(f, /reason/);
  });
});

test('verifying and accepted require version and nonempty evidence', async t => {
  for (const state of ['verifying', 'accepted']) {
    for (const key of ['version', 'evidence']) await t.test(`${state} missing ${key}`, st => {
      const f = fixture(st, state);
      delete f.issue[key];
      invalid(f, new RegExp(key));
    });
    await t.test(`${state} empty evidence`, st => {
      const f = fixture(st, state);
      f.issue.evidence = [];
      invalid(f, /evidence/);
    });
  }
});

test('accepted requires an existing acceptance document', async t => {
  for (const value of [undefined, 'docs/improvement/acceptance/missing.md']) await t.test(String(value), st => {
    const f = fixture(st);
    f.issue.acceptanceDocument = value;
    invalid(f, /acceptanceDocument/);
  });
});

test('null and empty reviews cannot be accepted', async t => {
  for (const reviews of [null, [], [null], [null, null, null], {}]) await t.test(JSON.stringify(reviews), st => {
    const f = fixture(st);
    f.issue.reviews = reviews;
    invalid(f, /reviews/);
  });
});

test('developer self acceptance, duplicate roles and missing independent roles are rejected', async t => {
  for (const roles of [
    ['regression', 'auric-developer', 'combat'], ['regression', 'developer', 'combat'],
    ['regression', 'combat', 'combat'], ['combat', 'buildcraft', 'encounter'], ['regression', 'combat'],
    ['regression', 'regression', 'combat'],
  ]) await t.test(roles.join(','), st => {
    const f = fixture(st);
    f.issue.reviews = roles.map((role, index) => ({ ...structuredClone(f.issue.reviews[index % 3]), role }));
    invalid(f, /role|distinct/);
  });
});

test('every review must pass and completely cover each criterion with real evidence', async t => {
  const changes = [
    ['failed verdict', review => { review.verdict = 'fail'; }],
    ['not-tested verdict', review => { review.verdict = 'not-tested'; }],
    ['missing document', review => { delete review.document; }],
    ['null checks', review => { review.checks = null; }],
    ['empty checks', review => { review.checks = []; }],
    ['null check', review => { review.checks[0] = null; }],
    ['missing criterion', review => { delete review.checks[0].criterion; }],
    ['unknown criterion', review => { review.checks[0].criterion = 'AC99'; }],
    ['incomplete coverage', review => { review.checks.pop(); }],
    ['duplicate check', review => { review.checks[1] = structuredClone(review.checks[0]); }],
    ['failed result', review => { review.checks[0].result = 'fail'; }],
    ['not-tested result', review => { review.checks[0].result = 'not-tested'; }],
    ['empty check evidence', review => { review.checks[0].evidence = []; }],
    ['null check evidence', review => { review.checks[0].evidence = null; }],
    ['missing check evidence', review => { review.checks[0].evidence = ['proof/improvement/missing.txt']; }],
  ];
  for (const [name, mutate] of changes) await t.test(name, st => {
    const f = fixture(st);
    mutate(f.issue.reviews[1]);
    invalid(f, /reviews/);
  });
});

test('version hashes and every reviewer hash must match', async t => {
  for (const kind of ['source', 'build']) {
    for (const value of ['0'.repeat(64), 'not-a-hash', null]) await t.test(`${kind} version ${value}`, st => {
      const f = fixture(st);
      f.issue.version[`${kind}Hash`] = value;
      invalid(f, /hash|Hash/);
    });
    await t.test(`${kind} reviewer mismatch`, st => {
      const f = fixture(st);
      f.issue.reviews[2][`${kind}Hash`] = '0'.repeat(64);
      invalid(f, /version hash/);
    });
  }
});

test('manifest schemas, canonical digests and file hashes are verified', async t => {
  const changes = [
    ['schema', data => { data.schemaVersion = 2; }],
    ['digest', data => { data.digest = 'f'.repeat(64); }],
    ['invalid digest', data => { data.digest = 'bad'; }],
    ['invalid file hash', data => { data.files['src/foo.js'] = 'bad'; }],
    ['empty files', data => { data.files = {}; }],
    ['null files', data => { data.files = null; }],
  ];
  for (const [name, mutate] of changes) await t.test(name, st => {
    const f = fixture(st);
    f.changeManifest('source', mutate);
    invalid(f, /Manifest/);
  });
  await t.test('wrong canonical digest also matching version and reviews', st => {
    const f = fixture(st);
    const wrong = 'f'.repeat(64);
    f.changeManifest('source', data => { data.digest = wrong; });
    f.issue.version.sourceHash = wrong;
    for (const review of f.issue.reviews) review.sourceHash = wrong;
    invalid(f, /manifest digest is incorrect/);
  });
  await t.test('malformed JSON', st => {
    const f = fixture(st);
    f.write(f.issue.version.sourceManifest, '{');
    invalid(f, /readable JSON/);
  });
  await t.test('null manifest', st => {
    const f = fixture(st);
    f.write(f.issue.version.sourceManifest, 'null');
    invalid(f, /manifest must be an object/);
  });
});

test('changes or disappearance in either frozen snapshot invalidate acceptance', async t => {
  for (const [kind, filename] of [['source', 'src/foo.js'], ['build', 'assets/game.js']]) {
    await t.test(`${kind} changed`, st => {
      const f = fixture(st);
      f.write(`proof/improvement/ARL-0001/${kind}/${filename}`, 'changed frozen file\n');
      invalid(f, /frozen file hash/);
    });
    await t.test(`${kind} missing`, st => {
      const f = fixture(st);
      rmSync(path.join(f.root, `proof/improvement/ARL-0001/${kind}/${filename}`));
      invalid(f, /missing/);
    });
  }
});

test('missing requirements and issue evidence are rejected', async t => {
  for (const key of ['requirementsDocument', 'evidence']) await t.test(key, st => {
    const f = fixture(st);
    const filename = key === 'evidence' ? f.issue.evidence[0] : f.issue[key];
    rmSync(path.join(f.root, filename));
    invalid(f, /missing/);
  });
});

const pathSurfaces = [
  ['issueDocument', (f, value) => { f.issue.issueDocument = value; }],
  ['requirementsDocument', (f, value) => { f.issue.requirementsDocument = value; }],
  ['devlogDocument', (f, value) => { f.issue.devlogDocument = value; }],
  ['acceptanceDocument', (f, value) => { f.issue.acceptanceDocument = value; }],
  ['review document', (f, value) => { f.issue.reviews[0].document = value; }],
  ['evidence', (f, value) => { f.issue.evidence = [value]; }],
  ['review evidence', (f, value) => { f.issue.reviews[0].checks[0].evidence = [value]; }],
  ['source manifest', (f, value) => { f.issue.version.sourceManifest = value; }],
  ['build manifest', (f, value) => { f.issue.version.buildManifest = value; }],
  ['manifest root', (f, value) => { f.changeManifest('source', data => { data.root = value; }); }],
  ['manifest file', (f, value) => { f.changeManifest('source', data => { data.files = { [value]: digest('fixture') }; data.digest = manifestDigest(data.files); }); }],
];

test('all path surfaces reject traversal, absolute, Windows, empty and nonnormalized paths', async t => {
  const values = ['../outside.txt', 'docs/../outside.txt', '/tmp/outside.txt', 'C:\\outside.txt', 'C:outside.txt', 'docs\\outside.txt', '', 'docs//file.txt', './file.txt', 'docs/./file.txt', 'docs/\0file'];
  for (const [name, change] of pathSurfaces) await t.test(name, async st => {
    for (const value of values) await st.test(JSON.stringify(value), sst => {
      const f = fixture(sst);
      change(f, value);
      invalid(f, /relative path/);
    });
  });
});

test('all path surfaces reject credential paths without reading them', async t => {
  for (const [name, change] of pathSurfaces) await t.test(name, st => {
    const f = fixture(st);
    change(f, 'proof/improvement/.env');
    invalid(f, /sensitive credential path/);
  });
  for (const filename of ['.env.local', 'private.key', 'private.pem', 'credentials.json', 'secrets.json', '.ssh/id_ed25519', 'keys/file.txt', 'pem/file.txt', '.netrc', '.npmrc', '.pypirc', 'globalsettings.json']) await t.test(filename, st => {
    const f = fixture(st);
    f.issue.evidence = [filename];
    invalid(f, /sensitive credential path/);
  });
});

test('external symlinks are rejected in documents, evidence, manifests and snapshot roots/files', async t => {
  for (const surface of ['document', 'evidence', 'manifest', 'root', 'file']) await t.test(surface, st => {
    const f = fixture(st);
    const outside = temporaryProject(st);
    writeFileSync(path.join(outside, 'outside.txt'), 'owned external fixture only');
    const link = 'proof/improvement/outside-link';
    if (surface === 'root') {
      symlinkSync(outside, path.join(f.root, link));
      f.changeManifest('source', data => { data.root = link; });
    } else if (surface === 'file') {
      const relative = 'proof/improvement/ARL-0001/source/src/external.txt';
      symlinkSync(path.join(outside, 'outside.txt'), path.join(f.root, relative));
      f.changeManifest('source', data => { data.files['src/external.txt'] = digest('owned external fixture only'); data.digest = manifestDigest(data.files); });
    } else {
      symlinkSync(path.join(outside, 'outside.txt'), path.join(f.root, link));
      if (surface === 'document') f.issue.issueDocument = link;
      if (surface === 'evidence') f.issue.evidence = [link];
      if (surface === 'manifest') f.issue.version.sourceManifest = link;
    }
    invalid(f, /symlink escapes/);
  });
});

test('inward symlinks are safe but may not alias credentials or the current tree', async t => {
  await t.test('safe inward evidence', st => {
    const f = fixture(st);
    symlinkSync(path.join(f.root, f.issue.evidence[0]), path.join(f.root, 'proof/improvement/alias.txt'));
    f.issue.evidence = ['proof/improvement/alias.txt'];
    assert.deepEqual(validateLedger(f.root, f.ledger), []);
  });
  await t.test('credential alias', st => {
    const f = fixture(st);
    f.write('.env', 'synthetic forbidden content');
    symlinkSync(path.join(f.root, '.env'), path.join(f.root, 'proof/improvement/alias.txt'));
    f.issue.evidence = ['proof/improvement/alias.txt'];
    invalid(f, /resolved sensitive/);
  });
  await t.test('snapshot aliases current source', st => {
    const f = fixture(st);
    symlinkSync(path.join(f.root, 'src'), path.join(f.root, 'proof/improvement/current-source'));
    f.changeManifest('source', data => { data.root = 'proof/improvement/current-source'; });
    invalid(f, /frozen snapshot/);
  });
  await t.test('snapshot file aliases other project directory', st => {
    const f = fixture(st);
    symlinkSync(path.join(f.root, 'src/foo.js'), path.join(f.root, 'proof/improvement/ARL-0001/source/src/current.js'));
    f.changeManifest('source', data => { data.files['src/current.js'] = digest('current tree, not the frozen version\n'); data.digest = manifestDigest(data.files); });
    invalid(f, /snapshot boundary/);
  });
});

test('an outward symlink followed by a return link is still rejected', t => {
  const f = fixture(t);
  const outside = temporaryProject(t);
  symlinkSync(path.join(f.root, 'proof/improvement/ARL-0001/evidence'), path.join(outside, 'back'));
  symlinkSync(outside, path.join(f.root, 'proof/improvement/exit'));
  f.issue.evidence = ['proof/improvement/exit/back/record.txt'];
  invalid(f, /symlink escapes/);
});

test('manifest root cannot point at the current tree', t => {
  const f = fixture(t);
  f.changeManifest('source', data => { data.root = 'src'; });
  invalid(f, /frozen snapshot/);
});

test('nonempty sensitive metadata fields are rejected recursively, not ordinary document words', async t => {
  for (const field of ['password', 'secret', 'token', 'resumeToken', 'roomCode', 'access_token', 'apiKey', 'privateKey', 'inviteUrl', 'credentials', 'authorization', 'cookie']) await t.test(field, st => {
    const f = fixture(st);
    f.issue.reviews[0].checks[0].extra = { [field]: 'synthetic-value' };
    invalid(f, /nonempty sensitive field/);
    assert.ok(!validateLedger(f.root, f.ledger).join('\n').includes('synthetic-value'));
  });
  await t.test('manifest sensitive metadata', st => {
    const f = fixture(st);
    f.changeManifest('source', data => { data.extra = { resumeToken: 'synthetic-value' }; });
    invalid(f, /nonempty sensitive field/);
  });
  await t.test('empty sensitive fields and ordinary descriptions', st => {
    const f = fixture(st);
    f.ledger.extra = { password: '', secret: null, token: ' ', resumeToken: [], roomCode: {} };
    f.issue.criteria[0].description = 'Document ordinary token and password handling without a credential value';
    assert.deepEqual(validateLedger(f.root, f.ledger), []);
  });
});

test('only existing regular files count as documents and evidence', async t => {
  for (const [name, change] of pathSurfaces.filter(([name]) => !name.startsWith('manifest'))) await t.test(name, st => {
    const f = fixture(st);
    change(f, 'docs/improvement');
    invalid(f, /must be a real file/);
  });
});

test('invalid project roots return errors rather than throwing', t => {
  const root = temporaryProject(t);
  for (const value of [null, '', path.join(root, 'missing')]) {
    assert.match(validateLedger(value, emptyLedger()).join('\n'), /existing project directory/);
  }
});

test('CLI invoked through a symlink still validates rather than silently passing', t => {
  const f = fixture(t);
  f.write('docs/improvement/backlog.json', JSON.stringify({ ...emptyLedger(), schemaVersion: 2 }));
  const link = path.join(f.root, 'validator.mjs');
  symlinkSync(script, link);
  const result = spawnSync(process.execPath, [link, f.root], { encoding: 'utf8', shell: false, timeout: 10000 });
  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, /schemaVersion/);
});

test('CLI fails for invalid ledger, missing or malformed JSON and external backlog symlinks', async t => {
  for (const scenario of ['invalid', 'missing', 'malformed', 'external-symlink']) await t.test(scenario, st => {
    const f = fixture(st);
    if (scenario === 'invalid') f.write('docs/improvement/backlog.json', JSON.stringify({ ...emptyLedger(), schemaVersion: 2 }));
    if (scenario === 'malformed') f.write('docs/improvement/backlog.json', '{');
    if (scenario === 'external-symlink') {
      const outside = temporaryProject(st);
      writeFileSync(path.join(outside, 'backlog.json'), JSON.stringify(emptyLedger()));
      symlinkSync(path.join(outside, 'backlog.json'), path.join(f.root, 'docs/improvement/backlog.json'));
    }
    const result = cli(f.root);
    assert.notEqual(result.status, 0, result.stdout);
    assert.ok(result.stderr.length > 0);
    assert.equal(result.error, undefined);
  });
});
