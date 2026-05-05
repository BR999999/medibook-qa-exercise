/**
 * After `allure generate`, inject a subheader below the report title: duration histogram + host line.
 * Durations are read from ./allure-results *-result.json (stop - start). Host matches MEDIBOOK_ALLURE_HOST
 * or defaults to Rohit's Mac (same as normalize-allure-task-suites.mjs).
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const resultsDir = process.argv[2] || 'allure-results';
const reportIndex = join(process.argv[3] || 'allure-report', 'index.html');

const EDGES = [0, 1, 50, 100, 250, 500, 1000, 3000, Infinity];
const EDGE_LABELS = ['0', '1–49', '50–99', '100–249', '250–499', '500–999', '1–2.9s', '≥3s'];

function getDisplayHost() {
  const v = process.env.MEDIBOOK_ALLURE_HOST;
  if (v === '') return null;
  if (v != null && String(v).length > 0) return String(v);
  return "Rohit's Mac";
}

function collectDurations(dir) {
  const ms = [];
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return ms;
  }
  for (const name of names) {
    if (!name.endsWith('-result.json')) continue;
    let o;
    try {
      o = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    } catch {
      continue;
    }
    const { start, stop } = o;
    if (typeof start !== 'number' || typeof stop !== 'number' || stop < start) continue;
    ms.push(stop - start);
  }
  return ms;
}

function binDurations(ms) {
  const counts = new Array(EDGES.length - 1).fill(0);
  for (const d of ms) {
    let i = EDGES.length - 2;
    for (let b = 0; b < EDGES.length - 1; b++) {
      if (d >= EDGES[b] && d < EDGES[b + 1]) {
        i = b;
        break;
      }
    }
    counts[i]++;
  }
  return counts;
}

function buildHistogramSvg(counts) {
  const max = Math.max(1, ...counts);
  const W = 720;
  const H = 140;
  const padL = 72;
  const padR = 16;
  const padT = 8;
  const padB = 28;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const n = counts.length;
  const gap = 6;
  const barW = (chartW - gap * (n - 1)) / n;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Test duration histogram">`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#f8fafc" rx="8"/>`,
    `<text x="${padL}" y="${padT + 14}" font-size="12" fill="#64748b" font-family="system-ui,sans-serif">Milliseconds per test (n=${counts.reduce((a, b) => a + b, 0)})</text>`,
  ];
  for (let i = 0; i < n; i++) {
    const h = (counts[i] / max) * chartH;
    const x = padL + i * (barW + gap);
    const y = padT + 18 + (chartH - h);
    parts.push(
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(h, 0.5).toFixed(1)}" fill="#8b5cf6" rx="3" opacity="0.9"/>`,
    );
    parts.push(
      `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10" fill="#475569" font-family="system-ui,sans-serif">${EDGE_LABELS[i]}</text>`,
    );
    if (counts[i] > 0) {
      parts.push(
        `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="#1e293b" font-family="system-ui,sans-serif" font-weight="600">${counts[i]}</text>`,
      );
    }
  }
  parts.push('</svg>');
  return parts.join('');
}

function buildBannerBlock(svg, hostLine) {
  const esc = (s) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  return `
<style id="medibook-report-banner-style">
#medibook-report-banner { display: block; box-sizing: border-box; margin: 0; padding: 12px 20px 16px;
  border-bottom: 1px solid #e2e8f0; background: linear-gradient(180deg, #faf5ff 0%, #f8fafc 100%);
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; width: 100%; }
#medibook-report-banner h2 { margin: 0 0 8px; font-size: 15px; font-weight: 600; color: #334155; letter-spacing: 0.02em; }
#medibook-report-banner .medibook-host { margin: 10px 0 0; font-size: 13px; color: #475569; }
#medibook-report-banner .medibook-host strong { color: #1e293b; }
</style>
<div id="medibook-report-banner">
  <h2>Durations histogram</h2>
  ${svg}
  <p class="medibook-host"><strong>Host:</strong> ${esc(hostLine)}</p>
</div>`.trim();
}

/** Runs after #app exists — previous version ran before &lt;div id="app"&gt; was parsed, so #app was always null. */
function buildPlacementScript() {
  return `
<script>
(function () {
  function run() {
    var banner = document.getElementById("medibook-report-banner");
    var app = document.getElementById("app");
    if (!banner || !app) return;
    var opts = window.allureReportOptions || {};
    var reportName = (opts.reportName || "").trim();
    function placeUnderTitle() {
      var h1s = document.querySelectorAll("#app h1");
      for (var i = 0; i < h1s.length; i++) {
        var t = (h1s[i].textContent || "").trim();
        if (reportName && t.indexOf(reportName) !== -1) {
          h1s[i].parentNode.insertBefore(banner, h1s[i].nextSibling);
          return true;
        }
      }
      return false;
    }
    var obs = new MutationObserver(function () {
      if (placeUnderTitle()) obs.disconnect();
    });
    obs.observe(app, { childList: true, subtree: true });
    if (placeUnderTitle()) obs.disconnect();
    setTimeout(function () {
      obs.disconnect();
      if (!app.contains(banner)) app.insertBefore(banner, app.firstChild);
    }, 8000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
})();
</script>`.trim();
}

let html;
try {
  html = readFileSync(reportIndex, 'utf8');
} catch {
  process.exit(0);
}

if (html.includes('id="medibook-report-banner"')) {
  process.exit(0);
}

const durations = collectDurations(resultsDir);
const counts = binDurations(durations);
const svg = buildHistogramSvg(counts);
const hostEnv = getDisplayHost();
const hostLine = hostEnv != null ? hostEnv : "Rohit's Mac";

const marker = /\n\s*<div id="app"><\/div>/;
if (!marker.test(html)) {
  process.stderr.write('inject-report-banner: <div id="app"> not found; skip.\n');
  process.exit(0);
}

const bannerBlock = buildBannerBlock(svg, hostLine);
const placementScript = buildPlacementScript();
const indentedBanner = bannerBlock
  .split('\n')
  .map((line) => `    ${line}`)
  .join('\n');
const indentedScript = placementScript
  .split('\n')
  .map((line) => `    ${line}`)
  .join('\n');

let out = html.replace(
  marker,
  `\n${indentedBanner}\n    <div id="app"></div>\n${indentedScript}`,
);
/* Discourage stale HTML when reopening the report from disk / dev server */
if (!/http-equiv="Cache-Control"/i.test(out)) {
  out = out.replace(/<head>/i, '<head>\n    <meta http-equiv="Cache-Control" content="no-cache" />');
}
writeFileSync(reportIndex, out);
