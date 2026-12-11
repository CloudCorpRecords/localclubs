# localclubs

Youth sports clubs and stores: listings, fees, registration windows. localclubs is a local forwarding client for the hosted MCP service at hattricklocal.com: it answers `tools/list` on your own machine from the captured tool definitions and forwards every call to the service, returning the answers exactly as they come back. The create_claim_link tool returns a link for the listing's own operator to claim the listing on the vendor's page; no claim is filed through the tool.

## The tools

- **`search_clubs`** — Find youth sports clubs in the Hat Trick Local directory by name, town, state or distance (the listings today are soccer clubs).
- **`get_club`** — One club's full listing: contacts, programs, locations, and its current season records (registration windows, fees and tryouts, each with its source link and how it was verified), plus its club website, shop link and action links when it has them. Required: `org_key`.
- **`list_registration_windows`** — Registration windows on record across clubs, for questions like 'which clubs in Ohio have registration open now' or 'what opens in January'.
- **`search_stores`** — Find local sports stores (soccer stores today) by name, chain, town, state or distance, with address, phone, brands and whether they outfit teams.
- **`get_store`** — One store's full listing: address, phone, hours where listed, brands, whether it outfits teams, and its online ordering and action links when it has them. Required: `org_key`.
- **`create_claim_link`** — A link to hand a person who runs a club or store, so they can claim its free listing. Required: `org_key`.
- **`create_correction_link`** — A link to hand a person who found something wrong in a listing. Required: `org_key`.
- **`create_shop_link`** — A link to where a club or store sells online through Hat Trick Local (a club's team store or a store's online ordering). Required: `org_key`.

## Install and run

As an MCP server via npm:

```bash
npx -y @reneturcios/localclubs mcp
```

MCP client configuration:

```json
{
  "mcpServers": {
    "localclubs": {
      "command": "npx",
      "args": ["-y", "@reneturcios/localclubs", "mcp"]
    }
  }
}
```

As a container:

```bash
docker run -i ghcr.io/cloudcorprecords/localclubs
docker run --rm ghcr.io/cloudcorprecords/localclubs search_clubs '<json-args>'
```

## CLI

One binary serves both the command line and the MCP server. Each tool is a subcommand taking a single JSON string with that tool's arguments:

```bash
localclubs search_clubs '{}'
localclubs get_club '{"org_key":"test org key"}'
localclubs --version
```

Exit codes: `0` when the forwarded call succeeds, `1` when the upstream result is an error, and `2` for usage problems such as an unknown subcommand or a malformed JSON argument.

## Configuration

- `UPSTREAM_BASE_URL` — Overrides the upstream endpoint. The default is the pinned hosted endpoint, `https://hattricklocal.com/mcp`. (The override variable is a reconstruction added by this rebuild.)

The upstream registry record declares no headers on its remote, so localclubs sends no authentication header of any kind — the calls are keyless.

Upstream failures — a JSON-RPC error from the service, a non-2xx response, an unreadable body, or a request that fails outright — are reported to the caller as an error result whose text starts with `localclubs error:`.

## How forwarding works

The first forwarded call opens a session: an `initialize` request (protocol version `2025-03-26`), followed by a `notifications/initialized` notification, then the `tools/call` itself. If the service answers the initialize request with an `Mcp-Session-Id` header, that value is carried on every later request, and the open session is reused for the rest of the process. Replies are accepted either as plain JSON or as server-sent events. Successful results pass through verbatim, including any `isError` flag and any extra fields the service includes. The kept captured surface is 8 tools.

## Development

```bash
npm install
npm run build   # tsc -> dist/ (dist/cli.js is the bin)
npm test        # tsx --test test/*.test.ts — stubbed upstream, no network
npm run dev     # run the CLI from source
```

The test suite checks the served tool list against the captured fixture, exercises the session handshake and its reuse, asserts that no `Authorization` header is sent under any environment, and verifies that arguments go upstream untouched and results come back untouched.

## License

MIT — see `LICENSE`. Copyright (c) 2026 Rene Turcios.
