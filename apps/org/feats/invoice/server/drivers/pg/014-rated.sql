-- The sales tax a rate service gave an invoice taxed at its destination
-- (index.md, "Sales tax"): the service, by its driver's name, the
-- jurisdiction it named and its own code for it, the rate in percent to
-- the thousandth and the day it was read for. One row at most per
-- invoice, issued with it and never changed; its taxed lines carry the
-- rate. The destination itself, which may be a person's address, is kept
-- nowhere.
CREATE TABLE invoice.rated (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  invoice text PRIMARY KEY REFERENCES invoice.invoice,
  service text NOT NULL CHECK (service ~ '\S'),
  jurisdiction text NOT NULL CHECK (jurisdiction ~ '\S'),
  code text NOT NULL,
  rate numeric(6, 3) NOT NULL CHECK (rate >= 0),
  day date NOT NULL
);

CREATE FUNCTION invoice.stays_rated() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the sales tax of % never changes once issued', OLD.invoice
    USING ERRCODE = 'triggered_action_exception';
END
$$;

CREATE TRIGGER stays_rated BEFORE UPDATE OR DELETE ON invoice.rated
  FOR EACH ROW EXECUTE FUNCTION invoice.stays_rated();

GRANT SELECT ON invoice.rated TO cella_app, cella_guards;
GRANT INSERT ON invoice.rated TO cella_app;
