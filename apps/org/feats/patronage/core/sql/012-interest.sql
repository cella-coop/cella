-- The rate of interest on capital is the capital's terms' (the account
-- feat's `account_interest`), so a work share rule need not mark
-- `patronage_interest`: terms whose rule marks none carry 0, and the
-- rate the terms adopted before carry is read only for a year no capital
-- terms set one (`account-patronage`). A new migration, not an edit of
-- 007-rule.sql, which has run.
CREATE OR REPLACE FUNCTION patronage.work(marked jsonb) RETURNS TABLE (
  salary numeric, hours numeric, equal numeric, capital numeric, interest numeric
)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT
    (SELECT (t.value #>> '{}')::numeric FROM policy.typed('patronage_salary', marked ->> 'patronage_salary') t WHERE t.type = 'share'),
    (SELECT (t.value #>> '{}')::numeric FROM policy.typed('patronage_hours', marked ->> 'patronage_hours') t WHERE t.type = 'share'),
    (SELECT (t.value #>> '{}')::numeric FROM policy.typed('patronage_equal', marked ->> 'patronage_equal') t WHERE t.type = 'share'),
    (SELECT (t.value #>> '{}')::numeric FROM policy.typed('patronage_capital', marked ->> 'patronage_capital') t WHERE t.type = 'share'),
    CASE WHEN coalesce(marked, '{}') ? 'patronage_interest'
      THEN (SELECT (t.value #>> '{}')::numeric FROM policy.typed('patronage_interest', marked ->> 'patronage_interest') t WHERE t.type = 'share')
      ELSE 0 END;
END;

CREATE OR REPLACE FUNCTION patronage.terms_flaw(marked jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.other IS NOT NULL THEN 'the work share''s terms mark patronage_salary, patronage_hours, patronage_equal, patronage_capital and patronage_interest, not ' || x.other
    WHEN x.missing IS NOT NULL THEN 'the work share''s terms mark ' || x.missing || ' too'
    WHEN x.wrong IS NOT NULL THEN x.wrong || ' is a share of at most all, as 50 %, not ' || (marked ->> x.wrong)
    WHEN w.salary + w.hours + w.equal <> 100
      THEN 'the work share''s terms divide ' || (w.salary + w.hours + w.equal) || ' % of the work share, not 100 %'
  END
  FROM patronage.work(marked) w,
  LATERAL (
    SELECT (SELECT k FROM jsonb_object_keys(coalesce(marked, '{}')) k
            WHERE k LIKE 'patronage\_%' AND k NOT IN ('patronage_salary', 'patronage_hours', 'patronage_equal', 'patronage_capital', 'patronage_interest')
            ORDER BY k LIMIT 1) AS other,
           (SELECT k FROM unnest(ARRAY['patronage_salary', 'patronage_hours', 'patronage_equal', 'patronage_capital']) k
            WHERE NOT coalesce(marked, '{}') ? k LIMIT 1) AS missing,
           (SELECT k FROM unnest(ARRAY['patronage_salary', 'patronage_hours', 'patronage_equal', 'patronage_capital', 'patronage_interest'],
                                 ARRAY[w.salary, w.hours, w.equal, w.capital, w.interest]) AS s(k, v)
            WHERE s.v IS NULL OR s.v > 100 LIMIT 1) AS wrong
  ) x;
END;
