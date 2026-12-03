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

-- expense:expense:approve — a mandate's budget is a total over its period,
-- which the approvals of whoever holds it spend: the actor holds
-- approve-expense on the verdict date through a mandate with no budget, or
-- through one whose budget their approvals over its month or year, this
-- one included, stay within. Whether they hold the power at all, and
-- within its limit for this one expense, is the membership feat's guard; this one
-- reads the same seats and mandates, and the expenses they decided.
CREATE FUNCTION expense_membership.within(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH held AS (
    SELECT cella.minor(m.budget) AS budget, m.per,
           expense_membership.approved(cella.actor(), cella.verdict_date(), coalesce(m.per, 'month')) AS spent,
           expense_membership.unlike(cella.actor(), cella.verdict_date(), coalesce(m.per, 'month')) AS unlike
    FROM circle.seat p
    JOIN circle.mandate m ON m.grantee = p.role
    WHERE p.member = cella.actor()
      AND m.power = 'approve-expense'
      AND (p.since IS NULL OR p.since <= cella.verdict_date())
      AND (p.until IS NULL OR p.until > cella.verdict_date())
      AND (m."from" IS NULL OR m."from" <= cella.verdict_date())
      AND (m.until IS NULL OR m.until > cella.verdict_date())
      AND (m.revoked IS NULL OR m.revoked > cella.verdict_date())
  )
  SELECT CASE
    WHEN EXISTS (SELECT FROM held h WHERE h.budget IS NOT NULL)
      AND NOT EXISTS (SELECT FROM held h WHERE h.budget IS NULL OR h.unlike IS NULL)
      THEN cella.actor() || '''s approvals this ' || (SELECT min(h.per) FROM held h WHERE h.budget IS NOT NULL)
        || ' include expenses in ' || (SELECT max(h.unlike) FROM held h) || ', and an approve-expense budget is in the coop''s base, '
        || cella.base() || ', and foreign exchange is not yet supported, so it cannot sum them: have it approved by someone whose mandate for approve-expense has no budget'
    WHEN EXISTS (SELECT FROM held h WHERE h.budget IS NOT NULL)
      AND NOT EXISTS (SELECT FROM held h WHERE h.budget IS NULL OR h.spent <= h.budget)
      THEN cella.actor() || '''s approvals this ' || (SELECT min(h.per) FROM held h WHERE h.budget IS NOT NULL)
        || ' come to ' || (SELECT min(h.spent) FROM held h WHERE h.budget IS NOT NULL)
        || ' cents, beyond their approve-expense budget of ' || (SELECT max(h.budget) FROM held h) || ' cents'
  END;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('expense:expense:approve', 'expense_membership.within(jsonb)', 'expense-membership');

GRANT USAGE ON SCHEMA expense_membership TO cella_app, cella_guards;
