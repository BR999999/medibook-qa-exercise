/**
 * Normalize Allure suite labels and titlePath so the report tree groups as:
 *   Task 1 — API tests / 01 — positive | 02 — negative | 03 — edge | 04 — bonus / …
 *   Task 2 — UI / Playwright tests / (same scenario buckets) / <spec> / …
 *   Task 3 — SDK tests / (same scenario buckets) / …
 *
 * Numeric prefixes make Allure’s default alphabetical drill-down order: positive → negative → edge → bonus.
 * Primary bucket = first match in that order among tag labels and titlePath segments (@positive, etc.).
 *
 * Playwright can emit TWO parentSuite labels (global + project "chromium"); we strip all suite
 * labels and rebuild so only one parent exists. titlePath is aligned so views that use it match.
 *
 * Vitest: adds Allure **tag** ``task3`` when missing (matches ``task1`` / ``task2`` in the Tags
 * filter) so ``allure generate`` after merging old result files still shows SDK in tag filters.
 *
 * Host: writers use the OS hostname (e.g. ``*.local``). Normalization sets a friendlier default
 * (**``Rohit's Mac``**) or **``MEDIBOOK_ALLURE_HOST``**; set that var to empty to leave host labels unchanged.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const TASK1 = 'Task 1 — API tests';
const TASK2_UI = 'Task 2 — UI / Playwright tests';
const TASK3 = 'Task 3 — SDK tests';
/** Legacy parentSuite from older runs before Task 2 label included "Task 2 —". */
const LEGACY_UI_PARENT = 'UI — Playwright tests';

const SCENARIO_ORDER = ['positive', 'negative', 'edge', 'bonus'];
const SCENARIO_SUITE = {
  positive: '01 — positive',
  negative: '02 — negative',
  edge: '03 — edge',
  bonus: '04 — bonus',
  other: '05 — other',
};

const TASK_PARENTS = new Set([TASK1, TASK2_UI, TASK3]);

const SUITE_NAMES = new Set(['parentSuite', 'suite', 'subSuite']);

function getLabel(labels, name) {
  const hit = labels.find((l) => l.name === name);
  return hit?.value;
}

function allLabelValues(labels, name) {
  return labels.filter((l) => l.name === name).map((l) => l.value);
}

function stripSuiteLabels(labels) {
  return labels.filter((l) => !SUITE_NAMES.has(l.name));
}

function upsertLabel(labels, name, value) {
  if (!value) return;
  const i = labels.findIndex((l) => l.name === name);
  const entry = { name, value };
  if (i >= 0) labels[i] = entry;
  else labels.push(entry);
}

function normScenarioToken(v) {
  if (typeof v !== 'string') return '';
  return v.replace(/^@/, '').trim().toLowerCase();
}

/** Aligns with Playwright ``task2`` / pytest ``task1`` in the report Tags filter. */
function ensureVitestTask3Tag(labels) {
  if (!Array.isArray(labels)) return;
  if (getLabel(labels, 'framework') !== 'vitest') return;
  if (getLabel(labels, 'parentSuite') !== TASK3) return;
  const has = labels.some((l) => l.name === 'tag' && normScenarioToken(l.value) === 'task3');
  if (!has) labels.push({ name: 'tag', value: 'task3' });
}

function getAllureDisplayHost() {
  const v = process.env.MEDIBOOK_ALLURE_HOST;
  if (v === '') return null;
  if (v != null && String(v).length > 0) return String(v);
  return "Rohit's Mac";
}

function applyDisplayHost(labels) {
  const display = getAllureDisplayHost();
  if (!display || !Array.isArray(labels)) return;
  for (let i = labels.length - 1; i >= 0; i--) {
    if (labels[i].name === 'host') labels.splice(i, 1);
  }
  labels.push({ name: 'host', value: display });
}

