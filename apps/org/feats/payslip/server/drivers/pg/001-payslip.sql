CREATE SCHEMA payslip;

-- What the coop pays: the rates of the contributions on gross pay, the
-- employee's taken from it and the employer's on top of it, until an
-- integration computes them line by line; and the widest ratio its guards
-- allow between the highest and the lowest salary.
CREATE TABLE payslip.terms (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  one boolean PRIMARY KEY DEFAULT true CHECK (one),
  employee numeric(5, 2) NOT NULL CHECK (employee >= 0 AND employee < 100),
  employer numeric(5, 2) NOT NULL CHECK (employer >= 0),
  ratio numeric(4, 2) NOT NULL CHECK (ratio >= 1)
);

-- A member's monthly gross salary from a day on, until its last day where
-- it has one, in force on each day between, both included, until a later
-- one replaces it. The member is an address, as text; that it is a
-- worker's, and ends when they leave, is the employment-payslip graft's.
CREATE TABLE payslip.salary (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  member text NOT NULL,
  "from" date NOT NULL,
  until date,
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  gross cella.amount NOT NULL,
  PRIMARY KEY (member, "from"),
  CHECK (until IS NULL OR until >= "from")
);

-- A month's pay run: prepared, then approved, then paid, each once.
CREATE TABLE payslip.run (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  month text PRIMARY KEY CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  generated date NOT NULL,
  approved date,
  approver text,
  paid date,
  CHECK ((approved IS NULL) = (approver IS NULL)),
  CHECK (paid IS NULL OR approved IS NOT NULL)
);

-- A member's payslip for a month, in cents: gross pay, the employee's
-- contributions, the employer's, and net pay; and the time they worked,
-- in minutes, where their month was timed.
CREATE TABLE payslip.payslip (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  month text NOT NULL REFERENCES payslip.run,
  member text NOT NULL,
  minutes integer CHECK (minutes >= 0),
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  gross cella.amount NOT NULL,
  employee cella.amount NOT NULL,
  employer cella.amount NOT NULL,
  net cella.amount NOT NULL,
  PRIMARY KEY (month, member),
  CHECK (cella.minor(gross) = cella.minor(employee) + cella.minor(net))
);

-- The first day of a month, and the first after it.
CREATE FUNCTION payslip.first(month text) RETURNS date
LANGUAGE sql IMMUTABLE
RETURN to_date(month || '-01', 'YYYY-MM-DD');

CREATE FUNCTION payslip.after(month text) RETURNS date
LANGUAGE sql IMMUTABLE
RETURN (to_date(month || '-01', 'YYYY-MM-DD') + interval '1 month')::date;

-- What each salaried member is due for a month: the salary in force on its
-- first day, and the contributions at the terms' rates, to the minor unit
-- by the coop's rounding mode, in the salary's currency; a salary that
-- ended before the month is due nothing in it.
CREATE FUNCTION payslip.due(month text)
RETURNS TABLE (member text, gross bigint, employee bigint, employer bigint, net bigint, currency char(3))
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT s.member, s.gross,
         cella.round(s.gross * t.employee / 100, cella.rounding()),
         cella.round(s.gross * t.employer / 100, cella.rounding()),
         s.gross - cella.round(s.gross * t.employee / 100, cella.rounding()),
         s.currency
  FROM (
    SELECT DISTINCT ON (x.member) x.member, x.until, x.currency, cella.minor(x.gross) AS gross
    FROM payslip.salary x
    WHERE x."from" <= payslip.first(due.month)
    ORDER BY x.member, x."from" DESC
  ) s
  CROSS JOIN payslip.terms t
  WHERE s.until IS NULL OR s.until >= payslip.first(due.month);
END;

-- The one currency of a month's run: its payslips', or, before it has
-- any, its salaried members' dues', the coop's base for none. A run sums
-- its pay into one gross and one entry, so one whose salaries name
-- several currencies is refused, never totalled across them nor labelled
-- with one of them, until foreign exchange is built.
CREATE FUNCTION payslip.currency(month text) RETURNS char(3)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  named text[] := coalesce(
    (SELECT array_agg(DISTINCT p.currency::text ORDER BY p.currency::text) FROM payslip.payslip p WHERE p.month = currency.month),
    (SELECT array_agg(DISTINCT d.currency::text ORDER BY d.currency::text) FROM payslip.due(currency.month) d));
