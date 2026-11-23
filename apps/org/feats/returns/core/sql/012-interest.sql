-- The rate of interest on capital is the capital's terms' (the account
-- feat's `account_interest`), so a work share rule need not mark
-- `returns_interest`: terms whose rule marks none carry 0, and the
-- rate the terms adopted before carry is read only for a year no capital
-- terms set one (`account-returns`). A new migration, not an edit of
-- 007-rule.sql, which has run.
CREATE OR REPLACE FUNCTION returns.work(marked jsonb) RETURNS TABLE (
  salary numeric, hours numeric, equal numeric, capital numeric, interest numeric
)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT
    (SELECT (t.value #>> '{}')::numeric FROM policy.typed('returns_salary', marked ->> 'returns_salary') t WHERE t.type = 'share'),
    (SELECT (t.value #>> '{}')::numeric FROM policy.typed('returns_hours', marked ->> 'returns_hours') t WHERE t.type = 'share'),
    (SELECT (t.value #>> '{}')::numeric FROM policy.typed('returns_equal', marked ->> 'returns_equal') t WHERE t.type = 'share'),
    (SELECT (t.value #>> '{}')::numeric FROM policy.typed('returns_capital', marked ->> 'returns_capital') t WHERE t.type = 'share'),
    CASE WHEN coalesce(marked, '{}') ? 'returns_interest'
      THEN (SELECT (t.value #>> '{}')::numeric FROM policy.typed('returns_interest', marked ->> 'returns_interest') t WHERE t.type = 'share')
      ELSE 0 END;
END;

CREATE OR REPLACE FUNCTION returns.terms_flaw(marked jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.other IS NOT NULL THEN 'the work share''s terms mark returns_salary, returns_hours, returns_equal, returns_capital and returns_interest, not ' || x.other
    WHEN x.missing IS NOT NULL THEN 'the work share''s terms mark ' || x.missing || ' too'
    WHEN x.wrong IS NOT NULL THEN x.wrong || ' is a share of at most all, as 50 %, not ' || (marked ->> x.wrong)
    WHEN w.salary + w.hours + w.equal <> 100
      THEN 'the work share''s terms divide ' || (w.salary + w.hours + w.equal) || ' % of the work share, not 100 %'
  END
  FROM returns.work(marked) w,
  LATERAL (
    SELECT (SELECT k FROM jsonb_object_keys(coalesce(marked, '{}')) k
            WHERE k LIKE 'returns\_%' AND k NOT IN ('returns_salary', 'returns_hours', 'returns_equal', 'returns_capital', 'returns_interest')
            ORDER BY k LIMIT 1) AS other,
           (SELECT k FROM unnest(ARRAY['returns_salary', 'returns_hours', 'returns_equal', 'returns_capital']) k
            WHERE NOT coalesce(marked, '{}') ? k LIMIT 1) AS missing,
           (SELECT k FROM unnest(ARRAY['returns_salary', 'returns_hours', 'returns_equal', 'returns_capital', 'returns_interest'],
                                 ARRAY[w.salary, w.hours, w.equal, w.capital, w.interest]) AS s(k, v)
            WHERE s.v IS NULL OR s.v > 100 LIMIT 1) AS wrong
  ) x;
END;
