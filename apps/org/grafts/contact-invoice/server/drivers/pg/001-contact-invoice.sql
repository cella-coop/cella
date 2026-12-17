CREATE SCHEMA contact_invoice;

-- Which contact an invoice bills. An invoice without a row here is
-- unbilled, not invalid; it still carries the name it bills as text.
-- A link, no record of its own: it keeps no circle and reads where
-- its invoice and its contact both read, by core's policy ends.
CREATE TABLE contact_invoice.billing (
  invoice text PRIMARY KEY,
  contact text NOT NULL
);
COMMENT ON TABLE contact_invoice.billing IS 'link: invoice = invoice.invoice.id, contact = contact.contact.id';

CREATE INDEX ON contact_invoice.billing (contact);

-- Both sides resolve: the invoice and the contact exist, and the contact is a
-- client, holding the client role, when the link is made, each read
-- through its feat's published query, `invoice.booked` and `contact.named`.
CREATE FUNCTION contact_invoice.resolves() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM invoice.booked i WHERE i.id = NEW.invoice) THEN
    RAISE EXCEPTION 'no invoice %', NEW.invoice USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NOT EXISTS (SELECT FROM contact.named c WHERE c.id = NEW.contact) THEN
    RAISE EXCEPTION 'no contact %', NEW.contact USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NOT EXISTS (SELECT FROM contact.named c WHERE c.id = NEW.contact AND c.client IS NOT NULL) THEN
    RAISE EXCEPTION '% is no client, so no invoice bills it: set its client role on its page first', NEW.contact
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER resolves BEFORE INSERT OR UPDATE ON contact_invoice.billing
  FOR EACH ROW EXECUTE FUNCTION contact_invoice.resolves();

-- What each contact owes and is owed, per currency, in its minor units,
-- from its invoices' standing, never one sum of unlike currencies:
-- `credit` is what the coop owes back, from overpayments and payments on
-- voided invoices. A contact billed by no invoice owes nothing in the
-- base. It reads the contacts through contact's published `contact.named`
-- and the invoices through invoice's `invoice.standing`, each end as its
-- reader reads it.
CREATE VIEW contact_invoice.standing WITH (security_invoker = true) AS
SELECT c.id AS contact, c.name, coalesce(s.currency, cella.base()) AS currency,
       coalesce(sum(s.owed), 0)::bigint AS owed,
       coalesce(sum(s.credit), 0)::bigint AS credit
FROM contact.named c
LEFT JOIN contact_invoice.billing b ON b.contact = c.id
LEFT JOIN invoice.standing s ON s.id = b.invoice
GROUP BY c.id, c.name, coalesce(s.currency, cella.base());

GRANT USAGE ON SCHEMA contact_invoice TO cella_app, cella_guards;
GRANT SELECT ON contact_invoice.billing, contact_invoice.standing TO cella_app, cella_guards;
GRANT INSERT, UPDATE ON contact_invoice.billing TO cella_app;
