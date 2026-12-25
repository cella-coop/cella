CREATE SCHEMA expense;

CREATE SEQUENCE expense.number;

-- What a member spent for the coop from their own pocket, to be paid back:
-- the day, what it was for, the account of class 6 it is charged to, the
-- amount before VAT, the deductible VAT and each levy stacked on it, and
-- the receipt, a reference until files are stored. Its member is an address, as text; that it is a
-- member's is the expense-membership graft's. The label is the member's own
-- words and stays out of the log.
CREATE TABLE expense.expense (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  id text PRIMARY KEY DEFAULT 'ex-' || to_char(nextval('expense.number'), 'FM9999999999999990000'),
  member text NOT NULL,
  day date NOT NULL,
  label text NOT NULL CHECK (label <> ''),
  category text NOT NULL CHECK (category ~ '^6[0-9]+$'),
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  net cella.amount NOT NULL,
  vat cella.amount,
  -- Each levy its jurisdiction stacks on its VAT, by its key and its tax in
  -- minor units, as its receipt prints it (the VAT library's `Levied`),
  -- `[{"levy": "qst", "cents": 9975}]`; null where it bears none. Its VAT,
  -- the first levy, is `vat`, never an item here.
  levies jsonb CHECK (jsonb_typeof(levies) = 'array'),
  receipt text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'reimbursed', 'refused')),
  submitted date,
  decided date,
  decider text,
  reimbursed date,
  CHECK ((decided IS NULL) = (decider IS NULL)),
  CHECK ((status IN ('approved', 'refused', 'reimbursed')) = (decided IS NOT NULL)),
  CHECK ((status = 'reimbursed') = (reimbursed IS NOT NULL))
);

CREATE INDEX ON expense.expense (member);
CREATE INDEX ON expense.expense (decider, decided);

-- What it comes to, VAT and every levy stacked on it included, in cents.
CREATE FUNCTION expense.total(e expense.expense) RETURNS bigint
LANGUAGE sql IMMUTABLE
RETURN cella.minor(e.net) + coalesce(cella.minor(e.vat), 0)
  + coalesce((SELECT sum((l ->> 'cents')::bigint) FROM jsonb_array_elements(e.levies) l), 0)::bigint;

-- An expense moves only along its lifecycle, shared/models/status.ts:
-- drafted, submitted, then approved and reimbursed, or refused, each step
-- once; a draft is edited in place, and its figures never change once
-- submitted. Anything else is refused whatever wrote it.
CREATE FUNCTION expense.moves() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'draft' AND (NEW.currency, expense.total(NEW), cella.minor(NEW.vat), NEW.levies, NEW.category, NEW.day, NEW.member)
    IS DISTINCT FROM (OLD.currency, expense.total(OLD), cella.minor(OLD.vat), OLD.levies, OLD.category, OLD.day, OLD.member) THEN
    RAISE EXCEPTION '% was submitted: its figures never change', OLD.id
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  -- Each step is taken once: a second approval, refusal or reimbursement
  -- of the same expense is refused.
  IF NEW.status = OLD.status AND OLD.status <> 'draft' THEN
    RAISE EXCEPTION '% is % already', OLD.id, OLD.status
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF (OLD.status, NEW.status) NOT IN (('draft', 'submitted'), ('submitted', 'approved'), ('submitted', 'refused'), ('approved', 'reimbursed'), ('draft', 'draft')) THEN
    RAISE EXCEPTION '% is %, and cannot become %', OLD.id, OLD.status, NEW.status
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

-- It fires by the columns an update sets, every one but the body, which
-- `006-body.sql` adds, not by the values it changes: approving,
-- refusing or reimbursing an expense a second time sets its status to
-- the one it holds, and is refused as "already". A column
-- `expense.expense` gains is added to its list.
CREATE TRIGGER moves BEFORE UPDATE OF circle, id, member, day, label, category, currency, net, vat, levies, receipt, status, submitted, decided, decider, reimbursed ON expense.expense
  FOR EACH ROW EXECUTE FUNCTION expense.moves();

-- Each guard's WHENs are expense's rules, shared/models/rules.ts,
-- compiled by its pg driver; core/ts/_tests/conformance.test.ts holds them
-- equal.

