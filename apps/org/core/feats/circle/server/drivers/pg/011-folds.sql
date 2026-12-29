-- How each action that writes core's circles applies to the state before
-- it (architecture/commands.md, "Folds"): a function of the entry alone, which
-- writes only this schema, takes its ids and its day from the entry, and
-- where it runs the same SQL as its handler, refuses a result that is not
-- what the entry says.

-- circle:circle:create: the circle, by the id, name and purpose its entry
-- carries, and its copies of the default bundle, each by the id and the
-- template its entry gives (`circle.copy`); the default bundle it names
-- is the one in force that day, and its copies were made from it.
CREATE FUNCTION circle.fold_create(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  bundle bigint[];
  c jsonb;
BEGIN
  INSERT INTO circle.circle (id, name, purpose) VALUES (p ->> 'circle', p ->> 'name', p ->> 'purpose');
  bundle := circle.bundle((entry ->> 'date')::date);
  IF bundle IS DISTINCT FROM ARRAY(SELECT b::bigint FROM jsonb_array_elements_text(p -> 'bundle') b) THEN
    RAISE EXCEPTION 'circle: entry % names the bundle %, where the mandates folded give %', entry ->> 'n', p -> 'bundle', bundle;
  END IF;
  FOR c IN SELECT x FROM jsonb_array_elements(coalesce(p -> 'copies', '[]')) x LOOP
    PERFORM circle.pin_mandate((c ->> 'mandate')::bigint);
    PERFORM circle.copy(p ->> 'circle', (c ->> 'template')::bigint);
  END LOOP;
  IF circle.copies(p ->> 'circle') IS DISTINCT FROM coalesce(p -> 'copies', '[]')
    OR ARRAY(SELECT (x ->> 'template')::bigint FROM jsonb_array_elements(coalesce(p -> 'copies', '[]')) x ORDER BY 1) IS DISTINCT FROM bundle THEN
    RAISE EXCEPTION 'circle: entry % carries the copies % of the bundle %, where the fold gives %',
      entry ->> 'n', p -> 'copies', bundle, circle.copies(p ->> 'circle');
  END IF;
END
$$;

-- circle:circle:amend: the circle its entry names, its name, purpose or
-- procedure changed to the values it carries, each from what the entry
-- says it was.
CREATE FUNCTION circle.fold_amend(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  was jsonb;
BEGIN
  SELECT jsonb_build_object('name', c.name, 'purpose', c.purpose, 'procedure', c.procedure) INTO was
  FROM circle.circle c WHERE c.id = p ->> 'circle';
  IF was IS NULL THEN
    RAISE EXCEPTION 'circle: entry % amends %, which the fold has no circle of', entry ->> 'n', p ->> 'circle';
  END IF;
  IF EXISTS (SELECT FROM jsonb_each(p -> 'was') w WHERE was -> w.key IS DISTINCT FROM w.value) THEN
    RAISE EXCEPTION 'circle: entry % says % was %, where the fold has %', entry ->> 'n', p ->> 'circle', p -> 'was', was;
  END IF;
  UPDATE circle.circle
  SET name = coalesce(p ->> 'name', name), purpose = coalesce(p ->> 'purpose', purpose), procedure = coalesce(p ->> 'procedure', procedure)
  WHERE id = p ->> 'circle';
END
$$;

-- circle:circle:arrange and circle:feature:arrange: the coop's layout,
-- arranged at the root its entry names, made the listing it carries, its
-- groups by the ids it gives, from what the entry says it was, as
-- `circle.layout` spells it (`012-features.sql`), and the features it
-- says waited in the default group, knowing the features it says were
-- installed: a motion's arrangement and a holder's own fold the same.
-- What waited is compared among the features the entry says were
-- installed alone, so a build installing a feat since folds its log as
-- the build that wrote it did.
CREATE FUNCTION circle.fold_arrange(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  was text;
  waited text[];
BEGIN
  SELECT circle.layout() INTO was FROM circle.circle c WHERE c.id = p ->> 'circle';
  IF was IS NULL THEN
    RAISE EXCEPTION 'circle: entry % arranges %, which the fold has no circle of', entry ->> 'n', p ->> 'circle';
  END IF;
  IF was IS DISTINCT FROM p ->> 'was' THEN
    RAISE EXCEPTION 'circle: entry % says the features of % were %, where the fold has %', entry ->> 'n', p ->> 'circle', p ->> 'was', was;
  END IF;
  IF jsonb_typeof(p -> 'installed') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'circle: entry % arranges % and gives no features installed', entry ->> 'n', p ->> 'circle';
  END IF;
  waited := ARRAY(SELECT w FROM circle.waiting() w WHERE w IN (SELECT jsonb_array_elements_text(p -> 'installed')) ORDER BY w);
  IF waited IS DISTINCT FROM ARRAY(SELECT w FROM jsonb_array_elements_text(coalesce(p -> 'waiting', '[]')) w ORDER BY w) THEN
    RAISE EXCEPTION 'circle: entry % says % waited in the default group, where the fold has %', entry ->> 'n', coalesce(p ->> 'waiting', 'none'),
      coalesce(nullif(array_to_string(waited, ', '), ''), 'none');
  END IF;
  PERFORM circle.lay(p ->> 'features', ARRAY(SELECT jsonb_array_elements_text(p -> 'groups')), ARRAY(SELECT jsonb_array_elements_text(p -> 'installed')));
END
$$;

-- circle:role:make: the role its entry names, in its circle, with its
-- name, duty and cap, none uncapped.
CREATE FUNCTION circle.fold_role_make(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  INSERT INTO circle.role (id, circle, name, duty, holders)
  VALUES (p ->> 'role', p ->> 'circle', p ->> 'name', coalesce(p ->> 'duty', ''), (p ->> 'holders')::int);
END
$$;

-- circle:role:amend: the role its entry names, its name, duty or cap
-- changed to the values it carries, each from what the entry says it was,
-- a cap carried as none lifting it.
CREATE FUNCTION circle.fold_role_amend(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  was jsonb;
BEGIN
  SELECT jsonb_build_object('name', r.name, 'duty', r.duty, 'holders', r.holders) INTO was
  FROM circle.role r WHERE r.id = p ->> 'role';
  IF was IS NULL THEN
    RAISE EXCEPTION 'circle: entry % amends the % role, which the fold has none of', entry ->> 'n', p ->> 'role';
  END IF;
  IF EXISTS (SELECT FROM jsonb_each(p -> 'was') w WHERE was -> w.key IS DISTINCT FROM w.value) THEN
    RAISE EXCEPTION 'circle: entry % says the % role was %, where the fold has %', entry ->> 'n', p ->> 'role', p -> 'was', was;
  END IF;
  UPDATE circle.role
  SET name = coalesce(p ->> 'name', name), duty = coalesce(p ->> 'duty', duty),
      holders = CASE WHEN p ? 'holders' THEN (p ->> 'holders')::int ELSE holders END
  WHERE id = p ->> 'role';
END
$$;

-- circle:seat:add: the seat its entry names, by its id, from the entry's
-- day: a tenure of the role it names, held for the record it names, if
-- any, or a membership of the circle where it names no role.
CREATE FUNCTION circle.fold_seat_add(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  IF nullif(p ->> 'role', '') IS NULL THEN
    INSERT INTO circle.member (id, circle, person, since)
    VALUES ((p ->> 'seat')::bigint, p ->> 'circle', p ->> 'member', (entry ->> 'date')::date);
  ELSE
    INSERT INTO circle.tenure (id, circle, holder, role, held, since)
    VALUES ((p ->> 'seat')::bigint, p ->> 'circle', p ->> 'member', p ->> 'role', nullif(p ->> 'held', ''), (entry ->> 'date')::date);
  END IF;
END
$$;

-- circle:seat:remove: the seat its entry names ends on the entry's day; an
-- entry naming no seat, 0, ended none.
CREATE FUNCTION circle.fold_seat_remove(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  IF nullif(p ->> 'role', '') IS NULL THEN
    UPDATE circle.member SET until = (entry ->> 'date')::date WHERE id = (p ->> 'seat')::bigint;
  ELSE
    UPDATE circle.tenure SET until = (entry ->> 'date')::date WHERE id = (p ->> 'seat')::bigint;
  END IF;
END
$$;

-- circle:role:seat: the membership of the circle whose member is the role,
-- by the seat id, circle and role its entry carries, from the entry's day.
CREATE FUNCTION circle.fold_role_seat(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  INSERT INTO circle.member (id, circle, role, since)
  VALUES ((p ->> 'seat')::bigint, p ->> 'circle', p ->> 'role', (entry ->> 'date')::date);
END
$$;

-- circle:role:unseat: the membership its entry names ends on the entry's
-- day; an entry naming no seat, 0, ended none.
CREATE FUNCTION circle.fold_role_unseat(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  UPDATE circle.member SET until = (entry ->> 'date')::date WHERE id = (p ->> 'seat')::bigint;
END
$$;

SELECT cella.lets_fold('circle:circle:create', 1, 'circle.fold_create(jsonb)', 'circle');
SELECT cella.lets_fold('circle:circle:amend', 1, 'circle.fold_amend(jsonb)', 'circle');
SELECT cella.lets_fold('circle:circle:arrange', 1, 'circle.fold_arrange(jsonb)', 'circle');
SELECT cella.lets_fold('circle:feature:arrange', 1, 'circle.fold_arrange(jsonb)', 'circle');
SELECT cella.lets_fold('circle:role:make', 1, 'circle.fold_role_make(jsonb)', 'circle');
SELECT cella.lets_fold('circle:role:amend', 1, 'circle.fold_role_amend(jsonb)', 'circle');
SELECT cella.lets_fold('circle:seat:add', 1, 'circle.fold_seat_add(jsonb)', 'circle');
SELECT cella.lets_fold('circle:seat:remove', 1, 'circle.fold_seat_remove(jsonb)', 'circle');
SELECT cella.lets_fold('circle:role:seat', 1, 'circle.fold_role_seat(jsonb)', 'circle');
SELECT cella.lets_fold('circle:role:unseat', 1, 'circle.fold_role_unseat(jsonb)', 'circle');

-- The version of each domain event these commands make, which the notary
-- stamps on each of their entries (architecture/record-changes.md, "Domain events over
-- time"). An admission's seat is membership's entry, and circle's evolve
-- makes it at its latest.
SELECT cella.lets_version('circle:circle:create', 'created', 1);
SELECT cella.lets_version('circle:circle:amend', 'amended', 1);
SELECT cella.lets_version('circle:circle:arrange', 'arranged', 1);
SELECT cella.lets_version('circle:feature:arrange', 'arranged', 1);
SELECT cella.lets_version('circle:role:make', 'made', 1);
SELECT cella.lets_version('circle:role:amend', 'remade', 1);
SELECT cella.lets_version('circle:seat:add', 'seated', 1);
SELECT cella.lets_version('circle:seat:add', 'tenured', 1);
SELECT cella.lets_version('circle:seat:remove', 'unseated', 1);
SELECT cella.lets_version('circle:role:seat', 'joined', 1);
SELECT cella.lets_version('circle:role:unseat', 'left', 1);

-- membership:member:admit, by a motion or by none: the admitted made a
-- member of the root circle by the seat id, circle and day its entry
-- carries, as core's published circle membership write (`joining`) made
-- them one, a plain member with no role.
CREATE FUNCTION circle.fold_admitting(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  IF (p ->> 'seat') IS NOT NULL THEN
    INSERT INTO circle.member (id, circle, person, since)
    VALUES ((p ->> 'seat')::bigint, p ->> 'circle', p ->> 'member', (entry ->> 'date')::date);
  END IF;
END
$$;

SELECT cella.lets_fold('membership:member:admit', 1, 'circle.fold_admitting(jsonb)', 'circle');

-- Another slice's entry carrying the tenures it seated and ended for a
-- record by core's published tenure write (`seatingHeld`,
-- `unseatingHeld`), under `tenures` by circle's own keys, `{ ended:
-- [seat], seated: [{ seat, circle, member, role, held }] }`: each it
-- ended ends on the entry's day, then each it seated is seated by its
-- seat id from it, as the write made them. The slice's own fold of its
-- op calls it; an entry carrying none folds to nothing.
CREATE FUNCTION circle.fold_tenures(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  t jsonb := entry -> 'payload' -> 'tenures';
BEGIN
  UPDATE circle.tenure SET until = (entry ->> 'date')::date
  WHERE id IN (SELECT e::bigint FROM jsonb_array_elements_text(coalesce(t -> 'ended', '[]')) e);
  INSERT INTO circle.tenure (id, circle, holder, role, held, since)
  SELECT (s ->> 'seat')::bigint, s ->> 'circle', s ->> 'member', s ->> 'role', s ->> 'held', (entry ->> 'date')::date
  FROM jsonb_array_elements(coalesce(t -> 'seated', '[]')) WITH ORDINALITY x(s, at)
  ORDER BY x.at;
END
$$;

-- Another slice's entry carrying the circle memberships it made and
-- ended by core's published writes (`joining`, `parting`), under
-- `members` by circle's own keys, `{ joined: [{ seat, circle, member }],
-- parted: [{ seat, until }] }`: each it parted ends on the day it names,
-- then each it joined is made by its seat id from the entry's day, a
-- plain member with no role, as the write made them. The slice's own
-- fold of its op calls it; an entry carrying none folds to nothing.
CREATE FUNCTION circle.fold_members(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  m jsonb := entry -> 'payload' -> 'members';
BEGIN
  UPDATE circle.member c SET until = (x ->> 'until')::date
  FROM jsonb_array_elements(coalesce(m -> 'parted', '[]')) x
  WHERE c.id = (x ->> 'seat')::bigint;
  INSERT INTO circle.member (id, circle, person, since)
  SELECT (j ->> 'seat')::bigint, j ->> 'circle', j ->> 'member', (entry ->> 'date')::date
  FROM jsonb_array_elements(coalesce(m -> 'joined', '[]')) WITH ORDINALITY x(j, at)
  ORDER BY x.at;
END
$$;
