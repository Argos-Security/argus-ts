import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { SDK_VERSION, USER_AGENT } from '../src/version';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('version metadata', () => {
  it('SDK_VERSION matches package.json', () => {
    const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
    expect(SDK_VERSION).toBe(pkg.version);
  });

  it('declares a semver version', () => {
    expect(SDK_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('is the version advertised by the transport User-Agent', () => {
    expect(USER_AGENT).toBe(`Argos-TypeScript-SDK/${SDK_VERSION}`);
  });
});
