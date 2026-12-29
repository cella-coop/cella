+++
title = "MCP shell"
updated = 2026-12-27
+++

The MCP shell (`apps/org/core/shells/mcp`, `@cella/org-mcp`) serves a
coop's calls to an agent's model as a few broad tools, over MCP's stdio
transport, and signs every write with the agent's own Ed25519 key
([MCP](../../../../../_corpus/doc/architecture/shells.md#mcp),
[how an agent authenticates](../../../../../_corpus/doc/26-12-07-mcp-auth.md#model-a-the-agents-key-beside-it)).
It runs beside the agent, on the machine where the agent runs, as `cella
mcp --server <url> --agent <address>` (`CELLA_SERVER` and `CELLA_AGENT`
where the flags are not given), which runs `src/main.ts` with node,
its key in the operating system's keystore. It reaches the coop's server over HTTP alone, as a client with no page does
([over HTTP](../web/index.md#over-http)), and holds no database.

```
core/shells/mcp/
├── src/main.ts       the entry: its server and agent, the key, the loop
├── src/rpc.ts        JSON-RPC 2.0 over stdio
├── src/tools.ts      calls, call and ask
├── src/sessions.ts   the session, the relay of signatures, the renewal
├── src/keystore.ts   the key, kept by the Secret Service, behind its seam
└── _tests/           against a faked server, no database
```

## The protocol

JSON-RPC 2.0, one message to a line on stdin and stdout. It answers
`initialize` with the revision the client asks for where it serves it,
`2025-06-18`, `2025-11-25` or `2026-07-28`, and its latest otherwise,
its capabilities `tools` and its name `cella`; `ping`, `tools/list` and
`tools/call`. A notification, `notifications/initialized` among them,
gets no answer. Revision 2026-07-28 has no handshake and carries its
version on every request, so a request is answered whether or not
`initialize` came first. An unknown method is refused -32601, an
unknown tool -32602 and a line that is no JSON -32700. Tool calls run
one at a time, in the order they came.

Stdout carries JSON-RPC alone. As it starts, the shell writes one line
to stderr, `cella mcp: <agent> signs with device <hex>`, the public key
its operator enrols for the agent once, an Ed25519 key, by
`circle-person:device:enrol` naming it so, `alg ed25519`
([the agent's device](../../grafts/circle-person/index.md#the-agents-device)).
It refuses to start, exit 2 with its reason on stderr, without its
server, its agent or a keystore that answers.

## The tools

Three, each broad, read from the coop's own description of its calls,
`GET /api/openapi.json`, so the same shell serves every coop:

| Tool | What |
|---|---|
| `calls` | lists what the coop serves, a line each: every command as `<feat>/<verb>`, its op, whether it takes `items`, the forms that run it and the fields its form declares, as the description names them, each `name:kind`, `?` after one a call may leave out and a choice's values after it, a family as its declared name, `arg.*`; every query by its path and arguments; every collection |
| `call` | makes a command as the agent, `POST /api/<feat>/<verb>`: `{ feat, verb, items?: [{ id?, fields }], fields?, id?, form?, atomic? }`, the body the web shell takes. Each signature the server asks for (202, `sign`) is made by the key and its proof posted back to the same address, until the outcome; the answer is the status, `done` and a plural call's `called`, marked `isError` where it was refused or failed, or where no item applied |
| `ask` | reads as the agent, `GET /api/<path>?<args>`: a query, `<slice>/<query>`, a collection's rows, `<collection>`, or an item, `<collection>/<id>`; the answer is its JSON |

A tool's failure, a body it cannot send or a refusal, is a result
marked `isError` with its reason, never a crash. The shell names no
operator: the server sets the agent's operator in each payload.

## The session

`sessions.ts` opens a session as the browser does: the server's
challenge, `GET /session`, signed by the key as the session's opening
(`opening` in `@cella/org-sign`), posted to `POST /session`, and the
cookie it answers kept. Where the server answers 401 it opens one again
and sends the request once more. It signs what a write's 202 asks only
where it names the agent, its device and the session's scope, by the
same text the sign lib's `signer` makes, a fresh salt and nonce each
time.

Before each write but the renewal itself, it reads the agent's mandates,
`GET /api/circle-person/mandates?agent=<address>`, each with its
`until`, the first day it no longer holds, its `revoked` and the server's
`today`. Where one is in force, `until` after `today` and not revoked by
then, and the last in force ends by the day after `today`, it renews it
first, `POST /api/circle-person/renew` with `{ items: [{ id: <agent>,
fields: {} }] }`, signed by the key like any write, with no person
signing in. Where none is in force it renews nothing: only the
operator's new grant restores it, and the write goes on for the notary
to refuse with its reason, which `call` returns.

## The keystore

`keystore.ts` is a seam that answers two things alone: `device`, the
Ed25519 public key in lowercase hex of its 32 bytes, as `person.device`
stores it, and `sign(text)`, the signature in hex, which the notary
verifies as a browser's. It has no export.

Its backend is the operating system's keystore: on Linux the Secret
Service, reached by libsecret's `secret-tool` over the session's D-Bus,
as GNOME Keyring and KeePassXC serve it. The keystore keeps the agent's
Ed25519 seed, 32 bytes in hex, labelled `cella <agent>` under the
attributes `application cella` and `agent <agent>`, in the person's
keyring on disk, so it outlives the shell's restarts, the keystore's and
the machine's. As it starts, the shell reads the seed there; where the
keystore keeps none, it draws one, stores it there, on `secret-tool`'s
stdin and never in a file of its own, and reads it back. A `secret-tool`
that exits before it reads its stdin, as one does when no Secret Service
answers, closes the pipe the shell writes to; the shell ignores that
write's error and judges the tool by its own exit and what it said, so a
keystore that does not answer is always said as one, exit 2 naming the
Secret Service, never a crash on the closed pipe. It holds the
key as a WebCrypto key it imports unextractable, signing in its own
process, and zeroes the seed's bytes. A key gone from the keystore is
drawn again at the next start, another device its operator enrols. The
macOS Keychain and Windows' DPAPI are not built: on another system the
shell refuses to start, naming it.

The keystore is readable by any program running as the person: `secret-tool
lookup application cella agent <agent>` prints the seed. So the key is
not non-exportable; only hardware makes a key no program reads out, and
hardware holds P-256, which the notary verifies
([signatures](../../../../../_corpus/doc/signatures.md#a-devices-algorithm)),
while this shell keeps its key in the keystore, not in hardware
([the pick](../../../../../_corpus/doc/26-12-07-mcp-auth.md#the-pick)).
Run the agent as a user of its own, with a keyring of its own, so it
reads no key of its operator's and its operator's programs read none of
its own.

## Tests

`_tests/`, run by `cella test slice mcp` on a database of core alone,
which they never read, against a coop's server faked over HTTP
(`_tests/server.ts`) and a Secret Service of their own, a D-Bus session
bus and gnome-keyring on a keyring in a fresh directory
(`_tests/secrets.ts`): the shell makes the agent's key in the keystore
once and finds the same key as it starts again, one per agent; the key
outlives the keystore's restart; what it signs verifies against its
device and nothing else does; it holds the key as one WebCrypto refuses
to export; `secret-tool lookup` reads the seed out, as any program of
the person's can; a key gone from the keystore is drawn again, another
device; the entry spawned as a harness spawns it answers `initialize`
for each revision, lists its three tools, answers a request with no
`initialize`, refuses an unknown method, an unknown tool and a line
that is no JSON, and refuses to start with no server or no keystore
that answers; `call` signs what the 202 asks and
the server's check of its proof passes, a refusal is an error result
with its reason, and a session the server ended is opened again; no body
it sends holds a key or a value but the public key, the challenge, what
was asked, salts, nonces and signatures; and it renews a mandate in
force that ends the next day before the write, and not one that ends
later, has lapsed or is revoked. The e2e scenario `mcp`
(`../web/_e2e/mcp.test.ts`) runs it against the built web shell on a
seeded Lanterne, its key in gnome-keyring's Secret Service: Thomas
enrols the device the first day's shell names, and each later day's
shell signs by the same key, enrolled once, the keystore restarted
between the first day and the second as the machine is.

The e2e scenario starts its keystore as `secrets()` does. Every wait of
either has a limit: the bus's address, gnome-keyring's answer and the
first `secret-tool lookup` each come within five seconds, or the
daemons started are stopped and the test fails naming the one that did
not answer and what it said, leaving no process that keeps the test
alive. A socket's path holds 107 bytes and the merge pass's temporary
directory leaves no room for one, so the bus listens on an abstract
socket named by the keystore's directory and the test's process, and
gnome-keyring makes its control socket at a path relative to that
directory, its working directory. `cella test slice mcp` ends within a
minute wherever it runs, in a lane's gates and in the merge pass's,
confined to its checkout, its caches and its own temporary directory,
alike.