function finalizeAllureResult(obj) {
  const labels = obj.labels;
  if (!Array.isArray(labels)) return;
  const ps = getLabel(labels, 'parentSuite');
  const sub = getLabel(labels, 'subSuite');
  if (ps && TASK_PARENTS.has(ps) && sub) {
    const clean = sanitizeSubSuitePath(sub);
    if (clean !== sub) upsertLabel(labels, 'subSuite', clean);
  }
  ensureVitestTask3Tag(labels);
  applyDisplayHost(labels);
}

function collectScenarioHints(labels, titlePath) {
  const hints = new Set();
  for (const l of labels) {
    if (l.name === 'tag') {
      const n = normScenarioToken(l.value);
      if (SCENARIO_ORDER.includes(n)) hints.add(n);
    }
  }
  if (Array.isArray(titlePath)) {
    for (const seg of titlePath) {
      const n = normScenarioToken(seg);
      if (SCENARIO_ORDER.includes(n)) hints.add(n);
    }
  }
  return hints;
}

function primaryScenario(hints) {
  for (const key of SCENARIO_ORDER) {
    if (hints.has(key)) return key;
  }
  return null;
}

function isKeyedScenarioSuite(suite) {
  return typeof suite === 'string' && /^0[1-5]\s—\s/.test(suite);
}

function titlePathWithoutScenarioBuckets(titlePath) {
  if (!Array.isArray(titlePath)) return [];
  return titlePath.filter((s) => typeof s !== 'string' || !isKeyedScenarioSuite(s));
}

/** Avoid ``module › module`` when re-normalizing results that already had a scenario bucket. */
function mergeInnerSuitePath(suiteWas, oldSub) {
  if (!oldSub) return suiteWas || '';
  if (!suiteWas) return oldSub;
  if (oldSub === suiteWas || oldSub.startsWith(`${suiteWas} ›`)) return oldSub;
  return `${suiteWas} › ${oldSub}`;
}

/** Dedupe segments and drop a lone middle segment when paths look like ``A › noise › A`` (bad re-runs). */
function sanitizeSubSuitePath(pathStr) {
  if (!pathStr) return '';
  const parts = pathStr.split(' › ').map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (out[out.length - 1] === p) continue;
    out.push(p);
  }
  for (let i = 0; i < out.length; i++) {
    if (i > 0 && i < out.length - 1 && out[i - 1] === out[i + 1] && out[i] !== out[i - 1]) {
      out.splice(i, 1);
      i--;
    }
  }
  return out.join(' › ');
}

/**
 * Insert suite = "01 — positive" … "04 — bonus" under each Task parent so report trees sort predictably.
 */
function injectScenarioBucket(obj) {
  const labels = obj.labels;
  if (!Array.isArray(labels)) return;

  const parent = getLabel(labels, 'parentSuite');
  if (!parent || !TASK_PARENTS.has(parent)) return;

  const suiteWas = getLabel(labels, 'suite');
  if (isKeyedScenarioSuite(suiteWas)) return;

  const tpClean = titlePathWithoutScenarioBuckets(obj.titlePath);
  const hints = collectScenarioHints(labels, tpClean);
  const key = primaryScenario(hints) || 'other';
  const bucketSuite = SCENARIO_SUITE[key] || SCENARIO_SUITE.other;

  const oldSub = getLabel(labels, 'subSuite');
  const newSub = sanitizeSubSuitePath(mergeInnerSuitePath(suiteWas, oldSub));

  upsertLabel(labels, 'suite', bucketSuite);
  upsertLabel(labels, 'subSuite', newSub);

  const tp = tpClean.length ? tpClean : [parent];
  if (tp[0] === parent) {
    obj.titlePath = [parent, bucketSuite, ...tp.slice(1)];
  } else if (tp.length) {
    obj.titlePath = [parent, bucketSuite, ...tp];
  } else {
    obj.titlePath = [parent, bucketSuite];
  }
}