BEGIN
  IF cardinality(named) > 1 THEN
    RAISE EXCEPTION '%''s salaries are in %: a run sums its pay in one currency, and foreign exchange is not yet supported: pay every salary of the month in one currency',
      month, array_to_string(named, ' and ')
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN coalesce(named[1], cella.base());
END
$$;

-- A run's payslips never change once it is approved, nor its approval and
-- payment once made.
CREATE FUNCTION payslip.stays() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'run' THEN
    IF OLD.approved IS NOT NULL AND (NEW.approved, NEW.approver) IS DISTINCT FROM (OLD.approved, OLD.approver) THEN
      RAISE EXCEPTION 'the % run was approved on %', OLD.month, OLD.approved
        USING ERRCODE = 'triggered_action_exception';
    END IF;
    IF OLD.paid IS NOT NULL THEN
      RAISE EXCEPTION 'the % run was paid on %', OLD.month, OLD.paid
        USING ERRCODE = 'triggered_action_exception';
    END IF;
    IF NEW.paid IS NOT NULL AND NEW.approved IS NULL THEN
      RAISE EXCEPTION 'the % run is not approved', OLD.month
        USING ERRCODE = 'triggered_action_exception';
    END IF;
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT FROM payslip.run r WHERE r.month = coalesce(NEW.month, OLD.month) AND r.approved IS NOT NULL) THEN
    RAISE EXCEPTION 'the % run is approved: its payslips never change', coalesce(NEW.month, OLD.month)
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN coalesce(NEW, OLD);
END
$$;

CREATE TRIGGER stays BEFORE UPDATE ON payslip.run
  FOR EACH ROW EXECUTE FUNCTION payslip.stays();

-- A run is approved once. It fires by the columns an update sets, not by
-- the values it changes, so approving it again on the day of the first,
-- by the same approver, is refused too.
CREATE FUNCTION payslip.approved_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.approved IS NOT NULL THEN
    RAISE EXCEPTION 'the % run was approved on %', OLD.month, OLD.approved
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER approved_once BEFORE UPDATE OF approved ON payslip.run
  FOR EACH ROW EXECUTE FUNCTION payslip.approved_once();

-- A month has one run: a second is refused, whatever wrote it.
CREATE FUNCTION payslip.once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM payslip.run r WHERE r.month = NEW.month) THEN
    RAISE EXCEPTION 'the % run was prepared on %', NEW.month, (SELECT r.generated FROM payslip.run r WHERE r.month = NEW.month)
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER once BEFORE INSERT ON payslip.run
  FOR EACH ROW EXECUTE FUNCTION payslip.once();
CREATE TRIGGER stays BEFORE INSERT OR UPDATE OR DELETE ON payslip.payslip
  FOR EACH ROW EXECUTE FUNCTION payslip.stays();

-- Each guard's WHENs are payslip's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly, and its THENs their
-- words, its reason and its fix with the values it read;
-- _tests/conformance.test.ts holds them equal.

