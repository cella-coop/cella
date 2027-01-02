---
title: Reports
description: The financial statements, the project margins, the federation figures and reports of your own.
feats: [report]
sidebar:
  order: 7
---

Reports show what the books and the work add up to. A report only reads: it never changes a record, and no write waits on it. Each report says which entry of the org's log it read up to.

## What you see

**Reports** lists every saved report by kind, with its title and what it is about. Four come with the app; members add their own.

A report's page opens with what it is about and **Read at entry**, the log entry it read, or why it drew nothing. Below come its panels, then its **Notes**.

- **Income statement** and **Balance sheet**: each over a span against the span of the same length before it, rubric by rubric. The income statement sums the entries dated within the span; the balance sheet every entry up to its last day. Related lists the years, quarters and that year's months to move between. A line nothing posted to in either span is left out, and a line opens on its accounts, each linking to its ledger. Members' capital accounts are summed into the paid capital line, never shown one by one.
- **Project margins**: one panel, **Projects on** the day, with totals of **Margin**, **Time cost** and **To watch**, and a row per project: **Watch**, **Invoiced**, **Time cost**, **Margin**, **%**, **Burn %** and **At completion**. A project's margin is what it invoiced, net of VAT and of voided invoices, less what its time cost and its approved expenses.
- **Federation figures**: a distributed year, the latest unless you pick another under Related. Four panels: the year's split (surplus, workers sharing, associates, legal reserve, and each share), **What it posted** account by account, **Capital credited** (members, shares, amount, blocked until), and **The work share by basis**.
- **A custom report**: a chart, if it names one, over its **Rows**.

### The watch

Each project's watch is one of:

- **budget spent**: its billable time has spent the threshold of its budget while under way, before its due day;
- **over budget**: its spend forecast at completion passes its budget;
- **thin margin**: it invoiced something and its margin keeps less than the threshold of it;
- **on track** otherwise, and **archived** once archived.

The watch is a reading, not a refusal. The panel's help states the thresholds in force; no form changes them. In Lanterne they are a 90 % burn and a 20 % margin, from 1 January 2026.

## How to read a statement for another span

1. Open **Income statement** or **Balance sheet**.
2. In Related, pick a year, quarter or month. The page redraws for that span against the one before it.

## How to save a report of your own

1. Open **Reports** and choose **New** (or press `c`).
2. Give a **Title**, and optionally **About**.
3. Write the **Definition (JSON)**: the views it reads (`from`), how they join, its `fields`, `measures`, filters (`where`) and `order`, and to chart it, `chart` with the field its bars run over (`by`) and what they measure (`value`). The form's placeholder is a working example: budget summed by circle over the projects.
4. Press **Save report**. It appears once saved.

The report's id is made from its title, so saving again under the same title replaces your own report. A report runs for whoever opens it: each member sees only the rows their own mandates open, never what the person who saved it could see.

## Who may

- **Save a report**: whoever the org grants save-report to; in Lanterne, the members of the assembly. You save over only your own reports.
- **Write its Notes**: whoever may discuss in the report's circle and can read the report.
- **Read and run reports**: every member.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "*id* is a report the feat draws itself, saved by no one" (a title such as "Margins" or "Balance" takes a built-in report's id) | Save a report of your own: choose another title. |
| "*id* is another member's report, not the actor's" | Save it under another id: choose another title. |
| "*id* reads no view" | Read at least one view in `from`. |
| "*id* has an empty title" | Give it a title. |
| "the analytics port refuses this report: …" | Fix each reason it lists. |
| "columns …: a report orders exactly the fields it shows and its measures, each once" | List every field and measure in `columns`, each once. |
| "chart …: a chart reads a field or a measure the report shows" | Point `chart` at a field or measure the report shows. |

## Where it connects

- [Accounts](/books/accounts/) and the [Journal](/books/journal/): the statements read the journal by account over the spans the books hold.
- [Projects](/work/projects/), [Timesheets](/work/timesheets/), [Invoices](/books/invoices/) and [Expenses](/books/expenses/): the margins read each project's invoicing, time and expenses.
- [Returns](/books/returns/): the federation figures read a distributed year; a member's own statement stays on Statements, never in a report.
