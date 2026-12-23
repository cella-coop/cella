---
title: Employment
description: Hire a worker, member or not, and see their contract, records, payslips and months on their page.
feats: [employment]
sidebar:
  order: 2
---

Employment records who works for the coop and on what terms: the job, the contract, the days it runs and the hours a week. It is separate from membership: a worker need not be a member, and a member need not be employed. The time a worker logs and the pay they draw rest on their employment, whether or not they are a member.

A coop installs it by motion ([Installing features](/deciding/installing/)).

## What you see

On **People**, each person can show a **Worker** chip, their **Job**, their **Contract** and **Employed since**, to filter and group by.

A worker's page gains:

- Among its properties: **Worker** (**worker** or **former worker**), **Job**, **Contract** (for example "permanent, 35 h a week"), **Employed since** and, where the contract has one, **Until**.
- In its activity, the day they **started**, the day the **hire recorded** when that came earlier, and the day the **contract ends** or they **left**.
- On its overview, a **Work** panel saying the contract in a sentence, marked **employed** or **ended**, and their **Gross salary**.
- A **Work** tab with their **Employment records** (the contract, its amendments, the papers of the hire), their **Payslips** (**Month**, **Gross**, **Net**, **Run**) and their **Timesheets**, a row for each month in each circle (see [Timesheets](/work/timesheets/)).

On **Payslips**, each payslip can show its **Worker name**.

In Lanterne, all twelve workers are on permanent contracts of 35 hours. The four founders were hired on 1 March 2021. Inès, a junior developer, was hired on 1 September 2025 and is employed but not yet a member; Camille attached her contract to her record.

## How to hire someone

1. On **People**, press **New** and choose **Hire**.
2. Fill in **Name**, **Address** and **Job**.
3. Pick the **Contract**: **Permanent**, **Fixed-term** or **Apprenticeship**.
4. Set **Starts** and, for a fixed-term contract or an apprenticeship, **Ends**.
5. Enter **Hours a week** (35 by default).
6. Name their **Device** and enter its **Device key**, the 64 hex digits their device shows.
7. Press **Hire**.

The hire enrols that device, so the worker signs their own changes from their first day, member or not. The new worker shows once the hire is recorded.

## How to attach an employment record

1. Open the worker's page and its **Work** tab.
2. Under **Employment records**, pick **A record** and press **Attach**.

Records are kept five years, as payroll records, member or not. Whoever reads the worker reads their records; no one else does.

## What an employee may do

From the first day of their contract to the last, a worker holds an employee's rights, with no seat needed:

- Log their own time and submit their month ([Timesheets](/work/timesheets/)).
- Claim their expenses ([Expenses](/books/expenses/)).
- Once employed a year, apply to join the coop ([Membership](/work/membership/)).

The path from hire to membership shows on their **Membership** tab, under **Path to membership**: **Hired**, **Candidate** (their probation and the shares they pledge), **Applied**, **Invited**, **Member**. When the probation is over, **Next** says the assembly may admit them, and the **Admission** section fills in the proposal.

## Who may

- **Hire** and **attach** a record: a holder of the hire power over the worker's circle. In Lanterne, Camille, as manager.
- **Log time**, **claim expenses**, **apply to join**: the employee, for themselves.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "the address is a worker's already: hire someone who is not yet a worker" | Hire someone not yet employed. |
| "the worker is hired to no job: name the job they are hired to" | Fill in **Job**. |
| "the contract ends on (day), before it starts on (day): end it on its first day or later" | Correct **Starts** or **Ends**. |
| "the contract, fixed-term, names no last day: name the day it ends" | Set **Ends** for a fixed-term contract or an apprenticeship. |
| "the worker is hired for (minutes) minutes a week: hire them for more than none and at most 48 hours" | Enter between a few minutes and 48 **Hours a week**. |
| "a device key is 32 bytes in hex, as the worker's device shows it" | Copy the full 64-digit key from their device. |
| "the worker is hired with no first device" | Hire them with the key of their first device. |
| "the worker is not employed on (day)" | Log a day of your employment. |
| "the applicant was hired on (day): an employee applies to join after a year's employment, from (day)" | Apply a year after the hire. |

## Where it connects

- [Membership](/work/membership/): the candidacy, the year before applying, and the proposal to admit once the probation is over.
- [Timesheets](/work/timesheets/): time falls within the worker's employment, and the week grid offers the days they are employed.
- [Payslips](/work/payslips/): only a worker employed in a month is paid for it, and a salary ends when its worker leaves.
- [Motions](/deciding/motions/): the admission an employee's application puts to the assembly.
