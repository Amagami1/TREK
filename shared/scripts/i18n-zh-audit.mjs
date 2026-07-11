#!/usr/bin/env node

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const zhRoot = join(here, '..', 'src', 'i18n', 'zh');

// These values are intentionally language-neutral: product or protocol names,
// URLs/placeholders, units, and compact formula labels. New entries should only
// be added when the value is genuinely clearer untranslated.
const ALLOWED_ASCII_ONLY_KEYS = new Set([
  'admin.addons.catalog.mcp.name',
  'admin.audit.col.ip',
  'admin.defaultSettings.providerMapLibre',
  'admin.defaultSettings.providerMapbox',
  'admin.notifications.adminNtfyPanel.serverPlaceholder',
  'admin.notifications.adminNtfyPanel.topicPlaceholder',
  'admin.notifications.ntfy',
  'admin.notifications.webhook',
  'admin.notifications.webhookPanel.title',
  'admin.tabs.github',
  'backup.auto.envLocked',
  'collab.notes.websitePlaceholder',
  'costs.rateLabel',
  'dashboard.atlas.kmUnit',
  'dashboard.atlas.ofTotal',
  'dayplan.pdf',
  'files.filterPdf',
  'inspector.google',
  'inspector.openStreetMap',
  'login.emailPlaceholder',
  'reservations.airtrail.cta',
  'reservations.airtrail.synced',
  'reservations.urlPlaceholder',
  'settings.airtrail.title',
  'settings.aiParsing.providerAnthropic',
  'settings.aiParsing.providerOpenai',
  'settings.mapTemplatePlaceholder',
  'settings.notificationPreferences.ntfy',
  'settings.notificationPreferences.webhook',
  'settings.ntfyUrl.serverPlaceholder',
  'settings.ntfyUrl.topicPlaceholder',
  'settings.oauth.modal.redirectUrisPlaceholder',
  'settings.webhookUrl.placeholder',
  'system_notice.pager.counter',
  'system_notice.thank_you_support.cta_bmc',
]);

const FALLBACK_MARKER_RE = /en-fallback|english fallback|untranslated/i;
const TOP_LEVEL_LITERAL_RE = /^\s*'([^']+)'\s*:\s*(['"])(.*?)\2\s*,?\s*(?:\/\/.*)?$/;
const STANDALONE_LITERAL_RE = /^\s*(['"])(.*?)\1\s*,?\s*$/;
const HAS_LATIN_RE = /[A-Za-z]/;
const HAS_CJK_RE = /[\u3400-\u9fff]/;

const markerProblems = [];
const englishProblems = [];
const seenAllowedKeys = new Set();

for (const file of readdirSync(zhRoot)
  .filter((name) => name.endsWith('.ts'))
  .sort()) {
  const lines = readFileSync(join(zhRoot, file), 'utf8').split(/\r?\n/);

  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    if (FALLBACK_MARKER_RE.test(line)) markerProblems.push(`${file}:${lineNumber}`);

    const topLevel = line.match(TOP_LEVEL_LITERAL_RE);
    if (topLevel) {
      const [, key, , value] = topLevel;
      if (HAS_LATIN_RE.test(value) && !HAS_CJK_RE.test(value)) {
        if (ALLOWED_ASCII_ONLY_KEYS.has(key)) seenAllowedKeys.add(key);
        else englishProblems.push(`${file}:${lineNumber} ${key}`);
      }
      return;
    }

    // Catch an English sentence placed on the next line of a multi-line key.
    // Intentional technical values should stay on the key line and be listed
    // above, which keeps every exception attributable to a translation key.
    const standalone = line.match(STANDALONE_LITERAL_RE);
    if (standalone) {
      const value = standalone[2];
      if (HAS_LATIN_RE.test(value) && !HAS_CJK_RE.test(value)) {
        englishProblems.push(`${file}:${lineNumber} standalone string`);
      }
    }
  });
}

const unusedExceptions = [...ALLOWED_ASCII_ONLY_KEYS].filter((key) => !seenAllowedKeys.has(key));

if (markerProblems.length) {
  console.error(`Fallback markers found:\n  ${markerProblems.join('\n  ')}`);
}

if (englishProblems.length) {
  console.error(`Unexpected ASCII-only Chinese strings found:\n  ${englishProblems.join('\n  ')}`);
}

if (unusedExceptions.length) {
  console.error(`Unused ASCII-only exceptions found:\n  ${unusedExceptions.join('\n  ')}`);
}

if (markerProblems.length || englishProblems.length || unusedExceptions.length) process.exit(1);

console.log('Simplified Chinese fallback markers: OK');
console.log(`ASCII-only visible strings: OK (${ALLOWED_ASCII_ONLY_KEYS.size} explicit technical/brand exceptions)`);
