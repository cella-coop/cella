+++
title = "Agents"
updated = 2026-12-28
+++

# Agents

## An agent is a user

An agent fits the normal user model and is told apart: a core person of
kind `agent`, with its own key, badged wherever it appears. It is never
a slice, a plugin or a graft.

| | |
|---|---|
| Served api | It acts through the served api under its own identity, like any user. |
| Rules | They are enforced twice, as for anyone, with the same reason and fix. |
| Dry runs | Decide previews a change before it acts. |
| Plural calls | With `atomic`, as for anyone. |
| Reads | Row-level security holds, so what reaches a model provider is limited by design, and the vault's personal data never leaves. |
| The log | Every entry names the agent, its actor, and its operator, `operator` in its payload. |

## Every agent has an operator

An agent cannot exist without one, and holds no more than its operator
gives it: a power it uses by a mandate passes only where its operator
gives that power too, as below, and a right every person holds is its
own, as it is anyone's. A vote and an action carrying out a motion are
bounded the same way, though no mandate grants either: an agent votes
only where its operator votes on the motion itself, a person on its
roll, a role whose seats its procedure calls, the motion's own circle;
and it carries out a motion only where its operator answers in the
motion's circle, a person seated there, a role of it, the circle itself
([motion](../../../apps/org/feats/motion/index.md#guards)). Every entry an
agent makes names its operator, whatever its command, a power or none,
and core's agent check on every command refuses one naming none or
another than its own
([circle-person](../../../apps/org/core/grafts/circle-person/index.md#agents)).

An agent writes only under **the agent's mandate**, its operator's
grant of authority to act at all, short-lived. Whoever answers for its
operator grants it for one to seven whole days, over one circle's
records or the whole coop's; the agent renews it before it ends, signed
by its own key, with no person signing in; and whoever answers for its
operator revokes it, the agent's next write seeing it. Its key has no
end date: what ends is the mandate. Core's agent check refuses every
command of an agent holding none in force on the verdict date, its
renewal among them, so a mandate past its end or revoked is renewed by
no one and only a new grant restores it; and a mandate scoped to a
circle refuses a power held by a mandate over another circle's records,
while a right reaches past it. It grants no power: an agent's powers are
still its seats' and rights', bounded by its operator's
([circle-person](../../../apps/org/core/grafts/circle-person/index.md#the-agents-mandate)).

| Operator | Who answers on a day | What the agent may hold | A typical agent |
|---|---|---|---|
| a person | that person | a subset of the person's own powers, delegated, never more | a member's personal assistant |
| a role | whoever holds the role's tenure that day, so succession is automatic | the role's mandates, or fewer | Scribe, operated by the secretary role |
| a circle | the circle, together; any seat can pause it | mandates the circle grants by motion | a finance circle's bookkeeping agent |

## Human-only commands

Some decisions are people's alone, and which is the coop's to say,
never cella's: a rule its assembly adopts by motion, as every policy is
([policies](policies.md)), marks the commands only a person makes, each
by its id, and the notary refuses an agent there. Cella hardcodes none,
and no command declares it.

```text
Only a person, never an agent, makes a payment: {human_only: bill:bill:pay, expense:expense:reimburse, payslip:run:pay, transaction:transaction:pay}
```

- **Which**: the commands the coop's human-only rules in force mark; a
  coop that adopted none lists none. A rule may name a command of a
  feat not yet installed, which it holds once the feat is.
- **Copied at adoption**: core copies each command into its own rows,
  `circle.human_only`, as the rule is adopted, and revokes them as it
  ends or is replaced; the guard reads those rows, never the wording
  ([circle-policy](../../../apps/org/core/grafts/circle-policy/index.md#human-only-commands)).
- **Refused**: core's guard on every command, a power or none,
  `circle_person.human`, refuses an agent's entry for one a rule in force
  on the verdict date marks, naming the rule and what would fix it, a
  person making it or a motion ending the rule; the preview says the
  same before it is made
  ([circle-person](../../../apps/org/core/grafts/circle-person/index.md#human-only-commands)).
- **Started from a template**: a new coop's rules come from the template
  it adopts in one motion ([templates](policies.md#templates)); every template the
  generator builds carries five, each a default of the form, naming its
  votes, approvals, payments, employment and membership, which a coop
  leaves by motion as it leaves any default. Lanterne's founding motion
  takes the same five.
- **Why**: a coop keeps agents out of the AI Act's high-risk areas and
  the automated decisions of GDPR Article 22 by saying so here.

## Where agents run

Outside is the baseline; inside is optional.

- **Outside, in core**: core gives an agent its identity, its operator
  and its mandates, and the mcp shell, and a coop brings any MCP client.
- **Inside, optional**: an `agent` feat runs built-in jobs, each
  triggered by a public domain event and run by a runner with a model
  provider the coop chooses by motion.
- **Scribe** is the first job: it drafts motions from finalised
  minutes, operated by the secretary role.
