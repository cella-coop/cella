---
title: Documents
description: The org's texts, written together in the block editor, saved as versions and adopted by motion.
feats: [document]
sidebar:
  order: 8
---

Documents are the org's texts: its internal rules, rate cards, policies, checklists and minutes. Members write them together in the block editor, save a version when a text is ready, and adopt a version by motion to make it binding.

## What you see

**Documents** lists every document, grouped by circle, the latest edited first, with when it was **Edited** and the version **Adopted**, if any.

A document's page has two tabs:

- **Draft**, the text itself in the block editor. One quiet line at the top right says where the draft stands, such as `Draft · v2 saved · edits saved` or `changed since v2`, and whether your own edits are saved, waiting offline or not saved.
- **Versions**, the saved versions: **Version**, **Saved**, **Hash** and **Binding**, which reads adopted for the one in force.

Its properties show the version **Adopted** (or not adopted) and the **Draft hash**. Its comments sit under **Activity**, oldest first. Everyone with the document open edits the same draft and sees the others' edits as they arrive; edits made offline wait and merge when you reconnect.

In Lanterne, the internal rules (version 3) and the 2027 rate card (two versions) are documents, and each working circle keeps a text of its own, such as Web's accessibility checklist.

## How to start a document

1. On **Documents**, press **New**.
2. Give it a **Title** and press **Start document**.

It opens empty, ready to write.

## How to write in the editor

Type `/` in an empty block, or after a space, to open the block menu: **Text**, **Heading 1**, **Heading 2**, **Heading 3**, **Bulleted list**, **Numbered list**, **To-do**, **Quote**, **Code**, **Divider**, and an embed for each kind of record that can be shown: **Motion**, **Meeting** and **File**. An embed asks which record it shows, from a list you browse with the arrow keys and pick with Enter.

You can also start a block by typing, then a space:

| Type | For |
|---|---|
| `#`, `##`, `###` | a heading |
| `-` or `*` | a bulleted list |
| `1.` | a numbered list |
| `[]` | a to-do |
| `>` | a quote |
| ```` ``` ```` | code |
| `---` (no space) | a divider |

Select text to get the toolbar: **B**, **I**, code and **Link**. The keys:

- **Ctrl-B**, **Ctrl-I**, **Ctrl-E**: bold, italic, code. **Ctrl-K**: a link. (Cmd on a Mac.)
- **Ctrl-Z** undoes your own edits; **Ctrl-Shift-Z** or **Ctrl-Y** redoes them.
- **Tab** and **Shift-Tab** nest a block under the one above and take it back out.
- **Escape**, or **Shift** with an arrow at a block's edge, chooses whole blocks. With blocks chosen, the arrows move the choice, **Ctrl-Shift** (or **Alt-Shift**) with an arrow moves the blocks, **Backspace** deletes them, **Ctrl-A** chooses all and **Enter** goes back to typing.
- Drag a block by its grip to move it.

## How to save a version

1. Press **New version** in the header. The dialog says which version it will save and whether the draft has changed since the last one.
2. Press **Save version**.

The new version heads **Versions** at once. A version never changes; it is named by the hash of its content, so a motion can adopt exactly that text.

## How to comment

The comment box under **Activity** comments on the latest saved version as a whole. To quote a passage, select text inside one block of the draft and press the **Comment** button that floats beside it; the quote sits at the top of the box, and its × drops it. Post with the arrow or **Ctrl-Enter**. A document with no saved version takes no comment.

## How a version is adopted

A version becomes binding only by motion. When you propose a motion, add the action **Adopt a document version** and pick the **Version**. The motion's page shows the full text it adopts with its hash and the version it replaces; when the motion carries, the version is adopted and its page and the document's **Binding** column say so. Edits made to the draft after the version was saved never block the adoption: members voted on the version. See [Motions](/deciding/motions/).

## Generated documents

The statutes are written by no one: the app generates them from the assembly's policies and adopts a new version each time a motion adopts or ends one. Their page reads the text without the editor and says "Generated from the policies of *circle* … not edited by hand". Comments are still open.

## Minutes and texts to read

- A meeting's page has a **Minutes** panel. **Begin the minutes** starts a document opening on the meeting and its agenda; **Write in the editor** opens it. See [Meetings](/deciding/meetings/).
- A member's page lists, under **Texts**, each text the org adopted and whether they read its binding version. On your own page, pick one and press **Mark read**. Joining asks a new member to read them; see [Membership](/work/membership/).

## Who may

| Action | Power | In Lanterne |
|---|---|---|
| Start, edit, save a version, comment | edit-document | every member, by the mandate on the members of the assembly |
| Adopt a version | adopt-document, a collective mandate used by a carried motion | the assembly for the internal rules, coordination for the rate card |
| Begin the minutes | keep-minutes | each circle's secretary and lead |
| Mark a text read | mark-read, over your own reading alone | every circle's members, by the org's grant |

## When it is refused

| Refused when | What fixes it |
|---|---|
| "*document* is generated, and changes only as its circle's policies do" | Change the policies, by a motion. |
| "*document* moved: its adopted version is not the base" | Another version was adopted meanwhile; adopt again from the version now binding. |
| "*version* is not later than the version adopted" | Adopt a later version. |
| "*version* does not hash as *motion* names it" | Adopt a version holding the content the members voted on. |
| "*motion* moves to adopt *document* twice" | Adopt one version of each document per motion. |
| "the actor holds mark-read by no mandate covering *circle*'s records: … over its holder's own records alone, and the write concerns another person's" | Mark a text read as yourself. |

## Where it connects

- [Motions](/deciding/motions/): adopting a version, and linking documents in a motion's discussion.
- [Meetings](/deciding/meetings/): a meeting's minutes.
- [Membership](/work/membership/): the texts a member has read.
- [Policies](/starting/policies/): what the statutes are generated from.
- [Files](/work/files/): a file previewed inside a document.
