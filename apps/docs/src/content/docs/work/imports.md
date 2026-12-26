---
title: Imports
description: Bringing an org's existing records in from the tools it leaves, tried first in a dry run, each import saying who brought it in.
feats: [import]
sidebar:
  order: 10
---

Imports bring an org's existing records in from the tools it leaves: its members, contacts, books, invoices, time, projects and tasks. Each line of a file becomes an ordinary write, made as you and judged by the same rules as if you had entered it by hand, and the app keeps a record of every import: who ran it, when, and what each line came to.

## What you see

**Imports** sits in Settings, under Organization. It lists every import, grouped by kind, the latest first: the **File**, its **Kind**, whether it was a dry run or imported (**Run**), how many lines **Settled** and were **Refused**, and the day (**On**).

An import's page shows whether it was a dry run or imported, when, and **By** whom. It opens on a panel, **What it would make** for a dry run or **What it made** for an import, with one row per line: **Line**, **What** (the record, by its id, address or title, never a person's name), **Write**, **Outcome** (settled, pending, refused or failed) and **Entry or reason**, the log entry it made or why it was refused. Under it, **Notes** holds a discussion of the import in the block editor.

## The kinds of file

| Kind | What each line becomes | File |
|---|---|---|
| **Members** | an invitation, its link given from the member's page | CSV: address (or email), name |
| **Contacts** | a contact, no client yet | CSV: name, and kind, form, email, phone, tags |
| **Books (FEC)** | an entry carried over, opening the accounts it names | the FEC a French accounting tool exports |
| **Invoices to issue** | an invoice issued and posted | CSV, a row per invoice line |
| **Time from Toggl** | your own time booked to a project | Toggl Track's detailed report |
| **Time from Harvest** | your own time booked to a project | Harvest's detailed time report |
| **Projects** | a project | CSV: title, and circle, summary, due |
| **Tasks** | a task, in the project it names | CSV, or Asana's task export |

The **Kind** list offers each kind the org's app reads.

## How to import a file

1. On **Imports**, press **New**.
2. Choose the **Kind** and the **File**.
3. Leave **As** on **A dry run, undone** and press **Run**.
4. Read the import's page: each line says what it would make, or why it would be refused.
5. Fix the refused lines in the file, then run it again with **As** set to **Import**.

A dry run makes every write and undoes it, so it shows what would be created and what refused. Each line is judged on the org as it stands, not on the lines before it in the same file.

## Nothing comes in around the rules

An import is not a back door: each line is a write you make under your own mandates, and it is refused where a write by hand would be.

- A member comes in invited, and joins by taking up the invitation.
- Time is a worker's own, so each worker imports their own time export.
- A books entry must balance and fall in an open period, so a FEC's opening balances are carried over into the first open month, by whoever holds the power to carry the books over.

## Who may

Recording an import needs record-import, which the org grants to the members it chooses (in Lanterne, every circle's members). Each line then needs the power its write needs: inviting a member, adding a contact (edit-contact), issuing an invoice, booking time, starting a project. A line you lack the power for is refused with that reason, and the rest still settle.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "*file* holds nothing to import" | Choose the export itself, not an empty file. |
| "a member needs an address and a name" | Fill both columns on that line. |
| "a contact needs a name" | Give the line a name. |
| "the org holds this contact already, as *id*" | Leave the line out; the contact is there. |
| "a person is known by an address: give their email" | Add the person's email to the line. |
| "a project needs a title" / "a task needs a title" | Give the line a title. |
| "the org has no project *name*" | Import the projects first, or fix the project's name. |
| "the org has no invoice series to number it in" | Set up an invoice series, then import again. |
| Any guard's reason, as a write by hand would give it | Do what the reason says, then import the line again. |

## Where it connects

- [Membership](/work/membership/), [Contacts](/work/contacts/), [Projects](/work/projects/), [Tasks](/work/tasks/), [Timesheets](/work/timesheets/): the records each kind brings in.
- [Invoices](/books/invoices/) and [The journal](/books/journal/): invoices and books carried over.
