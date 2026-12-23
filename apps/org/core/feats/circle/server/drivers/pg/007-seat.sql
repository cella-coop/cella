-- One sequence for members and tenures, so a seat's id names one row of
-- either.
CREATE SEQUENCE circle.seat_id;

-- A member of a circle: a person, by address, or a role, by id, with no
-- foreign key into either feat. A role that is a member seats whoever
-- holds it (the double link); a `*` role, its holder of every circle. One
-- with no `since` was held before the records began; one that ends keeps
-- its row, with `until`, so who sat where on a past day can be read back.
CREATE TABLE circle.member (
  id bigint PRIMARY KEY DEFAULT nextval('circle.seat_id'),
  circle text NOT NULL,
  person text,
  role text,
  since date,
  until date,
  CHECK (num_nonnulls(person, role) = 1),
  CHECK (until IS NULL OR since IS NULL OR since < until)
);

CREATE INDEX ON circle.member (circle);
CREATE INDEX ON circle.member (person);
CREATE INDEX ON circle.member (role);

-- A person's time in a role: its `circle` is the role's own, or for a `*`
-- role the working circle it is held in; `held`, where it names one, the
-- record it is held for, a Ref (`<kind>/<id>`), so one
-- role serves every record of a kind, a tenure for each, beside the
-- circle's membership, never in its place. One held for a record may end
-- on the day it began, as a tenure replaced the day it was seated leaves
-- it: it held its role on no day.
CREATE TABLE circle.tenure (
  id bigint PRIMARY KEY DEFAULT nextval('circle.seat_id'),
  holder text NOT NULL,
  role text NOT NULL,
  circle text NOT NULL,
  held text CHECK (held ~ '^[a-z][a-z0-9-]*/.'),
  since date,
  until date,
  CHECK (until IS NULL OR since IS NULL OR since < until OR (held IS NOT NULL AND since = until))
);

CREATE INDEX ON circle.tenure (holder);
CREATE INDEX ON circle.tenure (role, circle);
CREATE INDEX ON circle.tenure (held);

-- A tenure is of a role in its own circle, held for no record or one of
-- a kind a slice keeps (`cella.lets_refer`), and makes no more holders of
-- it in the circle, for the record it is held for, at once than its
-- `holders`: a lead a circle, or a lead a project. At once is on one day: on
-- each day the tenure spans, the tenures of the role in the circle that
-- run that day, itself among them, are within the cap, and tenures that
-- overlap it on different days are not counted together. The count rises
-- only where a tenure begins, so it is read at the new tenure's `since`
-- and at each other's `since` inside it, an open `since` or `until` read
-- as unbounded; the refusal names the first day past the cap. A handover
-- ends one tenure on the day the next begins, so the two never overlap.
-- An update of `until` is judged as an insert is. The role is read under
-- its row's lock, taken before the count, so two tenures of it written at
-- once, and a tenure and an amendment of its cap (whose handler locks the
-- same row), are judged one after the other, the second counting what the
-- first committed.
CREATE FUNCTION circle.capped() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  r circle.role;
  lo date := coalesce(NEW.since, '-infinity');
  hi date := coalesce(NEW.until, 'infinity');
  passed date;
  held int;
