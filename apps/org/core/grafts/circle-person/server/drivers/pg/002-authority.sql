-- Who may act: whether a seat counts on a day, the mandates a person
-- holds by their seats and the legal mandates the law gives them, the
-- authority every read asks and the guard on every op with a power. It
-- reads the seats and the mandates, the circles', and the people, the
-- people's, so it is this graft's, in core: no feat
-- outside core holds the authority, and removing one changes no other
-- slice's authorization.

GRANT USAGE ON SCHEMA circle_person TO cella_app, cella_guards;

-- What bars a seat, as each kind of person says it of its people: `fn`,
-- `(person, circle, day) → text`, why the seat does not count on the
-- day, naming no person, or null where it bars none. A feat's migration
-- registers it by `register_standing`, and never inserts the row itself.
CREATE TABLE circle_person.standing (
  fn regprocedure PRIMARY KEY,
  owner text NOT NULL
);

COMMENT ON TABLE circle_person.standing IS 'registry: what bars a seat, as each kind of person registers it';

GRANT SELECT ON circle_person.standing TO cella_app, cella_guards;

CREATE FUNCTION circle_person.register_standing(fn regprocedure, owner text) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO circle_person.standing (fn, owner) VALUES (register_standing.fn, register_standing.owner);
END;

REVOKE EXECUTE ON FUNCTION circle_person.register_standing(regprocedure, text) FROM PUBLIC;

-- Why a seat in a circle does not count on a day, or null where it
-- counts: the person is no one the org knows, or the first reason a
-- registered standing gives, by its owner's name. A scope where no kind
-- of person registers one bars no seat of a person it knows.
-- Each is found by its oid alone, as `cella.covered` finds the authority:
-- `holds` asks it of every seat a reader has, on every read.
CREATE FUNCTION circle_person.unseated(person text, circle text, day date) RETURNS text
LANGUAGE plpgsql STABLE AS $$
DECLARE
  call text;
  why text;
BEGIN
  IF person IS NULL OR NOT person.known(person, day) THEN
    RETURN 'no person the org knows';
  END IF;
  FOR call IN
    SELECT format('SELECT %I.%I($1::%s, $2::%s, $3::%s)', p.nspname, p.proname,
             p.proargtypes[0]::regtype, p.proargtypes[1]::regtype, p.proargtypes[2]::regtype)
    FROM circle_person.standing s
    CROSS JOIN LATERAL (SELECT p.oid, p.proname, p.proargtypes, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = s.fn OFFSET 0) p
    ORDER BY s.owner, s.fn::text
  LOOP
    EXECUTE call INTO why USING unseated.person, unseated.circle, unseated.day;
    IF why IS NOT NULL THEN
      RETURN why;
    END IF;
  END LOOP;
  RETURN NULL;
END
$$;

-- Whether a seat counts on a day: nothing bars it. Any person may hold a
-- seat, member or not, so a worker who is no member sits in their
-- working circle, and a power asked of a past day reads who sat then.
CREATE FUNCTION circle_person.counts(person text, circle text, day date) RETURNS boolean
LANGUAGE sql STABLE
RETURN circle_person.unseated(counts.person, counts.circle, counts.day) IS NULL;

-- Whether a person holds a seat in a circle on a day, and it counts: what
-- the guards that know the circle an action concerns ask.
CREATE FUNCTION circle_person.sits_in(person text, circle text, day date) RETURNS boolean
LANGUAGE sql STABLE
RETURN EXISTS (SELECT FROM circle.seated(sits_in.circle, sits_in.day) s WHERE s = sits_in.person)
  AND circle_person.counts(sits_in.person, sits_in.circle, sits_in.day);

-- Whether a seat counts on a day, as `counts` says, judged as its owner,
-- past the row-level policies on the people and what each kind of person
-- registers, so a read that shows a circle's seats as its reader, as a
-- meeting's roll does, drops a seat that does not count whoever reads
-- it. It says whether, never why.
CREATE FUNCTION circle_person.counted(person text, circle text, day date) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
RETURN circle_person.counts(counted.person, counted.circle, counted.day);
COMMENT ON FUNCTION circle_person.counted(text, text, date) IS 'audience: shared: whether a seat counts on a day, never why, which a read showing a circle''s seats to its reader asks of each seat it shows';
REVOKE EXECUTE ON FUNCTION circle_person.counted(text, text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION circle_person.counted(text, text, date) TO cella_app, cella_guards;

-- The support mandates: a named outside person's hold on one role in one
-- circle, which a motion grants until a day at most 30 days on and a
-- later motion ends (`005-support.sql` keeps its commands), one row per
-- person, who holds one at a time. While it holds, `holds` reads it
-- beside the seats, clamped to its circle; it is no seat.
CREATE TABLE circle_person.support_mandate (
  circle text NOT NULL REFERENCES circle.circle,
  person text PRIMARY KEY REFERENCES person.person,
  role text NOT NULL REFERENCES circle.grantee,
  organisation text NOT NULL CHECK (btrim(organisation) <> ''),
  granted date NOT NULL,
  until date NOT NULL,
  revoked date,
  CHECK (until > granted AND until <= granted + 30)
);

COMMENT ON COLUMN circle_person.support_mandate.person IS 'not personal: the person''s pseudonymous address';
COMMENT ON COLUMN circle_person.support_mandate.organisation IS 'not personal: the support organisation''s name';

-- Support is held by people: a row for an agent is refused.
CREATE FUNCTION circle_person.outside() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM person.person p WHERE p.address = NEW.person AND p.kind = 'person') THEN
    RAISE EXCEPTION 'a support mandate is held by a person, and the one it names is an agent'
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER outside BEFORE INSERT OR UPDATE ON circle_person.support_mandate
  FOR EACH ROW EXECUTE FUNCTION circle_person.outside();

GRANT SELECT, INSERT, UPDATE ON circle_person.support_mandate TO cella_app;
GRANT SELECT ON circle_person.support_mandate TO cella_guards;

-- Its holder reads their own, beside core's row-level policy, which opens
-- it to its circle's readers, so what they may do there reads back.
CREATE POLICY own ON circle_person.support_mandate FOR SELECT TO cella_app USING (person = (SELECT cella.reader()));
COMMENT ON POLICY own ON circle_person.support_mandate IS 'shared: a support person reads their own support mandate';

-- The mandates in force a person holds on a day by their seats, each
-- with the circle of the seat it is held by, `within` null: on every
-- seat that counts and has begun and not ended, its role's, and those
-- granted to the members of its circle or of every circle, which every
-- seat in the circle holds beside its role's, so a member with no role
-- holds them, once for each circle they are a member of: the circle
-- memberships that count (`counts`), a person's own, a tenure's or a
-- role's that is a member. A mandate on a circle's role, a `*` role as
-- held in one circle, is held by a seat in that role in that circle
-- alone, and one on a circle's members by a seat in that circle alone. A
-- mandate of the template, on a `*` role or the members of every circle
-- scoped `own` (`circle.templated`), is held by no one: each circle holds
-- its own copy of it from the day it was created. Beside the seats, a
-- support mandate in force holds its role's mandates in its circle, as a
-- tenure of the role would, where the person's seat there would count,
-- and never those of its circle's members: it is no circle membership. Each is clamped to that circle,
-- `within`, so it reaches that circle's records alone, whatever its scope
-- (`reaches`): one scoped over every circle reaches that circle's, and
-- one scoped over another circle reaches none. `record` is the record
-- the seat's tenure is held for, null for any other seat, which a mandate
-- scoped `held` covers alone (`held_for`); such a tenure holds its role's
-- mandates alone, never those of its circle's members, since it is no
-- circle membership. Whether a seat counts is judged once for each circle among the
-- seats that hold a mandate, `counted`, never for a seat holding none, as
-- a tenure held for a record of a role no mandate names: it runs each
-- registered standing's SQL, on every read, and a person may hold a
-- tenure for each of many projects. Beside the seats and the support
-- mandates, each mandate in force granted to `person`, the one grantee
-- no circle holds, is held by every person core's person knows on the
-- day (`person.known`) who is no agent, with no seat, `circle` and
-- `within` null, so its scope alone says what it reaches (`reaches`). It
-- is the one place the seats and the mandates are joined: `may` and
-- `covered` ask it, `why_not` reads the same seats and mandates, and a
-- person's page lists it.
CREATE FUNCTION circle_person.holds(person text, day date) RETURNS TABLE (mandate bigint, circle text, within text, record text)
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH seated AS MATERIALIZED (
    SELECT DISTINCT m.id, p.circle, p.held
    FROM circle.seat p
    JOIN circle.mandate m ON m.grantee = p.role OR m.grantee = circle.circle_role(p.circle, p.role)
      OR (p.held IS NULL AND m.grantee IN (circle.members_of('*'), circle.members_of(p.circle)))
    WHERE p.member = holds.person
      AND NOT circle.templated(m.grantee, m.scope)
      AND (p.since IS NULL OR p.since <= holds.day)
      AND (p.until IS NULL OR p.until > holds.day)
      AND (m."from" IS NULL OR m."from" <= holds.day)
      AND (m.until IS NULL OR m.until > holds.day)
      AND (m.revoked IS NULL OR m.revoked > holds.day)
  ), circles AS MATERIALIZED (
    SELECT DISTINCT s.circle FROM seated s
  ), counted AS MATERIALIZED (
    SELECT c.circle
    FROM circles c
    WHERE circle_person.counts(holds.person, c.circle, holds.day)
  )
  SELECT s.id, s.circle, NULL::text, s.held
  FROM seated s
  JOIN counted c ON c.circle = s.circle
  UNION
  SELECT m.id, s.circle, s.circle, NULL::text
  FROM circle_person.support_mandate s
  JOIN circle.mandate m ON m.grantee = s.role OR m.grantee = circle.circle_role(s.circle, s.role)
  WHERE s.person = holds.person
    AND NOT circle.templated(m.grantee, m.scope)
    AND circle_person.counts(s.person, s.circle, holds.day)
    AND s.granted <= holds.day
    AND s.until > holds.day
    AND (s.revoked IS NULL OR s.revoked > holds.day)
    AND (m."from" IS NULL OR m."from" <= holds.day)
    AND (m.until IS NULL OR m.until > holds.day)
    AND (m.revoked IS NULL OR m.revoked > holds.day)
  UNION
  SELECT m.id, NULL::text, NULL::text, NULL::text
  FROM circle.mandate m
  WHERE m.grantee = 'person'
    AND (m."from" IS NULL OR m."from" <= holds.day)
    AND (m.until IS NULL OR m.until > holds.day)
    AND (m.revoked IS NULL OR m.revoked > holds.day)
    AND person.known(holds.person, holds.day)
    AND NOT EXISTS (SELECT FROM person.person p WHERE p.address = holds.person AND p.kind = 'agent');
