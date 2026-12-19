-- The support mandate: a motion grants a named outside person one role in
-- one circle until a day at most 30 days on, and a later motion ends it
-- (`002-authority.sql` keeps its table, `circle_person.support_mandate`,
-- and `holds` reads it). Each is a command of this graft's, through the
-- notary, citing the motion that carries it, ordered: it changes who may
-- act.

-- Granting and ending support cite a motion under the collective mandate
-- a seat is given by, `seat-member`, as a seat's commands do: the graft
-- that carries them out registers the cite and its power
-- (membership-motion's `motion.register_cite`), and the motion feat judges
-- that the cited motion carried and its circle holds the mandate, so no
-- row of `cella.power` names them.

-- Why a support mandate on these terms is not sound on the day, or null:
-- a circle there is, not the assembly, whose seats are members' alone; a
-- person the coop knows, and no agent; a role of the circle's own or one
-- every working circle has, never the participant's, which a seat holds;
-- no support mandate the person holds on the day in another circle or
-- role, since a person holds one at a time, while the same terms renew it;
-- and an end after the day, at most 30 days on. Membership-motion asks it
-- at a proposal, of the motion's deadline, and `supports` as the grant is
-- written, of the verdict date. It names the circle, the role and the
-- days, never the person.
CREATE FUNCTION circle_person.support_flaw(circle text, person text, role text, until text, day date) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL THEN 'no circle ' || coalesce(support_flaw.circle, 'is named') || ': name the circle whose records the support is for'
    WHEN c.assembly THEN 'support is never held in the assembly, whose seats are members'' alone: name the circle whose records it is for'
    WHEN p.address IS NULL THEN 'the person named is no one the coop knows: support is held by a person it knows, named by their address'
    WHEN p.kind <> 'person' THEN 'the person named is an agent: support is held by people, and an agent acts under its operator''s mandate'
    WHEN support_flaw.role = 'participant' THEN 'support holds a role of its own, never the participant''s, which a seat holds: name another role of ' || c.id
    WHEN r.id IS NULL OR r.circle NOT IN (c.id, '*') THEN 'no role ' || coalesce(support_flaw.role, 'is named') || ' in ' || c.id || ': name one of its roles, or a role every working circle has'
    WHEN h.person IS NOT NULL
      THEN 'a person holds one support mandate at a time, and the one named holds one as ' || h.role || ' in ' || h.circle || ' until '
        || to_char(h.until, 'YYYY-MM-DD') || ': a motion ending it, or its day passing, would allow this one'
    WHEN coalesce(support_flaw.until, '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR NOT pg_input_is_valid(support_flaw.until, 'date') THEN 'support ends on a day, YYYY-MM-DD, at most 30 days after it is granted: name it'
    WHEN support_flaw.until::date <= support_flaw.day
      THEN 'support until ' || to_char(support_flaw.until::date, 'YYYY-MM-DD') || ' would end by ' || to_char(support_flaw.day, 'YYYY-MM-DD') || ', the day it is granted: name a later day, at most 30 days on'
    WHEN support_flaw.until::date > support_flaw.day + 30
      THEN 'support until ' || to_char(support_flaw.until::date, 'YYYY-MM-DD') || ' holds past ' || to_char(support_flaw.day + 30, 'YYYY-MM-DD') || ', 30 days after ' || to_char(support_flaw.day, 'YYYY-MM-DD') || ', the day it is granted: name a day no later, and grant it again then'
  END
  FROM (SELECT) x
  LEFT JOIN circle.circle c ON c.id = support_flaw.circle
  LEFT JOIN person.person p ON p.address = support_flaw.person
  LEFT JOIN circle.role r ON r.id = support_flaw.role
  LEFT JOIN circle_person.support_mandate h ON h.person = support_flaw.person
    AND (h.circle, h.role) IS DISTINCT FROM (support_flaw.circle, support_flaw.role)
    AND h.granted <= support_flaw.day AND h.until > support_flaw.day
    AND (h.revoked IS NULL OR h.revoked > support_flaw.day);
END;

-- Why no support mandate on these terms holds on the day, so there is
-- none to end, or null where one does. It names the circle and the role,
-- never the person.
CREATE FUNCTION circle_person.support_unheld(circle text, person text, role text, day date) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE WHEN NOT EXISTS (
    SELECT FROM circle_person.support_mandate s
    WHERE s.person = support_unheld.person AND s.circle = support_unheld.circle AND s.role = support_unheld.role
      AND s.granted <= support_unheld.day AND s.until > support_unheld.day
      AND (s.revoked IS NULL OR s.revoked > support_unheld.day)
  ) THEN 'the person named holds no support mandate as ' || coalesce(support_unheld.role, 'no role') || ' in '
    || coalesce(support_unheld.circle, 'no circle') || ' on ' || to_char(support_unheld.day, 'YYYY-MM-DD') || ': there is none to end'
  END;
END;

-- Each guard below is circle-person's rules, shared/models/rules.ts, in
-- order, each sqlOnly and written by hand at its place;
-- _tests/conformance.test.ts holds each THEN its rule's words.

-- circle-person:support:grant: the terms are sound on the verdict date,
-- and this write granted the person the role in the circle so, from the
-- verdict date until the day it names, for the organisation it names.
CREATE FUNCTION circle_person.supports(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN circle_person.support_flaw(payload ->> 'circle', payload ->> 'person', payload ->> 'role', payload ->> 'until', cella.verdict_date()) IS NOT NULL
      THEN 'the support mandate''s terms are not sound (' || coalesce((circle_person.support_flaw(payload ->> 'circle', payload ->> 'person', payload ->> 'role', payload ->> 'until', cella.verdict_date()))::text, 'none') || '). Grant support in a circle, to a person the coop knows, as a role of it, until a day at most 30 days on.'
    WHEN s.person IS NULL OR s.granted <> cella.verdict_date() OR s.revoked IS NOT NULL
      OR to_char(s.until, 'YYYY-MM-DD') <> payload ->> 'until' OR s.organisation IS DISTINCT FROM payload ->> 'organisation'
      THEN 'the support mandate was not granted by this write. Grant it with this write, until the day and for the organisation it names.'
  END
  FROM (SELECT) x
  LEFT JOIN circle_person.support_mandate s
    ON s.person = payload ->> 'person' AND s.circle = payload ->> 'circle' AND s.role = payload ->> 'role';
END;

-- circle-person:support:end: this write ended the support mandate on the
-- verdict date, so its holder's next write is refused.
CREATE FUNCTION circle_person.unsupports(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN s.person IS NULL
      THEN 'the person named holds no support mandate as ' || coalesce((payload ->> 'role')::text, 'none') || ' in ' || coalesce((payload ->> 'circle')::text, 'none') || ' on ' || coalesce(cella.verdict_date()::text, 'none') || '. End a support mandate the person holds.'
    WHEN s.revoked IS DISTINCT FROM cella.verdict_date()
      THEN 'the support mandate was not ended by this write. End it with this write, on the day it is made.'
  END
  FROM (SELECT) x
  LEFT JOIN circle_person.support_mandate s
    ON s.person = payload ->> 'person' AND s.circle = payload ->> 'circle' AND s.role = payload ->> 'role';
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle-person:support:grant', 'circle_person.supports(jsonb)', 'circle-person'),
  ('circle-person:support:end', 'circle_person.unsupports(jsonb)', 'circle-person');

-- How each applies to the state before it (architecture.md, "Folds"),
-- its day the entry's: a grant replaces the person's row, whatever its
-- circle and role, a past end with it; an end of the person's in the
-- circle and role marks its day, one ended already staying as it was.
CREATE FUNCTION circle_person.fold_support(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO circle_person.support_mandate (circle, person, role, organisation, granted, until, revoked)
  SELECT p ->> 'circle', p ->> 'person', p ->> 'role', p ->> 'organisation', d, (p ->> 'until')::date, NULL
  FROM (SELECT fold_support.entry -> 'payload' AS p, (fold_support.entry ->> 'date')::date AS d) x
  ON CONFLICT (person) DO UPDATE SET circle = excluded.circle, role = excluded.role, organisation = excluded.organisation,
    granted = excluded.granted, until = excluded.until, revoked = NULL;
END;

CREATE FUNCTION circle_person.fold_unsupport(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE circle_person.support_mandate
  SET revoked = (fold_unsupport.entry ->> 'date')::date
  WHERE person = fold_unsupport.entry -> 'payload' ->> 'person' AND circle = fold_unsupport.entry -> 'payload' ->> 'circle'
    AND role = fold_unsupport.entry -> 'payload' ->> 'role' AND revoked IS NULL;
END;

SELECT cella.lets_fold('circle-person:support:grant', 1, 'circle_person.fold_support(jsonb)', 'circle-person');
SELECT cella.lets_fold('circle-person:support:end', 1, 'circle_person.fold_unsupport(jsonb)', 'circle-person');

-- The version of each domain event its commands make, which the notary
-- stamps on each of their entries (architecture.md, "Domain events over
-- time"; shared/models/evolve.ts).
SELECT cella.lets_version('circle-person:support:grant', 'supported', 1);
SELECT cella.lets_version('circle-person:support:end', 'unsupported', 1);

-- Each support mandate as its reader reads it, under the table's
-- row-level policies, with the verdict date it is read on: those of the
-- circles its reader reads, and a holder's own.
CREATE VIEW circle_person.support_mandates WITH (security_invoker = true) AS
SELECT s.person, s.circle, s.role, s.organisation, to_char(s.granted, 'YYYY-MM-DD') AS granted,
  to_char(s.until, 'YYYY-MM-DD') AS until, to_char(s.revoked, 'YYYY-MM-DD') AS revoked,
  to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today
FROM circle_person.support_mandate s;
COMMENT ON VIEW circle_person.support_mandates IS 'audience: scoped by circle, and the holder their own';
GRANT SELECT ON circle_person.support_mandates TO cella_app;
