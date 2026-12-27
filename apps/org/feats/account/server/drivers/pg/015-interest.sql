-- The interest on capital is a capital clause: the highest rate the
-- statutes pay on what the members hold in shares, in percent, the cap
-- on a year's interest share, marked `account_interest` in the capital's
-- rule. The law caps it in turn (loi n° 47-1775 du 10 septembre 1947,
-- art. 14). A rule may leave it out, as every rule adopted before this
-- did: its terms set none, and the work share's terms' rate is read for
-- a year no capital terms set one (`account-returns`). A new migration,
-- not an edit of 006-terms.sql, which has run.
ALTER TABLE account.terms
  ADD COLUMN interest numeric(5, 2) CHECK (interest BETWEEN 0 AND 100);

COMMENT ON COLUMN account.terms.interest IS 'not personal: the statutes'' highest rate of interest on capital, a percent, or null where the rule sets none';

-- A capital rule's rate of interest, by name as written, a percent, or
-- null where it marks none or marks one that is no share.
CREATE FUNCTION account.interest(marked jsonb) RETURNS numeric
LANGUAGE sql STABLE
RETURN (SELECT (t.value #>> '{}')::numeric FROM policy.typed('account_interest', marked ->> 'account_interest') t WHERE t.type = 'share');

CREATE OR REPLACE FUNCTION account.terms_flaw(marked jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.other IS NOT NULL THEN 'the capital''s terms mark account_share, account_minimum, account_instalments, account_delay, account_repayments and account_interest, not ' || x.other
    WHEN x.missing IS NOT NULL THEN 'the capital''s terms mark ' || x.missing || ' too'
    WHEN c.share IS NULL OR c.share <= 0 THEN 'account_share is the value of a share, an amount, as 50 €, not ' || (marked ->> 'account_share')
    WHEN c.currency <> cella.base()
      THEN 'account_share is in the coop''s base currency, ' || cella.base() || ', which its subscriptions are paid and booked in, not ' || (marked ->> 'account_share')
    WHEN c.minimum IS NULL OR c.minimum = 0 THEN 'account_minimum is the fewest shares, a whole number, not ' || (marked ->> 'account_minimum')
    WHEN c.instalments IS NULL OR c.instalments = 0 THEN 'account_instalments is how many monthly instalments, a whole number, not ' || (marked ->> 'account_instalments')
    WHEN c.delay IS NULL THEN 'account_delay is the months before the first repayment, a whole number, not ' || (marked ->> 'account_delay')
    WHEN c.repayments IS NULL OR c.repayments = 0 THEN 'account_repayments is how many yearly repayments, a whole number, not ' || (marked ->> 'account_repayments')
    WHEN marked ? 'account_interest' AND (account.interest(marked) IS NULL OR account.interest(marked) > 100)
      THEN 'account_interest is the highest rate of interest on capital, a share of at most all, as 3.5 %, not ' || (marked ->> 'account_interest')
    WHEN c.delay + 12 * (c.repayments - 1) > 60
      THEN 'the capital''s terms repay a departing associate ' || (c.delay + 12 * (c.repayments - 1)) || ' months after the exit: a SCOP repays within five years'
  END
  FROM account.capital(marked) c,
  LATERAL (
    SELECT (SELECT k FROM jsonb_object_keys(coalesce(marked, '{}')) k
            WHERE k LIKE 'account\_%' AND k NOT IN ('account_share', 'account_minimum', 'account_instalments', 'account_delay', 'account_repayments', 'account_interest')
            ORDER BY k LIMIT 1) AS other,
           (SELECT k FROM unnest(ARRAY['account_share', 'account_minimum', 'account_instalments', 'account_delay', 'account_repayments']) k
            WHERE NOT coalesce(marked, '{}') ? k LIMIT 1) AS missing
  ) x;
END;

CREATE OR REPLACE FUNCTION account.terms_from(ref text) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  marked jsonb := account.marked_by(ref);
  wrong text;
  made text;
BEGIN
  IF NOT EXISTS (SELECT FROM policy.policy p WHERE p.id = ref AND p.kind = 'rule') OR NOT account.reads(marked) THEN
    RETURN NULL;
  END IF;
  IF EXISTS (SELECT FROM account.terms t WHERE t.policy = ref) THEN
    RAISE EXCEPTION '% are copied into terms already', ref USING ERRCODE = 'triggered_action_exception';
  END IF;
  wrong := account.terms_flaw(marked);
  IF wrong IS NOT NULL THEN
    RAISE EXCEPTION '%', wrong USING ERRCODE = 'triggered_action_exception';
  END IF;
  INSERT INTO account.terms (id, policy, "from", currency, share, minimum, instalments, delay, repayments, interest, adopted)
  SELECT replace(p.id, '/', '-'), p.id, p.applies, coalesce(c.currency, cella.base()), cella.amount(c.share), c.minimum, c.instalments, c.delay, c.repayments,
         account.interest(marked), p.adopted
  FROM policy.policy p, account.capital(marked) c
  WHERE p.id = ref
  RETURNING id INTO made;
  RETURN made;
END
$$;

-- Each guard's WHENs are account's rules, shared/models/rules.ts,
-- compiled by its driver, but the one it marks sqlOnly;
-- _tests/conformance.test.ts holds them equal, and each THEN its
-- rule's words.

CREATE OR REPLACE FUNCTION account.adopts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN t.id IS NULL THEN 'no terms copy the rule ' || coalesce(x.policy::text, 'none') || '. Name a capital rule the members adopted.'
    WHEN t.id IS DISTINCT FROM x.terms OR t.adopted IS DISTINCT FROM cella.verdict_date() THEN coalesce(t.id::text, 'none') || ' were not adopted by this write. Adopt the terms the payload names.'
    WHEN NOT EXISTS (
      SELECT FROM policy.policy p, account.capital(account.marked_by(p.id)) c
      WHERE p.id = t.policy AND p.kind = 'rule' AND p.applies = t."from"
        AND (c.share, c.minimum, c.instalments, c.delay, c.repayments, account.interest(account.marked_by(p.id)))
          IS NOT DISTINCT FROM (cella.minor(t.share), t.minimum, t.instalments, t.delay, t.repayments, t.interest)
    ) THEN coalesce(t.id::text, 'none') || ' are not what ' || coalesce(x.policy::text, 'none') || ' marks. Copy the rule''s values as it marks them.'
    WHEN t.delay + 12 * (t.repayments - 1) > 60
      THEN coalesce(t.id::text, 'none') || ' repay a departing associate ' || coalesce((t.delay + 12 * (t.repayments - 1))::text, 'none') || ' months after the exit, and a SCOP repays within five years. Repay within 60 months of the exit.'
  END
  FROM (SELECT payload ->> 'policy' AS policy, payload ->> 'terms' AS terms) x
  LEFT JOIN account.terms t ON t.policy = x.policy;
END;

-- The rate of interest the capital's terms pay on a day: that of the
-- terms governing it, as every capital clause is read, or null where
-- they set none or none govern it.
CREATE FUNCTION account.interest_for(day date) RETURNS numeric
LANGUAGE sql STABLE
RETURN (SELECT t.interest FROM account.terms t WHERE t.id = account.capital_for(day));

-- What the grafts joining account call, published as its queries
-- (architecture/package.md, "Queries in SQL").
COMMENT ON FUNCTION account.interest_for(date) IS 'query: the rate of interest the capital''s terms pay on a day';
