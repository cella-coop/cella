-- Every expense op on a expense that exists judges its power
-- over that expense's own circle, read from the expense
-- itself by `expense.owning`, the body's save's, never over a
-- circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the expense's.
SELECT circle_person.register_owning(op, 'expense.owning(jsonb)', 'expense')
FROM unnest(ARRAY['expense:expense:update', 'expense:expense:submit', 'expense:expense:approve', 'expense:expense:refuse', 'expense:expense:reimburse']) AS op;
