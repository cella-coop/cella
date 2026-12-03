-- What a member approved of expenses in the month, or the year, of a day,
-- in cents of the coop's base, which a budget is in; `unlike` names the
-- currencies of those in any other, which no budget sums until foreign
-- exchange is built.
CREATE FUNCTION expense_membership.approved(member text, day date, per text) RETURNS bigint
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(sum(expense.total(e)), 0)
  FROM expense.expense e
  WHERE e.decider = approved.member
    AND e.status IN ('approved', 'reimbursed')
    AND date_trunc(approved.per, e.decided) = date_trunc(approved.per, approved.day)
    AND e.currency = cella.base();
END;

CREATE FUNCTION expense_membership.unlike(member text, day date, per text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT string_agg(DISTINCT e.currency::text, ' and ' ORDER BY e.currency::text)
  FROM expense.expense e
  WHERE e.decider = unlike.member
    AND e.status IN ('approved', 'reimbursed')
    AND date_trunc(unlike.per, e.decided) = date_trunc(unlike.per, unlike.day)
    AND e.currency <> cella.base();
END;

-- Why an actor may not approve an expense now, or NULL, the body of
-- expense:expense:approve's guard: a mandate's budget is a total over its period,
-- which the approvals of whoever holds it spend: the actor holds
-- approve-expense on the verdict date through a mandate with no budget, or
-- through one whose budget their approvals over its month or year, this
-- one included, stay within. Whether they hold the power at all, and
-- within its limit for this one expense, is the membership feat's guard; this one
-- reads the same seats and mandates, and the expenses they decided.
CREATE FUNCTION expense_membership.allows(actor text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH held AS (
    SELECT cella.minor(m.budget) AS budget, m.per,
           expense_membership.approved(allows.actor, cella.verdict_date(), coalesce(m.per, 'month')) AS spent,
           expense_membership.unlike(allows.actor, cella.verdict_date(), coalesce(m.per, 'month')) AS unlike
    FROM circle.seat p
    JOIN circle.mandate m ON m.grantee = p.role
    WHERE p.member = allows.actor
      AND m.power = 'approve-expense'
      AND (p.since IS NULL OR p.since <= cella.verdict_date())
      AND (p.until IS NULL OR p.until > cella.verdict_date())
      AND (m."from" IS NULL OR m."from" <= cella.verdict_date())
      AND (m.until IS NULL OR m.until > cella.verdict_date())
      AND (m.revoked IS NULL OR m.revoked > cella.verdict_date())
  )
  -- One mandate must allow the approval whole: one with no budget, or one
  -- whose period holds approvals in the base alone and whose budget they
  -- stay within. A mandate clear of other currencies but over its budget
  -- and another within its budget but holding them allow nothing between
  -- them.
  SELECT CASE
    WHEN NOT EXISTS (SELECT FROM held h WHERE h.budget IS NOT NULL) THEN NULL
    WHEN EXISTS (SELECT FROM held h WHERE h.budget IS NULL OR (h.unlike IS NULL AND h.spent <= h.budget)) THEN NULL
    WHEN NOT EXISTS (SELECT FROM held h WHERE h.unlike IS NULL)
      THEN allows.actor || '''s approvals this ' || (SELECT min(h.per) FROM held h)
        || ' include expenses in ' || (SELECT max(h.unlike) FROM held h) || ', and an approve-expense budget is in the coop''s base, '
        || cella.base() || ', and foreign exchange is not yet supported, so it cannot sum them: have it approved by someone whose mandate for approve-expense has no budget'
    ELSE allows.actor || '''s approvals this ' || (SELECT min(h.per) FROM held h WHERE h.unlike IS NULL)
        || ' come to ' || (SELECT min(h.spent) FROM held h WHERE h.unlike IS NULL)
        || ' cents, beyond their approve-expense budget of ' || (SELECT max(h.budget) FROM held h WHERE h.unlike IS NULL) || ' cents'
  END;
END;

-- The guard: what `allows` says of the write's actor, so each mandate's
-- two checks are judged of that mandate alone.
CREATE FUNCTION expense_membership.within(payload jsonb) RETURNS text
LANGUAGE sql STABLE
RETURN expense_membership.allows(cella.actor());

INSERT INTO cella.guard (op, fn, owner) VALUES ('expense:expense:approve', 'expense_membership.within(jsonb)', 'expense-membership');

GRANT USAGE ON SCHEMA expense_membership TO cella_app, cella_guards;
