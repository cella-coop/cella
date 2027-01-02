---
title: Timesheets
description: Log the hours you work, submit your month, and approve a colleague's.
feats: [timesheet]
sidebar:
  order: 3
---

Timesheets record the time each worker spends, by day, member or not. Each worker has a timesheet for every month in every circle they work for: they submit it, and someone else approves it. Approved time is what payslips pay and what projects count against their budgets.

## What you see

**Timesheets** lists every time entry you may read in a table, grouped by where its month stands: **open**, **submitted** (the approval queue) and **approved**, the latest day first. Each row shows the **Entry** (its note), **Day**, **Hours**, **Timesheet** state, **Worker** and, where projects are installed, its **Project**.

An entry's page shows its timesheet state, its kind (**billable** or **internal**), its day, the member and its hours. A panel, **Timesheet** and the month, sums that month: **Hours**, **Billable**, **Entries**, and the days it was **Submitted** and **Approved**. Notes on the entry sit below it.

On a person's page, the **Work** tab lists their **Timesheets**, a row for each month in each circle: **Month**, **Circle**, **Hours**, **Billable**, **State** and **Approved by**.

A month is in one circle: time you work for Web and for Brand in October makes two timesheets, each submitted and approved on its own.

## How to log time

Where the org employs you, **New** on Timesheets opens your week:

1. Each row is one of your projects, the org's own time last; each column a day from Monday.
2. Pick the **Circle** each row's time is worked for. A project's circle comes first where you sit in it.
3. Type the hours to add into a day and press Enter; the arrows move between days.
4. Press **Log the week**. Each cell you filled becomes an entry. Time on a project is billable; the org's own time is not.

You can switch between this week and **The week before**. A cell only adds time: what is already logged shows in it.

Without the week grid, **New** opens a single-entry form: **Day**, **Hours**, **Kind** and **Note**, then **Log time**. You can also log time from a project's **Budget** tab (see [Projects](/work/projects/)).

Hours take a comma or a point, up to two decimals, and at most 24 in an entry.

## How to correct an entry

Entries are permanent. Until the month is approved, you can lower one:

1. Open the entry.
2. Type the **Hours worked** and press **Correct**. Lower it to none where no time was worked.

Time you missed is a new entry. Once a month is approved, its entries stand.

## How to submit your month

1. Open one of your entries and press **Submit** with the month, or go to the **Work** tab of your own page.
2. Choose the **Month** (a month and circle) and press **Submit**.

## How to approve a month

Each submitted month you may approve appears in your inbox, for example "Approve October 2026's time in Web".

1. Open it, which takes you to the person's **Work** tab, or open one of their entries.
2. Choose the **Month** and press **Approve**.

Approving a month closes it to new entries and corrections in that circle.

## Who may

- **Log, correct and submit:** your own time only, by the power to log time. In Lanterne the members of Web, Brand, Marketing and Operations hold it, and each hire makes its worker a member of one of them, so every employee holds it, member of the org or not.
- **Approve:** whoever holds the power to approve time over the month's circle, never for their own time. In Lanterne a circle's lead approves their circle's months, and the manager and the treasurer approve anyone's.
- **Read:** you read your own time. Whoever approves time, prepares payroll or distributes surplus over a circle reads that circle's time.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "an entry for (day) is in the future" | Log it today or earlier. |
| "the worker is not employed on (day)" | Log a day of your employment. |
| "the member is (suspended or exited), and a member suspended or gone logs no time" | Log time for a member who is active, or a worker employed. |
| "the member's (month) in (circle) was approved on (day): it takes no new entries" | Log the time in a month still open. |
| "(project) was archived on (day): it takes no time" | Book the time to a project still running, or to the org's own time. |
| "entry (id) is corrected only by lowering its time" | Correct it to fewer hours; log missed time as a new entry. |
| "the member's (month) in (circle) has no time in it" | Log time in it first. |
| "the member's (month) in (circle) is not submitted" | Ask its member to submit it. |
| "the member may not approve their own time" | Ask another approver. |
| "(month) is not over" | Approve it from the first day of the next month. |

## Where it connects

- [Projects](/work/projects/): an entry is booked to a project, and its billable hours spend the project's budget.
- [Employment](/work/employment/): you log time on the days you are employed, and your months show on your **Work** tab.
- [Membership](/work/membership/): a suspended or former member logs no time.
- [Payslips](/work/payslips/): a pay run waits until every month of the run is approved, and each payslip holds its member's approved hours.
- [Returns](/books/returns/): a work share by time worked divides by approved hours.
- [Imports](/work/imports/): import your own time from Toggl Track or Harvest exports.
