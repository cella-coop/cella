---
title: Custom fields
description: Extra fields a circle adds to its tasks, how to define and fill them, and who reads them.
feats: [field]
sidebar:
  order: 6
---

A custom field is an extra field a circle adds to one kind of its
records, beside the fields the app already has. A circle that tracks a
client's reference number or an estimate on each task adds a field for
it, and every task of that circle shows it.

Tasks are the records that take custom fields today. A task's field is
one of four types:

- **text**: up to 2000 characters;
- **number**;
- **money**: a sum in a currency, typed in its main units;
- **date**: a day.

A field belongs to one circle: Web's fields show on Web's tasks, and not
on Brand's. Two fields of the same name may stand side by side, since
each definition adds its own.

## What you see

On a task's page, each custom field of the task's circle is a property
under the task's own, with its value or empty. Beside the task's
**Complete** button sits the form for adding another field.

In the **Tasks** list, each custom field is a field of the list too,
hidden until you show it: open the view's **Fields** to show it as a
column. You can filter, group and order by a custom field as by any
field of its type; a task with no value comes last, and groups under
None.

## How to add a field to a circle's tasks

1. Open any task of the circle.
2. In the form beside **Complete**, name the **Field** and choose its
   **Type**.
3. Choose **Add field**.

The field shows at once on every task of that circle, with no value.

## How to fill a field

1. On a task's page, open the field's property.
2. Type the value in its popover: text, a number, a sum such as
   `12.50 EUR`, or a day.
3. Accept it. The task shows the new value at once.

The last value saved wins: if two people fill the same field at once,
the later one stands.

## Who reads them

A field and its values are read by whoever reads the record they are on.
If you cannot read a task, you see neither the task nor its fields. A
task that moves to another circle takes its values with it, read by
those who read it there.

## Who may

- Defining a field on a circle's tasks needs *Arrange features* over the
  circle, the power its features and views are arranged under. In
  Lanterne each working circle's lead holds it over their own circle.
- Filling a field needs the power that edits the record: *Edit task*
  for a task. In Lanterne every member holds it.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "a field has a name of at most 80 characters" | Give it a name, 80 characters at most. |
| "tasks take fields of text, number, money, date alone" | Choose one of those types. |
| "(field) holds a (type)" | Give it a value of that type. |
| "(field) is not a field of tasks in (circle)" | Fill a field defined in the task's circle. |
| "the record takes no custom fields" | Fill one on a task. |
| "the actor holds no mandate for arrange-features …" | Ask the circle's lead, or whoever holds *Arrange features* over it. |

## Where it connects

- [Tasks](/work/tasks/): the records custom fields go on.
- [Circles](/starting/circles/): each field belongs to a circle.
