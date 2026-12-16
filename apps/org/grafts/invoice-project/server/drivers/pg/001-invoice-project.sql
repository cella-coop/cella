CREATE SCHEMA invoice_project;

-- Which project an invoice bills work of. An invoice without a row here
-- bills no project, which is not invalid.
-- A link, no record of its own: it keeps no circle and reads where
-- its invoice and its project both read, by core's policy ends.
CREATE TABLE invoice_project.charge (
  invoice text PRIMARY KEY,
  project text NOT NULL
);
COMMENT ON TABLE invoice_project.charge IS 'link: invoice = invoice.invoice.id, project = project.project.id';

CREATE INDEX ON invoice_project.charge (project);

-- Both sides resolve: the invoice and the project exist.
CREATE FUNCTION invoice_project.resolves() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM invoice.billing i WHERE i.id = NEW.invoice) THEN
    RAISE EXCEPTION 'no invoice %', NEW.invoice USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NOT EXISTS (SELECT FROM project.portfolio p WHERE p.id = NEW.project) THEN
    RAISE EXCEPTION 'no project %', NEW.project USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER resolves BEFORE INSERT OR UPDATE ON invoice_project.charge
  FOR EACH ROW EXECUTE FUNCTION invoice_project.resolves();

-- What each project has invoiced, net of VAT and voids, in cents. It reads
-- invoice's table as its owner, never `invoice.billing`: Postgres reads a
-- reader's query nested in an owner's view as the view's reader, and
-- these sums are every reader's (tools/joined.mjs).
CREATE VIEW invoice_project.invoiced AS
SELECT c.project, i.currency, coalesce(sum(cella.minor(i.net)) FILTER (WHERE i.voided IS NULL), 0)::bigint AS net
FROM invoice_project.charge c
JOIN invoice.invoice i ON i.id = c.invoice
GROUP BY c.project, i.currency;
COMMENT ON VIEW invoice_project.invoiced IS 'audience: shared by project, currency: what each project invoiced per currency, summed over every invoice charged to it in that currency, never one sum of unlike currencies';

GRANT USAGE ON SCHEMA invoice_project TO cella_app, cella_guards;
GRANT SELECT ON invoice_project.charge, invoice_project.invoiced TO cella_app, cella_guards;
GRANT INSERT, UPDATE ON invoice_project.charge TO cella_app;