-- payslip:run:generate — the write prepared the month's run on the verdict
-- date, with exactly the payslips its salaried members are due, each in
-- its salary's currency, all in one: a run sums its pay, so one whose
-- payslips name several currencies is refused, as `payslip.currency` refuses it in the write,
-- until foreign exchange is built.
CREATE FUNCTION payslip.generates(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN r.month IS NULL OR r.generated IS DISTINCT FROM cella.verdict_date()
      THEN coalesce(x.month::text, 'none') || '''s run was not prepared by this write. Prepare the run of a month with salaried members.'
    WHEN NOT EXISTS (SELECT FROM payslip.due(x.month))
      THEN coalesce(x.month::text, 'none') || ' has no salaried member. Prepare a month whose members hold a salary.'
    WHEN (SELECT count(DISTINCT p.currency) FROM payslip.payslip p WHERE p.month = x.month) > 1
      THEN coalesce(x.month::text, 'none') || '''s payslips are in '
        || coalesce((SELECT string_agg(DISTINCT p.currency::text, ' and ' ORDER BY p.currency::text) FROM payslip.payslip p WHERE p.month = x.month)::text, 'none')
        || ': a run sums its pay in one currency, and foreign exchange is not yet supported. Pay every salary of the month in one currency.'
    WHEN EXISTS (
      (SELECT d.member, d.currency, d.gross, d.employee, d.employer, d.net FROM payslip.due(x.month) d)
      EXCEPT
      (SELECT p.member, p.currency, cella.minor(p.gross), cella.minor(p.employee), cella.minor(p.employer), cella.minor(p.net) FROM payslip.payslip p WHERE p.month = x.month)
    ) OR EXISTS (
      (SELECT p.member, p.currency, cella.minor(p.gross), cella.minor(p.employee), cella.minor(p.employer), cella.minor(p.net) FROM payslip.payslip p WHERE p.month = x.month)
      EXCEPT
      (SELECT d.member, d.currency, d.gross, d.employee, d.employer, d.net FROM payslip.due(x.month) d)
    ) THEN coalesce(x.month::text, 'none') || '''s payslips are not what its salaried members are due. Prepare the run again from its salaries.'
  END
  FROM (SELECT payload ->> 'month' AS month) x
  LEFT JOIN payslip.run r ON r.month = x.month;
END;

-- Whether a run's pay spreads wider than the coop's ratio between the
-- highest and the lowest gross salary. A run's payslips are in one
-- currency, since `payslip.currency` refuses a run that names several, so
-- the two compare like with like.
CREATE FUNCTION payslip.spread(month text) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(s.top > s.bottom * t.ratio, false)
  FROM (
    SELECT max(cella.minor(p.gross)) AS top, min(cella.minor(p.gross)) AS bottom FROM payslip.payslip p WHERE p.month = spread.month
  ) s
  CROSS JOIN payslip.terms t;
END;

-- payslip:run:approve — the write approved a prepared run on the verdict
-- date, and its pay keeps within the coop's ratio.
CREATE FUNCTION payslip.approves(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN r.month IS NULL THEN 'no run for ' || coalesce(x.month::text, 'none') || '. Prepare the month''s run first.'
    WHEN r.approved IS DISTINCT FROM cella.verdict_date() OR r.approver IS DISTINCT FROM cella.actor()
      THEN coalesce(x.month::text, 'none') || '''s run was not approved by this write. Approve a prepared run.'
    WHEN payslip.spread(r.month)
      THEN coalesce(x.month::text, 'none') || '''s highest salary, '
        || coalesce((SELECT max(cella.minor(p.gross)) FROM payslip.payslip p WHERE p.month = x.month)::text, 'none')
        || ' cents, is more than ' || coalesce((SELECT t.ratio FROM payslip.terms t)::text, 'none')
        || ' times its lowest, ' || coalesce((SELECT min(cella.minor(p.gross)) FROM payslip.payslip p WHERE p.month = x.month)::text, 'none')
        || ' cents. Keep its highest salary within the ratio of its lowest.'
  END
  FROM (SELECT payload ->> 'month' AS month) x
  LEFT JOIN payslip.run r ON r.month = x.month;
END;

-- payslip:run:pay — the write paid an approved run on the verdict date.
CREATE FUNCTION payslip.pays(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN r.month IS NULL THEN 'no run for ' || coalesce(x.month::text, 'none') || '. Prepare the month''s run first.'
    WHEN r.paid IS DISTINCT FROM cella.verdict_date() THEN coalesce(x.month::text, 'none') || '''s run was not paid by this write. Pay an approved run.'
  END
  FROM (SELECT payload ->> 'month' AS month) x
  LEFT JOIN payslip.run r ON r.month = x.month;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('payslip:run:generate', 'payslip.generates(jsonb)', 'payslip'),
  ('payslip:run:approve', 'payslip.approves(jsonb)', 'payslip'),
  ('payslip:run:pay', 'payslip.pays(jsonb)', 'payslip');

GRANT USAGE ON SCHEMA payslip TO cella_app, cella_guards;
GRANT SELECT ON ALL TABLES IN SCHEMA payslip TO cella_app, cella_guards;
GRANT INSERT ON payslip.run, payslip.payslip TO cella_app;
GRANT UPDATE (approved, approver, paid, generated) ON payslip.run TO cella_app;
GRANT UPDATE (minutes) ON payslip.payslip TO cella_app;
