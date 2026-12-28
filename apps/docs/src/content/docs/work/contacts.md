---
title: Contacts
description: The companies and people the coop deals with, which of them are clients, and what they owe.
feats: [contact]
sidebar:
  order: 7
---

Contacts are the companies and people the coop deals with: clients, prospects and the people who work at them. A client is not a separate list: it is a contact holding the client role.

## What you see

**Contacts** lists every contact that is not archived, grouped by its client stage (lead, active, inactive), then the contacts that are no client, each by name. Each row shows the contact, its legal form (or its kind, company or person) and its client stage. Where invoices bill it, **Owes** shows what it owes, one amount per currency.

Beside **All**, the **Clients** view keeps only the contacts holding the client role.

A contact's page has three tabs:

- **Overview** opens on the **Client** panel, its client role, then **Notes**, the coop's free-form notes on the contact, written in the block editor and saved as you pause.
- **Projects** lists the projects it commissioned.
- **Invoices** lists the invoices that bill it.

Its properties show its client stage, kind, **Legal form**, **Email**, **Phone** and **Tags**. A person at a company links to that company ("part of"), and a person contact links to their entry in People, which holds their name, email and phone. While it owes anything, the page shows an **Owes** figure per currency.

In Lanterne, the eight organisations it works for, such as Les Halles Paysannes and Ville de Clairval, are active clients; Margaux Roux is a person at Les Halles who is no client, since Lanterne bills Les Halles and not her.

## How to add contacts

The **Contacts** page has no New form: contacts come in by an import of the kind **Contacts**, a CSV with a `name` column and, if it has them, `kind`, `form`, `email`, `phone` and `tags`. Each line adds a contact that is no client. See [Imports](/work/imports/).

## How to make a contact a client

1. Open the contact.
2. In the **Client** panel, choose a stage under **Client role**: **Client, lead**, **Client, active** or **Client, inactive**.
3. Press **Set role**.

The page shows the new stage at once. To stop billing a contact, choose **No client** and press **Set role**; invoices and projects already linked to it stay linked.

## How to archive a contact

Press **Archive** in the contact's header. It leaves the list but stays for the books; its page reads **Archived** and no longer offers Archive. A contact is never deleted.

## How to link a project or an invoice to its client

1. Open the project or the invoice.
2. Click its **Client** property and pick the contact.

The contact's **Projects** or **Invoices** tab then lists it. An invoice copies the client's name and address when it is issued, so editing the contact later never changes an issued invoice.

## Who may

| Action | Power | In Lanterne |
|---|---|---|
| Set the client role, archive | edit-contact | every member, by the mandate on the members of the assembly |
| Write a contact's notes | discuss | every seat, in every circle |
| Link an invoice to its client | issue-invoice, and edit-contact over the contact's circle | the finance role |
| Link a project to its client | manage-project, and edit-contact over the contact's circle | the manager, and each circle's lead for its own projects |

A person's contact details are erased on their request by whoever holds erase-personal-data (in Lanterne, the manager): the contact is archived, its details and notes read as erased, and the company and invoices stay intact.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "*Contact* is no client, so no invoice bills it: set its client role on its page first" | Set the contact's client role, then link the invoice. |
| "*Contact* is no client, so no project is for it: set its client role on its page first" | Set the contact's client role, then link the project. |
| "no contact *id*. Name a contact the coop holds." | The contact is gone or not readable to you; pick another. |
| "the actor holds no mandate for edit-contact over *circle*'s records: …" | A tenure of a role that holds it, or a motion granting it, as the reason says. |
| An import line: "the coop holds this contact already, as *id*" | The contact is already there; leave the line out. |
| An import line: "a person is known by an address: give their email" | Add the person's email to the line. |

## Where it connects

- [Invoices](/books/invoices/): the client an invoice bills, and what each contact owes.
- [Projects](/work/projects/): the client a project is for.
- [Imports](/work/imports/): bringing contacts in from another tool.