-- expense:expense:capture — an expense is the actor's own, spent on a day
-- that has come.
CREATE FUNCTION expense.captures(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no expense ' || coalesce(x.expense::text, 'none') || '. Name an expense the coop holds.'
    WHEN e.member IS DISTINCT FROM cella.actor() THEN coalesce(e.id::text, 'none') || ' is another member''s expense, and a member claims, edits and submits only their own. Sign in as the member who spent it.'
    WHEN e.day > cella.verdict_date() THEN 'an expense on ' || coalesce(e.day::text, 'none') || ' is in the future. Date it ' || coalesce(cella.verdict_date()::text, 'none') || ' or earlier.'
  END
  FROM (SELECT payload ->> 'expense' AS expense) x
  LEFT JOIN expense.expense e ON e.id = x.expense;
END;

-- expense:expense:update — a member edits their own draft in place,
-- spent on a day that has come, in its currency and for the total the
-- payload names.
CREATE FUNCTION expense.updates(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no expense ' || coalesce(x.expense::text, 'none') || '. Name an expense the coop holds.'
    WHEN e.member IS DISTINCT FROM cella.actor() THEN coalesce(e.id::text, 'none') || ' is another member''s expense, and a member claims, edits and submits only their own. Sign in as the member who spent it.'
    WHEN e.day > cella.verdict_date() THEN 'an expense on ' || coalesce(e.day::text, 'none') || ' is in the future. Date it ' || coalesce(cella.verdict_date()::text, 'none') || ' or earlier.'
    WHEN e.status <> 'draft' THEN coalesce(e.id::text, 'none') || ' is ' || coalesce(e.status::text, 'none') || ', and only a draft is edited. Edit a draft: a submitted claim''s figures never change.'
    WHEN x.currency <> e.currency THEN coalesce(e.id::text, 'none') || ' is in ' || coalesce(e.currency::text, 'none') || ', not ' || coalesce(x.currency::text, 'none') || '. Name the expense''s own currency.'
    WHEN x.amount IS DISTINCT FROM expense.total(e) THEN coalesce(e.id::text, 'none') || ' comes to ' || coalesce(expense.total(e)::text, 'none') || ' in minor units of ' || coalesce(e.currency::text, 'none') || ', not ' || coalesce(x.amount::text, 'none') || '. Name its whole amount, VAT included.'
  END
  FROM (SELECT payload ->> 'expense' AS expense, coalesce(payload ->> 'currency', cella.base()) AS currency, (payload ->> 'amount')::bigint AS amount) x
  LEFT JOIN expense.expense e ON e.id = x.expense;
END;

-- expense:expense:submit — a member submits their own expense, on the
-- verdict date.
CREATE FUNCTION expense.submits(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no expense ' || coalesce(x.expense::text, 'none') || '. Name an expense the coop holds.'
    WHEN e.member IS DISTINCT FROM cella.actor() THEN coalesce(e.id::text, 'none') || ' is another member''s expense, and a member claims, edits and submits only their own. Sign in as the member who spent it.'
    WHEN e.status <> 'submitted' OR e.submitted IS DISTINCT FROM cella.verdict_date() THEN coalesce(e.id::text, 'none') || ' was not submitted by this write. Submit a draft.'
  END
  FROM (SELECT payload ->> 'expense' AS expense) x
  LEFT JOIN expense.expense e ON e.id = x.expense;
END;

-- expense:expense:approve and :refuse — the write decided a submitted
-- expense on the verdict date, as someone other than its member, for the
-- amount and in the currency the payload names, so a mandate's limit caps
-- what was approved.
CREATE FUNCTION expense.decides(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no expense ' || coalesce(x.expense::text, 'none') || '. Name an expense the coop holds.'
    WHEN e.status <> x.status OR e.decided IS DISTINCT FROM cella.verdict_date() OR e.decider IS DISTINCT FROM cella.actor()
      THEN coalesce(e.id::text, 'none') || ' was not ' || coalesce(x.status::text, 'none') || ' by this write. Decide a submitted expense.'
    WHEN e.decider IS NOT DISTINCT FROM e.member THEN 'the claimant may not decide their own expense, ' || coalesce(e.id::text, 'none') || '. Ask another approver.'
    WHEN x.currency <> e.currency THEN coalesce(e.id::text, 'none') || ' is in ' || coalesce(e.currency::text, 'none') || ', not ' || coalesce(x.currency::text, 'none') || '. Name the expense''s own currency.'
    WHEN x.amount IS DISTINCT FROM expense.total(e) THEN coalesce(e.id::text, 'none') || ' comes to ' || coalesce(expense.total(e)::text, 'none') || ' in minor units of ' || coalesce(e.currency::text, 'none') || ', not ' || coalesce(x.amount::text, 'none') || '. Name its whole amount, VAT included.'
  END
  FROM (
    SELECT payload ->> 'expense' AS expense, coalesce(payload ->> 'currency', cella.base()) AS currency, (payload ->> 'amount')::bigint AS amount,
           CASE cella.action() WHEN 'expense:expense:refuse' THEN 'refused' ELSE 'approved' END AS status
  ) x
  LEFT JOIN expense.expense e ON e.id = x.expense;
END;

-- expense:expense:reimburse — the write reimbursed an approved expense on
-- the verdict date, for its whole amount, in its currency.
CREATE FUNCTION expense.reimburses(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no expense ' || coalesce(x.expense::text, 'none') || '. Name an expense the coop holds.'
    WHEN e.status <> 'reimbursed' OR e.reimbursed IS DISTINCT FROM cella.verdict_date() THEN coalesce(e.id::text, 'none') || ' was not reimbursed by this write. Reimburse an approved expense.'
    WHEN x.currency <> e.currency THEN coalesce(e.id::text, 'none') || ' is in ' || coalesce(e.currency::text, 'none') || ', not ' || coalesce(x.currency::text, 'none') || '. Name the expense''s own currency.'
    WHEN x.amount IS DISTINCT FROM expense.total(e) THEN coalesce(e.id::text, 'none') || ' comes to ' || coalesce(expense.total(e)::text, 'none') || ' in minor units of ' || coalesce(e.currency::text, 'none') || ', not ' || coalesce(x.amount::text, 'none') || '. Name its whole amount, VAT included.'
  END
  FROM (SELECT payload ->> 'expense' AS expense, coalesce(payload ->> 'currency', cella.base()) AS currency, (payload ->> 'amount')::bigint AS amount) x
  LEFT JOIN expense.expense e ON e.id = x.expense;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('expense:expense:capture', 'expense.captures(jsonb)', 'expense'),
  ('expense:expense:update', 'expense.updates(jsonb)', 'expense'),
  ('expense:expense:submit', 'expense.submits(jsonb)', 'expense'),
  ('expense:expense:approve', 'expense.decides(jsonb)', 'expense'),
  ('expense:expense:refuse', 'expense.decides(jsonb)', 'expense'),
  ('expense:expense:reimburse', 'expense.reimburses(jsonb)', 'expense');

GRANT USAGE ON SCHEMA expense TO cella_app, cella_guards;
GRANT SELECT ON expense.expense TO cella_app, cella_guards;
GRANT INSERT, UPDATE ON expense.expense TO cella_app;
GRANT USAGE ON SEQUENCE expense.number TO cella_app;
