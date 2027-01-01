+++
title = "Signatures"
updated = 2026-12-31
+++

# Signatures

Every signed artifact names its binding, and each signed type is
domain-separated ([trust](trust.md#keys-and-addresses)): a signature on one
thing never verifies another. This page lists every signed type and every
digest the log holds, with its domain tag and what binds it. A new signed
type is added here before it is signed anywhere.

## Signed types

| Type | Signer | Tag | Binding | Checked by |
|---|---|---|---|---|
| action | an actor's device, Ed25519 | `cella org 2026-10 write`, the message's first line | the scope, the action's id, the actor, the device's key, the salted request's digest, and a single-use nonce | `cella.submit` before any guard; `cella.verify_log` again |
| action, P-256 | an actor's device, ECDSA over P-256 with SHA-256 | `cella org 2026-12 write p256`, the message's first line | the same as an action's | `cella.submit` before any guard; `cella.verify_log` again |
| action, the scope's | the scope's notary key in office, Ed25519, its public half the action's device | `cella org 2026-12 write scope`, the message's first line | the same as an action's, its actor the scope's own address and its device the key in office; its entry chains it to the log's head, as every entry is | `cella.begin` and `cella.submit`, which accept it only by the key in office and on an action `cella.scope_acts` lists; `cella.verify_log` again, by the key `cella.signer` holds in office at its entry |
| receipt | the scope's notary key in office, Ed25519, named by its id in `cella.signer` | `cella org 2026-10 receipt`, the BLAKE3 derive-key context of the signed hash | its number, the action's id, the actor, the device, the nonce, the request's digest, the member's signature, the payload's digest and the time it arrived, the device's key and the signature each prefixed by its length; the request's salt and the algorithm the device signed in sit beside it, outside the hash, which holds the digest the salt salts and the signature that verifies in that algorithm alone | `cella.verify_log` |
| log entry | the scope's notary key in office, Ed25519, named by its id in `cella.signer` | `cella org 2026-10 log entry`, the BLAKE3 derive-key context of the signed hash | the previous entry's hash, its number, the action's id, the actor, the verdict date, the payload's digest, its receipt's number and hash, and each deciding guard | `cella.verify_log` |
| effect entry | the scope's notary key in office, Ed25519, named by its id in `cella.signer` | `cella org 2026-11 log effect`, the BLAKE3 derive-key context of the signed hash | the previous entry's hash, its number, the action's id, its decision's actor, the verdict date, the payload's digest, the number and hash of the entry it follows, whether it settled or was forgone, and each deciding guard | `cella.verify_log` |
| signed head | the scope's notary key in office, in each algorithm it holds a key in, Ed25519 and ML-DSA-65 (FIPS 204), each signature named by its algorithm and its signer in `cella.signed_head` | `cella org 2026-12 signed head`, the BLAKE3 derive-key context of the signed digest | the scope, the entry's number and the chain's hash at it, every `cella.head_every` entries; kept beside the log, outside every entry's hash | `cella.verify_log`, by the signatures whose algorithms it knows |
| session opening | a member's device, Ed25519 | `cella org 2026-10 session`, the message's first line | the scope, the actor, the device's key and the server's single-use challenge | the shell's server, `opens` in `lib/server/session.ts`, before it keeps a session |
| session opening, P-256 | a member's device, ECDSA over P-256 with SHA-256 | `cella org 2026-12 session p256`, the message's first line | the same as a session opening's | the shell's server, as a session opening's |

### An action

An actor's device signs each attempt as this text, UTF-8, one `name value` line each, every line
ending in a newline:

```text
cella org 2026-10 write
scope lanterne.example
op invoice:invoice:issue
actor julien@lanterne.example
device <the device's public key, 64 lowercase hex digits, or 66 for P-256>
request <SHA-256 of the canonical JSON of {"request": …, "salt": …}, 64 lowercase hex digits>
nonce <16 random bytes, 32 lowercase hex digits>
```

The tag keeps the word `write` and the action's id its line `op`: they
are what a device signs and the log already holds, and a new word would
make every signature made before it fail.

- **scope** is the scope's address, the `cella.scope` setting, so a
  signature verifies in no other scope.
- **request** is what the member asked for, the handler's input, not the
  payload the verdict commits to: the server fills the payload in (an
  invoice's number, a stance's receipt) after the member signed. Its
  canonical JSON is RFC 8785's over integers: keys sorted by their
  UTF-16 code units, as RFC 8785 and a browser order strings, never by
  their UTF-8 bytes, which order a key past U+FFFF apart from one high
  in the Basic Multilingual Plane; no whitespace and integers only;
  bytes travel as hex. The device and the notary write the same bytes,
  which a differential test of the two holds on fuzzed values. It is hashed with a salt, 32 random bytes as hex that
  the device draws for each attempt and sends beside it, as
  `{"request": …, "salt": …}`. The notary keeps the digest in the
  receipt for everyone and the salt beside it for the owner alone: the
  digest hides what the member typed, so no one holding the log can
  confirm a guess of it, and the owner holding the salt can check later
  whether a request is what the member signed (`cella.signed(n,
  request)`). SHA-256 rather than BLAKE3, because browsers sign with
  WebCrypto, which has SHA-256 and no BLAKE3.
- **The payload restates the request** where it says the same thing:
  `submit` refuses a payload holding a field of the request with a
  value of the same JSON kind but another value, a personal value
  compared by the value it marks, so the log cannot say a member asked
  for what they did not sign. A value of another kind under the same
  name, such as the id of the file stored for the file sent, is the
  server's own.
- **nonce** makes the signature count once: the notary refuses an attempt
  whose device and nonce a receipt already holds. A refused attempt rolls
  back, so its nonce is not spent.
- No field may be empty or hold a control character, so no field can
  forge a line.

The signature is checked strictly (`verify_strict`): no weak keys and no
malleable signatures. `apps/org/core/libs/sign/ts` builds and signs the message
in TypeScript; `cella_guards::sign` builds and checks it in Rust.

### An action the scope signs

One kind of action no person signs: the close of a motion at its
deadline, which the scope signs itself ([trust](trust.md#keys-and-addresses)).
The notary signs it, in `cella.begin_as_scope(op, request)`, with the
Ed25519 key of `cella.key_file`, the one that signs its receipts and
entries, as the same lines under a first line of its own:

```text
cella org 2026-12 write scope
scope lanterne.example
op motion:motion:close
actor lanterne.example
device <the key in office's public half, 64 lowercase hex digits>
request <SHA-256 of the canonical JSON of {"request": …, "salt": …}, 64 lowercase hex digits>
nonce <16 random bytes, 32 lowercase hex digits>
```

An action whose actor is the scope's own address is signed under this
line and in Ed25519 alone, so no device's signature verifies as the
scope's and no scope's signature as a device's; the notary draws its
salt and nonce from Postgres's strong random source. Only the notary
builds the message (`cella_guards::sign`), since no device signs as the
scope. Its receipt and entry are signed as any action's, and
`cella.verify_log` checks the scope's signature on the request, then
that its device is the public half of the key `cella.signer` holds in
office at its entry, breaking the log where it is any other.

### A device's algorithm

Every key the notary verifies carries a named algorithm, stored with it
when it is enrolled, and a signature is verified by that name, never by
its key's length. A device's key is Ed25519 or ECDSA over P-256, and
its line in the keyring names which, `person.device.alg`, `ed25519`
or `p256`, as the write that enrols it names it: an enrolment naming
none is refused, naming what it lacks, and a key that is not the
algorithm its line names is refused with it. The scope's own keys name
theirs, `cella.signer.algorithm`: the key in office, which signs
receipts and entries, is Ed25519 for now, and nothing holds a scope's
key to Ed25519 for good. P-256 is what hardware holds: a TPM, the
Secure Enclave and a passkey make a key no program reads out, and most
of them sign only ECDSA over P-256. The notary verifies both alike, in
`cella.submit` and again in `cella.verify_log`.

- **A proof names its algorithm**, `alg`: `p256`, or `ed25519` where
  it names none, so every Ed25519 signer sends what it sent before. The
  notary verifies the signature in the algorithm the proof names, a key
  that is not that algorithm's refused before its signature is checked,
  and the keyring then refuses a write signed in another algorithm than
  its device's line names, naming the line's and saying to sign in it.
  The receipt keeps the algorithm the device signed in,
  `cella.receipt.alg`, and `cella.verify_log` verifies its signature
  by it again.
- **A P-256 write is a signed type of its own.** Its message is an
  action's, line for line, under its own first line, `cella org 2026-12
  write p256`, its device line the key's 66 hex digits, so a signature
  of one type never verifies as the other.
- **The key is a compressed point**, SEC1's 33 bytes: its first byte 2
  or 3, then its x in 32. The notary refuses the uncompressed form, so
  one key has one id.
- **The signature is `r ‖ s`**, 64 bytes in IEEE P1363's form, which
  WebCrypto signs in. A signer whose hardware answers in DER, as WebAuthn
  and a TPM do, unwraps it first. A receipt's hash prefixes the device's
  key and the signature each with its length, so a key or a signature
  of any length hashes without ambiguity.
- **Its `s` is low**, at most half the curve's order: the notary refuses
  a high one, as `verify_strict` refuses a malleable Ed25519 signature,
  so a write has one signature and the log holds the bytes the device
  sent. Whoever holds a signature can lower its `s` to the order less
  `s`, and `@cella/org-sign` does so before it sends one, whatever made
  it.

The operator ruled this format on 23 Dec: each key's algorithm named at
its enrolment and verified by its name, the key compressed, the
signature in P1363 with a high `s` refused, and no scope's address
naming an algorithm, since a scope's key names its algorithm in
`cella.signer`. A key named by its algorithm takes another, such as a
post-quantum one, with no change of format.

### The algorithms a scope accepts

A scope keeps a list of the algorithms it accepts, `cella.accepted`,
each with an optional last day: Ed25519 and P-256 as a scope is made,
neither with one. One list governs both a key's enrolment and a new
write, so a key the scope would refuse to enrol never signs, and a key
enrolled before its algorithm's last day stops signing after it.

- **An enrolment in an algorithm the list does not accept is refused**,
  whichever write enrols the key, a person's own, an agent's, a hire's
  or an invitation taken up: `person.device` refuses the row, naming the
  algorithm and saying to enrol a key in one the scope accepts, and
  listing them. Accepted means on the list, with no last day or one not
  yet past on the write's verdict date, `cella.verdict_date()`, never the
  clock.
- **A new write signed in an algorithm past its last day is refused** by
  the keyring, which the notary calls for every write under the log's
  head lock, with the same reason and fix.
- **An entry already in the log stays valid**, whatever the list later
  says: `cella.verify_log` checks a signature alone, by the algorithm
  its receipt keeps, and a fold replays the log without calling the
  keyring, so a key refused today leaves every entry it signed good.
- **The last day is the last day accepted.** An algorithm given a last
  day is accepted through it and refused from the day after, so members
  have until then to enrol a key in another; an algorithm taken off the
  list is refused at once. The list never leaves a scope accepting none:
  a change that would is refused.

The list names a device's algorithms alone, `ed25519` and `p256`: the
scope's own keys, the key in office and its ML-DSA-65 key that signs
the heads, are the key file's, rotated as [operations](operations.md#keys)
says.

*proposed*: the operator sets the list for one scope, as the database's
owner, by `cella algorithm accept <alg> [--until <day>]` and `cella
algorithm refuse <alg>`, never a member and never a motion, as it turns
a change flag on. The other way is the org's, a policy its assembly
adopts by motion, whose values the notary reads from typed rows. The
operator's is recommended: what a scope can trust a signature in is a
property of the cryptography, not of the org's rules, it must move the
day a curve is found broken, not after a motion's vote, and the last day
gives members their notice. The operator rules which at review.

### A session's opening

A device signs in by signing this text, as an action's, one line each:

```text
cella org 2026-10 session
scope lanterne.example
actor julien@lanterne.example
device <the device's public key, 64 lowercase hex digits, or 66 for P-256>
challenge <the server's challenge>
```

The challenge is the server's: when it expires, two minutes on, 16 random
bytes, and the server's HMAC-SHA256 over both under its session key, so
the server keeps nothing until it is answered. Answered, it is spent: one
signature opens one session. The server checks the device is a
current key of the actor, as the keyring says, verifies the signature in
the algorithm the device's line names, under that algorithm's first
line, and keeps the session in a
cookie it MACs with the same key, naming the actor, the device and when
it ends, fourteen days on; every request checks again that the device is
current, so a revocation ends its sessions. A session lets its holder
read and ask for actions; it signs nothing, and each action is still
signed by the device, in the browser.

### A signed head

Every `cella.head_every` entries (1,000 unset), at each entry whose number
is a multiple of it, the notary signs the chain's head: the hash of the
entry it has reached, which covers every entry beneath it through the
chain. It signs it with the key in office, once in each algorithm that key
holds, Ed25519 and ML-DSA-65, over one digest:

```text
BLAKE3 derive-key "cella org 2026-12 signed head" over
  the scope's address, its length first, as 8 bytes big-endian
  the entry's number, 8 bytes big-endian
  the entry's hash, 32 bytes
```

The scope's address binds it to the scope, and the derive-key context
keeps it from reading as the entry's own signature, which signs the hash
bare. ML-DSA-65 signs under the empty context, the one a FIPS module
approves, hedged, so two signatures of one head differ and both verify.
Each signature is a row of `cella.signed_head`, `(n, alg, key, sig)`,
named by its algorithm, `ed25519` or `ml-dsa-65`, and by its signer; a
signer's keys beside its own Ed25519 key are kept once in
`cella.signer_key`, the first time each signs. Heads sit beside the log,
outside every entry's hash, so they add to it and rewrite nothing: a head
signed later, or in an algorithm added later, changes no entry, and a head
signed in ML-DSA-65 before a curve breaks keeps every entry under it, and
each Ed25519 signature in them, good evidence, the legacy use NIST allows
a classical signature made before its deprecation. A checker checks each
head by the signatures whose algorithms it knows and leaves the others to
one that knows them, so a head in an algorithm a checker lacks never fails
it and never vouches for anything to it.

The ML-DSA-65 key derives from nothing. The key file `cella.key_file`
holds two seeds, 64 bytes: the Ed25519 seed, then the ML-DSA-65 seed that
FIPS 204's key generation takes, each 32 bytes drawn on its own from the
operating system's random source by `cella key init`. Neither derives
from the other, so a break that recovers the Ed25519 key, by an attack on
the curve or the seed itself, learns nothing of the ML-DSA-65 key, and the
heads it signed stand. Both seeds are held as one file, under one
protection: readable by Postgres's user alone, backed up and restored as
one, and rotated together by a new file, never one seed of it, since a
signer's ML-DSA-65 key is kept the first time it signs a head and a key
file holding another for that signer is refused. A key file made before
signed heads holds the Ed25519 seed alone, which the notary refuses;
`cella migrate`, which every deploy runs, adds an ML-DSA-65 seed of its
own to it, keeping the Ed25519 seed and so the signer in office
([operations](operations.md#keys)).

At one head a thousand entries a log holds about 3.4 KB more per thousand
entries, some 33 MB per ten million, where every entry signed in ML-DSA-65
would hold 3.3 KB more each. ML-DSA-65 is the default current guidance
gives; ML-DSA-87, which CNSA 2.0 asks of national security systems, would
cost a head 4.6 KB in place of 3.3.

The notary signs and verifies ML-DSA-65 with aws-lc-rs over AWS-LC, built
from source into the extension, its symbols prefixed so none clash with
the OpenSSL Postgres loads. AWS-LC's FIPS module holds FIPS 140-3
certificates, one build feature away, though whether ML-DSA is on them is
not yet checked; it is in the tree already, under rustls, and its ML-DSA
is stable from 1.18. libcrux-ml-dsa, whose arithmetic is formally
verified, is at 0.0.13; `core/libs/crypto`'s fips204 states no audit.

### A receipt and an entry

`submit` signs the receipt once the action's guards accept, then the
entry, which names the receipt by number and hash, so a verdict cannot be
moved to another receipt and a receipt cannot be moved to another action.
The receipt's time orders nothing; receipt numbers order stances.

An effect, what a decision carries or what reacts to it, has no receipt
and no member's signature: its entry names, in a receipt's place, the
entry it follows by number and hash, an earlier entry of the same write,
so an effect cannot be moved to another decision, and is hashed under a
context of its own, so it never reads as a decision's entry. One member's signature
is one decision, and its effects cite it
([the notary](../../apps/org/core/notary/index.md#effects)).

## Digests

| Digest | Function | Tag | Over |
|---|---|---|---|
| payload | BLAKE3 derive-key | `cella org 2026-10 log payload` | the canonical JSON of the payload as the log keeps it, each personal value replaced by its commitment |
| request | SHA-256 | none: the action message's tag separates it | the canonical JSON of `{"request": …, "salt": …}`, a fresh salt each attempt |
| personal commitment | BLAKE3 derive-key | `cella org 2026-10 personal commitment` | a fresh 32-byte salt, then the value's canonical JSON; kept in the logged payload as `{"$commit": hex}` |
| guard text | BLAKE3 derive-key | `cella org 2026-10 rule text`, the tag it took before guards were named, so the digests the log holds keep verifying | a guard's definition, as `pg_get_functiondef` gives it |
| invitation link | SHA-256 | none: it names a secret no other digest takes | the 32 random bytes an inviter's browser draws, which only the link holds; `membership.link` keeps the digest, and taking the invitation up shows the secret |
| vault wrap id | BLAKE3 derive-key | `cella org 2026-11 vault wrap id` | a vault wrap key, never the key file's bytes; each vault key names the wrap key that sealed it by it (`vault.key.wrap`), and a backup's manifest names each key file's |
| content | BLAKE3, plain | none: it names content, as `b3sum` computes it | a document version's canonical form: its block tree as RFC 8785 JSON, computed from its Loro snapshot ([trust](trust.md#what-a-motion-adopts)) |

## Keys derived and sealed

| Key | Derived by | Tag | From |
|---|---|---|---|
| vault wrap key | BLAKE3 derive-key | `cella org 2026-10 vault key` | the vault's own 32 random bytes, `cella.vault_key_file`, apart from the notary's seed; it seals each vault key |
| vault key | 32 random bytes, Postgres's `pg_strong_random` | none | one per subject, retention class and year; seals that subject's values |

Both seal with XChaCha20-Poly1305 under a random 24-byte nonce, bound
as associated data to the row they sit in: a key to its subject, class
and year, a value to its commitment, subject, class, year and field, so
a sealed value moved to another row does not open.

## Keys that sign nothing real

Lanterne's fixture devices hold keys derived from their address and label
(`fixture` in `@cella/org-sign`, tagged `cella fixture device key,
test-only, never a member's`). Anyone can compute them; they exist so
that the seed and the tests hold the same keys, and are never enrolled
for a real member. The dev server's sign-in page offers the fixture
members, and the browser derives the key of the one picked and signs
with it as with any device; the server signs with none, in dev mode or
not.

## Not yet signed

- Confluent actions in signed batches, which come with the offline queue
  at rung 2; each action is signed and received on its own until then.
- Thresholds as signed policy, guardian shares and recovery are not built.
- At rung 5 a receipt or an entry shown to another scope will also name
  its audience.
