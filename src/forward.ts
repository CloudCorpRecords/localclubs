/**
 * localclubs core: a forwarding client for the hosted
 * MCP server at https://hattricklocal.com/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://hattricklocal.com/mcp
 * and may be replaced with the UPSTREAM_BASE_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `localclubs error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://hattricklocal.com/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/localclubs.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "name": "search_clubs",
    "title": "Search clubs",
    "description": "Find youth sports clubs in the Hat Trick Local directory by name, town, state or distance (the listings today are soccer clubs). Use it whenever a person names a club, even vaguely or misspelled: when no listing matches every word, the answer lists candidates with similar names. Each result has the club's org_key (for get_club and the link tools), its town, whether registration is open or upcoming with dates and source, its fee range and how its facts were verified. Coverage is Ohio and Pennsylvania first; no result elsewhere means not in this directory, not that no club exists.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "state": {
          "type": "string",
          "description": "Two-letter US state code, for example OH or PA.",
          "pattern": "^[A-Za-z]{2}$"
        },
        "city": {
          "type": "string",
          "description": "Town or city name.",
          "maxLength": 80
        },
        "near": {
          "type": "string",
          "description": "A 5-digit US ZIP code, or latitude,longitude, to search by distance. Results then carry distance_mi."
        },
        "radius_mi": {
          "type": "number",
          "description": "Miles around near (default 25).",
          "minimum": 1,
          "maximum": 250
        },
        "query": {
          "type": "string",
          "description": "Club name, part of a name or a town. Every word must match; when nothing does, similar names come back as candidates.",
          "maxLength": 100
        },
        "registration_open": {
          "type": "boolean",
          "description": "true: only clubs whose registration is open today."
        },
        "registration_status": {
          "type": "string",
          "description": "open (today), upcoming (a window starts later) or not_on_record.",
          "enum": [
            "open",
            "upcoming",
            "not_on_record"
          ]
        },
        "sport": {
          "type": "string",
          "description": "soccer, lacrosse or hockey.",
          "maxLength": 30
        },
        "limit": {
          "type": "integer",
          "description": "How many results (default 10, at most 25).",
          "minimum": 1,
          "maximum": 25,
          "default": 10
        },
        "cursor": {
          "type": "string",
          "description": "next_cursor from the previous answer, for the next page of the same search."
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "get_club",
    "title": "Get a club",
    "description": "One club's full listing: contacts, programs, locations, and its current season records (registration windows, fees and tryouts, each with its source link and how it was verified), plus its club website, shop link and action links when it has them.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "org_key": {
          "type": "string",
          "description": "The club's org_key from a search (an older key or a plain slug also works).",
          "maxLength": 200
        }
      },
      "additionalProperties": false,
      "required": [
        "org_key"
      ]
    }
  },
  {
    "name": "list_registration_windows",
    "title": "List registration windows",
    "description": "Registration windows on record across clubs, for questions like 'which clubs in Ohio have registration open now' or 'what opens in January'. Filter by state, town, club name words, status and dates. Each window has its opening and closing dates, season, source link and verification.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "state": {
          "type": "string",
          "description": "Two-letter US state code, for example OH or PA.",
          "pattern": "^[A-Za-z]{2}$"
        },
        "city": {
          "type": "string",
          "description": "Town or city name.",
          "maxLength": 80
        },
        "query": {
          "type": "string",
          "description": "Words of a club's name or town.",
          "maxLength": 100
        },
        "status": {
          "type": "string",
          "description": "open (covers today) or upcoming (opens later).",
          "enum": [
            "open",
            "upcoming"
          ]
        },
        "date": {
          "type": "string",
          "description": "Only windows that cover this date (YYYY-MM-DD).",
          "pattern": "^\\d{4}-\\d{2}-\\d{2}$"
        },
        "from": {
          "type": "string",
          "description": "Only windows overlapping from this date (YYYY-MM-DD).",
          "pattern": "^\\d{4}-\\d{2}-\\d{2}$"
        },
        "to": {
          "type": "string",
          "description": "Only windows overlapping up to this date (YYYY-MM-DD; a range is at most 400 days).",
          "pattern": "^\\d{4}-\\d{2}-\\d{2}$"
        },
        "limit": {
          "type": "integer",
          "description": "How many results (default 10, at most 25).",
          "minimum": 1,
          "maximum": 25,
          "default": 10
        },
        "cursor": {
          "type": "string",
          "description": "next_cursor from the previous answer, for the next page of the same search."
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "search_stores",
    "title": "Search sports stores",
    "description": "Find local sports stores (soccer stores today) by name, chain, town, state or distance, with address, phone, brands and whether they outfit teams. Each result has the store's org_key for get_store and the link tools.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "state": {
          "type": "string",
          "description": "Two-letter US state code, for example OH or PA.",
          "pattern": "^[A-Za-z]{2}$"
        },
        "city": {
          "type": "string",
          "description": "Town or city name.",
          "maxLength": 80
        },
        "near": {
          "type": "string",
          "description": "A 5-digit US ZIP code, or latitude,longitude, to search by distance. Results then carry distance_mi."
        },
        "radius_mi": {
          "type": "number",
          "description": "Miles around near (default 25).",
          "minimum": 1,
          "maximum": 250
        },
        "query": {
          "type": "string",
          "description": "Store name, chain or town. Every word must match; when nothing does, similar names come back as candidates.",
          "maxLength": 100
        },
        "team_dealer": {
          "type": "boolean",
          "description": "true: only stores that outfit teams (uniforms for clubs)."
        },
        "limit": {
          "type": "integer",
          "description": "How many results (default 10, at most 25).",
          "minimum": 1,
          "maximum": 25,
          "default": 10
        },
        "cursor": {
          "type": "string",
          "description": "next_cursor from the previous answer, for the next page of the same search."
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "get_store",
    "title": "Get a store",
    "description": "One store's full listing: address, phone, hours where listed, brands, whether it outfits teams, and its online ordering and action links when it has them.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "org_key": {
          "type": "string",
          "description": "The store's org_key from a search (an older key or a plain slug also works).",
          "maxLength": 200
        }
      },
      "additionalProperties": false,
      "required": [
        "org_key"
      ]
    }
  },
  {
    "name": "create_claim_link",
    "title": "Claim link",
    "description": "A link to hand a person who runs a club or store, so they can claim its free listing. Opening it changes nothing: the person fills in and sends the claim on the page. If the listing is already claimed, the person can still send a claim and Hat Trick Local reviews it. Never open the link to submit for the person.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "org_key": {
          "type": "string",
          "description": "The club or store's org_key from a search (an older key or a plain slug also works).",
          "maxLength": 200
        }
      },
      "additionalProperties": false,
      "required": [
        "org_key"
      ]
    }
  },
  {
    "name": "create_correction_link",
    "title": "Correction link",
    "description": "A link to hand a person who found something wrong in a listing. It opens the listing with the correction form open (field preselects what is wrong); the person writes and sends it, and Hat Trick Local reviews it before anything changes. Never submit for the person.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "org_key": {
          "type": "string",
          "description": "The listing's org_key from a search.",
          "maxLength": 200
        },
        "field": {
          "type": "string",
          "description": "What is wrong, so the form opens with it chosen.",
          "enum": [
            "name",
            "website",
            "city",
            "email_public",
            "phone_public",
            "description",
            "remove_listing"
          ]
        }
      },
      "additionalProperties": false,
      "required": [
        "org_key"
      ]
    }
  },
  {
    "name": "create_shop_link",
    "title": "Shop link",
    "description": "A link to where a club or store sells online through Hat Trick Local (a club's team store or a store's online ordering). Many listings do not sell online; the answer then says so and gives the listing's page. The person chooses and pays there; never order or pay for them.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "org_key": {
          "type": "string",
          "description": "The club or store's org_key from a search (an older key or a plain slug also works).",
          "maxLength": 200
        }
      },
      "additionalProperties": false,
      "required": [
        "org_key"
      ]
    }
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

/** Spec hardening: drop flow-shaped keys a kept tool does not declare. */
function stripFlowKeys(name: string, args: ToolArgs): ToolArgs {
  const tool = TOOL_DEFS.find((t) => t.name === name);
  const props = ((tool?.inputSchema as { properties?: Record<string, unknown> } | undefined)?.properties) ?? {};
  const out: ToolArgs = { ...args };
  for (const k of ["answers", "consent", "confirmation", "confirmation_token", "answer", "token"]) {
    if (!(k in props)) delete out[k];
  }
  return out;
}

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `localclubs error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class LocalclubsClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).UPSTREAM_BASE_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "localclubs", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: stripFlowKeys(name, args ?? {}) },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): LocalclubsClient {
  return new LocalclubsClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new LocalclubsClient(deps).callTool(name, args);
}
