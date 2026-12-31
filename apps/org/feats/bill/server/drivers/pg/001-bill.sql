CREATE SCHEMA bill;

CREATE SEQUENCE bill.number;

-- A supplier's bill, as it came: who sent it and their own number for it,
-- the date it bears and when it falls due, what it was for, the account of
-- class 6 it is charged to, and its amounts, counted line by line by the
-- VAT core library (a NULL `vat` is a bill without VAT). Then who recorded
-- it, who approved it and when it was paid. The supplier is a name, as
-- text; a supplier as a record of its own waits on a contact feat.
CREATE TABLE bill.bill (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  id text PRIMARY KEY DEFAULT 'bi-' || to_char(nextval('bill.number'), 'FM9999999999999990000'),
  supplier text NOT NULL CHECK (supplier <> ''),
  reference text NOT NULL CHECK (reference <> ''),
  issued date NOT NULL,
  due date NOT NULL,
  label text NOT NULL CHECK (label <> ''),
  category text NOT NULL CHECK (category ~ '^6[0-9]+$'),
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  net cella.amount NOT NULL,
  vat cella.amount,
  total cella.amount NOT NULL,
  status text NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded', 'approved', 'paid')),
  recorded date NOT NULL,
  recorder text NOT NULL,
  approved date,
  approver text,
  paid date,
  UNIQUE (supplier, reference),
  CHECK (cella.minor(total) = cella.minor(net) + coalesce(cella.minor(vat), 0)),
  CHECK (due >= issued),
  CHECK ((approved IS NULL) = (approver IS NULL)),
  CHECK ((status IN ('approved', 'paid')) = (approved IS NOT NULL)),
  CHECK ((status = 'paid') = (paid IS NOT NULL))
);

CREATE INDEX ON bill.bill (status, due);

CREATE TABLE bill.line (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  bill text NOT NULL REFERENCES bill.bill,
  n integer NOT NULL CHECK (n > 0),
  description text NOT NULL,
  quantity numeric(12, 3) NOT NULL CHECK (quantity > 0),
  unit_price cella.amount NOT NULL,
  amount cella.amount NOT NULL,
  -- A percentage: 20 for France's standard rate, 8.875 for a sales tax
  -- typed to the thousandth.
  vat_rate numeric(6, 3) NOT NULL CHECK (vat_rate >= 0),
  PRIMARY KEY (bill, n),
  CHECK (cella.minor(amount) = cella.line_amount(quantity, cella.minor(unit_price)))
);

