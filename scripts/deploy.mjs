#!/usr/bin/env node
/**
 * Deploy the Worker to Cloudflare, attaching the custom domain named in `.env`.
 *
 * `wrangler.jsonc` never names a domain (root CLAUDE.md, rule 5: no personal or
 * machine-specific values in tracked files) - that value lives only in `.env`,
 * gitignored, and is passed on the command line instead.
 */
import { spawnSync } from 'node:child_process';

process.loadEnvFile?.('.env');

const domain = process.env.DEPLOY_DOMAIN;
if (!domain) {
  console.error('DEPLOY_DOMAIN is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const result = spawnSync('npx', ['wrangler', 'deploy', '--domain', domain], { stdio: 'inherit' });
process.exit(result.status ?? 1);
