/**
 * Cloudflare Workers transport: the same `Session`, a different wire.
 *
 * `server.ts` is the local, single-process Node transport: one `Session` shared
 * by everyone who connects, because only one person opens it at a time. A public
 * deployment cannot make that assumption, so this file gives every visitor their
 * own Durable Object, and therefore their own creator, apps, passes and receipt
 * log. Two judges opening the link at once never see each other's revokes.
 *
 * Every decision still belongs to `Session` and the modules under it. This file
 * parses a request, routes it to a visitor's object, and rebroadcasts a
 * snapshot - exactly what `server.ts` does, just addressed differently
 * (root CLAUDE.md, code rule 4).
 */
import { DurableObject } from 'cloudflare:workers';
import uiHtml from './ui.html';
import { Session } from './session.ts';

const SESSION_COOKIE = 'consent_passport_session';

export interface Env {
  DEMO_SESSION: DurableObjectNamespace<DemoSession>;
  ASSETS: Fetcher;
}

/** The actions the two screens can take. Same shape as server.ts's ACTIONS table. */
const ACTIONS: Record<string, (session: Session, body: Record<string, unknown>) => Promise<void> | void> = {
  card: (session, body) => session.lookUpCard(String(body.handle ?? '')),
  request: (session, body) => session.request(String(body.appId)),
  approve: (session, body) => session.approve(String(body.requestId), body.fields as undefined | never[]),
  deny: (session, body) => session.deny(String(body.requestId)),
  check: (session, body) => session.check(String(body.passId)),
  revoke: (session, body) => session.revoke(String(body.passId)),
  act: (session, body) => session.act(String(body.passId)),
  suggest: (session, body) => session.suggest(String(body.appId)),
  resolve: (session, body) => session.resolve(String(body.proposalId), body.accept === true),
  escalate: (session, body) => session.escalate(String(body.appId)),
};

/**
 * One visitor's demo, held by Cloudflare rather than by our process. Everything
 * inside is identical in spirit to `server.ts`: it holds a `Session`, a set of
 * open SSE writers, and does nothing except call one method and rebroadcast.
 */
export class DemoSession extends DurableObject<Env> {
  private session: Session | undefined;
  private readonly controllers = new Set<ReadableStreamDefaultController<Uint8Array>>();

  private async getSession(): Promise<Session> {
    // Lazy, not constructor-time: a Durable Object's constructor cannot be async,
    // and the first request to a fresh visitor is what should mint their demo.
    this.session ??= await Session.create();
    return this.session;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/events') return this.subscribe();

    if (request.method === 'POST' && url.pathname.startsWith('/api/')) {
      const action = ACTIONS[url.pathname.slice('/api/'.length)];
      if (!action) return new Response('not found', { status: 404 });
      const session = await this.getSession();
      let body: Record<string, unknown> = {};
      try {
        const text = await request.text();
        if (text) body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return Response.json({ error: 'request body is not JSON' }, { status: 400 });
      }
      try {
        await action(session, body);
      } catch (error) {
        // Say why. A blank error on the consent screen is the one thing worse
        // than a refusal (src/verifier/CLAUDE.md, rule 6).
        return Response.json({ error: (error as Error).message }, { status: 400 });
      }
      await this.broadcast();
      return new Response(null, { status: 204 });
    }

    return new Response('not found', { status: 404 });
  }

  /**
   * Hold the connection open and push the current state, then every later change.
   *
   * A `ReadableStream`'s controller enqueues without waiting on a reader, unlike a
   * `TransformStream` writer, whose `write()` awaits backpressure that never clears
   * until something reads the other end - and nothing does until this function has
   * already returned the Response. Awaiting that write before returning would
   * deadlock the very first connection.
   */
  private async subscribe(): Promise<Response> {
    const session = await this.getSession();
    const encoder = new TextEncoder();
    let controllerRef: ReadableStreamDefaultController<Uint8Array>;
    const readable = new ReadableStream<Uint8Array>({
      start: (controller) => {
        controllerRef = controller;
        this.controllers.add(controller);
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(session.snapshot())}\n\n`));
      },
      cancel: () => {
        this.controllers.delete(controllerRef);
      },
    });
    return new Response(readable, {
      headers: {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      },
    });
  }

  private async broadcast(): Promise<void> {
    const session = await this.getSession();
    const chunk = new TextEncoder().encode(`data: ${JSON.stringify(session.snapshot())}\n\n`);
    for (const controller of [...this.controllers]) {
      try {
        controller.enqueue(chunk);
      } catch {
        // The tab closed. Stop pushing to a controller nobody is reading.
        this.controllers.delete(controller);
      }
    }
  }
}

/**
 * The one thing this top-level handler decides: which visitor this is. Everything
 * about the demo itself is decided inside `DemoSession`.
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/demo' || url.pathname === '/demo/') {
      return new Response(uiHtml, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }

    const isDemoRequest = url.pathname === '/events' || url.pathname.startsWith('/api/');
    if (!isDemoRequest) return env.ASSETS.fetch(request);

    const cookie = readCookie(request, SESSION_COOKIE);
    const sessionId = cookie ?? crypto.randomUUID();
    const id = env.DEMO_SESSION.idFromName(sessionId);
    const stub = env.DEMO_SESSION.get(id);
    const response = await stub.fetch(request);

    if (cookie) return response;
    // First visit: mint the cookie on the response so every later request from
    // this browser reaches the same object, and therefore the same demo.
    const withCookie = new Response(response.body, response);
    withCookie.headers.append(
      'set-cookie',
      `${SESSION_COOKIE}=${sessionId}; Path=/; SameSite=Lax; Secure; Max-Age=86400`,
    );
    return withCookie;
  },
};

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get('cookie');
  if (!header) return undefined;
  for (const pair of header.split(';')) {
    const [key, ...rest] = pair.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return undefined;
}
