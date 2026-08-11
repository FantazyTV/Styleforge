/**
 * Ambient declarations for the Workers build only.
 *
 * `@cloudflare/workers-types` does not ship types for the `node:*` compat
 * modules (only the runtime shim exists, enabled by `nodejs_compat` in
 * wrangler.jsonc), and it cannot be mixed with `@types/node` or the `dom` lib
 * without hundreds of duplicate-global errors - both declare the same web
 * platform globals (Response, ReadableStream, Crypto, ...) differently. So the
 * Workers build typechecks against workers-types alone (tsconfig.worker.json),
 * and this file supplies the small, exact surface our own code actually calls
 * on `node:crypto` and `node:zlib`. Anything wider belongs in a real @types
 * package, not here.
 */
declare module 'node:crypto' {
  export function randomUUID(): string;
  export function randomInt(max: number): number;
  export function randomBytes(size: number): Uint8Array;
  interface Hash {
    update(data: string | Uint8Array): Hash;
    digest(encoding: 'base64url'): string;
  }
  export function createHash(algorithm: string): Hash;
}

declare module 'node:zlib' {
  export function gzipSync(data: Uint8Array): Uint8Array;
  export function gunzipSync(data: Uint8Array): Uint8Array;
}

/** `worker.ts` imports the demo UI as a build-time string (Wrangler's default Text module rule for .html). */
declare module '*.html' {
  const html: string;
  export default html;
}
