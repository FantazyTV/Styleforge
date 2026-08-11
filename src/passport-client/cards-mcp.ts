/**
 * The one real integration: the `egoist-cards` MCP server.
 *
 * This file holds live calls only. The memory loop (read request, pass, suggest,
 * inbox, receipt) is modelled, not called, and lives elsewhere (src/passport-client
 * CLAUDE.md, rule 3). Nothing here pretends to reach a passport data API, because
 * `egoist-cards` is the waitlist card design backend and only one of its six tools
 * reads a profile at all.
 *
 * Transport: JSON-RPC over streamable HTTP. The server is stateless (it returns no
 * `mcp-session-id`), so `tools/call` needs no handshake and no session to hold.
 */

/** The public server, overridable for a local mock. Never a hardcoded secret. */
const CARDS_MCP_URL = process.env.EGOIST_CARDS_MCP_URL ?? 'https://ego.ist/api/cards/mcp';

/** The server's own constraint on a handle, copied from its published input schema. */
const HANDLE_PATTERN = /^[a-z0-9_]{4,20}$/i;

/**
 * A profile lookup, split the way the response model is split: the envelope is
 * verified behaviour, the payload is not.
 *
 * `profile` is passed through with whatever keys the server sent. We never observed a
 * successful lookup (no published handle to test against), so committing to field
 * names here would be inventing a schema. The view renders what arrives.
 */
export type ProfileResult =
  | { ok: true; handle: string; profile: Record<string, unknown> }
  | { ok: false; handle: string; error: string };

/**
 * Read a public ego.ist card.
 *
 * Fails closed in the sense that matters for a lookup: every failure path returns
 * `ok: false` carrying the reason, and no path invents a profile. The caller decides
 * what to show, and must not present a failure as an unstyled empty card.
 *
 * @param handle The creator's ego.ist username, e.g. the `demo` in `ego.ist/i/demo`.
 * @param signal Optional abort signal, so a slow lookup cannot hang a request handler.
 */
export async function readPublicProfile(handle: string, signal?: AbortSignal): Promise<ProfileResult> {
  // Checked here as well as server-side: a malformed handle comes back as a JSON-RPC
  // -32602 transport error, which reads like our bug rather than a bad input.
  if (!HANDLE_PATTERN.test(handle)) {
    return { ok: false, handle, error: 'A handle is 4 to 20 characters, letters, digits or underscore.' };
  }

  let body: unknown;
  try {
    body = await callTool('read_public_profile', { username: handle }, signal);
  } catch (error) {
    return { ok: false, handle, error: `Could not reach ego.ist: ${(error as Error).message}` };
  }

  // The payload's own `ok` discriminator. Its false branch is verified behaviour and
  // carries the server's wording, which we surface verbatim rather than paraphrase.
  if (typeof body !== 'object' || body === null || !('ok' in body)) {
    return { ok: false, handle, error: 'ego.ist returned a response we do not recognise.' };
  }
  const payload = body as Record<string, unknown>;
  if (payload.ok !== true) {
    const error = typeof payload.error === 'string' ? payload.error : 'That lookup did not succeed.';
    return { ok: false, handle, error };
  }

  const { ok: _discriminator, ...profile } = payload;
  return { ok: true, handle, profile };
}

/**
 * One JSON-RPC `tools/call`, returning the parsed JSON of the first text content block.
 *
 * @throws if the transport fails, the server reports an error, or the content is not
 *         the JSON envelope every anonymous tool on this server returns.
 */
async function callTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(CARDS_MCP_URL, {
    method: 'POST',
    // Streamable HTTP lets the server answer as JSON or as an SSE stream, and it
    // rejects a request that does not declare it accepts both.
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
    signal,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const message = parseStreamableHttp(await response.text());
  if (message.error) throw new Error(String(message.error.message ?? 'JSON-RPC error'));

  const first = message.result?.content?.[0];
  if (first?.type !== 'text' || first.text === undefined) {
    throw new Error('the tool returned no text content');
  }
  // A tool-level error (a malformed handle, for instance) arrives as a successful
  // JSON-RPC response carrying `isError`, so it has to be checked separately.
  if (message.result?.isError) throw new Error(first.text);
  return JSON.parse(first.text);
}

interface JsonRpcResponse {
  error?: { message?: unknown };
  result?: { isError?: boolean; content?: { type?: string; text?: string }[] };
}

/**
 * Read a streamable-HTTP body, which is either a bare JSON-RPC message or that same
 * message framed as one SSE `data:` line. The server picks; the client handles both.
 */
function parseStreamableHttp(body: string): JsonRpcResponse {
  const trimmed = body.trim();
  if (trimmed.startsWith('{')) return JSON.parse(trimmed) as JsonRpcResponse;
  for (const line of trimmed.split('\n')) {
    if (line.startsWith('data:')) return JSON.parse(line.slice(5).trim()) as JsonRpcResponse;
  }
  throw new Error('the response carried no JSON-RPC message');
}
