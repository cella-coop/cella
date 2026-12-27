+++
title = "account-membership"
updated = 2026-12-22
+++

Members' capital accounts: who holds each, the value of a share, what each
member may draw, and the freeze when a member leaves. Declared by
`account`.

The parent of the members' capital accounts is named by its account role,
`paid-capital`, its code in the jurisdiction's chart from `account.code`
([account roles](../../../../_corpus/doc/architecture/locales.md#account-roles)); `1013` below is France's, Lanterne's.

## Schema

`account_membership` (`server/drivers/pg/`):

- `account_membership.value(day)`: the value of one share on a day, the
  capital clause of the statutes' capital terms governing it in the
  account feat, adopted by the members' motion; NULL before any adopted
  terms state it.
  The graft keeps no share value of its own.
- `account_membership.allowance`: what each member may draw on their account,
  granted in advance, in its `currency`, the coop's base unless it says
  otherwise, its amount in that currency's minor units; the right
  `account.draw` spends.
- A capital account's holder is a member: the only write naming one is
  `account-membership-transaction`'s subscription of a member admitted,
  and the fixture check holds the seed's, so no trigger on the account
  feat's table checks it.
- `account_membership.capital`: each member's shares at the share's value on
  the verdict date, the account holding them (under `1013`), whether it
  is frozen, and their draw limit.
- `account_membership.unfrozen(member)`: whether the member holds a
  capital account not yet frozen, run as its owner, since whoever closed
  the motion may read no colleague's capital; the reaction to an exit
  freezes only when it does.

The app role and the guards role may select.

The graft keeps no link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): an
allowance is a record of its own, a right granted to a member, commented
`'record: …'`, and no row of it only links a member to an account. So
it names its owning circle, `circle`, a foreign key into core's circles
([owning circle](../../../../_corpus/doc/architecture/sql.md)): the
root's, the assembly's, unless the write that makes it names another.

## Commands

None of its own, so no label of its declares `atomic`. Opening a
member's account on admission posts, and so does moving a departing
one's capital to what is owed them, so both are
`account-membership-transaction`'s. Its reactions call the account
feat's plural writes with one item each
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Reactions

- To `membership:member:exclude`: the account feat's `freeze`, called with the one member
  (`account:account:freeze`), freezing every capital account the member
  holds, an effect citing the exclusion in its transaction, its actor
  whoever signed the exclusion, the member who closed the motion that
  excluded them, and citing that motion. A member who holds no capital account is frozen
  nothing, and no write is made.
- To `membership:member:withdraw`: the account feat's `freezeOwn`, called with the one member
  (`account:own:freeze`), the same freeze as the member's own, signed by
  the member who withdrew and citing no motion.

## Guards

- `account_membership.freezes`, on `account:account:freeze`: the holder
  is a member who has left, so no active member's capital is frozen.
- `account_membership.freezes_own`, on `account:own:freeze`: the same,
  and the holder left by their own withdrawal (`exit` is `withdrew`), so
  an excluded member's capital is frozen only through the motion that
  excluded them.

`freezes_own` reads the holder through membership's published query,
and the holder is the member the op names, so the graft declares
`account:own:freeze`'s `holder` a member
(`circle_person.register_unbound`), a member being no end ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)):
core's guard on the power judges `withdraw-membership` over the
account's circle alone.

Each guard's conditions are account-membership's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
list above in that order; each command has its guard, so a rule judges
the commands it names and no guard reads which one it judges. The
guards stay hand-written SQL, the authority, and each `THEN` says its
rule's words, its reason and its fix with the value it read, the
holder's status, never the holder, so a refusal reads the same in the
preview and from the notary. The driver, `server/drivers/pg/rules.ts`,
lists both with the columns their rules read, and
`_tests/conformance.test.ts` (`cella test conformance
account-membership`) holds each guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, refusing and allowing as
`decide` does over generated states, by the same rule and in the same
words ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Tests

`_tests/freeze.test.ts` (`cella test slice account-membership`): the
freeze settles for a member who left, every account they hold frozen
and no other, and is refused for an active member; no trigger on
`membership.member` freezes an account, so an exit alone leaves it
open until the freeze. The member's own freeze, which settles for one
who withdrew and is refused for one excluded, before the exclusion's
freeze or after it, is the capital scenario's (`cella test e2e
capital`).

## Reads

A member's draw limit reads as their capital account does: for the member and for capital's readers (`server/drivers/pg/003-reads.sql`, [the pattern](../../../../_corpus/doc/architecture/sql.md)). `capital` lists each member the same way, filtering its rows by that test, so a page shows a colleague's capital to no one but them and those readers. It reads as its owner, since a share's value is the whole capital's, and is declared so, `audience: shared`, which `cella check feats` holds to that test.

A member's capital and what their page reads back take the addresses
they read and answer one value for each, in their order, null for a
member with no capital, each read in one query; the statutes' capital
clauses, which every member's page shares, are read once for the call.

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: the members through membership's `membership.roster`, the capital accounts through account's `account.accounts` and the share's value through account's `account.adopted`, each reading as its reader. `capital` and `unfrozen` read them as their owner, so they read every member and account, `capital` keeping each row to its readers and `unfrozen` saying only whether there is one; the guards, `freezes` and `freezes_own`, read the holder's membership through `membership.roster` as `cella_guards`, who reads every member, so they need no guard query. `_tests/reads.test.ts` holds that, read whole, a member's capital is there, and a reader in no circle, who is no member, reads no one's.

## Code

Account-membership is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a member's capital, their rights and the statutes' clauses, and its rules |
| `server/ports/` | interfaces | `Holders`, what its reactions need of storage |
| `server/handlers/` | handlers | `frozen` and `frozenOwn`, the reactions to an exit, each handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Holders` port, whether a member holds a capital account not yet frozen; its reads of capital, by the members it is handed, and of holders; and its rules compiled to its guards' SQL |
| `server/api/` | api | its slice and its reactions bound to the pg driver (`writes.ts`); `./api` |
| `client/components/` | components | `Capital`, `Owns` and `Subscribe` |
| `client/api/views/` | app | its extension of the people and accounts collections, which the shell mounts; `./app` |

Its reactions ask the `Holders` port, opened on the connection they are
handed, whether the member holds an account to freeze, and make no write
where they do not ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Adds each member's subscribed capital to the members list, and to their
page their draw limit among its figures, a `Stat` of the overview, and, under Membership, their capital (subscribed, shares, share value, account, open or
frozen); under Joining, the capital an associate
subscribes, at least the statutes' minimum at the share's value, or the
shares they hold; under Membership, what the member owns read back as
sentences from their capital and the statutes' capital terms in force:
their shares, and how capital is repaid to one who leaves; and to the
chart each capital account's holder.

## Lanterne

A share is 50 €, as the capital's terms, the founding rule `m-2021-001/43`, say. The ten members hold 260 shares,
13 000 €, each in their own account from `101301` to `101310`; each may
draw up to 500 €. Paul's `101311` has been frozen since he left.
