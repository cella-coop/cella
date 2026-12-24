-- task:body:save: the owning circle of the task the save names, read from the
-- task itself, never from the save's payload: circle-person's guard
-- judges the saver's power over it, and the guard below each
-- contributor's `discuss`.
CREATE FUNCTION task.owning(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM task.task r WHERE r.id = (owning.payload ->> 'task');
END;

SELECT circle_person.register_owning('task:body:save', 'task.owning(jsonb)', 'task');

-- task:body:save: every person its entry names as a contributor since the
-- last save holds `discuss` in the task's circle on the verdict date, as
-- core body's session asks of each at every update; the saver's own power
-- is circle-person's guard's, over the task's own circle. Refused,
-- it counts those who do not, never who, and what would let them. A save naming no record there is
-- has no owning circle, so this guard yields no reason on it:
-- circle-person's `empowered` refuses it as concerning no record.
CREATE FUNCTION task.contributed(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save names ' || count(*) || CASE count(*) WHEN 1 THEN ' contributor who holds' ELSE ' contributors who hold' END || ' no discuss in ' || task.owning(contributed.payload)
      || ': a mandate granting it there, or saving without their edits, would allow it'
  FROM jsonb_array_elements_text(coalesce(contributed.payload -> 'contributors', '[]')) c
  WHERE NOT circle_person.may(c, 'discuss', NULL, task.owning(contributed.payload), cella.verdict_date())
  HAVING count(*) > 0;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('task:body:save', 'task.contributed(jsonb)', 'task');

-- task:body:save: the save's snapshot holds the body it replaces. Its
-- `base`, the hash of the saved body the browser merged, empty for none,
-- is `replaced`, the `encode(sha256(body), 'hex')` of the body the task
-- held, which the handler read under the row's lock in the save's own
-- transaction, since at the verdict the row holds the new one. Refused,
-- it names both and what would let it.
CREATE FUNCTION task.based(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save merged the body hashed ' || coalesce(nullif(based.payload ->> 'base', ''), 'none')
      || ', but the task held the one hashed ' || coalesce(nullif(based.payload ->> 'replaced', ''), 'none')
      || '; merging the saved body into the snapshot and saving again would allow it'
  WHERE coalesce(based.payload ->> 'base', '') <> coalesce(based.payload ->> 'replaced', '');
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('task:body:save', 'task.based(jsonb)', 'task');

-- task:body:save: the saver reads the task, by the terms its row-level
-- policy reads it by, but for the whole state a write's transaction
-- sees, so that `discuss` in its circle alone saves no body its holder
-- cannot read: a mandate covering its circle for `read`, or for a power
-- that reads the feat. A write's transaction reads as its actor. Refused,
-- it names the circle and what would let them.
CREATE FUNCTION task.legible(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save is by someone who does not read this task of ' || r.circle
      || '; a mandate there that reads it would allow it'
  FROM task.task r
  WHERE r.id = (legible.payload ->> 'task')
    AND (r.circle = ANY ((SELECT circle.reads('{task}'))::text[])) IS NOT TRUE;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('task:body:save', 'task.legible(jsonb)', 'task');
