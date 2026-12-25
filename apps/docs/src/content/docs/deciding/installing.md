---
title: Installing features
description: Install or retire a feature, or a whole category, by motion, and enable what each circle uses.
sidebar:
  order: 4
---

A coop chooses which features it runs. It installs a feature, or a whole category of them, by motion, and retires one the same way. Then each circle enables the features it uses: a feature's records are written in a circle only where that circle has enabled it.

## Available, installed, retired

- **Available**: the app holds it, and the coop has not installed it.
- **Installed**: the coop installed it by motion.
- **Retired**: the coop retired it by motion. Its records stay readable, and no new ones can be written.

Some features are always installed and are never installed or retired by motion: circles, people and policies, motions, membership, files and imports.

## Categories

An install or retire may name a category, which stands for every feature in it:

- **governance**: motions and membership, which are always installed.
- **office**: documents, meetings and reports.
- **finance**: accounts, the journal (`transaction`), bills and returns.
- **business**: contacts and invoices.
- **people**: employment, expenses and payslips.
- **operations**: projects, tasks and timesheets.

Bills, expenses, invoices, payslips and returns need accounts and the journal installed, before them or with them. Lanterne installs every category at its founding.

## How to install a feature

1. In **Motions**, open the New form and choose a circle that may install features; in Lanterne, the assembly.
2. Under **Decides**, choose **Install feats or categories**.
3. Type the features or categories, separated by commas, as the app names them: `meeting, report`, or `office`.
4. Propose it. If it passes, the close installs them.

A feature the coop installs since its menu was last arranged waits at the end of the root circle's menu, in a group called New, until someone arranges it. It is enabled in no circle yet.

## How to retire a feature

Propose a motion carrying **Retire feats or categories**, naming them as for an install. Once it passes:

- Its records, pages and reports still read as before.
- Its collection offers no New form, and its records' pages draw no actions.
- Every write of it is refused, in every circle, and so is any write that links it to another feature.

To bring it back, install it again by motion: its records return as the coop left them.

## How to enable a feature in a circle

1. Open the circle's page, its **Settings** tab, and the link to its features.
2. Turn on the switch **_Feature_ enabled**.

If you hold the power to arrange the circle's features by a mandate on your seat, the change saves at once. Otherwise it joins the changes to propose, and you propose them as one motion to the circle that decides; the page names that circle. In Lanterne, coordination and most working circles decide their own features by their own motion, and the assembly decides the root's and any other circle's.

Disabling a feature keeps its records, read as before; only new writes in that circle are refused. Motions, membership, circles, people and policies are open to every circle and need no enabling.

## Enabling is not showing

The same page sets what the circle's sidebar shows. The root circle arranges the coop's menu by dragging menu items into groups; every other circle switches each group, and each menu item in it, on or off. That is display alone: hiding a feature changes nothing a circle may write, and enabling one changes nothing it shows.

## Who may

- **Install or retire**: a motion of a circle holding a collective mandate to install features over the whole coop. In Lanterne, the assembly holds it.
- **Enable, show or hide in a circle**: whoever holds the power to arrange that circle's features by a mandate on their seat, at once; otherwise a motion of a circle that holds it over that circle.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "*name* is always installed: install one of …" | Name a feature the coop can install. |
| "*names* is installed already: install one of …" | Name a feature still available. |
| "*name* is no feat or category the build holds" | Use a name the list in the reason offers. |
| "*feature* requires *others*, which the coop has not installed: name it in the install too" | Add the required features to the same install. |
| "*feature* holds no data for *country*, the coop's country, only for *countries* …" | Install another feature; this one has no data for your country yet. |
| "*name* is always installed and never retired" | Retire a feature the coop installed. |
| "*feature* requires *retired one*: name *feature* in the retire too, or retire it first" | Retire both together, or the dependent one first. |
| "*feature* is retired: a motion reinstating *feature* (install-feat, install-feats) would allow it" | Install it again by motion. |
| "*feature* is not enabled in *circle*, which enables *its features*: enabling *feature* in *circle* (enable-feature, arrange-features) would allow it" | Enable the feature in that circle. |

## Where it connects

- [Motions](/deciding/motions/): every install, retire and enabling passes through one.
- [Circles](/starting/circles/): who holds the mandates that install and arrange features.
