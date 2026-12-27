-- How each action whose handler is this graft's applies to the state
-- before it (architecture/commands.md, "Folds"): its own rows, the entry by the
-- transaction feat's `transaction.fold_record` and what the member holds by
-- the membership feat's `membership.fold_credit`, as its handler calls
-- `record` and `crediting`.

-- returns:part:employ: the entry, the credit as the entry keeps it, in
-- the currency it names, the coop's base where it names none, its
-- shares and amount as their commitments, and what the member holds once
-- it credits them, as the register shows it.
CREATE FUNCTION account_membership_returns_transaction.fold_employ(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  n bigint := (entry ->> 'n')::bigint;
BEGIN
  IF p -> 'posting' IS NULL THEN
    RAISE EXCEPTION 'account-membership-returns-transaction: entry % keeps no posting of the member''s part in %, so no fold rebuilds it', entry ->> 'n', p ->> 'distribution';
  END IF;
  PERFORM transaction.fold_record(n, p ->> 'entry', p -> 'posting');
  PERFORM cella.commits('account_membership_returns_transaction.credit.shares', p ->> 'member', n, p -> 'shares');
  PERFORM cella.commits('account_membership_returns_transaction.credit.amount', p ->> 'member', n, p -> 'amount');
  INSERT INTO account_membership_returns_transaction.credit (distribution, member, account, shares, currency, amount, until, entry)
  VALUES (p ->> 'distribution', p ->> 'member', p ->> 'account', NULL, coalesce(p ->> 'currency', cella.base()), NULL, (p ->> 'until')::date, p ->> 'entry');
  PERFORM membership.fold_credit(p ->> 'member', (p ->> 'holds')::integer);
END
$$;

SELECT cella.lets_fold('returns:part:employ', 1, 'account_membership_returns_transaction.fold_employ(jsonb)', 'account-membership-returns-transaction');

-- The version of each domain event of the feats it joins that its
-- folds make of an entry, which the notary stamps on each entry of the op
-- (architecture/record-changes.md, "Domain events over time").
SELECT cella.lets_version('returns:part:employ', 'posted', 1);
-- And its own, which its evolve makes (shared/models/evolve.ts), a
-- part's `employed`, and membership's `credited`, what the member holds
-- once it credits them, which membership's evolve applies as this
-- graft's `crediting` hands it.
SELECT cella.lets_version('returns:part:employ', 'employed', 1);
SELECT cella.lets_version('returns:part:employ', 'credited', 1);
