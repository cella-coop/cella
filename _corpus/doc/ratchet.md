+++
title = "Ratchet"
updated = 2027-01-01
+++

# Ratchet

Cella starts simple and only ever tightens. The first customers are small
orgs of five to ten members, hosted by us, online and unfederated. Each
rung adds a guarantee without undoing the one before, towards full
decentralisation and zero trust.

| Rung | Adds | Guarantees |
|---|---|---|
| 1 · Pilot | hosted, online; double-entry books; an audit log; democratic roles; members sign on their devices | every decision traces to who signed it; nobody rewrites history quietly; outsiders cannot forge a vote |
| 2 · Offline | queued confluent writes, budget shares and device series; guards for late writes | members keep working without signal |
| 3 · Books of record | VAT, statutory exports such as France's FEC, e-invoicing through an approved platform | cella replaces the accounting tool instead of feeding it |
| 4 · Native client | signing in an app the host does not serve | the host cannot forge a vote |
| 5 · Federation | signed events between orgs, sign-in across servers, joint scopes | orgs can trust each other's records |
| 6 · Witnesses | peers cosign log heads; an org can move host without losing a write | no single host can rewrite a log or hold an org hostage |
| 7 · Local-first | clients take over the confluent and bounded writes | zero trust: the server becomes one more peer |

## The pawls

A rung holds only if the design keeps the catches later rungs need. They
cost little now and a rewrite later, so rung 1 keeps all of them:

- a label on every write, in the type;
- a hash-chained audit log of every accepted write, with a deterministic fold:
  the log folded into an empty database rebuilds the scope's non-personal
  state exactly, in memory its length never grows, each action's fold
  versioned as a guard is, and from a checkpoint's state hash as well as
  from the first entry; a test folds Lanterne's year to prove it, and a
  generated scope of ten million entries to prove it scales, which a run
  on the box did on 14 Nov 2026 ([tests](architecture/sql.md#tests))
  ([trust](trust.md#one-server));
- member device keys;
- personal data out of the log, behind single-use salted commitments;
- double-entry books;
- stable addresses and a server key per scope;
- guards as primitives in a pure Rust crate behind one declared SQL surface,
  composed in a declared SQL subset, each guard's text and version in the log,
  and a conformance suite any engine can run ([trust](trust.md#guards)).

## Confidential hosting

Beside the rungs runs one track that changes nothing in cella itself: a
scope's host, us included, cannot read it, and the org can verify
that. The guarantee sits beside rung 4's, the host cannot forge a vote,
and short of rung 7's, since the server still holds the scope's state.
It asks for five pawls that rung 1 does not yet keep, each standing
where [trust](trust.md#current-limits) names a limit until it holds:

- one reproducible Nix image per release of a scope's server, its hash
  published;
- no operator holding standing access to a scope, and any access
  witnessed in its log; today the host's operator holds the database,
  as the limit "The host sets the reader" says;
- backups that leave the host encrypted to a key the org holds; today
  a backup carries its keys unencrypted, as the limit "A backup carries
  its keys" says;
- a scope's secrets released at boot, never baked into its image;
- an upgrade as the org's decision, even while the host enacts it by
  hand.

Its steps are taken when an opportunity comes, such as a host change,
the move off bacillus or the witnesses rung, and not before:

1. Scopes are hosted on bare metal that runs confidential VMs with
   attestation, on whatever hardware its host offers: AMD SEV-SNP, Intel
   TDX or ARM CCA, confirmed with the provider before renting. Which one
   a scope rents is the host's choice at the move; Hetzner is not yet
   verified for any of them.
2. Each scope runs as a confidential VM booting a verified, read-only
   image with no admin shell. Its technology sits behind one port, with
   a driver for each, as cella's ports and drivers are, so a scope moves
   from one to another with no change above the port.
3. Its disk key is released only after attestation, which the key
   broker verifies through that port, by a broker the host does not run:
   another org, a civitas witness, or a key split with the org.
4. Upgrades follow an upgrade policy the org adopts by motion: a
   channel, stable or nightly; the signatures it requires, the
   publisher's and independent rebuilders' of the reproducible build; an
   objection window; no downgrade; always revocable. The broker reads the
   policy's values, so an approved image unlocks unattended on an upgrade
   or a crash.
5. Releases go into a public, append-only release log countersigned by
   the rebuilders, which rides on rung 6's witnesses.

## Rung 1

Each feat's `feat.toml` names its rung. The pilot runs one write of each kind
end to end: edit a document together (confluent), issue an invoice numbered
by the server (bounded; device series wait for rung 2), and admit a member by
vote (ordered).

Not in the pilot: the offline queue, statutory exports, the native client,
federation, Merkle proofs for peers and end-to-end encryption. Nor is
folding confluent writes in parallel, which their labels allow, or
witnesses; nothing the fold builds now precludes any of them: a scope
grows to tens of thousands of members over decades, about ten million
entries, and a federation grows by adding scopes.

## Moving a notary

The notary is the scope's database, so moving it is moving the database to
another host: state, log, guards and the scope's key together. It arrives
at rung 6, when peers cosign log heads and a move can be shown to lose no
write. Its governance write, the scope's decision to move, belongs to the
feat that holds the scope's hosts and peers, which arrives with
federation at rung 5; until then the host moves a database as an operator,
outside the log.