BEGIN
  SELECT * INTO r FROM circle.role WHERE id = NEW.role FOR NO KEY UPDATE;
  IF r.id IS NULL THEN
    RAISE EXCEPTION 'no role %', NEW.role USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF r.circle <> '*' AND r.circle <> NEW.circle THEN
    RAISE EXCEPTION 'the % role is % circle''s, not %''s', NEW.role, r.circle, NEW.circle
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NEW.held IS NOT NULL AND NOT EXISTS (SELECT FROM cella.ref_kind k WHERE k.kind = split_part(NEW.held, '/', 1)) THEN
    RAISE EXCEPTION 'a tenure is held for a record of a kind a slice keeps, and % is of none: cella.lets_refer(''%'', <owner>) in the migration of the slice keeping it would allow it',
      NEW.held, split_part(NEW.held, '/', 1)
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF r.holders IS NOT NULL THEN
    SELECT d.day, 1 + count(t.id) INTO passed, held
    FROM (
      SELECT lo AS day
      UNION
      SELECT o.since FROM circle.tenure o
      WHERE o.role = NEW.role AND o.circle = NEW.circle AND o.held IS NOT DISTINCT FROM NEW.held AND o.id <> NEW.id
        AND o.since > lo AND o.since < hi
    ) d
    LEFT JOIN circle.tenure t
      ON t.role = NEW.role AND t.circle = NEW.circle AND t.held IS NOT DISTINCT FROM NEW.held AND t.id <> NEW.id
      AND coalesce(t.since, '-infinity') <= d.day AND coalesce(t.until, 'infinity') > d.day
    GROUP BY d.day
    HAVING 1 + count(t.id) > r.holders
    ORDER BY d.day
    LIMIT 1;
    IF passed IS NOT NULL THEN
      RAISE EXCEPTION 'the % role is held by % at most in %, and this tenure would make % holders %; a later since, or an earlier end to a tenure running that day, keeps it within',
        NEW.role, r.holders, NEW.circle || coalesce(' for ' || NEW.held, ''), held,
        CASE WHEN passed = '-infinity' THEN 'before the records began' ELSE 'on ' || to_char(passed, 'YYYY-MM-DD') END
        USING ERRCODE = 'triggered_action_exception';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER capped BEFORE INSERT OR UPDATE ON circle.tenure
  FOR EACH ROW EXECUTE FUNCTION circle.capped();

-- Where each person sits, read from the members and the tenures and
-- never stored: as a member of the circle, with no role; by a tenure, in
-- its circle with its role; and by a tenure of a role that is a member of
-- a circle, there with no role, for the days the two overlap, so the
-- role's mandates reach no further than they do. That last row has no id,
-- and comes of a tenure naming no record: one held for a record is its
-- holder's role for that record alone, so the role's membership of a
-- circle seats none of them there. `held` is the record a tenure is held
-- for, null on every other row.
CREATE VIEW circle.seat WITH (security_invoker = true) AS
SELECT m.id, m.circle, m.person AS member, NULL::text AS role, m.since, m.until, NULL::text AS held
FROM circle.member m
WHERE m.person IS NOT NULL
UNION ALL
SELECT t.id, t.circle, t.holder, t.role, t.since, t.until, t.held
FROM circle.tenure t
UNION ALL
SELECT NULL::bigint, m.circle, t.holder, NULL::text,
  CASE WHEN m.since IS NULL THEN t.since WHEN t.since IS NULL THEN m.since ELSE greatest(m.since, t.since) END,
  CASE WHEN m.until IS NULL THEN t.until WHEN t.until IS NULL THEN m.until ELSE least(m.until, t.until) END,
  NULL::text
FROM circle.member m
JOIN circle.tenure t ON t.role = m.role AND t.held IS NULL
WHERE (m.since IS NULL OR t.until IS NULL OR m.since < t.until)
  AND (m.until IS NULL OR t.since IS NULL OR m.until > t.since);

-- The members seated in a circle on a day; a tenure held for a record
-- seats no one in its circle, its holder holding the record's role
-- alone.
CREATE FUNCTION circle.seated(circle text, day date) RETURNS SETOF text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT DISTINCT p.member
  FROM circle.seat p
  WHERE p.circle = seated.circle
    AND p.held IS NULL

    AND (p.since IS NULL OR p.since <= seated.day)
    AND (p.until IS NULL OR p.until > seated.day);
END;

GRANT SELECT ON circle.member, circle.tenure, circle.seat TO cella_app, cella_guards;
GRANT USAGE ON SEQUENCE circle.seat_id TO cella_app;

