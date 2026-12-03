/** Single source of truth for the SDK version string.
 *
 *  Must match `package.json` — `test/version.test.ts` fails the build if it
 *  drifts. Keep the value in plain form (no `v` prefix). */
export const SDK_VERSION = '1.2.1';