END;

-- Whether a mandate held in the circle `held` reaches a record of the
-- circle `about`: its scope covers it from there (`circle.covers`), and
-- where `holds` clamps it to one circle, `within`, as a support mandate's,
-- the record is that circle's. `about` null asks of no record, and any
-- mandate answers it, but one scoped `holder`: that one covers no
-- circle's records by itself, only a record whose person, `whose`, as
-- its op registers it (`circle.whose`), is its holder, `holder`, the
-- actor using it, in whatever circle, clamped to `within` as any; with
-- either null it reaches nothing, so no read, which names no person,
-- is opened by it.
CREATE FUNCTION circle_person.reaches(scope text, held text, within text, about text, holder text DEFAULT NULL, whose text DEFAULT NULL) RETURNS boolean
LANGUAGE sql IMMUTABLE
RETURN CASE WHEN reaches.scope = 'holder' THEN coalesce(reaches.whose = reaches.holder, false)
    ELSE circle.covers(reaches.scope, reaches.held, reaches.about) END
  AND (reaches.within IS NULL OR reaches.about IS NULL OR reaches.about = reaches.within);

-- Whether a person may use a power over the record `record`, a Ref, of the
-- circle `about`, on a day, by a mandate scoped `held`: one they hold
-- (`holds`) by a tenure held for that record in that circle, which covers
-- it and no other record, within its limit for `cents` where the write
-- carries an amount. Only an end a write binds is judged by it
-- (`unbound`), so it opens no rows and allows no write of its own.
CREATE FUNCTION circle_person.held_for(actor text, power text, cents bigint, record text, about text, day date) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT EXISTS (
    SELECT FROM circle_person.holds(held_for.actor, held_for.day) h
    JOIN circle.mandate m ON m.id = h.mandate
    WHERE m.power = held_for.power AND m.scope = 'held'
      AND h.record = held_for.record AND h.circle = held_for.about
      AND (m."limit" IS NULL OR held_for.cents IS NULL OR held_for.cents <= cella.minor(m."limit"))
  );
END;

-- The legal mandates in force a person holds on a day, the law's beside
-- the seats' (`circle.legal`): one granted to `person` by their being a
-- person core's person knows (`person.known`), and one granted to the
-- members of a circle or of every circle by a circle membership of theirs
-- that counts there on the day (`counts`), as `holds` reads a mandate
-- granted to them; never by an agent, whose mandates its operator gives,
-- and never by a support mandate, which is no circle membership. It holds
-- no seat's circle, so its scope alone says what it reaches (`reaches`):
-- each is scoped to its holder's own, and opens no one else's rows. `may`,
-- `uncapped` and `why_not` read it beside `holds`, and a person's page
-- lists it.
CREATE FUNCTION circle_person.lawful(person text, day date)
RETURNS TABLE (id text, grantee text, power text, scope text, currency char(3), "limit" cella.amount, "from" date, until date, says text, source text)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT l.id, l.grantee, l.power, l.scope, l.currency, l."limit", l."from", l.until, l.says, l.source
  FROM circle.legal(lawful.day) l
  WHERE lawful.person IS NOT NULL
    AND NOT EXISTS (SELECT FROM person.person p WHERE p.address = lawful.person AND p.kind = 'agent')
    AND CASE WHEN l.grantee = 'person' THEN person.known(lawful.person, lawful.day)
      ELSE EXISTS (
        SELECT FROM circle.seat p
        WHERE p.member = lawful.person AND p.held IS NULL
          AND l.grantee IN (circle.members_of('*'), circle.members_of(p.circle))
          AND (p.since IS NULL OR p.since <= lawful.day)
          AND (p.until IS NULL OR p.until > lawful.day)
          AND circle_person.counts(lawful.person, p.circle, lawful.day))
    END;
END;

COMMENT ON FUNCTION circle_person.lawful(text, date) IS 'audience: shared: the legal mandates a person holds on a day, the law''s, which every reader reads';
-- The guards' role calls it too: `empowered`, the guard on every op with
-- a power, asks `refused`, which asks `may`, which reads it.
GRANT EXECUTE ON FUNCTION circle_person.lawful(text, date) TO cella_app, cella_guards;

