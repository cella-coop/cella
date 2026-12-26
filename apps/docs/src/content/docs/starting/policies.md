---
title: Policies
description: The org's policies, each a sentence a circle adopted by motion, and where to read them.
feats: [policy]
sidebar:
  order: 4
---

A policy is one binding sentence a circle adopted by motion. Every
mandate, rule and procedure in the org is a policy, and the app
reads its values from the sentence as it is adopted, so what the org
agreed is what the app enforces.

## What a policy is

Each policy has a kind:

- **Mandate**: who may do something. *The Finance role holds
  pay-supplier, to pay suppliers, up to 3 000 € a write.*
- **Rule**: what else the org agreed. *At least 15 % of each year's
  surplus goes to the reserves.*
- **Procedure**: how a circle decides. *A motion passes if no one
  objects.*

Its **legal wording** binds, and marks each value once in braces, such
as `{limit: 3 000 €}` or `{reserve_share: 15 % | more is stricter}`. A
rule's value says which way is stricter, so the app can tell a rule
that tightens from one that loosens. A policy may also have a wording
**in plain words**, which never binds.

A policy applies from a day, and may end on a day. It may replace an
earlier policy, which then ends the day the new one applies.

What the law of the org's legal form gives is no policy but a **legal
mandate**, naming the law by its article, which no motion adopts,
replaces or ends ([Concepts](/starting/concepts/#legal-mandates)). In
Lanterne every person keeps their own profile this way, by GDPR art. 16.

## Defaults of the legal form

Your org's legal form comes with default policies, the ones its law or
common practice expects. Lanterne's founding motion takes its form's
defaults for its procedures and for many of its mandates. A mandate
default the law does not give names no one: the founding motion says
whom it is granted to, as Lanterne grants *log-time* to the members of
its working circles. A policy that takes a default shows **Default**, or
**Default, since updated** where cella has since changed that default's
wording; one the org wrote itself shows **Its own**.

Some policies are **protected**: only a motion decided by a named
procedure, or a stricter one, replaces or ends them. Lanterne protects
its statutes' core, such as the assembly's power to adopt policies, by
its extraordinary assembly's procedure.

## What you see

On a circle's page, the **Policies** tab lists the policies the circle
adopted that are in force:

- **Policy**: the sentence as it reads;
- **Kind**;
- **Default**: whether it takes a default, as above;
- **Adopted by**: the motion, which the row opens;
- **Applies from** and **Until**.

Below it, **Defaults left** lists each default of the form the circle
left, with its **Standing**: **Left** by a motion's action, **Lapsed**
where its policy ran out, or **Never taken**.

A mandate's page reads as its policy's sentence and links the motion
that adopted it. The assembly's Policies tab also shows **Open books**,
the org's rule on sharing totals of members' own figures.

## How to adopt a policy

1. From [Motions](/deciding/motions/), propose a new motion in the
   circle that will adopt it.
2. Under **Decides**, choose **Adopt a policy**.
3. Choose its **Kind**, write the **Wording, each value marked {name:
   value}**, and if you like the wording **In plain words**.
4. Optionally set **Applies from** and **Until**, the policy it
   **Replaces**, the procedure it is **Changed only by**, and the
   default it **Takes**.
5. Set the deadline and propose. When the motion passes, the policy is
   in force.

To end one, choose **End a policy** and the **Policy**. To grant,
change or revoke a mandate, a circle's **Propose…** writes the sentence
for you (see [Circles](/starting/circles/)).

## Who may

- Members of the org read every policy. Someone who is not a member
  reads none, unless the assembly publishes the register by motion.
- Adopting a policy needs a collective *Adopt policy* mandate for the
  circle whose motion adopts it, and ending one *End policy*. In
  Lanterne the assembly holds both, Coordination both, and Operations
  *Adopt policy*.
- A protected policy is replaced or ended only by a motion decided as
  its protection asks.

## When it is refused

The app checks the wording when the motion is proposed, and again when
it is carried out.

| Refused when | What fixes it |
|---|---|
| "a policy is a sentence: its legal wording says what binds" | Write the wording. |
| "(value) is marked twice: each value is marked once in its sentence" | Mark each value once. |
| "a brace in a policy marks a value, as {name: value}" | Use braces only for marks. |
| "a policy's friendly wording marks no value: only its legal wording binds" | Remove the braces from the plain words. |
| "(value) is (literal): a rule's value says which way is stricter" | Add `\| more is stricter` or `\| less is stricter` to the mark. |
| "(policy) is protected: only a motion decided by (procedure), or by a stricter procedure, replaces or ends it" | Put it to a motion decided by that procedure. |
| "(assembly) would lose its power to adopt policies" | Adopt another open-ended *Adopt policy* mandate for the assembly in the same motion, before ending the old one. |

## Where it connects

- [Motions](/deciding/motions/): every policy is adopted and ended by one.
- [Circles](/starting/circles/): mandates are policies.
- [Documents](/work/documents/): the statutes are generated from the policies in force.