function normalizeResult(obj) {
  const labels = obj.labels;
  if (!Array.isArray(labels)) return;

  const fw = getLabel(labels, 'framework');
  if (!fw) return;

  const oldParents = allLabelValues(labels, 'parentSuite');
  const oldSuites = allLabelValues(labels, 'suite').filter((s) => !isKeyedScenarioSuite(s));
  const oldSubs = allLabelValues(labels, 'subSuite');
  const packageName = getLabel(labels, 'package');

  obj.labels = stripSuiteLabels(labels);

  if (fw === 'pytest') {
    let nextSuite;
    if (oldParents.some((p) => p === TASK1 || p.startsWith('Task 1'))) {
      nextSuite = oldSuites[oldSuites.length - 1] || packageName || 'api';
    } else {
      const p = oldParents[oldParents.length - 1] || 'tests.api';
      const s = oldSuites[oldSuites.length - 1] || 'tests';
      nextSuite = p && s ? `${p}.${s}` : packageName || 'api';
    }
    upsertLabel(obj.labels, 'parentSuite', TASK1);
    upsertLabel(obj.labels, 'suite', nextSuite);
    if (oldSubs.length) upsertLabel(obj.labels, 'subSuite', oldSubs.join(' › '));

    const tp = Array.isArray(obj.titlePath) ? obj.titlePath : [];
    if (tp[0] === 'tests' && tp[1] === 'api') {
      obj.titlePath = [TASK1, ...tp.slice(2)];
    } else if (tp[0] !== TASK1 && tp.length) {
      obj.titlePath = [TASK1, ...tp];
    }
    injectScenarioBucket(obj);
    finalizeAllureResult(obj);
    return;
  }

  if (fw === 'playwright') {
    const specFile =
      oldSuites.find((s) => typeof s === 'string' && s.endsWith('.spec.ts')) ||
      oldSuites[oldSuites.length - 1] ||
      getLabel(obj.labels, 'package') ||
      'e2e.spec.ts';
    const sub = oldSubs.filter(Boolean).join(' › ') || undefined;

    upsertLabel(obj.labels, 'parentSuite', TASK2_UI);
    upsertLabel(obj.labels, 'suite', specFile);
    if (sub) upsertLabel(obj.labels, 'subSuite', sub);
    upsertLabel(obj.labels, 'epic', TASK2_UI);

    const tp = Array.isArray(obj.titlePath) ? [...obj.titlePath] : [];
    const specFromTp = tp.find((s) => typeof s === 'string' && s.endsWith('.spec.ts'));
    const spec = specFromTp || specFile;
    const rest = specFromTp ? tp.filter((x) => x !== specFromTp) : tp.filter((x) => x !== specFile);
    const restNoLegacy = rest.filter((x) => x !== LEGACY_UI_PARENT && x !== TASK2_UI);
    obj.titlePath = [TASK2_UI, spec, ...restNoLegacy];
    injectScenarioBucket(obj);
    finalizeAllureResult(obj);
    return;
  }

  if (fw === 'vitest') {
    const legacyParent = oldParents.find((p) => p && p !== TASK3);
    const legacySuite = oldSuites[oldSuites.length - 1];
    const mid = [legacyParent, legacySuite].filter(Boolean).join(' › ') || 'sdk';

    upsertLabel(obj.labels, 'parentSuite', TASK3);
    upsertLabel(obj.labels, 'suite', mid);
    if (oldSubs.length) upsertLabel(obj.labels, 'subSuite', oldSubs.join(' › '));

    const tp = Array.isArray(obj.titlePath) ? [...obj.titlePath] : [];
    if (tp[0] === 'tests' && tp[1] === 'sdk') {
      obj.titlePath = [TASK3, ...tp.slice(2)];
    } else if (tp[0] !== TASK3 && tp.length) {
      obj.titlePath = [TASK3, ...tp];
    }
    injectScenarioBucket(obj);
  }

  finalizeAllureResult(obj);
}

const dir = process.argv[2] || 'allure-results';
let files;
try {
  files = readdirSync(dir);
} catch {
  process.exit(0);
}

for (const name of files) {
  if (!name.endsWith('-result.json')) continue;
  const path = join(dir, name);
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    continue;
  }
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    continue;
  }
  normalizeResult(obj);
  writeFileSync(path, JSON.stringify(obj), 'utf8');
}
