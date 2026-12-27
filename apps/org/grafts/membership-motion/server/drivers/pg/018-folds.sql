-- How each action of membership-motion applies to the state before it
-- (architecture/commands.md, "Folds").

-- membership-motion:scope:found: a founding from its terms carries each
-- slice's part of it under `parts`, by the slice's name, which this fold
-- hands that slice's own fold as the entry's payload, in the order its
-- handler ran them: circle's root and its seats, person's founders,
-- policy's first policies, what circle-policy granted of each, by
-- `circle_policy.fold_granting` as an adoption's fold grants it,
-- membership's founders and motion's founding motion. A mock coop's founding carries the state it held before its
-- log instead, every state table's rows, which `cella.fold_log` applies
-- before this fold runs. A founding that carries neither folds by
-- refusing, never by founding an empty scope.
CREATE FUNCTION membership_motion.fold_found(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  parts jsonb := entry -> 'payload' -> 'parts';
  g jsonb;
BEGIN
  IF entry -> 'payload' -> 'carried' IS NOT NULL THEN
    RETURN;
  END IF;
  IF parts IS NULL THEN
    RAISE EXCEPTION 'membership-motion: the founding, entry %, carries no rows and no parts, so no fold rebuilds the state it held', entry ->> 'n';
  END IF;
  PERFORM circle.fold_root(jsonb_set(entry, '{payload}', parts -> 'circle'));
  PERFORM person.fold_founders(jsonb_set(entry, '{payload}', parts -> 'person'));
  PERFORM policy.fold_founded(jsonb_set(entry, '{payload}', parts -> 'policy'));
  FOR g IN SELECT x FROM jsonb_array_elements(coalesce(parts -> 'circle-policy', '[]')) WITH ORDINALITY y(x, at) ORDER BY y.at LOOP
    PERFORM circle_policy.fold_granting(jsonb_set(entry, '{payload}', g));
  END LOOP;
  PERFORM membership.fold_founders(jsonb_set(entry, '{payload}', parts -> 'membership'));
  PERFORM motion.fold_founding(jsonb_set(entry, '{payload}', parts -> 'motion'));
END
$$;

SELECT cella.lets_fold('membership-motion:scope:found', 1, 'membership_motion.fold_found(jsonb)', 'membership-motion');

-- membership:member:apply: the motion the application proposes in the same
-- write, once the membership feat's fold has the applicant: the motion
-- feat's `motion.fold_proposal` from the proposal the entry carries, its
-- proposer the entry's actor, which fixes its roll as a proposal's fold
-- does.
CREATE FUNCTION membership_motion.fold_apply(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM motion.fold_proposal((entry ->> 'n')::bigint, entry ->> 'actor', (entry ->> 'date')::date, entry -> 'payload');
END
$$;

SELECT cella.lets_fold('membership:member:apply', 1, 'membership_motion.fold_apply(jsonb)', 'membership-motion');

-- The version of each domain event of the feats it joins that its
-- folds make of an entry, which the notary stamps on each entry of the op
-- (architecture/record-changes.md, "Domain events over time").
SELECT cella.lets_version('membership:member:apply', 'proposed', 1);
