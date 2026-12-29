+++
title = "How an agent authenticates to the MCP shell: a research memo, 12 December"
updated = 2026-12-18
+++

# How an agent authenticates to the MCP shell

> A research memo for the dash decision on the agent's key
> (`cella-mcp-agent-key`), answering the operator's question of 7 Dec:
> "is there an existing standard for MCP auth?" It weighs three models
> against [trust](trust.md) and [agents](architecture/agents.md), and
> proposes a docs diff it does not apply. Its reviewable page is
> [26-12-07-mcp-auth.html](26-12-07-mcp-auth.html), beside it.

**In short.** Yes, there is a standard: MCP's authorization is OAuth 2.1,
the MCP server a resource server, and it covers HTTP only; a local stdio
server takes its credentials from the environment. But every standard
in it, bearer tokens and DPoP alike, says **who calls**, never **what was
asked for**: none signs a request's body. Cella's log holds an entry
only where its actor's key signed the request. So OAuth can carry an
agent's calls and can never replace its signature. The recommendation
is to keep the agent's key with the agent (model A) now, add an OAuth
endpoint in front of the same key later (model B), and never hold an
agent's key on the server (model C).

```mermaid
flowchart LR
  subgraph std["What the standards give"]
    T["access token<br/>(bearer or DPoP)"] --> W["who calls,<br/>for which server,<br/>until when"]
  end
  subgraph cella["What the notary needs"]
    S["Ed25519 signature<br/>of the actor's device"] --> E["what was asked:<br/>scope, op, actor,<br/>request digest, nonce"]
  end
  W -. "never" .-> E
```

## The pick

The operator picked A, refined, on 16 Dec 2026 ("yes, send it"), having
asked whether a persistent key is best practice: the anti-pattern is a
persistent bearer secret, not a persistent key.

1. **The agent's key is kept in the operating system's keystore**, the
   Secret Service, the macOS Keychain or Windows' DPAPI, never in a
   plain file, and the server never holds it. The keystore is readable
   by any program running as the person, so the key is not
   non-exportable: only hardware makes a key that cannot be read out,
   and hardware holds P-256, which the notary does not verify yet
   (corrected and ruled on 18 Dec 2026). The notary verifying P-256, so
   a TPM, a Secure Enclave or a passkey holds a person's or an agent's
   key, is a stream of its own, held after the refactor.
2. **Its authority is a short-lived mandate.** Its operator grants it,
   scoped and with an end, as a support mandate is time-limited; it is
   renewed silently by proof of possession of the key, with no person
   signing in again, and revoked at once by its operator or a motion.
3. **Every write is signed by that key**, as a person's is.
4. **B follows when a hosted client needs it**: OAuth 2.1 with tokens
   bound to the key by DPoP, as MCP's authorization builds on.
5. **Never C.**

