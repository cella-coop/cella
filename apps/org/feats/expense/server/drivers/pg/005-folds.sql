-- How each action that writes the expense feat's schema applies to the
-- state before it (architecture/commands.md, "Folds").

-- expense:expense:capture: the draft under the id the entry names, in its
-- circle, in the currency the entry names, the coop's base where it names
-- none, its figures as the entry keeps them, each levy stacked on its VAT
-- among them, its label and receipt as
-- their commitments. Its total must be the entry's.
CREATE FUNCTION expense.fold_capture(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  n bigint := (entry ->> 'n')::bigint;
  made bigint;
BEGIN
  INSERT INTO expense.expense AS e (circle, id, member, day, label, category, currency, net, vat, levies, receipt)
  VALUES (p ->> 'circle', p ->> 'expense', p ->> 'member', (p ->> 'day')::date,
          cella.commits('expense.expense.label', p ->> 'member', n, p -> 'label'), p ->> 'category',
          coalesce(p ->> 'currency', cella.base()),
          cella.amount((p ->> 'net')::bigint), cella.amount((p ->> 'vat')::bigint), p -> 'levies',
          cella.commits('expense.expense.receipt', p ->> 'member', n, p -> 'receipt'))
  RETURNING expense.total(e) INTO made;
  IF made IS DISTINCT FROM (p ->> 'amount')::bigint THEN
    RAISE EXCEPTION 'expense: entry % claims % for % cents, but its figures come to %', n, p ->> 'expense', p ->> 'amount', made;
  END IF;
END
$$;

-- expense:expense:update: the draft the entry names, its day, category
-- and figures as the entry keeps them, each levy stacked on its VAT
-- among them, its label and receipt as their
-- commitments, in the currency the entry names, the coop's base where
-- it names none, which its guard holds to the draft's own; its circle
-- and claimant kept. Its total must be the entry's.
CREATE FUNCTION expense.fold_update(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  n bigint := (entry ->> 'n')::bigint;
  made bigint;
BEGIN
  UPDATE expense.expense AS e
  SET day = (p ->> 'day')::date, category = p ->> 'category', currency = coalesce(p ->> 'currency', cella.base()),
      label = cella.commits('expense.expense.label', e.member, n, p -> 'label'),
      net = cella.amount((p ->> 'net')::bigint), vat = cella.amount((p ->> 'vat')::bigint), levies = p -> 'levies',
      receipt = cella.commits('expense.expense.receipt', e.member, n, p -> 'receipt')
  WHERE e.id = p ->> 'expense'
  RETURNING expense.total(e) INTO made;
  IF made IS DISTINCT FROM (p ->> 'amount')::bigint THEN
    RAISE EXCEPTION 'expense: entry % edits % for % cents in %, but its figures come to %', n, p ->> 'expense', p ->> 'amount', coalesce(p ->> 'currency', cella.base()), made;
  END IF;
END
$$;

-- expense:expense:submit: the draft, submitted on the entry's day.
CREATE FUNCTION expense.fold_submit(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE expense.expense SET status = 'submitted', submitted = (fold_submit.entry ->> 'date')::date
  WHERE id = fold_submit.entry -> 'payload' ->> 'expense';
END;

-- expense:expense:approve: the expense, approved on the entry's day by its
-- actor.
CREATE FUNCTION expense.fold_approve(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE expense.expense SET status = 'approved', decided = (fold_approve.entry ->> 'date')::date, decider = fold_approve.entry ->> 'actor'
  WHERE id = fold_approve.entry -> 'payload' ->> 'expense';
END;

-- expense:expense:refuse: the expense, refused on the entry's day by its
-- actor.
CREATE FUNCTION expense.fold_refuse(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE expense.expense SET status = 'refused', decided = (fold_refuse.entry ->> 'date')::date, decider = fold_refuse.entry ->> 'actor'
  WHERE id = fold_refuse.entry -> 'payload' ->> 'expense';
END;

-- expense:expense:reimburse: the expense, reimbursed on the entry's day.
CREATE FUNCTION expense.fold_reimburse(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE expense.expense SET status = 'reimbursed', reimbursed = (fold_reimburse.entry ->> 'date')::date
  WHERE id = fold_reimburse.entry -> 'payload' ->> 'expense';
END;

SELECT cella.lets_fold('expense:expense:capture', 1, 'expense.fold_capture(jsonb)', 'expense');
SELECT cella.lets_fold('expense:expense:update', 1, 'expense.fold_update(jsonb)', 'expense');
SELECT cella.lets_fold('expense:expense:submit', 1, 'expense.fold_submit(jsonb)', 'expense');
SELECT cella.lets_fold('expense:expense:approve', 1, 'expense.fold_approve(jsonb)', 'expense');
SELECT cella.lets_fold('expense:expense:refuse', 1, 'expense.fold_refuse(jsonb)', 'expense');
SELECT cella.lets_fold('expense:expense:reimburse', 1, 'expense.fold_reimburse(jsonb)', 'expense');

-- The version of each domain event expense's commands make, which the
-- notary stamps on each of their entries (architecture/record-changes.md, "Domain
-- events over time").
SELECT cella.lets_version('expense:expense:capture', 'captured', 2);
SELECT cella.lets_version('expense:expense:update', 'updated', 2);
SELECT cella.lets_version('expense:expense:submit', 'submitted', 1);
SELECT cella.lets_version('expense:expense:approve', 'approved', 1);
SELECT cella.lets_version('expense:expense:refuse', 'refused', 1);
SELECT cella.lets_version('expense:expense:reimburse', 'reimbursed', 1);
