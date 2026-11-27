-- The accounts (index.md, "Accounts"): each code's movement over a period
-- and its balance at the period's end, debit positive, in the base's minor
-- units, read from the lines its reader reads through the journal's
-- published queries, as the VAT return reads them. `drawn`, in the
-- feat's models, gathers them into the figures the jurisdiction data's
-- `accounts` names; a jurisdiction whose data holds none is refused by
-- name, as is a period that ends before it starts.
CREATE FUNCTION transaction.accounts(start date, finish date)
RETURNS TABLE (
  account text,
  moved bigint,
  closing bigint
)
LANGUAGE plpgsql STABLE AS $$
BEGIN
  IF cella.jurisdiction_data('transaction') -> 'accounts' IS NULL THEN
    RAISE EXCEPTION 'the jurisdiction''s data draws no accounts from the journal: give it accounts in transaction''s shared/models/jurisdictions';
  END IF;
  IF finish < start THEN
    RAISE EXCEPTION 'the accounts'' period ends on % before it starts on %: name its first day, then its last', finish, start;
  END IF;
  RETURN QUERY
  SELECT l.account,
         coalesce(sum(CASE l.side WHEN 'debit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END) FILTER (WHERE e.date >= start), 0)::bigint,
         sum(CASE l.side WHEN 'debit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END)::bigint
  FROM transaction.lines l
  JOIN transaction.entries e ON e.id = l.entry
  WHERE e.date <= finish
  GROUP BY l.account
  ORDER BY l.account;
END
$$;

GRANT EXECUTE ON FUNCTION transaction.accounts(date, date) TO cella_app;