The pick replaces the end date on a key's enrolment that the
[recommendation](#recommendation) proposes: the key stays, and what
ends is the mandate. The [docs diff](#the-docs-diff-proposed) lands
with the MCP shell's change, read with this pick.

## What the standards say

The current MCP revision is **2026-07-28**
([versioning](https://modelcontextprotocol.io/specification/versioning)).

| Claim | Where it is said |
|---|---|
| Authorization is optional; an HTTP transport SHOULD follow the spec; a stdio one SHOULD NOT, and "instead retrieve credentials from the environment" | [authorization, Protocol Requirements](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) |
| The MCP server is an OAuth 2.1 resource server; the client an OAuth client "on behalf of resource owners"; the authorization server may be hosted with it | [authorization, Roles](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) |
| Servers MUST publish Protected Resource Metadata (RFC 9728); clients MUST send `resource` (RFC 8707) and servers MUST check the token's audience | [authorization, Overview, Resource Parameter, Token Handling](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) |
| Client ID Metadata Documents SHOULD be supported; Dynamic Client Registration is deprecated in this revision | [changelog, Deprecated 4](https://modelcontextprotocol.io/specification/2026-07-28/changelog) |
| Clients MUST validate `iss` (RFC 9207); credentials are keyed by issuer | [changelog, Minor 7 and 9](https://modelcontextprotocol.io/specification/2026-07-28/changelog) |
| Tokens go `Authorization: Bearer` on every request; a token is never passed through to another API | [authorization, Token Requirements](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization); [security considerations](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations) |
| Scopes are challenged per operation (`insufficient_scope`) and stepped up | [authorization, Scope Challenge Handling](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) |
| Protocol sessions and the handshake are gone: every request carries its version and capabilities; the client SHOULD identify itself on each | [changelog, Major 1 and 2](https://modelcontextprotocol.io/specification/2026-07-28/changelog) |
| A server asks the client for more by returning `input_required` and the client retries (MRTR), which replaces server-initiated requests | [changelog, Major 7](https://modelcontextprotocol.io/specification/2026-07-28/changelog) |

The optional authorization extensions
([ext-auth](https://github.com/modelcontextprotocol/ext-auth)):

| Extension | State | What it adds | For cella |
|---|---|---|---|
| OAuth client credentials | stable | a machine client authenticates itself, `private_key_jwt` (RFC 7523) recommended | an agent as its own OAuth client, by its key |
| Enterprise-managed authorization | stable | an enterprise IdP's assertion exchanged (RFC 8693) for the MCP server's token | none: a coop's members are its own, no outside IdP |
| DPoP (RFC 9449) | experimental | tokens bound to the client's key; the proof binds method and URI, and by its own words "not … the request body" | binds a token to the agent's key; signs no command |
| Workload identity federation | experimental | a workload's platform-issued grant instead of a client id | an inside agent's runner, later |

Beyond MCP, for an agent acting for a person:

| Standard | What it says | For cella |
|---|---|---|
| Token exchange, RFC 8693 §4.1, §4.4 | `act` names the actor acting for the token's subject; `may_act` who may | inspiration for "who acted for whom": cella's entry names the agent as actor and its operator beside it, the other way round |
| Rich authorization requests, RFC 9396 | structured `authorization_details` in place of scope strings | how a remote token could name its scope; never its mandates (below) |
| HTTP message signatures, RFC 9421 | signs chosen request components, a body digest among them | the closest standard to cella's action signature; cella's own text is already domain-separated ([signatures](signatures.md#an-action)) |
| EdDSA in JOSE, RFC 8037 | Ed25519 as a JWS algorithm | a DPoP proof can be made by the agent's own Ed25519 key |

## The gap: a token authorizes, a signature commits

Trust's property is that **the server holds no member's key**: a
breached server can refuse, delay or misreport, but cannot make a member
sign ([keys and addresses](trust.md#keys-and-addresses)). A token is a
bearer's permission the server itself issued; whoever holds the server
can mint one. So a model is judged by one question first: **who can
sign as the agent?**

## Model A: the agent's key, beside it

`cella mcp` is a stdio MCP server run beside the agent, on the machine
where the agent runs, holding the agent's Ed25519 key. It signs in and
signs each write exactly as a page-less client does today: `POST
/api/<feat>/<verb>`, answered with what to sign, signed, posted back
([keys and addresses](trust.md#keys-and-addresses)). This is today's pick.

```mermaid
sequenceDiagram
  participant M as Model and its MCP client
  participant L as cella mcp (stdio, holds the agent's key)
  participant S as Coop server
  participant N as Notary
  M->>L: tools/call expense_submit
  L->>S: POST /api/expense/submit (session opened by the key)
  S-->>L: what to sign
  L->>L: sign with the agent's key
  L->>S: proof
  S->>N: submit: signature, operator, mandates, human-only rules
  N-->>L: Settled or Refused, its reason and fix
  L-->>M: result
```

| Threat | Model A |
|---|---|
| The server is taken | signs nothing as the agent; as today for members |
| The agent's machine is taken | signs as that agent, within its operator and mandates, until revoked |
| Revocation | its operator, or a motion, revokes the key: ordered, read under the head lock, so the next write is refused |
| Time limit | none today; proposed: the key's enrolment carries an end date |
| Human-only commands | refused by the notary (`circle_person.human`) whatever the key |
| Prompt injection | signs what the model asks within its mandates; the human-only rules and the preview bound it |
| Cost | `cella mcp` must run where the agent runs; a hosted MCP client with no local process cannot write |

## Model B: a remote endpoint, the agent's key still signs

The coop's server serves `/mcp` as an OAuth 2.1 resource server, as the
standard says; the agent is its own OAuth client by its key
(`private_key_jwt`, client credentials), its token sender-bound to the
same key (DPoP, EdDSA), its audience the coop (RFC 8707). Every write
still carries the cella signature of that key, as a tool argument the
server checks before `submit`. Standard OAuth carries the call; cella's
signature carries the command.

```mermaid
sequenceDiagram
  participant C as Agent (holds its key)
  participant A as Coop's authorization server
  participant S as Coop's /mcp
  participant N as Notary
  C->>A: token request, private_key_jwt + DPoP (agent key)
  A-->>C: short-lived token, aud = coop, bound to the key
  C->>S: tools/call + DPoP proof + cella signature of the request
  S->>N: submit with the signature
  N-->>C: Settled or Refused
```

Without a client that signs, B falls back to a link: the server answers
`input_required` with a URL where the operator signs in their browser,
and the entry is then the operator's, not the agent's.

| Threat | Model B |
|---|---|
| The server is taken | mints tokens, but signs no command as the agent: the signature is still the agent's |
| The agent's machine is taken | as A, plus its live token, which is bound to the same key |
| Revocation | key revoked as in A; tokens die with it, being bound to it, and are short-lived |
| Time limit | the key's end date, as A; a token's expiry is only a cache of it |
| Human-only commands | refused by the notary, as A |
| Cost | an authorization server in core; DPoP's proof registered as a signed type; still no off-the-shelf client signs, so a generic hosted client reads and drafts but writes only by the operator's link |

## Model C: the server holds each agent's key

The server keeps a sealed Ed25519 key per agent and signs that agent's
writes for any client holding a valid OAuth token, consented once by the
operator. Any standard MCP client works, hosted ones included.

```mermaid
flowchart LR
  C["any MCP client"] -- "bearer token" --> S["coop server<br/>holds every agent's key"]
  S -- "signs as the agent" --> N["notary"]
  X["attacker on the server"] -. "signs as every agent" .-> N
```

| Threat | Model C |
|---|---|
| The server is taken | signs as **every** agent, within their mandates and operators, and the log cannot tell a forged entry from a real one |
| The agent's machine is taken | its token, until it expires or is revoked |
| Revocation | token revocation needs introspection or a short lifetime; a taken server ignores both |
| Time limit | the token's expiry |
| Human-only commands | still refused to every agent: they bound a breach's worst case |
| Cost | rewrites trust's central claim: "the server holds no member's key" becomes "no person's key"; an inside agent's key (Scribe) would live here anyway |

A variant softens it: each agent entry cites a grant its operator signed
on their own device, naming the agent, its scope and an end date, so a
taken server signs only within grants in force. It is B's guarantee
bought back with C's key on the server.

## Side by side

| | A: key beside the agent | B: remote, key still the agent's | C: key on the server |
|---|---|---|---|
| trust.md | unchanged | unchanged | amended |
| A taken server signs as an agent | no | no | yes, every agent |
| A hosted MCP client writes | no | by the operator's link | yes |
| New in core | an end date on agent keys | A, plus an authorization server and DPoP | A's end date, plus a key vault and an authorization server |
| Built on | today's `/api` signing flow | the MCP authorization standard and its extensions | the MCP authorization standard |

## Who acted for whom

The key names **the agent** alone. The operator and the mandate are
**never carried in the key or a token**: the notary reads them on the
verdict date, as it reads every person's authority, and the entry names
them.

```mermaid
flowchart TB
  K["agent's key<br/>device line"] --> E["entry"]
  O["circle_person.operator<br/>read on the verdict date"] --> E
  P["mandate in force<br/>read on the verdict date"] --> E
  E --> L["log: actor = agent,<br/>payload operator = its operator,<br/>op and power"]
```

| Who | Where it is said | Built |
|---|---|---|
| The agent | the entry's actor and device: its own key | on the agents stream, #2, not yet landed |
| Its operator | `operator` in the payload, refused naming none or another | #2, every op by #4, not yet landed |
| The mandate | derived from the log at the verdict date, as for anyone | on main |

An OAuth scope frozen into a token is authority cached off the log: it
outlives a mandate revoked by motion until the token expires. So a token,
in B, names only the agent and the coop; the architecture's "each agent's
token, scoped to its mandates" should say so (the diff below). RFC 8693's
`act` is the same idea seen from the other side: there the subject is the
person and `act` the agent; in cella the actor is the agent and the
operator stands beside it.

## The three related items

| Item | Where it stands | Decide with this? |
|---|---|---|
| `cella-agent-operator` | answered by the operator's approval of v94: an operator is a person, a role or a circle, built on the agents stream (#2, #4), awaiting its landing | no: clear it from the dash as settled |
| `cella-human-only-commands` | ruled 7 Dec ~20:40 CET: "this should be a userland question, all set by coop policy"; built as the coop's rules on the agents stream (#3), awaiting its landing | no: clear it as settled |
| `cella-support-mandate` | support people are named outside **people**, signing with their own device keys in the browser, so A's model already covers how they sign; the mandate's scope and end are built by this stream's second change: one role in one circle, until a day at most 30 days on, granted and ended by motion ([support mandates](../../apps/org/core/grafts/circle-person/index.md#support-mandates)) | no: decided after, as its own item |

## Recommendation

**A now, B when a remote client needs it, never C.** A and B keep the one
property cella's log rests on, and differ only in transport: B is A's
signer behind the standard's OAuth endpoint. Add to both an end date on
every agent key, so an agent's authority expires as a support mandate's
does. An inside agent (the `agent` feat's runner, Scribe) runs as its own
process with its own key file, outside the app and Postgres; workload
identity federation is the standard to watch for it.

## The docs diff, proposed

Not applied; each hunk lands with the change that builds it.

Applied by the MCP shell's change, 17 Dec, as [the pick](#the-pick) reads it.

```diff
--- trust.md, Keys and addresses
-  cookie. The server holds no member's key.
+  cookie. The server holds no member's key, and no agent's.
+- **An agent signs as a person does**, with its own device key, held
+  where the agent runs (`cella mcp`), never by the server. Its
+  operator enrols the key with an end date; past it the key signs
+  nothing, and its operator or a motion revokes it sooner.
```

```diff
--- architecture.md, Every agent has an operator
 An agent cannot exist without one, and holds no more than its operator
-gives it: …
+gives it: … Its key is enrolled by its operator with an end date, no
+later than the coop's rule allows, and is revoked by its operator or a
+motion; a revocation is seen by the next write.
```

```diff
--- architecture.md, Shells, MCP
-| As itself | Each agent signs in with its own key, and the notary checks its mandates and its operator. |
+| As itself | Each agent signs in and signs every write with its own key, and the notary checks its mandates and its operator. |
+| Transport | stdio: `cella mcp` runs beside the agent and holds its key, as MCP has a stdio server take its credentials from its environment. Remote, later: an OAuth 2.1 resource server whose token names only the agent and the coop, bound to the agent's key; every write still carries that key's signature. |
 …
-└── tokens.ts           each agent's token, scoped to its mandates
+└── sessions.ts         each agent's session, opened by its key; its mandates read by the notary at each verdict
```

```diff
--- architecture.md, Shells, REST
-| Tokens | Each token is scoped by a circle mandate. |
+| Tokens | A token names its holder and the coop; what it may do is the holder's mandates on the verdict date, and every write is signed by the holder's key. |
```

## The decide item

Replaces `cella-mcp-agent-key`. The laptop session places it on the dash.

**Question**: How does an agent authenticate to cella's MCP shell, and
who holds its key?

```json
[
  {
    "label": "The agent's own key, beside it; a remote endpoint later (my pick)",
    "tradeoffs": "Keeps trust.md whole: a taken server signs nothing as an agent. Agent keys get an end date. Needs cella mcp where the agent runs; a hosted MCP client cannot write until the remote endpoint (OAuth with the same key) is built.",
    "prompt": "Pick A then B: cella mcp is a stdio server beside the agent holding its key, every agent key enrolled by its operator with an end date; later the coop serves /mcp by MCP's OAuth with tokens bound to the agent's key, every write still signed by it; the server never holds an agent's key. Apply the memo's docs diff with #5."
  },
  {
    "label": "Remote endpoint now, the agent's key still signs",
    "tradeoffs": "MCP's standard OAuth from the start, trust.md whole. Costs an authorization server and DPoP in core before any client signs; generic hosted clients still write only through the operator's link.",
    "prompt": "Pick B: build #5 as an OAuth 2.1 resource server at /mcp, agents as client-credentials clients by private_key_jwt with DPoP-bound tokens, every write carrying the agent key's cella signature; no stdio server."
  },
  {
    "label": "The server holds each agent's key behind OAuth",
    "tradeoffs": "Any MCP client works, hosted ones included. A taken server signs as every agent, and the log cannot tell; trust.md's 'the server holds no member's key' is amended. Human-only rules still refuse every agent.",
    "prompt": "Pick C: the server keeps a sealed key per agent and signs for any client with a valid OAuth token its operator consented to; amend trust.md to say the server holds agents' keys, never a person's."
  }
]
```

## Sources

- MCP [versioning](https://modelcontextprotocol.io/specification/versioning),
  [authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization),
  [security considerations](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations)
  and [changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog), revision 2026-07-28, read 12 Dec 2026.
- MCP [authorization extensions](https://github.com/modelcontextprotocol/ext-auth):
  `stable/oauth-client-credentials`, `stable/enterprise-managed-authorization`,
  `experimental/dpop`, `experimental/workload-identity-federation`.
- [RFC 8693](https://www.rfc-editor.org/rfc/rfc8693) token exchange,
  [RFC 9449](https://www.rfc-editor.org/rfc/rfc9449) DPoP,
  [RFC 9421](https://www.rfc-editor.org/rfc/rfc9421) HTTP message signatures,
  [RFC 9396](https://www.rfc-editor.org/rfc/rfc9396) rich authorization requests,
  [RFC 8037](https://www.rfc-editor.org/rfc/rfc8037) EdDSA in JOSE,
  [RFC 7523](https://www.rfc-editor.org/rfc/rfc7523) JWT client authentication.
- Cella: [trust](trust.md), [signatures](signatures.md),
  [agents](architecture/agents.md), and the stream
  `26-11-30-one-cella-cli-an-mcp-shell-and-agents-that-act-as-people-with-operators`,
  changes #2 to #6.
