import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const states = new Set(['proposed', 'ready', 'implementing', 'verifying', 'accepted', 'rework', 'blocked', 'rejected', 'deferred']);
const researchers = new Set(['combat', 'buildcraft', 'encounter']);
const needsRequirements = new Set(['ready', 'implementing', 'verifying', 'accepted', 'rework']);
const needsDeveloper = new Set(['implementing', 'verifying', 'accepted', 'rework']);
const needsVersion = new Set(['verifying', 'accepted']);
const needsReason = new Set(['blocked', 'rejected', 'deferred', 'rework']);
const hex = value => typeof value === 'string' && /^[a-f\d]{64}$/i.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const sha256 = value => createHash('sha256').update(value).digest('hex');
const sameHash = (a, b) => hex(a) && hex(b) && a.toLowerCase() === b.toLowerCase();
const sensitiveField = /^(?:passwords?|passwd|pwd|secrets?|clientsecret|tokens?|(?:access|refresh|auth|bearer|session|seat|resume|recovery|api|id)token|roomcodes?|(?:invite|invitation)(?:code|url)|apikey|privatekey|accesskey(?:id|secret)?|credentials?|authorization|cookies?)$/;
const sensitivePart = /^(?:\.env(?:[.-].*)?|\.envrc|globalsettings(?:\..*)?|\.netrc|\.npmrc|\.pypirc|\.ssh|\.aws|\.azure|\.gcloud|id_(?:rsa|dsa|ecdsa|ed25519)(?:\..*)?|(?:keys?|pem|credentials?|secrets?|passwords?|tokens?)(?:\..*)?)$|\.(?:key|pem|p12|pfx|jks|keystore)$/i;
const sensitivePath = value => value.split('/').some(part => sensitivePart.test(part));
const relativePath = value => text(value) && !path.posix.isAbsolute(value) && !path.win32.isAbsolute(value)
  && !/^[a-z]:/i.test(value) && !/[\\\x00-\x1f]/.test(value)
  && value.split('/').every(part => part !== '' && part !== '.' && part !== '..');
