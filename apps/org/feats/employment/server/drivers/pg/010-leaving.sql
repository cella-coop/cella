-- employment:worker:end, the leaving: it sets the contract's last day and
-- ends the circle membership the hire gave on the day after it, by core's
-- published write that ends one on a day, in its own transaction.

-- The power a leaving needs: whoever hires ends a contract too. A worker
-- is the root's, so a leaving names no circle and is judged over the
-- root, as a hire is.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('employment:worker:end', 'hire-worker', NULL, 'employment');

SELECT circle.register_rootward('employment:worker:end', 'employment');

-- Each WHEN of employment.ends is employment's rules,
-- shared/models/rules.ts, compiled by its driver, but the circle
-- membership the hire gave, core circle's record, which it marks sqlOnly;
-- _tests/conformance.test.ts holds them equal.

-- employment:worker:end — the write set the contract's last day to the
-- day its payload names, on or after the hire was recorded and on or
-- after its own verdict date, which a leaving never backdates, and the
-- circle membership the hire gave runs no later than the day after it.
CREATE FUNCTION employment.ends(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN w.address IS NULL OR w.until IS DISTINCT FROM p.until
      THEN 'the write did not end the contract on the day it names. End it on the day the write names.'
    WHEN w.until < w.hired
      THEN 'the last day, ' || coalesce(w.until::text, 'none') || ', is before the hire was recorded on ' || coalesce(w.hired::text, 'none') || '. Name a last day on or after it.'
    WHEN w.until < cella.verdict_date()
      THEN 'the last day, ' || coalesce(w.until::text, 'none') || ', is before the leaving''s own day, ' || coalesce(cella.verdict_date()::text, 'none') || '. Name ' || coalesce(cella.verdict_date()::text, 'none') || ' or a later day, and correct what was logged or claimed before it by those records'' own commands.'
    WHEN EXISTS (
      SELECT FROM circle.member m
      WHERE m.id = w.membership AND (m.until IS NULL OR m.until > p.until + 1)
    ) THEN 'the circle membership from the hire runs past the day after the last. End it in the leaving''s own write.'
  END
  FROM (SELECT payload ->> 'worker' AS worker, (payload ->> 'until')::date AS until) p
  LEFT JOIN employment.worker w ON w.address = p.worker;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('employment:worker:end', 'employment.ends(jsonb)', 'employment');

-- A leaving sets a worker's last day, and nothing else of them.
GRANT UPDATE (until) ON employment.worker TO cella_app;

-- employment:worker:end: the worker's last day the one its entry names,
-- and the circle membership the hire gave ended on the day after it, as
-- its entry carries it under `members` by core circle's keys, by core's
-- `circle.fold_members`.
CREATE FUNCTION employment.fold_end(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE employment.worker SET until = (entry -> 'payload' ->> 'until')::date
  WHERE address = entry -> 'payload' ->> 'worker';
  PERFORM circle.fold_members(entry);
END
$$;

SELECT cella.lets_fold('employment:worker:end', 1, 'employment.fold_end(jsonb)', 'employment');
SELECT cella.lets_version('employment:worker:end', 'left', 1);
