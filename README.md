# Last Service

Can you catch the 01:10 train if you arrive at 01:55? On November 1, 2026, **two** trains at fictional Quay station display 01:10. The first leaves 45 minutes before you arrive. The second leaves 15 minutes after you arrive. The right follow-up is “Which train do you mean?”

![A UTC timeline for the repeated hour at Quay](quay.svg)

[Download the interactive board](quay.html) and open it locally. Switch departures, then change the required walk from 15 to 16 minutes. Everything runs in the browser, including the timetable calculation.

Last Service is a Knolo knowledge pack and an executable test for agents answering timetable questions. A single query retrieves two seemingly identical options. The host asks for the outbound service date before choosing one. The same verified receipt can accompany two different decisions.

## Try it

Run from the project root with Node.js 22 or newer. The demo reads the Markdown cards directly and needs no dependencies.

```sh
node src/demo.mjs quay            # asks which departure
node src/demo.mjs quay 20261031   # first train, missed
node src/demo.mjs quay 20261101   # second train, 300 seconds to spare
node src/demo.mjs harbor          # a pickup needs confirmation
node --test test/*.test.mjs
```

For a different timetable, pipe a JSON object matching the block in [fold.md](cards/fold.md) to `node src/demo.mjs --json`. This uses the same clock engine without citing the fixture.

## Reproduce the evidence

Tested on Node 24 with pnpm 11. The lockfile pins the Knolo dependencies. The first step needs the npm registry or a populated cache. All remaining steps run locally without an API key, model or hosted service.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm test
pnpm run verify
python3 test/oracle.py   # optional, Python 3.10+ with IANA time zone data
```

The verifier builds only eight named [cards](cards) in a temporary directory using `@knolo/box` 0.1.2 and compares the exported image byte for byte. It mounts a separate copy with `@knolo/mcp` 0.2.4 over stdio. It checks the pin, searches seven station names, fetches every full object at its returned state root and calculates decisions from the recovered JSON. Truncated, duplicate and unexpected candidate sets cannot resolve the ambiguity.

For each search, it exports a caller-redacted receipt with `@knolo/cli` 6.2.11. It verifies and cites both saved and fresh bundles, matches their search plans, results and ordered object IDs, and checks [the recorded decisions](evidence/results.json). It also checks that a one-byte change to a temporary image fails verification. The final step compares both display files with a fresh render.

[files.v5](evidence/files.v5) · [pin](evidence/pin.json) · [Quay receipt](evidence/quay.json) · [all verify and cite outputs](evidence/results.json)

```text
SHA-256    9b32cf8a03580805ff0bbe365e1f7aa9e6f1bc8d35b4231b21940b40854fa273
stateRoot  sha256-b704e8c07d80fb77faeddf6a0293fb9f7e4f8424a8a78fc0b02c24d6768ed69c
```

```sh
pnpm exec knolo receipt verify evidence/quay.json --pack evidence/files.v5
pnpm exec knolo receipt cite evidence/quay.json --pack evidence/files.v5
```

The receipt checks retrieval integrity. The timetable, the interpretation of the two events and the rider's intended train each need separate evidence. The optional Python check uses a second implementation to compare 1,596 service instants in nine zones.

## Use the pack in a local MCP host

Run `node src/mount.mjs` to generate an absolute-path configuration under `.run/`. Set your host's command to `node`, with the absolute path to `node_modules/@knolo/mcp/bin/knolo-mcp.mjs`, then `--config`, then the printed path as its three arguments. Keep the local audit directory private. Queries remain in exported receipts even when the caller is redacted.

1. Call `knolo_verify` and compare the two pins above.
2. Call `knolo_search` with `{"query":"Quay transfer","limit":8}`. Expect both cards. Read each via `knolo_get` with its `imageId`, `objectId` and `stateRoot`.
3. Ask for the departure service date if it is missing. Keep both UTC offsets in the explanation. Repeat with [other station names](src/cases.mjs) for a spring jump, a half-hour shift, calendar exceptions and pickup restrictions.

## Scope

All names and trips are fictional. The exercise covers one interchange with a supplied minimum. The input represents a normalized subset of the [GTFS Schedule reference](https://gtfs.org/documentation/schedule/reference/) covering Time, stop_times and calendar_dates. It assumes fixed exact events, one agency time zone and a transfer otherwise permitted by the operator. It does not read raw feeds, resolve route-specific transfer rules or check live conditions.

- Each event has a service date (2000–2099) and a time (0:00:00 through 47:59:59). Resolve local noon on that date, subtract twelve elapsed hours and add the service seconds. Compare instants in UTC. Each date must have a unique noon in the supported clock model.
- `base` is the precomputed calendar status for this trip's service date. `exception` is 0 for unchanged, 1 for added or 2 for removed.
- `access` means drop-off on arrival and pickup on departure. Code 0 is regular, 1 is forbidden and 2 or 3 requires confirmation. Inactive service and a prohibited stop take precedence. The minimum uses whole seconds, including the boundary. Unsupported input yields `unknown`.
- To adapt the fixture, edit the public cards and expectations, then use `node src/verify.mjs --record` on your own copy to replace the local evidence. Refresh the board with `node src/board.mjs`. Review the new pins and update the documentation before sharing.

## Attribution

Original code, teaching notes, diagrams and synthetic trips were created and tested using OpenAI Codex for [Knolo challenge #294, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). Released under the [Apache License 2.0](LICENSE). No passenger records, model transcripts or third-party feeds are included.
