-- How each action that writes the returns feat's schema applies to the
-- state before it (architecture/commands.md, "Folds").

-- returns:terms:adopt: the rule's values copied into terms by the SQL
-- its handler runs, `returns.terms_from`, on the policy register as
-- the fold has it, which must make the terms the entry names.
CREATE FUNCTION returns.fold_adopt(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  made text := returns.terms_from(p ->> 'policy');
BEGIN
  IF made IS DISTINCT FROM nullif(p ->> 'terms', '') THEN
    RAISE EXCEPTION 'returns: entry % adopts % from %, but its rule makes %', entry ->> 'n', p ->> 'terms', p ->> 'policy', coalesce(made, 'no terms');
  END IF;
END
$$;

-- returns:distribution:draft: the year's split as its handler drafts
-- it, from the surplus and the percents the entry keeps: the basis of the
-- terms governing the year, and each share split from the surplus to the
-- minor unit, in the currency the entry names, the coop's base where it
-- names none.
CREATE FUNCTION returns.fold_draft(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  kinds text[] := ARRAY['work', 'legal', 'development', 'interest'];
  percents bigint[] := ARRAY[(p ->> 'work')::bigint, (p ->> 'legal')::bigint, (p ->> 'development')::bigint, (p ->> 'interest')::bigint];
BEGIN
  INSERT INTO returns.distribution (id, year, currency, surplus, basis)
  VALUES (p ->> 'distribution', (p ->> 'year')::integer, coalesce(p ->> 'currency', cella.base()), cella.amount((p ->> 'surplus')::bigint),
          coalesce(returns.basis_of(returns.terms_for((p ->> 'year')::integer)), 'mix'))
  ON CONFLICT (year) DO UPDATE SET currency = excluded.currency, surplus = excluded.surplus, basis = excluded.basis;
  DELETE FROM returns.share WHERE distribution = p ->> 'distribution';
  INSERT INTO returns.share (distribution, kind, percent, amount)
  SELECT p ->> 'distribution', k.kind, k.hundredths / 100.0, cella.amount((cella.allocate(cella.amount((p ->> 'surplus')::bigint), percents))[k.n])
  FROM unnest(kinds, percents) WITH ORDINALITY AS k (kind, hundredths, n)
  WHERE k.hundredths > 0;
END
$$;

-- returns:distribution:approve: the split, approved on the entry's day,
-- and the workers' parts the entry keeps, each figure as its commitment,
-- since the divisions that made them read pay and time the log keeps no
-- value of, and the currency a part by pay was paid in as it is.
CREATE FUNCTION returns.fold_approve(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  n bigint := (entry ->> 'n')::bigint;
BEGIN
  UPDATE returns.distribution SET approved = (entry ->> 'date')::date WHERE id = p ->> 'distribution';
  INSERT INTO returns.part (distribution, worker, basis, quantity, paid_in, amount)
  SELECT p ->> 'distribution', x ->> 'worker', x ->> 'basis',
         CASE WHEN cella.commits('returns.part.quantity', x ->> 'worker', n, x -> 'quantity') IS NOT NULL THEN NULL::bigint END,
         x ->> 'paid_in',
         CASE WHEN cella.commits('returns.part.amount', x ->> 'worker', n, x -> 'amount') IS NOT NULL THEN NULL::cella.amount END
  FROM jsonb_array_elements(p -> 'parts') x;
END
$$;

-- returns:distribution:distribute: the split, distributed on the
-- entry's day; returns-transaction folds the entry posting it.
CREATE FUNCTION returns.fold_distribute(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE returns.distribution SET distributed = (fold_distribute.entry ->> 'date')::date
  WHERE id = fold_distribute.entry -> 'payload' ->> 'distribution';
END;

SELECT cella.lets_fold('returns:terms:adopt', 1, 'returns.fold_adopt(jsonb)', 'returns');
SELECT cella.lets_fold('returns:distribution:draft', 1, 'returns.fold_draft(jsonb)', 'returns');
SELECT cella.lets_fold('returns:distribution:approve', 1, 'returns.fold_approve(jsonb)', 'returns');
SELECT cella.lets_fold('returns:distribution:distribute', 1, 'returns.fold_distribute(jsonb)', 'returns');

-- The version of each domain event returns' commands make, which the
-- notary stamps on each of their entries (architecture/record-changes.md, "Domain
-- events over time").
SELECT cella.lets_version('returns:terms:adopt', 'adopted', 1);
SELECT cella.lets_version('returns:distribution:draft', 'drafted', 1);
SELECT cella.lets_version('returns:distribution:approve', 'approved', 1);
SELECT cella.lets_version('returns:distribution:distribute', 'distributed', 1);
