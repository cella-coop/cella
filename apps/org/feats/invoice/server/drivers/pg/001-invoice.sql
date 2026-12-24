CREATE SCHEMA invoice;

-- A series and the right to number in it. `issue` is bounded: it spends
-- the next number from the right granted in advance and waits only when the
-- right runs out. `until` is the last number the right covers; at rung 1 the
-- server holds the only right, granted without end (`until` is NULL), so it
-- never runs out. A device's right at rung 2 has an end, and a number past
-- it needs a fresh grant, which is ordered.
CREATE TABLE invoice.series (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  name text PRIMARY KEY,
  next integer NOT NULL CHECK (next > 0),
  until integer CHECK (until > 0)
);

-- What appears on the invoice as issued. The contact record it bills is the
-- contact-invoice graft's; `bill_to` is the name as printed. A NULL `vat`
-- is an invoice without VAT.
CREATE TABLE invoice.invoice (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  id text PRIMARY KEY,
  series text NOT NULL REFERENCES invoice.series,
  number integer NOT NULL CHECK (number > 0),
  issued date NOT NULL,
  due date NOT NULL,
  bill_to text NOT NULL,
  label text NOT NULL,
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  net cella.amount NOT NULL,
  vat cella.amount,
  total cella.amount NOT NULL,
  sent date,
  voided date,
  reason text,
  UNIQUE (series, number),
  CHECK (cella.minor(total) = cella.minor(net) + coalesce(cella.minor(vat), 0)),
  CHECK ((voided IS NULL) = (reason IS NULL)),
  CHECK (due >= issued)
);

CREATE TABLE invoice.line (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  invoice text NOT NULL REFERENCES invoice.invoice,
  n integer NOT NULL CHECK (n > 0),
  description text NOT NULL,
  quantity numeric(12, 3) NOT NULL CHECK (quantity > 0),
  unit_price cella.amount NOT NULL,
  amount cella.amount NOT NULL,
  -- A percentage: 20 for France's standard rate, 9.375 for a sales tax
  -- in California, whose rates run to the thousandth.
  vat_rate numeric(6, 3) NOT NULL CHECK (vat_rate >= 0),
  PRIMARY KEY (invoice, n),
  CHECK (cella.minor(amount) = cella.line_amount(quantity, cella.minor(unit_price)))
);

