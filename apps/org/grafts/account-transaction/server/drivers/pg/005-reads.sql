-- Whose an account's lines are, which only this graft knows: a line on an
-- account no one holds reads for whoever reads in its circle, as every
-- member reads the assembly's, and for no one with no mandate; one on a
-- capital account for its holder and whoever reads capital (`account`'s
-- readers), beside the books' own readers. `held` gives the codes of every
-- account whose lines the reader reads so, asked once per query, and
-- `holds` whether one account is among them. They read the chart whole, as
-- its owner, through account's published `account.accounts`, since what
-- they answer is whose an account is, and they answer only for the
-- reader, so they tell no one else whose an account is: the
-- accounts `held` names are those the reader reads in the chart itself, by
-- the same test `account`'s row-level policy reads them by, but its
-- `cella.sees` term, which the line's own policy holds beside `held`: a
-- reader who sees every account sees every line by that term alone.
CREATE FUNCTION account_transaction.held(reader text) RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT ARRAY(
    SELECT a.code
    FROM account.accounts a
    WHERE held.reader = cella.reader()
      AND ((a.holder IS NULL AND a.circle = ANY ((SELECT circle.reads('{account}'))::text[])) OR a.holder = held.reader OR a.circle = ANY ((SELECT cella.circles('account'))::text[]) OR cella.reaches('account', a.holder))
    ORDER BY a.code
  );
END;

CREATE FUNCTION account_transaction.holds(code text, reader text) RETURNS boolean
LANGUAGE sql STABLE
RETURN coalesce(holds.code = ANY (account_transaction.held(holds.reader)), false);

INSERT INTO cella.reach (what, fn, keys, owner) VALUES
  ('transaction', 'account_transaction.holds(text, text)', 'account_transaction.held(text)', 'account-transaction');

-- The trial balance reads each account and its lines as its reader may:
-- the coop's own accounts whole, a capital account for whoever reads it.
ALTER VIEW account_transaction.balance SET (security_invoker = true);

-- The statements, rubric by rubric, are the coop's, which every member
-- reads: they sum the whole journal whoever reads them. The figures of a
-- rubric's accounts read as their lines do.
ALTER FUNCTION account_transaction.statement(text, date, date) SECURITY DEFINER SET search_path = pg_catalog, pg_temp;
COMMENT ON FUNCTION account_transaction.statement(text, date, date) IS 'audience: shared by sheet, id: a sheet''s figures, rubric by rubric, summed over the whole journal';
REVOKE EXECUTE ON FUNCTION account_transaction.statement(text, date, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION account_transaction.statement(text, date, date) TO cella_app;

-- Whether the trial balance agrees, over the whole journal whoever reads
-- it: a member who reads only some accounts' lines still learns whether
-- the coop's books balance, not whether the part they read does.
CREATE FUNCTION account_transaction.agrees() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
RETURN (SELECT coalesce(sum(b.debit), 0) = coalesce(sum(b.credit), 0) FROM account_transaction.balance b);