-- Whether a person may use a power over a record of the circle `about`
-- on a day: a mandate they hold (`holds`) grants it, whose scope covers
-- the record's owning circle from its seat's circle, as a support mandate's its
-- circle alone (`reaches`), within its limit for `cents` when the write
-- carries an amount.
-- Ownership grants nothing by itself, and a seat in the circle nothing
-- without a mandate; `about` null asks of no record. Those granted to
-- the members of every circle are found on any seat, and the guard that knows the circle a write
-- concerns holds them to a seat there (`motion.sits`,
-- `meeting_membership.sits`). A revoked mandate grants nothing from the
-- day it was revoked. A mandate's budget, a total over a period, is not
-- checked: it needs spend tracking that is not built. `whose` is the
-- person the write's record is of, as its op registers it
-- (`circle.whose`), which a mandate scoped `holder` covers where it is
-- the actor; none, as every read asks, and no such mandate grants it.
-- A legal mandate the actor holds (`lawful`) grants it the same way, by
-- its scope alone, the one question being whether a mandate grants it.
CREATE FUNCTION circle_person.may(actor text, power text, cents bigint, about text, day date, whose text DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT EXISTS (
    SELECT FROM circle_person.holds(may.actor, may.day) h
    JOIN circle.mandate m ON m.id = h.mandate
    WHERE m.power = may.power
      AND circle_person.reaches(m.scope, h.circle, h.within, may.about, may.actor, may.whose)
      AND (m."limit" IS NULL OR may.cents IS NULL OR may.cents <= cella.minor(m."limit"))
  ) OR EXISTS (
    SELECT FROM circle_person.lawful(may.actor, may.day) l
    WHERE l.power = may.power
      AND circle_person.reaches(l.scope, NULL, NULL, may.about, may.actor, may.whose)
      AND (l."limit" IS NULL OR may.cents IS NULL OR may.cents <= cella.minor(l."limit"))
  );
END;

-- The owning circles whose records an actor's mandates for a power cover
-- on a day, by the same mandates as `may`: every circle for a mandate
-- marking no scope, the seat's circle for `own`, the circle it names for
-- any other, and none for `holder`, which covers no circle's records
-- (`reaches`). A legal mandate is never read here: each is its holder's
-- own, and opens no one else's rows.
CREATE FUNCTION circle_person.covered(actor text, power text, day date) RETURNS text[]
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT ARRAY(
    SELECT DISTINCT c.id
    FROM circle_person.holds(covered.actor, covered.day) h
    JOIN circle.mandate m ON m.id = h.mandate
    JOIN circle.circle c ON circle_person.reaches(m.scope, h.circle, h.within, c.id)
    WHERE m.power = covered.power
    ORDER BY c.id
  );
END;

-- Whether an actor holds a power on a day by a mandate with neither a
-- limit nor a budget, or a legal mandate with no limit, as `may` reads
-- them: what allows a write naming
-- an amount in another currency than the base, which no limit in the
-- base may judge until foreign exchange is built.
CREATE FUNCTION circle_person.uncapped(actor text, power text, about text, day date, whose text DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT EXISTS (
    SELECT FROM circle_person.holds(uncapped.actor, uncapped.day) h
    JOIN circle.mandate m ON m.id = h.mandate
    WHERE m.power = uncapped.power AND m."limit" IS NULL AND m.budget IS NULL
      AND circle_person.reaches(m.scope, h.circle, h.within, uncapped.about, uncapped.actor, uncapped.whose)
  ) OR EXISTS (
    SELECT FROM circle_person.lawful(uncapped.actor, uncapped.day) l
    WHERE l.power = uncapped.power AND l."limit" IS NULL
      AND circle_person.reaches(l.scope, NULL, NULL, uncapped.about, uncapped.actor, uncapped.whose)
  );
END;

-- Why a person may not use a power over a record of the circle `about`
-- on a day, as a reason naming the mandate missing or exceeded and what
-- would fix it, with the values it read, or NULL where `may` holds. It
-- reads the seats and mandates `may` reads and says the first that fits:
-- a mandate that would allow it, on a seat that does not count, and why
-- (`unseated`); one in force covering the record whose limit the amount
-- exceeds, the widest; one in force whose scope does not cover the
-- record's circle; one in force scoped `holder` on a record that is not
-- the actor's own, `whose` being another person or none; one on a seat
-- held that is revoked, expired or yet to apply; one in force on a
-- tenure or a circle membership ended; or none,
-- with the roles and the circles' members that hold the power over the
-- record's circle within the amount and the circle that issued each
-- one's mandate. A mandate granted to a circle's members is read on
-- every seat in that circle, as `holds` reads it, and one granted to
-- `person` as every person's, held where `holds` holds it. It names roles,
-- circles and mandates, a mandate on a circle's role by the role it is,
-- as `lead in web`, one on a circle's members as `the members in web`,
-- and never a person, so a reason the log keeps names no one. A
-- budget is not checked, as `may` checks none.
CREATE FUNCTION circle_person.why_not(actor text, power text, cents bigint, about text, day date, whose text DEFAULT NULL) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH held AS (
    SELECT m.id, 'mandate ' || m.id AS label, CASE WHEN k.members THEN 'the members' ELSE p.role END AS grantee, k.members, m.issuer, m.currency, m."limit", m.budget, m.per, m.scope, m."from", m.until, m.revoked,
      p.circle AS seated, p.until AS ended, p.held AS record,
      (p.since IS NULL OR p.since <= why_not.day) AND (p.until IS NULL OR p.until > why_not.day) AS sitting,
      (m."from" IS NULL OR m."from" <= why_not.day) AND (m.until IS NULL OR m.until > why_not.day)
        AND (m.revoked IS NULL OR m.revoked > why_not.day) AS standing,
      circle_person.reaches(m.scope, p.circle, NULL, why_not.about, why_not.actor, why_not.whose) AS covering,
      (m."limit" IS NULL OR why_not.cents IS NULL OR why_not.cents <= cella.minor(m."limit")) AS within
    FROM circle.seat p
    JOIN circle.mandate m ON m.grantee = p.role OR m.grantee = circle.circle_role(p.circle, p.role)
      OR (p.held IS NULL AND m.grantee IN (circle.members_of('*'), circle.members_of(p.circle)))
    CROSS JOIN LATERAL (SELECT m.grantee IN (circle.members_of('*'), circle.members_of(p.circle)) AS members) k
    WHERE p.member = why_not.actor AND m.power = why_not.power AND NOT circle.templated(m.grantee, m.scope)
    UNION ALL
    SELECT m.id, 'mandate ' || m.id, 'every person', false, m.issuer, m.currency, m."limit", m.budget, m.per, m.scope, m."from", m.until, m.revoked,
      NULL, NULL, NULL,
      person.known(why_not.actor, why_not.day)
        AND NOT EXISTS (SELECT FROM person.person p WHERE p.address = why_not.actor AND p.kind = 'agent'),
      (m."from" IS NULL OR m."from" <= why_not.day) AND (m.until IS NULL OR m.until > why_not.day)
        AND (m.revoked IS NULL OR m.revoked > why_not.day),
      circle_person.reaches(m.scope, NULL, NULL, why_not.about, why_not.actor, why_not.whose),
      (m."limit" IS NULL OR why_not.cents IS NULL OR why_not.cents <= cella.minor(m."limit"))
    FROM circle.mandate m
    WHERE m.grantee = 'person' AND m.power = why_not.power
    UNION ALL
    SELECT NULL::bigint, 'legal mandate ' || l.id || ', the law''s by ' || l.source,
      CASE WHEN l.grantee = 'person' THEN 'every person' ELSE 'the members' END, l.grantee <> 'person',
      coalesce(circle.assembly(), 'the root circle'), l.currency, l."limit", NULL::cella.amount, NULL::text, l.scope, l."from", l.until, NULL::date,
      NULL, NULL, NULL,
      EXISTS (SELECT FROM circle_person.lawful(why_not.actor, why_not.day) x WHERE x.id = l.id),
      true,
      circle_person.reaches(l.scope, NULL, NULL, why_not.about, why_not.actor, why_not.whose),
      (l."limit" IS NULL OR why_not.cents IS NULL OR why_not.cents <= cella.minor(l."limit"))
    FROM circle.legal(why_not.day) l
    WHERE l.power = why_not.power
  ),
  holders AS (
    SELECT string_agg(DISTINCT h.said, ', ' ORDER BY h.said) AS said
    FROM (
      SELECT coalesce(r.id, g.role) || ' in ' || coalesce(g.circle, CASE r.circle WHEN '*' THEN why_not.about ELSE r.circle END)
        || ' (mandate ' || m.id || ', issued by ' || m.issuer || ')' AS said
      FROM circle.mandate m
      LEFT JOIN circle.role r ON r.id = m.grantee
      LEFT JOIN circle.grantee g ON g.id = m.grantee AND g.kind = 'circle_role'
      WHERE m.power = why_not.power AND (r.id IS NOT NULL OR g.id IS NOT NULL) AND NOT circle.templated(m.grantee, m.scope)
        AND m."from" <= why_not.day AND (m.until IS NULL OR m.until > why_not.day)
        AND (m.revoked IS NULL OR m.revoked > why_not.day)
        AND circle.covers(m.scope, coalesce(g.circle, CASE r.circle WHEN '*' THEN why_not.about ELSE r.circle END), why_not.about)
        AND (m."limit" IS NULL OR why_not.cents IS NULL OR why_not.cents <= cella.minor(m."limit"))
    ) h
  ),
  members AS (
    SELECT string_agg(DISTINCT h.said, ', ' ORDER BY h.said) AS said
    FROM (
      SELECT 'the members of ' || coalesce(g.circle, why_not.about, 'every circle')
        || ' (mandate ' || m.id || ', issued by ' || m.issuer || ')' AS said
      FROM circle.mandate m
      JOIN circle.grantee g ON g.id = m.grantee AND g.kind = 'members'
      WHERE m.power = why_not.power AND NOT circle.templated(m.grantee, m.scope)
        AND m."from" <= why_not.day AND (m.until IS NULL OR m.until > why_not.day)
        AND (m.revoked IS NULL OR m.revoked > why_not.day)
        AND circle.covers(m.scope, coalesce(g.circle, why_not.about), why_not.about)
        AND (m."limit" IS NULL OR why_not.cents IS NULL OR why_not.cents <= cella.minor(m."limit"))
    ) h
  ),
  wanted AS (
    SELECT why_not.power || coalesce(' up to ' || cella.money(why_not.cents, cella.base()), '') AS power,
      coalesce(why_not.about, 'the whole org') AS about
  )
  SELECT CASE
    WHEN circle_person.may(why_not.actor, why_not.power, why_not.cents, why_not.about, why_not.day, why_not.whose) THEN NULL
    WHEN EXISTS (SELECT FROM held h WHERE h.sitting AND h.standing AND h.covering AND h.within) THEN (
      SELECT 'the actor holds no mandate for ' || w.power
        || ': ' || h.label || ' grants it to ' || h.grantee || ' in ' || h.seated
        || ', on a seat that does not count there: ' || coalesce(circle_person.unseated(why_not.actor, h.seated, why_not.day), 'none')
        || '; a seat that counts would allow it'
      FROM held h, wanted w
      WHERE h.sitting AND h.standing AND h.covering AND h.within
      ORDER BY h.id LIMIT 1)
    WHEN EXISTS (SELECT FROM held h WHERE h.sitting AND h.standing AND h.covering) THEN (
      SELECT 'the actor holds no mandate for ' || w.power
        || ': ' || h.label || ' grants it to ' || h.grantee || coalesce(' in ' || h.seated, '')
        || ' ' || circle.cap(h."limit", h.budget, h.per, h.currency) || ', issued by ' || h.issuer
        || '; a motion of ' || h.issuer || ' raising its limit to ' || cella.money(why_not.cents, h.currency)
        || coalesce(', or a tenure of a role holding it up to that, ' || o.said || ',', '') || ' would allow it'
      FROM held h, holders o, wanted w
      WHERE h.sitting AND h.standing AND h.covering
      ORDER BY cella.minor(h."limit") DESC, h.id LIMIT 1)
    WHEN EXISTS (SELECT FROM held h WHERE h.sitting AND h.standing AND h.scope IS DISTINCT FROM 'holder') THEN (
      SELECT 'the actor holds ' || why_not.power || ' by no mandate covering ' || w.about || '''s records'
        || ': ' || h.label || ' grants it to ' || h.grantee || ' in ' || h.seated
        || ' over ' || CASE h.scope WHEN 'own' THEN h.seated || '''s records'
             WHEN 'held' THEN coalesce(h.record, 'no record') || ' alone, the record its tenure is held for'
             ELSE h.scope || '''s records' END || ', issued by ' || h.issuer
        || '; ' || coalesce('a tenure of a role holding it there, ' || o.said || ', or ', '')
        || CASE h.scope WHEN 'held' THEN 'a tenure of ' || h.grantee || ' held for the record the write binds, or ' ELSE '' END
        || 'a motion of ' || h.issuer || ' granting it over ' || w.about || '''s records would allow it'
      FROM held h, holders o, wanted w
      WHERE h.sitting AND h.standing AND h.scope IS DISTINCT FROM 'holder'
      ORDER BY h.id LIMIT 1)
    WHEN EXISTS (SELECT FROM held h WHERE h.sitting AND h.standing) THEN (
      SELECT 'the actor holds ' || why_not.power || ' by no mandate covering ' || w.about || '''s records: ' || h.label || ' grants it to ' || h.grantee
        || coalesce(' in ' || h.seated, '') || ' over its holder''s own records alone'
        || ', and the write concerns ' || CASE WHEN why_not.whose IS NULL THEN 'a record that is no one''s' ELSE 'another person''s' END
        || '; ' || coalesce('a tenure of a role holding it there, ' || o.said || ', or ', '')
        || 'a motion of ' || h.issuer || ' granting it over ' || w.about || '''s records would allow it'
      FROM held h, holders o, wanted w
      WHERE h.sitting AND h.standing
      ORDER BY h.id LIMIT 1)
    WHEN EXISTS (SELECT FROM held h WHERE h.sitting AND h.covering) THEN (
      SELECT 'the actor holds no mandate for ' || w.power
        || ': ' || h.label || ' grants it to ' || h.grantee || coalesce(' in ' || h.seated, '') || CASE
          WHEN h.revoked <= why_not.day THEN ', revoked on ' || h.revoked
          WHEN h.until <= why_not.day THEN ', expired on ' || h.until
          ELSE ' from ' || h."from" || ', not yet'
        END || '; a motion of ' || h.issuer || ' granting it anew would allow it'
      FROM held h, wanted w
      WHERE h.sitting AND h.covering
      ORDER BY coalesce(h.revoked, h.until, h."from") DESC, h.id LIMIT 1)
    WHEN EXISTS (SELECT FROM held h WHERE h.standing AND h.covering AND h.ended <= why_not.day) THEN (
      SELECT 'the actor holds no mandate for ' || w.power
        || ': ' || h.label || ' grants it to ' || h.grantee || ' in ' || h.seated
        || CASE WHEN h.members THEN ', whose circle membership ended on ' || h.ended || '; a circle membership of ' || h.seated || ' again would allow it'
             ELSE ', whose tenure ended on ' || h.ended || '; a tenure of ' || h.grantee || ' again would allow it' END
      FROM held h, wanted w
      WHERE h.standing AND h.covering AND h.ended <= why_not.day
      ORDER BY h.ended DESC, h.id LIMIT 1)
    ELSE (
      SELECT 'the actor holds no mandate for ' || w.power || ' over ' || w.about || '''s records'
        || coalesce(': it is held by ' || o.said || ', and a tenure of one would allow it',
          ': it is held by ' || n.said || ', and a circle membership of one would allow it',
          ': no role holds it, and a motion of ' || coalesce(circle.assembly(), 'the assembly') || ' granting it would allow it')
      FROM holders o, members n, wanted w)
  END;
END;

-- Why a person may not use a power over a record of the circle `about`
-- on a day, for an amount: NULL where a mandate, a seat's or the law's,
-- grants it (`may`); else the reason `why_not` gives, a holder-scoped
-- one's on another person's record in words naming no one. The guard asks
-- it of a write as it is made (`empowered`), and a page of the writes it
-- offers before they are made (`judged`), so both judge by this one
-- function.
CREATE FUNCTION circle_person.refused(actor text, power text, cents bigint, about text, day date, whose text DEFAULT NULL) RETURNS text
LANGUAGE sql STABLE
RETURN CASE
  WHEN circle_person.may(refused.actor, refused.power, refused.cents, refused.about, refused.day, refused.whose) THEN NULL
  ELSE circle_person.why_not(refused.actor, refused.power, refused.cents, refused.about, refused.day, refused.whose)
END;

-- How an op reads the owning circle of the record it concerns from the
-- record itself: `fn`, `(payload) → text`, the circle of the record the
-- payload names, read from the record's own table by its id, or null
-- where there is none. A slice's migration registers it by
-- `register_owning`, and never inserts the row itself; every op on a
-- record that exists registers one, every body's save and every comment
-- among them, so its power is never judged over a circle its payload
-- names.
CREATE TABLE circle_person.owning (
  op text PRIMARY KEY,
  fn regprocedure NOT NULL,
  owner text NOT NULL
);

COMMENT ON TABLE circle_person.owning IS 'registry: how an op reads the owning circle of its record from the record, as each slice registers it';

GRANT SELECT ON circle_person.owning TO cella_app, cella_guards;

CREATE FUNCTION circle_person.register_owning(op text, fn regprocedure, owner text) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO circle_person.owning (op, fn, owner) VALUES (register_owning.op, register_owning.fn, register_owning.owner);
END;

REVOKE EXECUTE ON FUNCTION circle_person.register_owning(text, regprocedure, text) FROM PUBLIC;

-- How an op reads the owning circle of each record its link binds past
-- the record it writes: `member`, the payload's member naming that
-- record's id, or a list of ids where it binds several records there,
-- which a payload binding no record at that end leaves out, null or
-- empty; `fn`, `(id) → text`, the owning circle of the record at that
-- end by its id, or null where there is none; `power`, the power that
-- end's feat names over its records; and `kind`, where it names one, the
-- kind of record at that end, as its Ref `<kind>/<id>` is written, so a
-- mandate scoped `held` on a tenure held for that record covers it
-- (`held_for`). A graft's migration registers each by
-- `register_binding`, and never inserts the row itself.
CREATE TABLE circle_person.binding (
  op text NOT NULL,
  member text NOT NULL,
  fn regprocedure NOT NULL,
  power text NOT NULL,
  owner text NOT NULL,
  kind text CHECK (kind ~ '^[a-z][a-z0-9-]*$'),
  PRIMARY KEY (op, member)
);

COMMENT ON TABLE circle_person.binding IS 'registry: how an op reads the owning circle of each record its link binds, and the power asked over it, as each graft registers it';

GRANT SELECT ON circle_person.binding TO cella_app, cella_guards;

CREATE FUNCTION circle_person.register_binding(op text, member text, fn regprocedure, power text, owner text, kind text DEFAULT NULL) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO circle_person.binding (op, member, fn, power, owner, kind)
  VALUES (register_binding.op, register_binding.member, register_binding.fn, register_binding.power, register_binding.owner, register_binding.kind);
END;

REVOKE EXECUTE ON FUNCTION circle_person.register_binding(text, text, regprocedure, text, text, text) FROM PUBLIC;

-- Each record a write of `op` binds past its own, by its payload: each
-- end its op registers, once for the id its member names, or once for
-- each id of a list there, as a carry names the accounts it opens; a
-- member the payload leaves out, null or an empty list, binding none.
-- `n` numbers them in the order of their members' names, then of their
-- place in the list, the order `owning_of` judges them in and `unbound`
-- reads them by.
CREATE FUNCTION circle_person.bound(op text, payload jsonb) RETURNS TABLE (fn regprocedure, power text, kind text, id text, n bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.fn, x.power, x.kind, e.id, row_number() OVER (ORDER BY x.member, e.k)
  FROM circle_person.binding x
  CROSS JOIN LATERAL jsonb_array_elements_text(CASE jsonb_typeof(bound.payload -> x.member)
    WHEN 'array' THEN bound.payload -> x.member
    ELSE jsonb_build_array(bound.payload -> x.member) END) WITH ORDINALITY e(id, k)
  WHERE x.op = bound.op AND e.id IS NOT NULL;
END;

-- Each payload member of an op naming a member of the org, which is no
-- end, as a person is: the op is judged over its own record's circle
-- alone, never the member's. No guard reads it; it is a graft's word
-- that its op binds nothing past its record but a member, which
-- sql-check reads. A graft's migration declares each by
-- `register_unbound`, and never inserts the row itself.
CREATE TABLE circle_person.unbound (
  op text NOT NULL,
  member text NOT NULL,
  owner text NOT NULL,
  PRIMARY KEY (op, member, owner)
);

COMMENT ON TABLE circle_person.unbound IS 'registry: each payload member of an op that names a member of the org, no end, as each graft declares it';

GRANT SELECT ON circle_person.unbound TO cella_app, cella_guards;

CREATE FUNCTION circle_person.register_unbound(op text, member text, owner text) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO circle_person.unbound (op, member, owner)
  VALUES (register_unbound.op, register_unbound.member, register_unbound.owner);
END;

REVOKE EXECUTE ON FUNCTION circle_person.register_unbound(text, text, text) FROM PUBLIC;

-- The owning circle of the record a write of `op` concerns, by its
-- payload: where its op registered how to read it from the record, what
-- that reads, null where there is no such record, and the payload's
-- `circle` never read; where its feat registers it the root's by design
-- (`circle.rootward`), the root's, the assembly's, whatever circle the
-- payload names; otherwise, for a write making a record or one whose
-- record is a circle or keyed by one, the payload's `circle`, as its
-- handler writes it there, and the root's where it names none.
CREATE FUNCTION circle_person.owned(op text, payload jsonb) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  call text;
  found text;
BEGIN
  SELECT format('SELECT %I.%I($1)', p.nspname, p.proname) INTO call
  FROM circle_person.owning o
  CROSS JOIN LATERAL (SELECT p.proname, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = o.fn OFFSET 0) p
  WHERE o.op = owned.op;
  IF call IS NULL AND EXISTS (SELECT FROM circle.rootward r WHERE r.op = owned.op) THEN
    RETURN circle.assembly();
  END IF;
  IF call IS NULL THEN
    RETURN coalesce(payload ->> 'circle', circle.assembly());
  END IF;
  EXECUTE call INTO found USING payload;
  RETURN found;
END
$$;

-- Every circle a write of `op` changes or binds, by its payload, each
-- with the power asked over it: first the owning circle of the record it
-- concerns (`owned`), by the op's power, then the circle of each record
-- its link binds, by the power that end's feat names, in `bound`'s
-- order; a circle null where the record the payload names is not there.
-- An end whose member the payload leaves out, null or an empty list binds
-- nothing and answers no row, so an op that binds nothing answers one.
-- The authority's `owning`,
-- which the notary asks of an entry's op before it opens the entry to a
-- holder of each power over each circle, so a mandate opens the entries
-- it would have let be written.
CREATE FUNCTION circle_person.owning_of(op text, payload jsonb) RETURNS TABLE (circle text, power text)
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  b record;
  found text;
BEGIN
  circle := circle_person.owned(owning_of.op, owning_of.payload);
  power := (SELECT p.power FROM cella.power p WHERE p.op = owning_of.op);
  RETURN NEXT;
  FOR b IN
    SELECT format('SELECT %I.%I($1)', p.nspname, p.proname) AS call, x.power AS asked, x.id
    FROM circle_person.bound(owning_of.op, owning_of.payload) x
    CROSS JOIN LATERAL (SELECT p.proname, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = x.fn OFFSET 0) p
    ORDER BY x.n
  LOOP
    EXECUTE b.call INTO found USING b.id;
    circle := found;
    power := b.asked;
    RETURN NEXT;
  END LOOP;
END
$$;

-- The owning circle of the record the write being judged concerns, its
-- op's (`owned`).
CREATE FUNCTION circle_person.owning_circle(payload jsonb) RETURNS text
LANGUAGE sql STABLE
RETURN circle_person.owned(cella.action(), payload);

-- Every circle the write being judged changes or binds, its op's
-- (`owning_of`).
CREATE FUNCTION circle_person.owning_circles(payload jsonb) RETURNS TABLE (circle text, power text)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT o.circle, o.power FROM circle_person.owning_of(cella.action(), owning_circles.payload) o;
END;

-- Whose record a write of `op` concerns, for the guard on its power: the
-- person its op registers (`circle.whose`), null where its payload names
-- none; or, for an op its slice registers as its actor's own
-- (`circle.lets_actor_own`, each one `tools/whose.mjs` lists), whose
-- payload names only its record's id or whose record the write itself
-- makes, the actor, since its feat's guard keeps "their own" until its
-- payload names its person: a mandate scoped `holder` covers it as the
-- actor's, and the feat's guard refuses another's. Any other op
-- registers no person, and the answer is null, so a mandate scoped
-- `holder` reaches none of its records.
CREATE FUNCTION circle_person.whose(actor text, op text, payload jsonb) RETURNS text
LANGUAGE sql STABLE
RETURN CASE WHEN EXISTS (SELECT FROM circle.own o WHERE o.op = whose.op AND o.fn IS NULL) THEN whose.actor
  ELSE circle.whose(whose.op, whose.payload) END;

-- Why an actor may not bind the records a write of `op` binds past its
-- own, on a day: the first end, in `owning_of`'s order, whose record is
-- not there, or over whose circle they lack the power its feat names, as
-- `refused` says it, with no amount, and over which no mandate scoped
-- `held` they hold by a tenure held for that very record, its Ref the
-- end's `kind` and id, gives it (`held_for`); null where they may bind
-- them all, or where the op binds nothing. An end judged under the op's
-- own power is judged as the record's own, with the person the write's
-- record is of (`circle_person.whose`), so a mandate scoped `holder`
-- binds it only where the write covers the actor's own record, as
-- attaching a receipt to one's own expense binds that expense; an end
-- under another power concerns another record, whose person only a
-- registration of the op says (`circle.whose`), so the legal
-- `post-approved` binds no entry of an approval registering none. Its
-- reason names the op and the end's circle first, and never a person.
CREATE FUNCTION circle_person.unbound(actor text, op text, payload jsonb, day date) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.circle IS NULL THEN unbound.op || ' binds a record that is not there: a write binds records of the org'
    ELSE unbound.op || ' binds a record of ' || e.circle || ': ' || e.why
  END
  FROM circle_person.owning_of(unbound.op, unbound.payload) WITH ORDINALITY o(circle, power, n)
  LEFT JOIN (
    SELECT 1 + x.n AS n, x.kind || '/' || x.id AS record
    FROM circle_person.bound(unbound.op, unbound.payload) x
  ) r ON r.n = o.n
  CROSS JOIN LATERAL (
    SELECT o.circle, o.n, CASE
      WHEN o.circle IS NOT NULL AND NOT coalesce(circle_person.held_for(unbound.actor, o.power, NULL, r.record, o.circle, unbound.day), false)
        THEN circle_person.refused(unbound.actor, o.power, NULL, o.circle, unbound.day,
          CASE WHEN o.power = (SELECT p.power FROM cella.power p WHERE p.op = unbound.op)
            THEN circle_person.whose(unbound.actor, unbound.op, unbound.payload)
            ELSE circle.whose(unbound.op, unbound.payload) END)
    END AS why
  ) e
  WHERE e.n > 1 AND (e.circle IS NULL OR e.why IS NOT NULL)
  ORDER BY e.n
  LIMIT 1;
END;

-- The authority every read asks: whether a person holds a power on a
-- day (`may`), and the circles those mandates cover (`covered`), so a
-- feat's rows read by a power open to whoever holds it, in the circles
-- its scope covers; and every circle a write changes or binds, each with
-- the power asked over it (`owning_of`), so an entry opens to a holder
-- of each power over each circle alone.
INSERT INTO cella.authority (fn, covered, owning, owner) VALUES
  ('circle_person.may(text, text, bigint, text, date, text)', 'circle_person.covered(text, text, date)', 'circle_person.owning_of(text, jsonb)', 'circle-person');

-- Who reads the structure: the members the root circle counts on the
-- verdict date, as every seat is counted (`circle.inside`).
SELECT circle.register_counting('circle_person.counts(text, text, date)', 'circle-person');

-- Every agent's operator, who answers for it and bounds it: a person of
-- kind `person`, or a grantee, a role or a circle, exactly one. An agent is a person
-- of kind `agent` (person.person.kind); a role and a circle are the
-- circles', so its operator is kept here. Only the write that brings an
-- agent in writes it (`006-agent.sql`), `added` the day it was made,
-- null for an agent a test stages around the notary.
CREATE TABLE circle_person.operator (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  agent text PRIMARY KEY REFERENCES person.person,
  person text REFERENCES person.person,
  grantee text REFERENCES circle.grantee,
  added date,
  CHECK (num_nonnulls(person, grantee) = 1)
);

COMMENT ON COLUMN circle_person.operator.agent IS 'not personal: the agent''s pseudonymous address';
COMMENT ON COLUMN circle_person.operator.person IS 'not personal: the operating person''s pseudonymous address';

-- An operator's agent is an agent, and a person operating one is no
-- agent, so an agent never answers for another.
CREATE FUNCTION circle_person.operates() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM person.person p WHERE p.address = NEW.agent AND p.kind = 'agent') THEN
    RAISE EXCEPTION 'an operator is an agent''s, and % is a person of another kind: only an agent has an operator', NEW.agent
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NEW.person IS NOT NULL AND NOT EXISTS (SELECT FROM person.person p WHERE p.address = NEW.person AND p.kind = 'person') THEN
    RAISE EXCEPTION 'an agent''s operating person is a person of kind person, never an agent: a person, a role or a circle answers for it'
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER operates BEFORE INSERT OR UPDATE ON circle_person.operator
  FOR EACH ROW EXECUTE FUNCTION circle_person.operates();

GRANT SELECT, INSERT ON circle_person.operator TO cella_app;
GRANT SELECT ON circle_person.operator TO cella_guards;

-- An agent reads its own operator, beside core's row-level policy, so
-- the shell its session writes through names it in each of its writes.
CREATE POLICY own ON circle_person.operator FOR SELECT TO cella_app USING (agent = (SELECT cella.reader()));
COMMENT ON POLICY own ON circle_person.operator IS 'shared: an agent reads its own operator, which each of its writes names';

-- An agent's operator as a write names it, `person:<address>`,
-- `role:<id>` or `circle:<id>`; null for a person, or an agent with none.
CREATE FUNCTION circle_person.operator_of(agent text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce('person:' || o.person, g.kind || ':' || g.id)
  FROM circle_person.operator o
  LEFT JOIN circle.grantee g ON g.id = o.grantee
  WHERE o.agent = operator_of.agent;
END;

-- Whether an actor is an agent.
CREATE FUNCTION circle_person.agent(actor text) RETURNS boolean
LANGUAGE sql STABLE
RETURN EXISTS (SELECT FROM person.person p WHERE p.address = agent.actor AND p.kind = 'agent');

-- Whether an actor answers for an operator on a day, the operator as a
-- write names it, `person:<address>`, `role:<id>` or `circle:<id>`: the
-- person it names; a holder of the role, by a seat in it that counts; a
-- seat of the circle that counts. An agent never answers for another.
-- What bringing an agent in asks before the agent has its operator.
CREATE FUNCTION circle_person.answers_for(actor text, operated text, day date) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT NOT circle_person.agent(answers_for.actor) AND CASE split_part(answers_for.operated, ':', 1)
    WHEN 'person' THEN substr(answers_for.operated, 8) = answers_for.actor
    WHEN 'role' THEN EXISTS (
      SELECT FROM circle.grantee g
      JOIN circle.seat s ON s.role = g.id
      WHERE g.kind = 'role' AND g.id = substr(answers_for.operated, 6) AND s.member = answers_for.actor
        AND (s.since IS NULL OR s.since <= answers_for.day) AND (s.until IS NULL OR s.until > answers_for.day)
        AND circle_person.counts(s.member, s.circle, answers_for.day))
    WHEN 'circle' THEN EXISTS (
      SELECT FROM circle.grantee g
      WHERE g.kind = 'circle' AND g.id = substr(answers_for.operated, 8)
        AND circle_person.sits_in(answers_for.actor, g.id, answers_for.day))
    ELSE false
  END IS TRUE;
END;

-- Whether an actor answers for an agent's operator on a day
-- (`answers_for`): the person operating it; a holder of the operating
-- role, by a seat in it that counts; a seat of the operating circle that
-- counts. An agent never answers for another, and an agent with no
-- operator is answered for by no one.
CREATE FUNCTION circle_person.answers(actor text, agent text, day date) RETURNS boolean
LANGUAGE sql STABLE
RETURN coalesce(circle_person.answers_for(answers.actor, circle_person.operator_of(answers.agent), answers.day), false);

-- Each agent's mandate, one row per agent: its operator's grant of
-- authority to act at all, short-lived, renewed by the agent itself and
-- revoked by its operator. It is no mandate of a policy's
-- (`circle.mandate`), which grants a power: an agent's powers are still
-- its seats', bounded by its operator's (`unoperated`), and
-- this says only whether it may write today, and over which circle's
-- records. `scope` is a circle, or none for the whole org; `term` the
-- whole days it holds past the day it is granted or renewed, 1 to 7;
-- `until` the first day it no longer holds, as every mandate's, its last
-- grant's or renewal's day, `granted` or `renewed`, plus its term and
-- one; `revoked` the day its operator revoked it, from which it holds no
-- more. A new grant replaces the row, a past revocation with it.
CREATE TABLE circle_person.agent_mandate (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  agent text PRIMARY KEY REFERENCES person.person,
  scope text REFERENCES circle.circle,
  term int NOT NULL DEFAULT 1 CHECK (term BETWEEN 1 AND 7),
  granted date NOT NULL,
  renewed date,
  until date NOT NULL,
  revoked date,
  CHECK (until = coalesce(renewed, granted) + term + 1),
  CHECK (renewed IS NULL OR renewed >= granted)
);

COMMENT ON COLUMN circle_person.agent_mandate.agent IS 'not personal: the agent''s pseudonymous address';

-- A mandate is an agent's, and a lapsed or revoked one is renewed by no
-- one: past its end, only its operator's new grant restores it, so a
-- key that was taken cannot keep a mandate its operator let run out.
CREATE FUNCTION circle_person.lapses() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM person.person p WHERE p.address = NEW.agent AND p.kind = 'agent') THEN
    RAISE EXCEPTION 'an agent''s mandate is an agent''s, and % is a person of another kind', NEW.agent
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.granted = OLD.granted AND NEW.renewed IS DISTINCT FROM OLD.renewed
    AND (OLD.until <= NEW.renewed OR OLD.revoked <= NEW.renewed) THEN
    RAISE EXCEPTION 'the agent''s mandate holds no more, and a mandate past its end or revoked is renewed by no one: its operator grants it again'
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER lapses BEFORE INSERT OR UPDATE ON circle_person.agent_mandate
  FOR EACH ROW EXECUTE FUNCTION circle_person.lapses();

GRANT SELECT, INSERT, UPDATE ON circle_person.agent_mandate TO cella_app;
GRANT SELECT ON circle_person.agent_mandate TO cella_guards;

-- An agent reads its own mandate, beside core's row-level policy, which
-- opens it to its owning circle's readers, so it renews it before it ends.
CREATE POLICY own ON circle_person.agent_mandate FOR SELECT TO cella_app USING (agent = (SELECT cella.reader()));
COMMENT ON POLICY own ON circle_person.agent_mandate IS 'shared: an agent reads its own mandate, to renew it before it ends';

-- Why an actor may not write on a day by its agent's mandate, or null
-- where it may, or where the actor is no agent: it holds none, or one
-- past its end, or one revoked by the day. Every command an agent makes
-- asks it, its renewal among them, so a lapsed mandate cannot renew. It
-- names no person.
CREATE FUNCTION circle_person.unmandated(actor text, day date) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT circle_person.agent(unmandated.actor) THEN NULL
    WHEN m.agent IS NULL
      THEN 'the agent holds no agent''s mandate in force: its operator granting it one would allow it'
    WHEN m.revoked IS NOT NULL AND m.revoked <= unmandated.day
      THEN 'the agent holds no agent''s mandate in force: its operator revoked it on '
        || to_char(m.revoked, 'YYYY-MM-DD') || ', and its operator granting it again would allow it'
    WHEN m.until <= unmandated.day
      THEN 'the agent holds no agent''s mandate in force: it ended on ' || to_char(m.until, 'YYYY-MM-DD')
        || ', unrenewed, and its operator granting it again would allow it'
  END
  FROM (SELECT unmandated.actor AS actor) a
  LEFT JOIN circle_person.agent_mandate m ON m.agent = a.actor;
END;

-- Why an agent's mandate does not cover a record of the circle `about`,
-- or null where it does: one scoped to a circle covers that circle's
-- records alone. `about` null asks of no record, and any scope answers
-- it. It names the circles, never a person.
CREATE FUNCTION circle_person.unscoped(actor text, about text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'the actor is an agent whose mandate covers ' || m.scope || '''s records alone, and the write concerns '
    || unscoped.about || '''s: its operator granting it a mandate over ' || unscoped.about || ', or the whole org, would allow it'
  FROM circle_person.agent_mandate m
  WHERE m.agent = unscoped.actor AND m.scope IS NOT NULL AND unscoped.about IS NOT NULL AND unscoped.about <> m.scope;
END;

-- Why an agent's operator does not give it a power over a record of the
-- circle `about` on a day, or null where it does, or where the actor is
-- no agent. A legal mandate is never an agent's, being a person's alone
-- (`lawful`); a power held by a mandate passes only where its operator
-- gives it: a person operating it holds it too (`refused`); a role, by a
-- mandate in force granted to it covering the record's circle, within
-- its limit; a circle, by having issued a mandate the agent holds that
-- covers it. With no operator, an agent uses no power at all.
-- A power by a mandate over a record of a circle its agent's mandate's
-- scope does not cover is refused before them (`unscoped`). It names the
-- role or the circle, never a person.
CREATE FUNCTION circle_person.unoperated(actor text, power text, cents bigint, about text, day date, whose text DEFAULT NULL) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT circle_person.agent(unoperated.actor) THEN NULL
    WHEN circle_person.unscoped(unoperated.actor, unoperated.about) IS NOT NULL
      THEN circle_person.unscoped(unoperated.actor, unoperated.about)
    WHEN o.agent IS NULL
      THEN 'the actor is an agent with no operator: an agent acts only for the person, role or circle that answers for it, and an operator giving it '
        || unoperated.power || ' would allow it'
    WHEN o.person IS NOT NULL THEN CASE
      WHEN circle_person.refused(o.person, unoperated.power, unoperated.cents, unoperated.about, unoperated.day, unoperated.whose) IS NOT NULL
        THEN 'the actor is an agent, and its operator, a person, may not use ' || unoperated.power || ' over '
          || coalesce(unoperated.about, 'the whole org') || '''s records: an agent holds no more than its operator gives it, '
          || 'and its operator holding it would allow it'
      END
    WHEN o.role IS NOT NULL THEN CASE
      WHEN NOT EXISTS (
        SELECT FROM circle.mandate m
        JOIN circle.role r ON r.id = m.grantee
        WHERE m.grantee = o.role AND m.power = unoperated.power
          AND (m."from" IS NULL OR m."from" <= unoperated.day) AND (m.until IS NULL OR m.until > unoperated.day)
          AND (m.revoked IS NULL OR m.revoked > unoperated.day)
          AND circle.covers(m.scope, CASE r.circle WHEN '*' THEN unoperated.about ELSE r.circle END, unoperated.about)
          AND (m."limit" IS NULL OR unoperated.cents IS NULL OR unoperated.cents <= cella.minor(m."limit")))
        THEN 'the actor is an agent operated by ' || o.role || ', which no mandate in force grants ' || unoperated.power
          || ' over ' || coalesce(unoperated.about, 'the whole org') || '''s records'
          || coalesce(' up to ' || cella.money(unoperated.cents, cella.base()), '')
          || ': an agent holds no more than its operator gives it, and a motion granting it to ' || o.role || ' would allow it'
      END
    ELSE CASE
      WHEN NOT EXISTS (
        SELECT FROM circle_person.holds(unoperated.actor, unoperated.day) h
        JOIN circle.mandate m ON m.id = h.mandate
        WHERE m.issuer = o.operating AND m.power = unoperated.power
          AND circle_person.reaches(m.scope, h.circle, h.within, unoperated.about, unoperated.actor, unoperated.whose)
          AND (m."limit" IS NULL OR unoperated.cents IS NULL OR unoperated.cents <= cella.minor(m."limit")))
        THEN 'the actor is an agent operated by ' || o.operating || ', which issued no mandate it holds for ' || unoperated.power
          || ' over ' || coalesce(unoperated.about, 'the whole org') || '''s records'
          || ': an agent holds no more than its operator gives it, and a motion of ' || o.operating || ' granting it would allow it'
      END
  END
  FROM (SELECT unoperated.actor AS actor) a
  LEFT JOIN (
    SELECT o.agent, o.person, CASE g.kind WHEN 'role' THEN g.id END AS role, CASE g.kind WHEN 'circle' THEN g.id END AS operating
    FROM circle_person.operator o
    LEFT JOIN circle.grantee g ON g.id = o.grantee
  ) o ON o.agent = a.actor;
END;

-- Why an actor's payload does not name its operator as `operator_of`
-- says, or null where it does or the actor is no agent: an agent with no
-- operator, or an entry naming none or another. It names no person.
CREATE FUNCTION circle_person.unnamed(actor text, payload jsonb) RETURNS text
LANGUAGE sql STABLE
RETURN CASE
  WHEN NOT circle_person.agent(unnamed.actor) THEN NULL
  WHEN circle_person.operator_of(unnamed.actor) IS NULL
    THEN 'the agent has no operator: an agent acts only for the person, role or circle that answers for it, and an operator would allow it'
  WHEN (unnamed.payload ->> 'operator') = circle_person.operator_of(unnamed.actor) THEN NULL
  WHEN unnamed.payload ->> 'operator' IS NULL
    THEN 'its entry names no operator: the write names its agent''s operator as operator'
  ELSE 'its entry names another operator than the agent''s own: the write names its agent''s operator as operator'
END;

-- What the guard and the preview answer an actor: `refused`, then, for
-- an agent, `unoperated`.
CREATE FUNCTION circle_person.acting(actor text, power text, cents bigint, about text, day date, whose text DEFAULT NULL) RETURNS text
LANGUAGE sql STABLE
RETURN coalesce(
  circle_person.refused(acting.actor, acting.power, acting.cents, acting.about, acting.day, acting.whose),
  circle_person.unoperated(acting.actor, acting.power, acting.cents, acting.about, acting.day, acting.whose)
);

-- Every op with a power in cella.power — the actor holds power over
-- every circle the write changes or binds (`owning_circles`), judged in
-- order and refused at the first they lack. First the action's power
-- over the record the write concerns, on the verdict date, by a seat's
-- mandate whose scope covers its owning circle, or by a legal mandate, within
-- the mandate's limit for the amount the payload names. A mandate's
-- limit is in the org's base until foreign exchange is built,
-- so an amount in another currency, the payload's `currency`, is refused
-- before any limit is compared, never judged against one: a write that
-- names one is allowed only by a mandate with no limit,
-- judged with no amount. The record's circle is `owning_circle`'s: read
-- from the record where its op registered how, so a body's save or a
-- comment is judged over its record's own circle and never one its
-- payload names, and refused where there is no such record; otherwise
-- the payload's. Then the power each end its link binds names, over
-- that end's circle, with no amount (`unbound`). Whose the record is, as
-- its op registers it, or the actor for an op registered as its actor's
-- own (`circle_person.whose`), is passed on as `whose`, so a
-- mandate scoped `holder` covers the write where the record is the
-- actor's own, so no slice checks
-- "their own" again for an op it registers. This is the one guard that
-- reads a permission's scope: no slice checks it again. A mandate
-- scoped `holder` covers an op registered as its actor's own as the
-- actor's, whose feat's guard keeps "their own" until it registers its
-- person, and no record of an op registering neither. Refused, `why_not` says by what mandate,
-- missing or exceeded, and what would fix it. An agent's power is judged
-- with its operator's (`acting`); that its entry names its operator is
-- `human`'s, core's agent check on every command.
-- The scope's own write (`cella.by_scope()`) it holds: the notary lets
-- the scope's key sign only an op a slice lists in `cella.scope_acts`,
-- whose guards hold it by the terms of what it acts on, never by a
-- mandate, since the scope holds none.
CREATE FUNCTION circle_person.empowered(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(CASE
    WHEN w.amount IS NOT NULL AND w.cents IS NULL THEN w.op || ' names its amount in ' || w.amount || ', which the payload lacks'
    WHEN w.about IS NULL THEN w.op || ' concerns no record there is: a write names a record of the org'
    WHEN w.cents IS NOT NULL AND w.currency <> cella.base()
      AND NOT circle_person.uncapped(cella.actor(), w.power, w.about, cella.verdict_date(), w.whose)
      THEN w.op || ' names an amount in ' || w.currency || ', and a mandate''s limit is in the org''s base, '
        || cella.base() || ', until foreign exchange is built: record it in ' || cella.base()
        || ', or have it made by someone whose mandate for ' || w.power || ' has no limit'
    ELSE circle_person.acting(cella.actor(), w.power, CASE WHEN w.currency = cella.base() THEN w.cents END, w.about, cella.verdict_date(), w.whose)
  END, circle_person.unbound(cella.actor(), w.op, payload, cella.verdict_date()))
  FROM (
    SELECT p.op, p.power, p.amount, (payload ->> p.amount)::bigint AS cents,
      coalesce(payload ->> 'currency', cella.base()) AS currency,
      circle_person.owning_circle(payload) AS about,
      circle_person.whose(cella.actor(), p.op, payload) AS whose
    FROM cella.power p
    WHERE p.op = cella.action() AND NOT cella.by_scope()
  ) w;
END;

-- Why an actor may not make the command `op` on a day, or null: it is an
-- agent, and a rule of the org's in force then makes the command
-- human-only (`circle.human_only_by`). Cella keeps no command from an
-- agent of its own; the org's rules alone do. It names the rule, never a
-- person.
CREATE FUNCTION circle_person.reserved(actor text, op text, day date) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT reserved.op || ' is a command only a person makes, by the org''s rule ' || r.policy
    || ', and the actor is an agent: a person makes it, or a motion of the assembly ending ' || r.policy
    || ' lets an agent make it'
  FROM (SELECT circle.human_only_by(reserved.op, reserved.day) AS policy) r
  WHERE r.policy IS NOT NULL AND circle_person.agent(reserved.actor);
END;

-- Core's agent check, the guard on every command, a power or none, as a
-- vote and an action a motion cites have none: an agent's entry names
-- its operator, `operator`, as `operator_of` says, or is refused
-- (`unnamed`), so every entry an agent makes names who answers for it;
-- and one for a command the org's rules make human-only is refused on
-- the verdict date, as `reserved` says; and every one, its renewal
-- among them, is refused where the agent holds no agent's mandate in
-- force on the verdict date (`unmandated`).
CREATE FUNCTION circle_person.human(payload jsonb) RETURNS text
LANGUAGE sql STABLE
RETURN coalesce(
  cella.action() || ' is an agent''s write, and ' || circle_person.unnamed(cella.actor(), payload),
  cella.action() || ' is an agent''s write, and ' || circle_person.unmandated(cella.actor(), cella.verdict_date()),
  circle_person.reserved(cella.actor(), cella.action(), cella.verdict_date())
);

-- Why the reader may not make a write over a record of the circle
-- `about`, asked before they make it: what `empowered` would answer at a
-- verdict on the verdict date, by `acting`, with no amount, since what an
-- amount would exceed is judged once the amount is given; NULL where it
-- would let it, or where no such guard attaches to the op, as to a write
-- with no power or a collective mandate's. `about` null asks of no
-- record, as `may` does, so a record naming no circle is judged by whether
-- the reader holds the power at all. Given the payload the write would
-- carry, it judges each end the op binds too (`unbound`), after the
-- record's own circle, and reads whose the record is from it
-- (`circle_person.whose`), so a mandate scoped `holder` covers it as it
-- would the write; with none, as a page asks of the writes it offers
-- before any is made, the record of an op that registers whose it is is
-- taken as the reader's own, so a mandate scoped `holder` offers the write and the notary judges whose
-- it is once its payload names it. It runs as its owner, so it reads the
-- seats, the mandates and what bars a seat whole, as the guard reads them
-- as the guards role, and it judges the reader alone (`cella.reader()`):
-- a scalar, it says only what making the write would say to them.
-- An agent holding no agent's mandate in force is judged first
-- (`unmandated`), then a command the org's rules keep from agents,
-- whatever its power (`reserved`).
CREATE FUNCTION circle_person.judged(op text, about text, payload jsonb DEFAULT NULL) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT coalesce(
    circle_person.unmandated(cella.reader(), cella.verdict_date()),
    circle_person.reserved(cella.reader(), judged.op, cella.verdict_date()),
    (SELECT coalesce(
       circle_person.acting(cella.reader(), p.power, NULL, judged.about, cella.verdict_date(),
         CASE WHEN judged.payload IS NULL AND EXISTS (SELECT FROM circle.own o WHERE o.op = p.op) THEN cella.reader()
           ELSE circle_person.whose(cella.reader(), p.op, judged.payload) END),
       CASE WHEN judged.payload IS NOT NULL THEN circle_person.unbound(cella.reader(), p.op, judged.payload, cella.verdict_date()) END)
     FROM cella.power p
     WHERE p.op = judged.op
       AND cella.reader() IS NOT NULL
       AND EXISTS (SELECT FROM cella.guard g WHERE g.op = p.op AND g.fn = 'circle_person.empowered(jsonb)'::regprocedure))
  );
END;

REVOKE EXECUTE ON FUNCTION circle_person.judged(text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION circle_person.judged(text, text, jsonb) TO cella_app;

-- The guard attaches to every op with a power: those core's feats
-- registered before this graft migrated, and every one registered after.
INSERT INTO cella.guard (op, fn, owner)
SELECT p.op, 'circle_person.empowered(jsonb)'::regprocedure, 'circle-person' FROM cella.power p;

CREATE FUNCTION circle_person.attach() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO cella.guard (op, fn, owner)
  VALUES (NEW.op, 'circle_person.empowered(jsonb)', 'circle-person');
  RETURN NULL;
END
$$;

CREATE TRIGGER attach AFTER INSERT ON cella.power
  FOR EACH ROW EXECUTE FUNCTION circle_person.attach();

-- Core's agent check attaches to every command, each with its fold
-- (architecture/commands.md, "Folds"), a power or none, as a vote has none: those
-- registered before this graft migrated, and every one after.
INSERT INTO cella.guard (op, fn, owner)
SELECT DISTINCT f.op, 'circle_person.human(jsonb)'::regprocedure, 'circle-person' FROM cella.fold f
ON CONFLICT DO NOTHING;

CREATE FUNCTION circle_person.attach_human() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO cella.guard (op, fn, owner)
  VALUES (NEW.op, 'circle_person.human(jsonb)', 'circle-person')
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END
$$;

CREATE TRIGGER attach_human AFTER INSERT ON cella.fold
  FOR EACH ROW EXECUTE FUNCTION circle_person.attach_human();

-- The people whose own figures keep each feat's floor under open books'
-- disclosure rule standing on a day: every person the org knows who did
-- not count on the motion that adopted it (`circle.electorate`), as an
-- employee or a trial member without a vote, a volunteer, a contractor
-- or a member who joined since, and has not opted in
-- (`person.person.discloses`); none where no rule stands. It runs as its
-- owner, past the row-level policies on the people and the electorate,
-- for the analytics port's reader, which writes the names into a run's
-- statement and returns none of them.
CREATE FUNCTION circle_person.floored(day date) RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT p.address
  FROM circle.disclosed(floored.day) d
  JOIN person.person p ON NOT p.discloses
  WHERE NOT EXISTS (SELECT FROM circle.electorate e WHERE e.policy = d.policy AND e.person = p.address)
  ORDER BY p.address;
END;
COMMENT ON FUNCTION circle_person.floored(date) IS 'audience: shared: who keeps each floor on their own figures, which the analytics port''s reader asks for every reader, writes into a run and never returns';
REVOKE EXECUTE ON FUNCTION circle_person.floored(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION circle_person.floored(date) TO cella_app;
