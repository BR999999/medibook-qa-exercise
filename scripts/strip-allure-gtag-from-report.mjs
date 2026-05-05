/**
 * Remove Google Tag Manager snippets from generated Allure HTML so the report
 * does not wait on google.com (blocked VPN / offline / strict privacy).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const reportIndex = join('allure-report', 'index.html');
let html;
try {
  html = readFileSync(reportIndex, 'utf8');
} catch {
  process.exit(0);
}

html = html.replace(/<script async src="https:\/\/www\.googletagmanager\.com\/gtag\/js[^"]*"><\/script>\s*/g, '');
html = html.replace(
  /<script>\s*window\.dataLayer = window\.dataLayer \|\| \[\];\s*function gtag\(\)[\s\S]*?<\/script>\s*/g,
  '',
);

writeFileSync(reportIndex, html);
