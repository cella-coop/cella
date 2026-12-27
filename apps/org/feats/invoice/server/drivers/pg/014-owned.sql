-- Every invoice op on a invoice that exists judges its power
-- over that invoice's own circle, read from the invoice
-- itself by `invoice.owning`, the body's save's, never over a
-- circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the invoice's.
SELECT circle_person.register_owning(op, 'invoice.owning(jsonb)', 'invoice')
FROM unnest(ARRAY['invoice:invoice:send', 'invoice:invoice:deliver', 'invoice:invoice:payment','invoice:invoice:void']) AS op;
