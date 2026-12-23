-- Every bill op on a bill that exists judges its power over that
-- bill's own circle, read from the bill itself by `bill.owning`,
-- the body's save's, never over a circle its payload names: core's
-- guard on the power reads it (`circle_person.register_owning`),
-- so a payload naming another circle is refused where the actor
-- holds no power over the bill's.
SELECT circle_person.register_owning(op, 'bill.owning(jsonb)', 'bill')
FROM unnest(ARRAY['bill:bill:approve', 'bill:bill:pay']) AS op;
