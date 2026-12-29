-- How each action that writes the employment feat's schema applies to
-- the state before it (architecture/commands.md, "Folds").

-- employment:worker:hire: the worker and their contract as the entry
-- carries them, their name as its commitment, hired on the entry's day,
-- and the circle membership of their working circle it made, carried
-- under `members` by core circle's keys: core's `circle.fold_members`
-- makes it from the entry's day, and the worker keeps its seat.
CREATE FUNCTION employment.fold_hire(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  PERFORM circle.fold_members(entry);
  INSERT INTO employment.worker (address, name, job, contract, start, until, minutes, hired, membership)
  VALUES (p ->> 'worker', cella.commits('employment.worker.name', p ->> 'worker', (entry ->> 'n')::bigint, p -> 'name'),
          p ->> 'job', p ->> 'contract', (p ->> 'start')::date, (p ->> 'until')::date, (p ->> 'minutes')::integer,
          (entry ->> 'date')::date, (p -> 'members' -> 'joined' -> 0 ->> 'seat')::bigint);
END
$$;

SELECT cella.lets_fold('employment:worker:hire', 1, 'employment.fold_hire(jsonb)', 'employment');

-- The version of each domain event employment's commands make, which the
-- notary stamps on each of their entries (architecture/record-changes.md, "Domain
-- events over time").
SELECT cella.lets_version('employment:worker:hire', 'hired', 2);
-- A hire's entry enters a person new to the scope and enrols their first
-- device by core's person's `person.fold_hire`, so it makes core's
-- person's `entered` and `enrolled` too.
SELECT cella.lets_version('employment:worker:hire', 'entered', 1);
SELECT cella.lets_version('employment:worker:hire', 'enrolled', 2);