-- Each levy a line bears beside its VAT, where its jurisdiction stacks one
-- on it (the VAT library's levies): Quebec's QST beside the GST, by its
-- key, `qst`, and its rate in percent to the thousandth. Its tax is the
-- line's amount at that rate, rounded by `cella.line_vat` on its own, and
-- the bill's `vat` holds every levy's. A line's VAT, the first levy, is
-- its own `vat_rate`, never a row here.
CREATE TABLE bill.stacked (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  bill text NOT NULL,
  n integer NOT NULL,
  levy text NOT NULL CHECK (levy ~ '^[a-z]+$' AND levy <> 'vat'),
  rate numeric(6, 3) NOT NULL CHECK (rate >= 0),
  PRIMARY KEY (bill, n, levy),
  FOREIGN KEY (bill, n) REFERENCES bill.line
);

-- A rate as bill reads it out: with two decimals where it has no third,
-- `20.00`, and with its three where it has, `8.875`.
CREATE FUNCTION bill.percent(rate numeric) RETURNS numeric
LANGUAGE sql IMMUTABLE
RETURN CASE WHEN rate = round(rate, 2) THEN round(rate, 2) ELSE round(rate, 3) END;

-- A bill's net is the sum of its lines, and its VAT the sum of their tax,
-- each line's VAT and every levy stacked on it.
-- Deferred, as its lines follow it.
CREATE FUNCTION bill.adds_up() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  ref text;
  net bigint;
  vat bigint;
  lines bigint;
  taxed bigint;
BEGIN
  IF TG_TABLE_NAME = 'bill' THEN
    ref := NEW.id;
  ELSE
    ref := NEW.bill;
  END IF;
  SELECT cella.minor(b.net), coalesce(cella.minor(b.vat), 0), l.amount, l.vat
  INTO net, vat, lines, taxed
  FROM bill.bill b
  LEFT JOIN LATERAL (
    SELECT sum(cella.minor(x.amount)) AS amount,
           sum(cella.line_vat(cella.minor(x.amount), x.vat_rate)
             + coalesce((SELECT sum(cella.line_vat(cella.minor(x.amount), s.rate)) FROM bill.stacked s WHERE s.bill = x.bill AND s.n = x.n), 0)) AS vat
    FROM bill.line x WHERE x.bill = b.id
  ) l ON true
  WHERE b.id = ref;
  IF lines IS DISTINCT FROM net THEN
    RAISE EXCEPTION '%: the lines make % cents, the net %', ref, coalesce(lines, 0), net
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF coalesce(taxed, 0) <> vat THEN
    RAISE EXCEPTION '%: the lines'' VAT makes % cents, the bill %', ref, coalesce(taxed, 0), vat
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER adds_up AFTER INSERT ON bill.bill
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bill.adds_up();
CREATE CONSTRAINT TRIGGER adds_up AFTER INSERT ON bill.line
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bill.adds_up();

-- A bill moves only along its lifecycle, recorded, approved, then paid,
-- each once; its figures and its lines never change once recorded. Its
-- body, its free-form discussion, is neither: the trigger on a bill fires
-- on an update that sets any column but the body, so a save of the body
-- alone passes at any step, and when repeated. It fires by the columns an
-- update sets, not by the values it changes: approving or paying a bill
-- a second time sets its status to the one it holds, and is refused as
-- "already". A column `bill.bill` gains is added to its list.
CREATE FUNCTION bill.moves() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'line' THEN
    RAISE EXCEPTION 'the lines of % never change once recorded', OLD.bill
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION '% was recorded and is never deleted', OLD.id
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF (NEW.id, NEW.supplier, NEW.reference, NEW.issued, NEW.due, NEW.label, NEW.category, NEW.currency,
      cella.minor(NEW.net), cella.minor(NEW.vat), cella.minor(NEW.total), NEW.recorded, NEW.recorder)
    IS DISTINCT FROM (OLD.id, OLD.supplier, OLD.reference, OLD.issued, OLD.due, OLD.label, OLD.category, OLD.currency,
      cella.minor(OLD.net), cella.minor(OLD.vat), cella.minor(OLD.total), OLD.recorded, OLD.recorder)
  THEN
    RAISE EXCEPTION '% was recorded: its figures never change', OLD.id
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NEW.status = OLD.status THEN
    RAISE EXCEPTION '% is % already', OLD.id, OLD.status
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF (OLD.status, NEW.status) NOT IN (('recorded', 'approved'), ('approved', 'paid')) THEN
    RAISE EXCEPTION '% is %, and cannot become %', OLD.id, OLD.status, NEW.status
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER moves BEFORE UPDATE OF circle, id, supplier, reference, issued, due, label, category, currency, net, vat, total, status, recorded, recorder, approved, approver, paid OR DELETE ON bill.bill
  FOR EACH ROW EXECUTE FUNCTION bill.moves();
CREATE TRIGGER moves BEFORE UPDATE OR DELETE ON bill.line
  FOR EACH ROW EXECUTE FUNCTION bill.moves();

-- A line's stacked levies are recorded with it and never change either.
CREATE FUNCTION bill.stays_stacked() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the levies on the lines of % never change once recorded', OLD.bill
    USING ERRCODE = 'triggered_action_exception';
END
$$;

CREATE TRIGGER stays_stacked BEFORE UPDATE OR DELETE ON bill.stacked
  FOR EACH ROW EXECUTE FUNCTION bill.stays_stacked();

-- A bill's tax by levy and rate, in cents: the net of its lines at each
-- rate of each levy and the tax on it, the VAT, `vat`, at each line's own
-- rate and each levy stacked on it at its own, each line's rounded by
-- `cella.line_vat`, so the levies and rates add up to the bill's `vat`.
CREATE VIEW bill.taxed WITH (security_invoker = true) AS
SELECT t.bill, t.levy, bill.percent(t.rate) AS rate,
       sum(cella.minor(t.amount))::bigint AS base,
       sum(cella.line_vat(cella.minor(t.amount), t.rate))::bigint AS tax
FROM (
  SELECT l.bill, 'vat' AS levy, l.vat_rate AS rate, l.amount FROM bill.line l
  UNION ALL
  SELECT s.bill, s.levy, s.rate, l.amount FROM bill.stacked s JOIN bill.line l ON l.bill = s.bill AND l.n = s.n
) t
GROUP BY t.bill, t.levy, t.rate;

-- Each guard's WHENs are bill's rules, shared/models/rules.ts,
-- compiled by its driver; _tests/conformance.test.ts holds them
-- equal.

-- bill:bill:record — the bill was recorded on the verdict date by the
-- actor, unless the write merged into one recorded before.
CREATE FUNCTION bill.records(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN b.id IS NULL THEN 'no bill ' || coalesce(x.bill::text, 'none') || '. Name a bill the coop holds.'
    WHEN x.merged <> TRUE AND (b.recorded IS DISTINCT FROM cella.verdict_date() OR b.recorder IS DISTINCT FROM cella.actor())
      THEN 'the write did not record ' || coalesce(b.id::text, 'none') || ', by its actor on its day. Record a new bill, or merge into one recorded before.'
  END
  FROM (SELECT payload ->> 'bill' AS bill, coalesce((payload ->> 'merged')::boolean, false) AS merged) x
  LEFT JOIN bill.bill b ON b.id = x.bill;
END;

-- bill:bill:approve — the write approved a recorded bill on the verdict
-- date, as someone other than who recorded it, for the total the payload
-- names, so a mandate's limit caps what was approved.
CREATE FUNCTION bill.approves(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN b.id IS NULL THEN 'no bill ' || coalesce(x.bill::text, 'none') || '. Name a bill the coop holds.'
    WHEN b.status <> 'approved' OR b.approved IS DISTINCT FROM cella.verdict_date() THEN 'the write did not approve the bill on its day. Approve a recorded bill.'
    WHEN b.approver = b.recorder THEN 'who recorded ' || coalesce(b.id::text, 'none') || ' may not approve it too. Ask another approver.'
    WHEN b.approver IS DISTINCT FROM cella.actor() THEN 'the write did not approve ' || coalesce(b.id::text, 'none') || ' by its actor. Approve it as yourself.'
    WHEN x.amount IS DISTINCT FROM cella.minor(b.total)
      THEN coalesce(b.id::text, 'none') || ' comes to ' || coalesce(cella.minor(b.total)::text, 'none') || ' in minor units, not ' || coalesce(x.amount::text, 'none') || '. Name its whole amount.'
  END
  FROM (SELECT payload ->> 'bill' AS bill, (payload ->> 'amount')::bigint AS amount) x
  LEFT JOIN bill.bill b ON b.id = x.bill;
END;

-- bill:bill:pay — the write paid an approved bill on the verdict date, for
-- its whole total.
CREATE FUNCTION bill.pays(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN b.id IS NULL THEN 'no bill ' || coalesce(x.bill::text, 'none') || '. Name a bill the coop holds.'
    WHEN b.status <> 'paid' OR b.paid IS DISTINCT FROM cella.verdict_date() THEN 'the write did not pay the bill on its day. Pay an approved bill.'
    WHEN x.amount IS DISTINCT FROM cella.minor(b.total)
      THEN coalesce(b.id::text, 'none') || ' comes to ' || coalesce(cella.minor(b.total)::text, 'none') || ' in minor units, not ' || coalesce(x.amount::text, 'none') || '. Name its whole amount.'
  END
  FROM (SELECT payload ->> 'bill' AS bill, (payload ->> 'amount')::bigint AS amount) x
  LEFT JOIN bill.bill b ON b.id = x.bill;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('bill:bill:record', 'bill.records(jsonb)', 'bill'),
  ('bill:bill:approve', 'bill.approves(jsonb)', 'bill'),
  ('bill:bill:pay', 'bill.pays(jsonb)', 'bill');

GRANT USAGE ON SCHEMA bill TO cella_app, cella_guards;
GRANT SELECT ON ALL TABLES IN SCHEMA bill TO cella_app, cella_guards;
GRANT INSERT ON bill.bill, bill.line, bill.stacked TO cella_app;
GRANT UPDATE (status, approved, approver, paid) ON bill.bill TO cella_app;
GRANT USAGE ON SEQUENCE bill.number TO cella_app;

-- A bill's line is in its bill's circle, copied as it is made; a line
-- made in the statement that makes its bill, which it cannot see yet,
-- names the bill's circle itself.
CREATE FUNCTION bill.in_its_circle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.circle := coalesce((SELECT b.circle FROM bill.bill b WHERE b.id = NEW.bill), NEW.circle);
  RETURN NEW;
END
$$;

CREATE TRIGGER in_its_circle BEFORE INSERT ON bill.line
  FOR EACH ROW EXECUTE FUNCTION bill.in_its_circle();
