-- Every op of this graft's on a invoice that exists judges its power
-- over that invoice's own circle, read from the invoice itself, never
-- over a circle its payload names: core's guard on the power reads
-- it (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the invoice's.

-- contact-invoice:billing:link: the owning circle of the invoice
-- the payload's `invoice` names, through invoice's `invoice.booked`.
CREATE FUNCTION contact_invoice.owning_invoice(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT i.circle FROM invoice.booked i WHERE i.id = (owning_invoice.payload ->> 'invoice');
END;

SELECT circle_person.register_owning(op, 'contact_invoice.owning_invoice(jsonb)', 'contact-invoice')
FROM unnest(ARRAY['contact-invoice:billing:link']) AS op;
