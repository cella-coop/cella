-- Every op of this graft's on a expense that exists judges its power
-- over that expense's own circle, read from the expense itself, never
-- over a circle its payload names: core's guard on the power reads
-- it (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the expense's.

-- expense-project:expense:rebill: the owning circle of the expense
-- the payload's `expense` names, as the end it binds is read, by
-- `expense_project.owning(id)`.
CREATE FUNCTION expense_project.owning_expense(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT expense_project.owning(owning_expense.payload ->> 'expense');
END;

SELECT circle_person.register_owning(op, 'expense_project.owning_expense(jsonb)', 'expense-project')
FROM unnest(ARRAY['expense-project:expense:rebill']) AS op;
