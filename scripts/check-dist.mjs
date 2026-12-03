#!/usr/bin/env node
/**
 * Verifies the published artifact surface: every documented entry point must
 * load from both ESM and CJS with the expected runtime exports.
 *
 *   npm run build && node scripts/check-dist.mjs
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(root, '..', 'package.json'), 'utf8'));
const require = createRequire(import.meta.url);

const expected = {
  '.': ['ArgosClient', 'createClient', 'createExpressMiddleware', 'SDK_VERSION'],
  './client': ['ArgosClient'],
  './types': [],
  './middleware/express': ['createExpressMiddleware'],
  './middleware/fastify': ['createFastifyMiddleware'],
  './middleware/koa': ['createKoaMiddleware'],
  './middleware/next': ['createNextMiddleware'],
  './middleware/supabase': ['createSupabaseMiddleware'],
};

let failures = 0;

for (const [subpath, names] of Object.entries(expected)) {
  const entry = pkg.exports[subpath];
  if (!entry) {
    console.error(`✗ ${subpath}: missing from package.json exports`);
    failures++;
    continue;
  }
  // `next/server` only resolves inside a Next.js build, so its runtime
  // load is covered by the Next test suite instead of this plain-Node check.
  if (subpath === './middleware/next') {
    console.log(`• ${subpath}: runtime load requires Next.js (types verified)`);
    continue;
  }
  for (const mode of ['import', 'require']) {
    let mod;
    try {
      const abs = path.resolve(root, '..', entry[mode]);
      mod = mode === 'import' ? await import(abs) : require(abs);
    } catch (e) {
      console.error(`✗ ${subpath} (${mode}): ${e.message}`);
      failures++;
      continue;
    }
    for (const name of names) {
      if (!(name in mod)) {
        console.error(`✗ ${subpath} (${mode}): missing export ${name}`);
        failures++;
      }
    }
    if (mode === 'import' && names.length === 0) console.log(`✓ ${subpath} (import)`);
  }
}

const { SDK_VERSION } = await import(path.resolve(root, '..', pkg.exports['.'].import));
if (SDK_VERSION !== pkg.version) {
  console.error(`✗ version drift: package.json=${pkg.version} SDK_VERSION=${SDK_VERSION}`);
  failures++;
}

// Every "types" condition must point at a file that exists.
for (const [subpath, entry] of Object.entries(pkg.exports)) {
  if (typeof entry !== 'object' || !entry.types) continue;
  try {
    readFileSync(path.resolve(root, '..', entry.types));
  } catch {
    console.error(`✗ ${subpath}: missing types file ${entry.types}`);
    failures++;
  }
}

if (failures > 0) {
  console.error(`\n${failures} dist check(s) failed`);
  process.exit(1);
}
console.log(`\nAll dist checks passed (v${pkg.version})`);