-- Each levy a line bears beside its VAT, where its jurisdiction stacks one
-- on it (the VAT library's levies): Quebec's QST beside the GST, by its key,
-- `qst`, and its rate in percent to the thousandth. Its tax is the line's
-- amount at that rate, rounded by `cella.line_vat` on its own, and the
-- invoice's `vat` holds every levy's. A line's VAT, the first levy, is its
-- own `vat_rate`, never a row here.
CREATE TABLE invoice.stacked (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  invoice text NOT NULL,
  n integer NOT NULL,
  levy text NOT NULL CHECK (levy ~ '^[a-z]+$' AND levy <> 'vat'),
  rate numeric(6, 3) NOT NULL CHECK (rate >= 0),
  PRIMARY KEY (invoice, n, levy),
  FOREIGN KEY (invoice, n) REFERENCES invoice.line
);

-- Money received, a fact from the bank, ordered by its receipt. The bank's
-- reference names the transfer: the same one recorded twice is one payment.
CREATE TABLE invoice.payment (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice text NOT NULL REFERENCES invoice.invoice,
  receipt bigint NOT NULL UNIQUE,
  at date NOT NULL,
  amount cella.amount NOT NULL,
  method text NOT NULL DEFAULT 'transfer',
  reference text NOT NULL,
  UNIQUE (invoice, reference)
);

-- A send's delivery over Peppol (index.md, "Delivery"): the message a
-- send's entry asked an access point to deliver, under the message's key,
-- `<id> to <receiver>`, with the access point by its driver's name, the
-- receiver and the profile it travels under; `at` its receipt, the moment
-- the receiver's access point acknowledged it, null while the delivery is
-- pending. A send asking a key again asks nothing new, and `deliver`
-- records a receipt once, the first kept.
CREATE TABLE invoice.delivery (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  key text PRIMARY KEY,
  invoice text NOT NULL REFERENCES invoice.invoice,
  access text NOT NULL CHECK (access ~ '\S'),
  receiver text NOT NULL CHECK (receiver ~ '\S'),
  profile text NOT NULL CHECK (profile IN ('bis', 'ehf')),
  at timestamptz
);

-- A rate as invoice reads it out: with two decimals where it has no
-- third, `20.00`, and with its three where it has, `9.375`.
CREATE FUNCTION invoice.percent(rate numeric) RETURNS numeric
LANGUAGE sql IMMUTABLE
RETURN CASE WHEN rate = round(rate, 2) THEN round(rate, 2) ELSE rate END;

-- An invoice's id: its series and its number, `F-2026-0056`.
CREATE FUNCTION invoice.number_id(series text, number integer) RETURNS text
LANGUAGE sql IMMUTABLE
RETURN series || '-' || lpad(number::text, greatest(4, length(number::text)), '0');

-- Spends the next number of a series from its right. A number already
-- issued is never issued again; a right that has run out refuses, since
-- what follows is an ordered grant.
CREATE FUNCTION invoice.spend(name text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  n integer;
  upto integer;
BEGIN
  UPDATE invoice.series s SET next = s.next + 1 WHERE s.name = spend.name
    RETURNING s.next - 1, s.until INTO n, upto;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no series %', name USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF upto IS NOT NULL AND n > upto THEN
    RAISE EXCEPTION 'the right to % ends at %; a further number needs a new grant', name, upto
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF EXISTS (SELECT FROM invoice.invoice i WHERE i.series = spend.name AND i.number = n) THEN
    RAISE EXCEPTION '% is already issued: a number is never reused', invoice.number_id(name, n)
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN n;
END
$$;

-- An invoice's net is the sum of its lines. Deferred, as its lines follow it.
CREATE FUNCTION invoice.adds_up() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  ref text;
  net bigint;
  lines bigint;
BEGIN
  IF TG_TABLE_NAME = 'invoice' THEN
    ref := NEW.id;
  ELSE
    ref := NEW.invoice;
  END IF;
  SELECT cella.minor(i.net), (SELECT sum(cella.minor(l.amount)) FROM invoice.line l WHERE l.invoice = i.id)
  INTO net, lines
  FROM invoice.invoice i WHERE i.id = ref;
  IF lines IS DISTINCT FROM net THEN
    RAISE EXCEPTION '%: the lines make % cents, the net %', ref, coalesce(lines, 0), net
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER adds_up AFTER INSERT ON invoice.invoice
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION invoice.adds_up();
CREATE CONSTRAINT TRIGGER adds_up AFTER INSERT ON invoice.line
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION invoice.adds_up();

-- An issued invoice never changes: it is sent once, voided once, and a
-- voided invoice is not sent again. A correction is a void and a reissue.
CREATE FUNCTION invoice.stays_issued() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'line' THEN
    RAISE EXCEPTION 'the lines of % never change once issued', OLD.invoice
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF (NEW.id, NEW.series, NEW.number, NEW.issued, NEW.due, NEW.bill_to, NEW.label,
      cella.minor(NEW.net), cella.minor(NEW.vat), cella.minor(NEW.total))
    IS DISTINCT FROM (OLD.id, OLD.series, OLD.number, OLD.issued, OLD.due, OLD.bill_to, OLD.label,
      cella.minor(OLD.net), cella.minor(OLD.vat), cella.minor(OLD.total))
  THEN
    RAISE EXCEPTION '% is issued and never changes; void it and reissue', OLD.id
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF OLD.sent IS NOT NULL AND NEW.sent IS DISTINCT FROM OLD.sent THEN
    RAISE EXCEPTION '% was sent on %', OLD.id, OLD.sent USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF OLD.voided IS NOT NULL AND (NEW.voided, NEW.reason) IS DISTINCT FROM (OLD.voided, OLD.reason) THEN
    RAISE EXCEPTION '% was voided on %', OLD.id, OLD.voided USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF OLD.voided IS NOT NULL AND NEW.sent IS DISTINCT FROM OLD.sent THEN
    RAISE EXCEPTION '% is voided and is not sent', OLD.id USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER stays_issued BEFORE UPDATE ON invoice.invoice
  FOR EACH ROW EXECUTE FUNCTION invoice.stays_issued();
CREATE TRIGGER stays_issued BEFORE UPDATE OR DELETE ON invoice.line
  FOR EACH ROW EXECUTE FUNCTION invoice.stays_issued();

-- A line's stacked levies are issued with it and never change either.
CREATE FUNCTION invoice.stays_stacked() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the levies on the lines of % never change once issued', OLD.invoice
    USING ERRCODE = 'triggered_action_exception';
END
$$;

CREATE TRIGGER stays_stacked BEFORE UPDATE OR DELETE ON invoice.stacked
  FOR EACH ROW EXECUTE FUNCTION invoice.stays_stacked();

-- An invoice is voided once. It fires by the columns an update sets, not
-- by the values it changes, so voiding it again on the day of the first,
-- for the same reason, is refused too; the reason's redaction sets no
-- `voided`.
CREATE FUNCTION invoice.voided_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.voided IS NOT NULL THEN
    RAISE EXCEPTION '% was voided on %', OLD.id, OLD.voided USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER voided_once BEFORE UPDATE OF voided ON invoice.invoice
  FOR EACH ROW EXECUTE FUNCTION invoice.voided_once();

-- A delivery is asked once and acknowledged once: what it delivers never
-- changes, and its receipt, once recorded, stands.
CREATE FUNCTION invoice.delivered_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR (NEW.key, NEW.invoice, NEW.access, NEW.receiver, NEW.profile)
    IS DISTINCT FROM (OLD.key, OLD.invoice, OLD.access, OLD.receiver, OLD.profile)
  THEN
    RAISE EXCEPTION 'the delivery % never changes once asked', OLD.key USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF OLD.at IS NOT NULL AND NEW.at IS DISTINCT FROM OLD.at THEN
    RAISE EXCEPTION 'the delivery % was acknowledged at %', OLD.key, OLD.at USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER delivered_once BEFORE UPDATE OR DELETE ON invoice.delivery
  FOR EACH ROW EXECUTE FUNCTION invoice.delivered_once();

-- Where each invoice stands, read from its payments, in cents. A payment
-- beyond the total is not refused: the excess is a credit owed to the
-- client. A voided invoice owes nothing and holds no credit: it takes no
-- payment, and one paid is never voided.
CREATE VIEW invoice.standing WITH (security_invoker = true) AS
SELECT i.id, i.bill_to, i.due, cella.minor(i.total) AS total, coalesce(p.paid, 0) AS paid,
  CASE WHEN i.voided IS NOT NULL THEN 0
       ELSE greatest(cella.minor(i.total) - coalesce(p.paid, 0), 0) END AS owed,
  CASE WHEN i.voided IS NOT NULL THEN 0
       ELSE greatest(coalesce(p.paid, 0) - cella.minor(i.total), 0) END AS credit,
  CASE WHEN i.voided IS NOT NULL THEN 'voided'
       WHEN coalesce(p.paid, 0) = 0 THEN 'unpaid'
       WHEN p.paid < cella.minor(i.total) THEN 'partial'
       WHEN p.paid = cella.minor(i.total) THEN 'paid'
       ELSE 'overpaid' END AS state,
  i.currency
FROM invoice.invoice i
LEFT JOIN (
  SELECT invoice, sum(cella.minor(amount))::bigint AS paid FROM invoice.payment GROUP BY invoice
) p ON p.invoice = i.id;

COMMENT ON VIEW invoice.standing IS 'query: where each invoice stands, its total, paid, owed and credit in cents of its currency, and its state';

-- Each guard's WHENs are invoice's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly, and its THENs
-- their words, its reason and its fix with the values it read, a sqlOnly
-- rule's among them; _tests/conformance.test.ts holds them equal.

-- invoice:invoice:issue — the write issued the invoice on the verdict
-- date, with the series' last number, the one after the number before it,
-- and not dated before it.
CREATE FUNCTION invoice.numbered(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN i.id IS NULL THEN 'no invoice ' || coalesce(x.id::text, 'none') || '. Name an invoice the coop holds.'
    WHEN i.issued IS DISTINCT FROM cella.verdict_date() THEN coalesce(i.id::text, 'none') || ' was not issued by this write. Issue a new invoice.'
    WHEN s.next IS DISTINCT FROM i.number + 1 THEN coalesce(i.id::text, 'none') || ' is not the last number of ' || coalesce(i.series::text, 'none') || '. Issue the next number of the series.'
    WHEN i.number > 1 AND NOT EXISTS (
      SELECT FROM invoice.invoice q WHERE q.series = i.series AND q.number = i.number - 1
    ) THEN coalesce(i.id::text, 'none') || ' leaves a gap: ' || coalesce(invoice.number_id(i.series, i.number - 1)::text, 'none')
      || ' was never issued. Issue ' || coalesce(invoice.number_id(i.series, i.number - 1)::text, 'none') || ' first.'
    WHEN EXISTS (
      SELECT FROM invoice.invoice q WHERE q.series = i.series AND q.number < i.number AND q.issued > i.issued
    ) THEN coalesce(i.id::text, 'none') || ' is dated before an earlier number of ' || coalesce(i.series::text, 'none')
      || '. Issue it on or after the day of the number before it.'
  END
  FROM (SELECT payload ->> 'invoice' AS id) x
  LEFT JOIN invoice.invoice i ON i.id = x.id
  LEFT JOIN invoice.series s ON s.name = i.series;
END;

-- invoice:invoice:void — the write voided the invoice on the verdict date,
-- and no payment was received before it: a paid invoice is not voided.
CREATE FUNCTION invoice.voids(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN i.id IS NULL THEN 'no invoice ' || coalesce(x.id::text, 'none') || '. Name an invoice the coop holds.'
    WHEN i.voided IS DISTINCT FROM cella.verdict_date() THEN coalesce(i.id::text, 'none') || ' was not voided by this write. Void an issued invoice.'
    WHEN EXISTS (SELECT FROM invoice.payment p WHERE p.invoice = i.id)
      THEN coalesce(i.id::text, 'none') || ' has a payment, so it is not voided. Refund or apply what was paid.'
  END
  FROM (SELECT payload ->> 'invoice' AS id) x
  LEFT JOIN invoice.invoice i ON i.id = x.id;
END;

-- invoice:invoice:payment — the invoice paid is there and not voided: a
-- voided invoice takes no payment, and what its client pays goes to the
-- invoice reissued in its place.
CREATE FUNCTION invoice.payable(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN i.id IS NULL THEN 'no invoice ' || coalesce(x.id::text, 'none') || '. Name an invoice the coop holds.'
    WHEN i.voided IS NOT NULL THEN coalesce(i.id::text, 'none') || ' was voided on ' || coalesce(i.voided::text, 'none') || ', so it takes no payment. Record it against the invoice reissued in its place, or refund it.'
  END
  FROM (SELECT payload ->> 'invoice' AS id) x
  LEFT JOIN invoice.invoice i ON i.id = x.id;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('invoice:invoice:issue', 'invoice.numbered(jsonb)', 'invoice'),
  ('invoice:invoice:payment', 'invoice.payable(jsonb)', 'invoice'),
  ('invoice:invoice:void', 'invoice.voids(jsonb)', 'invoice');

GRANT USAGE ON SCHEMA invoice TO cella_app, cella_guards;
GRANT SELECT ON ALL TABLES IN SCHEMA invoice TO cella_app, cella_guards;
GRANT INSERT ON invoice.invoice, invoice.line, invoice.stacked, invoice.payment, invoice.delivery TO cella_app;
GRANT UPDATE (sent, voided, reason) ON invoice.invoice TO cella_app;
GRANT UPDATE (at) ON invoice.delivery TO cella_app;
GRANT UPDATE (next) ON invoice.series TO cella_app;
