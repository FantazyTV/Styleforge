/**
 * The demo server: two screens in one page, and a stream that keeps them in step.
 *
 * Transport only. Every decision belongs to `Session` and the modules under it; this
 * file parses a request, calls one method, and rebroadcasts the snapshot. Node's own
 * http server plus SSE, so a clean checkout runs with one `npm install` and no build
 * step (src/CLAUDE.md, rules 4 and 5).
 *
 * Run with `npm run demo`.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Session } from './session.ts';

const PORT = Number(process.env.PORT ?? 4173);
const UI_PATH = new URL('./ui.html', import.meta.url);

const session = await Session.create();
const listeners = new Set<ServerResponse>();

/**
 * The actions the two screens can take. Each maps one route to one session method, so
 * adding a route cannot accidentally add a way to decide anything.
 */
const ACTIONS: Record<string, (body: Record<string, unknown>) => Promise<void> | void> = {
  card: (body) => session.lookUpCard(String(body.handle ?? '')),
  request: (body) => session.request(String(body.appId)),
  approve: (body) => session.approve(String(body.requestId), body.fields as undefined | never[]),
  deny: (body) => session.deny(String(body.requestId)),
  check: (body) => session.check(String(body.passId)),
  revoke: (body) => session.revoke(String(body.passId)),
  act: (body) => session.act(String(body.passId)),
  suggest: (body) => session.suggest(String(body.appId)),
  resolve: (body) => session.resolve(String(body.proposalId), body.accept === true),
  escalate: (body) => session.escalate(String(body.appId)),
};

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://${request.headers.host}`);

  if (request.method === 'GET' && url.pathname === '/') {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(await readFile(UI_PATH));
    return;
  }

  if (request.method === 'GET' && url.pathname === '/events') {
    subscribe(response);
    return;
  }

  const action = url.pathname.startsWith('/api/') ? ACTIONS[url.pathname.slice(5)] : undefined;
  if (request.method === 'POST' && action) {
    try {
      await action(await readJson(request));
    } catch (error) {
      // Say why. A blank error on the consent screen is the one thing worse than a
      // refusal (src/verifier/CLAUDE.md, rule 6).
      response.writeHead(400, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: (error as Error).message }));
      return;
    }
    broadcast();
    response.writeHead(204).end();
    return;
  }

  response.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
});

/** Hold the connection open and push the current state, then every later change. */
function subscribe(response: ServerResponse): void {
  response.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  listeners.add(response);
  response.on('close', () => listeners.delete(response));
  send(response);
}

function broadcast(): void {
  for (const listener of listeners) send(listener);
}

function send(response: ServerResponse): void {
  response.write(`data: ${JSON.stringify(session.snapshot())}\n\n`);
}

/**
 * Read a JSON request body.
 *
 * @throws if the body is not JSON, or exceeds the cap. The cap is not about this demo's
 *         traffic: an unbounded read on a public port is a hole regardless of who is
 *         expected to connect.
 */
async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 64 * 1024) throw new Error('request body too large');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString()) as Record<string, unknown>;
}

server.listen(PORT, () => {
  console.log(`Consent Passport demo: http://localhost:${PORT}`);
});
