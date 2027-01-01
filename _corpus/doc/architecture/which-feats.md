+++
title = "Which feats work together"
updated = 2026-12-28
+++

# Which feats work together

The optional feats, by category, the people in an org who use them:

| Category | Feats |
|---|---|
| governance | `motion` |
| business | `contact`, `invoice` |
| operations | `project`, `task`, `timesheet` |
| people | `employment`, `payslip`, `expense` |
| finance | `account`, `transaction`, `bill`, `capital`, `surplus` |
| office | `deck`, `doc`, `event`, `file`, `report`, `sheet` |

Office is the category everyone shares. A sheet, a deck, a file and
every feat's card are embeddable everywhere, through core's embed
socket.

Grafts join feats as equals, a pair, a triple or the quad:
`expense-project` files an expense under a project, `contact-invoice`
bills a client, `capital-transaction` holds members' subscriptions,
draws and repayment schedules, and `event-motion` decisions at an
event and their quorum; [grafts](grafts.md) says each. Plugins run from
an owner to a host: `timesheet-employment` is built, a worker's months
drawn on their employment's Work tab; `bill-file`, `motion-event`,
`task-doc`, `task-event` and `timesheet-task` are
proposed. Where a plugin and a graft would share a name, the graft
holds the tie, as `expense-file` does, and the grafts that post to the
books stay grafts ([posting](plugins.md#posting)).
