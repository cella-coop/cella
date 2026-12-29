-- How each action that writes this graft's schema applies to the state
-- before it (architecture/commands.md, "Folds"), once the returns feat's fold
-- has distributed the split.

-- returns:distribution:distribute: the entry posting the split, as its
-- payload keeps it, linked to the distribution.
CREATE FUNCTION returns_transaction.fold_distribute(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  IF p -> 'posting' IS NULL THEN
    RAISE EXCEPTION 'returns-transaction: entry % keeps no posting of %, so no fold rebuilds it', entry ->> 'n', p ->> 'distribution';
  END IF;
  PERFORM transaction.fold_record((entry ->> 'n')::bigint, p ->> 'entry', p -> 'posting');
  INSERT INTO returns_transaction.distribution (distribution, entry) VALUES (p ->> 'distribution', p ->> 'entry');
END
$$;

SELECT cella.lets_fold('returns:distribution:distribute', 1, 'returns_transaction.fold_distribute(jsonb)', 'returns-transaction');

-- The version of each domain event of the feats it joins that its
-- folds make of an entry, which the notary stamps on each entry of the op
-- (architecture/record-changes.md, "Domain events over time").
SELECT cella.lets_version('returns:distribution:distribute', 'posted', 1);
-- And its own, `booked`, the entry its fold links to the distribution,
-- which its evolve makes (shared/models/evolve.ts).
SELECT cella.lets_version('returns:distribution:distribute', 'booked', 1);
