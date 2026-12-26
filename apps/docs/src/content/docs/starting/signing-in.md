---
title: Signing in
description: Signing in with your devices, keeping your profile, and what you see of yourself and others.
feats: [person]
sidebar:
  order: 2
---

The app knows everyone in the org by the address they sign with, and
each device they use holds a key that signs what they do. There is no
password: your browser makes its own key, which never leaves it.

## Your first device

You join from the invitation link the org sent you.

1. Open the link. The page reads **Join Lanterne** (your org's name)
   and says whom it invites.
2. Give this device a name under **This device**, such as *laptop*.
3. Choose **Take up the invitation**. The browser makes its key, and
   that key signs your acceptance.

If the org hired you first, your hire set up your first device.

## Signing in

The sign-in page lists the people this browser holds a key for.

1. Choose yourself under **Sign in as**.
2. Choose **Sign in**.

**Forget identity** drops the chosen key from this browser alone. To
stop a key working anywhere, revoke it in your devices (below).

To sign out, open the account menu at the foot of the sidebar and
choose **Sign out**.

## Adding another device

A new browser is approved from a device you already use.

1. On the new browser's sign-in page, choose **Link device**.
2. Enter **Your address** and a **Name for this browser**, then
   **Continue**. It shows a QR code, a link and a short code.
3. On a device where you are signed in, scan the code or open the link.
   It opens your **Account** settings with the new key filled in.
4. Type the code the new browser shows into **Code on the new browser**
   and choose **Enrol this browser**. It stays disabled until the code
   matches.
5. Back on the new browser, choose **I approved it, sign in**.

Enrol only a browser you are holding.

## Your account

Your **Account** settings (account menu, then **Settings**) hold:

- **Name**, **Email** and **Phone**, each saved as you leave it;
- **My figures in open books**: whether your org's open books rule may
  share totals that include your own figures. It is off (**Kept**) by
  default and only you can switch it;
- **Theme**: the system's, light or dark;
- **Devices**: each device with the day it was enrolled and whether it
  is current or revoked, a **Revoke** button for each of your other
  current ones (**Revoke laptop**), and the form for enrolling a new one.

You revoke a device from another of your own devices. Recovering after
losing every device is not built yet: the page says so when you hold
only one.

## People

**People** lists everyone the org knows, by name, with the circles they
sit in; **Member** and **Worker** are fields to filter and group by. A person's page
has four tabs:

- **Overview**: where they stand as a member and as a worker;
- **Membership**: joining, what they own and what they decide;
- **Work**: their employment, timesheets, payslips and records on file;
- **Authority**: their **Seats** (each circle and role, since and
  until), the **Powers held** through those seats, every **Power** they
  hold and through what (a role or a membership in a circle, or the law,
  such as "the law, GDPR art. 16"), with its cap
  and what it covers, and their **Devices**.

A tab with nothing in it is not shown. On your own page you can
**Rename** yourself from the header, and your current device is marked.

The circles, seats and mandates on a person's page are the org's
structure, which members read. Someone who is not a member sees none of
it.

## Bringing in an agent

From **People**, **New** offers **Agent**: its **Name**, its
**Address**, its **Operator** (you, if left empty, or a role or a
circle) and its **Circle**. Choose **Bring in**. You must answer for the
operator you name: be that person, hold that role, or sit in that
circle. See [Concepts](/starting/concepts/#agents).

## Who may

Every person keeps their own profile, by law where the org's legal form
gives it, as in Lanterne. Keeping your own devices and bringing in an
agent you answer for are powers the org grants to the members it
chooses; in Lanterne, every circle's members. No one edits another
person's profile or revokes another person's device.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "the actor holds keep-profile by no mandate covering *circle*'s records: legal mandate … grants it to every person over its holder's own records alone, and the write concerns another person's" | Sign in as the person whose profile it is. |
| "a person opts their own figures in or out of open books' disclosure rule alone" | Sign in as the person whose figures they are: no mandate, motion or role opts in for them. |
| "device (its key) is another person's, and a person revokes only their own" | Sign in as the person whose device it is. |
| "no device (its key) is enrolled" | Name a device the org holds. |
| "a person enrols a device for their own address alone" | Sign in as the person the device is for. |

## Where it connects

- [Membership](/work/membership/): invitations bring people in.
- [Employment](/work/employment/): a hire brings a worker in.
- [Circles](/starting/circles/): the seats and powers on the Authority tab.
- [Contacts](/work/contacts/): a person contact is a person too.