const inside = (base, target) => {
  const relative = path.relative(base, target);
  return relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`));
};

function resolveAsset(projectRoot, relative, label, errors, { base = projectRoot, directory = false } = {}) {
  const fail = message => errors.push(`${label}: ${message}`);
  if (!relativePath(relative)) {
    fail('must be a nonempty normalized relative path without traversal or backslashes');
    return null;
  }
  if (sensitivePath(relative)) {
    fail('sensitive credential path is forbidden');
    return null;
  }
  try {
    let target = base;
    // Inspect every prefix: an outward symlink cannot re-enter through another link.
    for (const part of relative.split('/')) {
      target = realpathSync(path.join(target, part));
      if (!inside(projectRoot, target) || !inside(base, target)) {
        fail('symlink escapes project or snapshot boundary');
        return null;
      }
      if (sensitivePath(path.relative(projectRoot, target).split(path.sep).join('/'))) {
        fail('resolved sensitive credential path is forbidden');
        return null;
      }
    }
    const stat = statSync(target);
    if (directory ? !stat.isDirectory() : !stat.isFile()) {
      fail(directory ? 'must be a real directory' : 'must be a real file');
      return null;
    }
    return target;
  } catch {
    fail('file or directory is missing or unreadable');
    return null;
  }
}

/** Inspect collaboration assets only; a clean result is not gameplay acceptance. */
export function validateLedger(root, ledger) {
  const errors = [];
  const fail = (label, message) => errors.push(`${label}: ${message}`);
  let projectRoot;
  try {
    if (!text(root)) throw new Error();
    projectRoot = realpathSync(path.resolve(root));
    if (!statSync(projectRoot).isDirectory()) throw new Error();
  } catch {
    fail('root', 'must be an existing project directory');
    return errors;
  }

  // Check field names in structured metadata, never ordinary words in documents.
  function checkSensitive(value, label) {
    const pending = [[value, label]];
    const seen = new WeakSet();
    while (pending.length) {
      const [item, location] = pending.pop();
      if (item === null || typeof item !== 'object' || seen.has(item)) continue;
      seen.add(item);
      for (const [key, child] of Object.entries(item)) {
        const nonempty = child !== null && child !== undefined && (typeof child === 'string' ? text(child)
          : typeof child === 'object' ? Object.keys(child).length > 0 : true);
        if (sensitiveField.test(key.replace(/[-_\s]/g, '').toLowerCase()) && nonempty) {
          fail(`${location}.${key}`, 'nonempty sensitive field is forbidden');
        }
        if (child !== null && typeof child === 'object') pending.push([child, `${location}.${key}`]);
      }
    }
  }

  const asset = (relative, label, options) => resolveAsset(projectRoot, relative, label, errors, options);

  function document(value, label, required) {
    if (required || value !== undefined) asset(value, label);
  }

  function evidence(value, label, required) {
    if (!required && value === undefined) return;
    if (!Array.isArray(value) || (required && value.length === 0)) {
      fail(label, 'must be a nonempty evidence array');
      return;
    }
    value.forEach((file, index) => asset(file, `${label}[${index}]`));
  }

  function manifest(relative, expected, label) {
    const filename = asset(relative, label);
    if (!filename) return;
    let data;
    try {
      data = JSON.parse(readFileSync(filename, 'utf8'));
    } catch {
      fail(label, 'manifest must contain readable JSON');
      return;
    }
    checkSensitive(data, label);
    if (!record(data)) {
      fail(label, 'manifest must be an object');
      return;
    }
    if (data.schemaVersion !== 1) fail(label, 'manifest schemaVersion must be 1');
    if (!hex(data.digest)) fail(`${label}.digest`, 'must be 64 hexadecimal characters');
    if (!sameHash(data.digest, expected)) fail(`${label}.digest`, 'does not match version hash');
    const snapshot = asset(data.root, `${label}.root`, { directory: true });
    const frozenRoot = relativePath(data.root) && data.root.startsWith('proof/improvement/');
    if (!frozenRoot || (snapshot && !path.relative(projectRoot, snapshot).split(path.sep).join('/').startsWith('proof/improvement/'))) {
      fail(`${label}.root`, 'must identify a frozen snapshot under proof/improvement, not the current tree');
    }
    if (!record(data.files) || Object.keys(data.files).length === 0) {
      fail(`${label}.files`, 'must be a nonempty file-to-hash object');
      return;
    }
    const names = Object.keys(data.files).sort();
    if (names.every(name => hex(data.files[name]))) {
      const digest = sha256(names.map(name => `${name}\0${data.files[name]}\n`).join(''));
      if (!sameHash(digest, data.digest)) fail(`${label}.digest`, 'manifest digest is incorrect');
    }
    for (const name of names) {
      const hash = data.files[name];
      const location = `${label}.files[${JSON.stringify(name)}]`;
      if (!hex(hash)) fail(location, 'must be 64 hexadecimal characters');
      if (!snapshot || !frozenRoot) continue;
      const file = asset(name, location, { base: snapshot });
      if (!file || !hex(hash)) continue;
      try {
        if (!sameHash(sha256(readFileSync(file)), hash)) fail(location, 'frozen file hash does not match manifest');
      } catch {
        fail(location, 'frozen file is unreadable');
      }
    }
  }

  checkSensitive(ledger, 'ledger');
  if (!record(ledger)) {
    fail('ledger', 'must be an object');
    return errors;
  }
  if (ledger.schemaVersion !== 1) fail('schemaVersion', 'must be 1');
  if (ledger.roundLimit !== 3) fail('roundLimit', 'must be 3');
  if (!Number.isInteger(ledger.completedRounds) || ledger.completedRounds < 0 || ledger.completedRounds > 3) {
    fail('completedRounds', 'must be an integer from 0 to 3');
  }
  if (!Array.isArray(ledger.issues)) {
    fail('issues', 'must be an array');
    return errors;
  }
  const ids = new Set();
  ledger.issues.forEach((issue, index) => {
    const label = `issues[${index}]`;
    if (!record(issue)) {
      fail(label, 'issue must be an object');
      return;
    }
    if (typeof issue.id !== 'string' || !/^ARL-\d{4}$/.test(issue.id)) fail(`${label}.id`, 'must be ARL followed by four digits');
    if (ids.has(issue.id)) fail(`${label}.id`, 'duplicate ID');
    ids.add(issue.id);
    if (!Number.isInteger(issue.round) || issue.round < 1 || issue.round > 3) fail(`${label}.round`, 'must be an integer from 1 to 3');
    if (!text(issue.title)) fail(`${label}.title`, 'must be nonempty');
    if (!states.has(issue.state)) fail(`${label}.state`, 'unknown state');
    if (!researchers.has(issue.owner)) fail(`${label}.owner`, 'must be combat, buildcraft, or encounter');
    document(issue.issueDocument, `${label}.issueDocument`, true);
    if (needsReason.has(issue.state) && !text(issue.reason)) fail(`${label}.reason`, 'this state requires a reason');
    if (issue.reason !== undefined && !text(issue.reason)) fail(`${label}.reason`, 'must be a nonempty reason');
    if (!Array.isArray(issue.history) || issue.history.length === 0) {
      fail(`${label}.history`, 'must be a nonempty history array');
    } else {
      issue.history.forEach((entry, entryIndex) => {
        const location = `${label}.history[${entryIndex}]`;
        if (!record(entry)) {
          fail(location, 'must be a history object');
          return;
        }
        if (!text(entry.at) || !Number.isFinite(Date.parse(entry.at))) fail(`${location}.at`, 'must be a valid date/time');
        if (!states.has(entry.state)) fail(`${location}.state`, 'unknown history state');
        if (!text(entry.reason)) fail(`${location}.reason`, 'must be a nonempty reason');
      });
      if (issue.history.at(-1)?.state !== issue.state) fail(`${label}.history`, 'last state must match issue state');
    }

    const requireCriteria = needsRequirements.has(issue.state);
    document(issue.requirementsDocument, `${label}.requirementsDocument`, requireCriteria);
    const criteria = new Set();
    if (requireCriteria || issue.criteria !== undefined) {
      if (!Array.isArray(issue.criteria) || (requireCriteria && issue.criteria.length === 0)) {
        fail(`${label}.criteria`, 'must be a nonempty criteria array');
      } else {
        issue.criteria.forEach((criterion, criterionIndex) => {
          const location = `${label}.criteria[${criterionIndex}]`;
          if (!record(criterion)) {
            fail(location, 'must be a criterion object');
            return;
          }
          if (typeof criterion.id !== 'string' || !/^AC[1-9]\d*$/.test(criterion.id)) fail(`${location}.id`, 'must be AC followed by a positive integer');
          if (criteria.has(criterion.id)) fail(`${location}.id`, 'duplicate criterion');
          criteria.add(criterion.id);
          if (!text(criterion.description)) fail(`${location}.description`, 'must be nonempty');
        });
      }
    }
    if ((needsDeveloper.has(issue.state) || issue.developer !== undefined) && issue.developer !== 'auric-developer') {
      fail(`${label}.developer`, 'must be auric-developer');
    }
    document(issue.devlogDocument, `${label}.devlogDocument`, needsDeveloper.has(issue.state));
    const requireVersion = needsVersion.has(issue.state);
    if (requireVersion || issue.version !== undefined) {
      if (!record(issue.version)) {
        fail(`${label}.version`, 'must be a version object');
      } else {
        for (const kind of ['source', 'build']) {
          const hash = issue.version[`${kind}Hash`];
          if (!hex(hash)) fail(`${label}.version.${kind}Hash`, 'must be 64 hexadecimal characters');
          manifest(issue.version[`${kind}Manifest`], hash, `${label}.version.${kind}Manifest`);
        }
      }
    }
    evidence(issue.evidence, `${label}.evidence`, requireVersion);
    document(issue.acceptanceDocument, `${label}.acceptanceDocument`, issue.state === 'accepted');
    if (issue.state !== 'accepted') return;

    if (!Array.isArray(issue.reviews) || issue.reviews.length === 0) {
      fail(`${label}.reviews`, 'accepted requires independent reviews');
      return;
    }
    const roles = new Set();
    issue.reviews.forEach((review, reviewIndex) => {
      const location = `${label}.reviews[${reviewIndex}]`;
      if (!record(review)) {
        fail(location, 'review must be an object, not null');
        return;
      }
      if (review.role !== 'regression' && !researchers.has(review.role)) fail(`${location}.role`, 'must be an independent regression or researcher role; developer cannot self-accept');
      if (roles.has(review.role)) fail(`${location}.role`, 'duplicate review role');
      roles.add(review.role);
      document(review.document, `${location}.document`, true);
      if (review.verdict !== 'pass') fail(`${location}.verdict`, 'accepted requires pass');
      for (const kind of ['source', 'build']) {
        if (!sameHash(review[`${kind}Hash`], issue.version?.[`${kind}Hash`])) fail(`${location}.${kind}Hash`, 'must match issue version hash');
      }
      if (!Array.isArray(review.checks) || review.checks.length === 0) {
        fail(`${location}.checks`, 'must cover every criterion with passing evidence');
        return;
      }
      const covered = new Set();
      review.checks.forEach((check, checkIndex) => {
        const checkLabel = `${location}.checks[${checkIndex}]`;
        if (!record(check)) {
          fail(checkLabel, 'must be a check object');
          return;
        }
        if (!criteria.has(check.criterion)) fail(`${checkLabel}.criterion`, 'missing or unknown criterion');
        if (covered.has(check.criterion)) fail(`${checkLabel}.criterion`, 'duplicate criterion check');
        covered.add(check.criterion);
        if (check.result !== 'pass') fail(`${checkLabel}.result`, 'accepted requires pass, not fail or not-tested');
        evidence(check.evidence, `${checkLabel}.evidence`, true);
      });
      for (const criterion of criteria) {
        if (!covered.has(criterion)) fail(`${location}.checks`, `missing criterion ${criterion}`);
      }
    });
    if (!roles.has('regression') || [...researchers].filter(role => roles.has(role)).length < 2) {
      fail(`${label}.reviews`, 'requires regression and at least two distinct researcher roles');
    }
  });
  return errors;
}

const script = fileURLToPath(import.meta.url);
let main = false;
try {
  main = process.argv[1] !== undefined && realpathSync(process.argv[1]) === script;
} catch {
  // Importing the validator does not require a valid CLI argv entry.
}
if (main) {
  const root = process.argv[2] ?? path.dirname(path.dirname(script));
  try {
    // Guard the CLI ledger path before reading, including intermediate symlinks.
    const errors = [];
    const projectRoot = realpathSync(path.resolve(root));
    const filename = resolveAsset(projectRoot, 'docs/improvement/backlog.json', 'backlog', errors);
    if (filename) errors.push(...validateLedger(projectRoot, JSON.parse(readFileSync(filename, 'utf8'))));
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    } else {
      console.log('Collaboration ledger assets valid (not gameplay or issue acceptance).');
    }
  } catch {
    // JSON parser diagnostics can echo credential values from malformed input.
    console.error('Cannot validate collaboration ledger: root/backlog is missing, unreadable or invalid JSON.');
    process.exitCode = 1;
  }
}
