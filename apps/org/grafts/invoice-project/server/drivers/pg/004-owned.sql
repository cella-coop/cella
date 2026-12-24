-- Every op of this graft's on a invoice that exists judges its power
-- over that invoice's own circle, read from the invoice itself, never
-- over a circle its payload names: core's guard on the power reads
-- it (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the invoice's.

-- invoice-project:invoice:link: the owning circle of the invoice
-- the payload's `invoice` names, through invoice's `invoice.billing`.
CREATE FUNCTION invoice_project.owning_invoice(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT i.circle FROM invoice.billing i WHERE i.id = (owning_invoice.payload ->> 'invoice');
END;

SELECT circle_person.register_owning(op, 'invoice_project.owning_invoice(jsonb)', 'invoice-project')
FROM unnest(ARRAY['invoice-project:invoice:link']) AS op;