-- A member or a tenure is added by `circle:seat:add`, from the verdict
-- date, and ends by `circle:seat:remove`, on the verdict date; it keeps
-- its row, so who sat where reads back. Both writes are decided: the
-- membership-motion graft, which joins the motion, judges them.
GRANT INSERT ON circle.member TO cella_app;
GRANT UPDATE (until) ON circle.member TO cella_app;

-- A tenure is seated and ended by these alone, which run as their
-- owner: the app role holds no insert, update or delete on the tenures,
-- so no write seats a role by a row of its own. The cap's trigger judges
-- each as it would a row the app wrote. `end_tenure` says whether it
-- ended one: a tenure ended already ends no other day.
CREATE FUNCTION circle.seat_tenure(id bigint, holder text, role text, circle text, held text, since date) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  INSERT INTO circle.tenure (id, holder, role, circle, held, since)
  VALUES (seat_tenure.id, seat_tenure.holder, seat_tenure.role, seat_tenure.circle, seat_tenure.held, seat_tenure.since);
END;
COMMENT ON FUNCTION circle.seat_tenure(bigint, text, text, text, text, date) IS 'audience: the app''s writes: seats one tenure, under the write''s own verdict, and returns nothing';
REVOKE EXECUTE ON FUNCTION circle.seat_tenure(bigint, text, text, text, text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION circle.seat_tenure(bigint, text, text, text, text, date) TO cella_app;

CREATE FUNCTION circle.end_tenure(id bigint, until date) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  WITH gone AS (
    UPDATE circle.tenure t SET until = end_tenure.until
    WHERE t.id = end_tenure.id AND t.until IS NULL
    RETURNING 1
  )
  SELECT EXISTS (SELECT FROM gone);
END;
COMMENT ON FUNCTION circle.end_tenure(bigint, date) IS 'audience: the app''s writes: ends one tenure, under the write''s own verdict, and returns only whether it did';
REVOKE EXECUTE ON FUNCTION circle.end_tenure(bigint, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION circle.end_tenure(bigint, date) TO cella_app;

-- Registers a role template a slice offers, from its migration: the role
-- its tenures naming a record are held in (`held`), by its id, its name,
-- its duty and its cap, `holders`, a `*` role, every working circle's,
-- as `participant` is, so a tenure of it is held in the circle of the
-- record it names. The first slice to register an id owns it, as a
-- setting's (`circle.register_setting`): registered again by that slice,
-- it takes the name, duty and cap given; by another slice, or where a
-- motion made a role of that id, it is refused, naming the role, who
-- holds it and what would fix it, another id. It inserts first, waiting
-- on another session's insert of the id, and reads the owner only once
-- one holds it, so the later of two first registrations at once is
-- refused in the same words, never by the bare primary key.
CREATE FUNCTION circle.register_role(id text, name text, duty text, holders int, owner text) RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  held text;
BEGIN
  LOOP
    INSERT INTO circle.role (id, circle, name, duty, holders, owner)
    VALUES (register_role.id, '*', register_role.name, register_role.duty, register_role.holders, register_role.owner)
    ON CONFLICT ON CONSTRAINT role_pkey DO NOTHING;
    IF FOUND THEN
      RETURN;
    END IF;
    SELECT x.owner INTO held FROM circle.role x WHERE x.id = register_role.id FOR UPDATE;
    -- The row the insert met is gone before it could be read: insert again.
    EXIT WHEN FOUND;
  END LOOP;
  IF held = register_role.owner THEN
    UPDATE circle.role x SET name = register_role.name, duty = register_role.duty, holders = register_role.holders
    WHERE x.id = register_role.id;
  ELSE
    RAISE EXCEPTION 'role % is %: % cannot register it, and registers its own role by another id',
      register_role.id, coalesce('registered by ' || held, 'the coop''s, made by motion'), register_role.owner
      USING ERRCODE = 'unique_violation';
  END IF;
END
$$;

REVOKE EXECUTE ON FUNCTION circle.register_role(text, text, text, int, text) FROM PUBLIC;
