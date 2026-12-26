---
title: Attachments
description: Files kept on a member's or a worker's record, who may attach them and who reads them.
feats: [blob]
sidebar:
  order: 5
---

An attachment is a file kept on a record: a signed subscription on a
member's record, a contract on a worker's. The app keeps each file once,
with its name, type and size, and the org's log keeps a fingerprint of
it, so the file shown later is the one that was uploaded.

Two kinds of record take attachments today: a member's record and a
worker's record.

## What you see

On a person's page:

- the **Membership** tab shows their **Records**: an identity paper, a
  signed subscription or a certificate;
- the **Work** tab shows their **Employment records**: the contract,
  its amendments and the papers of the hire.

Each attachment shows its **Name**, **Type**, **Size**, the day it was
**Attached** and **By** whom. Choose one to open the file. A file erased
at its owner's request shows its name followed by "erased".

In Lanterne, Camille's subscription form is filed on her own member
record, and Inès's contract is attached to her worker record, by
Camille as manager.

## How to file a record on your own membership

1. Open your own page from **People** and choose the **Membership** tab.
2. Under **Records**, choose the file in **A record**.
3. Choose **File**.

The form shows only on your own page, and only while you have not left
the org.

## How to attach an employment record

1. Open the worker's page and choose the **Work** tab.
2. Under **Employment records**, choose the file in **A record**.
3. Choose **Attach**.

A file holds at most 10 MiB. Removing an attachment is not built: a
file once attached stays on the record.

## Who reads them

An attachment is read only by someone who reads the record it is on. A
person who cannot read a worker's record sees neither its attachments
nor their files. You always read your own records, and those who filed
them read them too.

## Who may

- A member files records on their own member record, by the power to
  file a record of their own, which the org grants (in Lanterne, to every
  circle's members).
- Attaching to a worker's record needs the power to hire workers
  (*Hire worker*) over that worker's circle.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "the record takes no attachments, or there is no such record of kind (kind)" | Attach to a member's or a worker's record you can read. |
| "the blob (id) was not uploaded by this write as the record's (what was wrong)" | Upload the file again from the record's form. |
| "(name) holds (size) MiB; a file holds at most 10 MiB" | Attach a smaller file. |
| "the actor holds no mandate for hire-worker …" | Someone who holds *Hire worker* attaches it. |

Each file is kept for as long as the law asks of its kind: a worker's
records as payroll records, a member's as part of their profile, which
is erased when they ask once they have left.

## Where it connects

- [Membership](/work/membership/): a member's records.
- [Employment](/work/employment/): a worker's records.
- [Files](/work/files/): the org's shared files, kept the same way.
- [Expenses](/books/expenses/): a receipt is kept the same way.
