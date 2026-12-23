+++
title = "Sign"
updated = 2026-12-23
+++

The client side of a write's signature (`@cella/org-sign`): what a
member's device runs to sign each write it asks for, with WebCrypto alone,
Ed25519, ECDSA over P-256 and SHA-256, so the same code signs in a browser and in Node. The
message and its binding are in [signatures](../../../../../_corpus/doc/signatures.md);
`cella.submit` checks it with `cella_guards::sign`.

- `plain(request)`: the request as the notary reads it, bytes as hex,
  undefined fields dropped, integers only.
- `canonical`, `digest(request, salt)`: canonical JSON, keys sorted by
  their UTF-16 code units and no whitespace, the bytes
  `cella_guards::log::canonical` writes, which a differential test of
  the two holds on fuzzed values, and the SHA-256 in hex of `{"request", "salt"}`, which
  hides the request from anyone holding the digest.
- `message`: the exact text a device signs, under the first line of the
  algorithm it names, `alg`, Ed25519 where it names none.
- `generate(address, alg)`: a fresh device key, `ed25519` by default
  or `p256`, its private half not exportable. A `Device` names its
  algorithm; a P-256 key is its compressed point in hex, 66 digits
  ([a device's algorithm](../../../../../_corpus/doc/signatures.md#a-devices-algorithm)).
- `lowered(sig)`: a P-256 signature, `r ‖ s` in 64 bytes, with its `s`
  low, as the notary takes it; the signer lowers every one it makes.
- `signer(scope, actor, device)`: a `Signer`, `(op, request) → Proof`,
  signing with a fresh 32-byte salt and 16-byte nonce each write. `Proof`
  is `{ device, salt, nonce, sig }` in hex, and `alg: 'p256'` for a
  P-256 device, the algorithm the notary checks the key is on.
- `opening`, `open(scope, actor, device, challenge)`: the text a device
  signs to open a session, and its signature in hex
  ([signatures](../../../../../_corpus/doc/signatures.md#a-sessions-opening));
  `verify(key, text, sig, alg)`, whether a signature in hex is the
  device's, in the algorithm its line in the keyring names, never read
  off its key's length, which the server checks a sign-in with; an
  opening names that algorithm too.
- `random()`, `sha256(hex)`: 32 random bytes in hex, and the SHA-256 in
  hex of the bytes a hex string holds, as an invitation's link and its
  digest are drawn.
- `fixture(address, label, alg)`: TEST-ONLY. A fixture device's key, derived
  from its address and label so the seed and the tests hold the same key;
  anyone can derive it, so it is never enrolled for a real member.

A handler's `Deps` carries a `Signer`: on a member's device it signs on
the spot; on the shell's server it asks the browser, which signs with this
package and the device it keeps, and returns the proof that came back.
`write` in `@cella/org-db` signs before the transaction opens and hands
the request and its proof to `cella.submit`.
