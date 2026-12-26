-- circle:seat:add and :remove cite a motion: the motion feat
-- attaches its own `carried` to them as it registers
-- them, as to every action listed.
SELECT motion.register_cite('circle:seat:add', 'seat-member', 'membership-motion');
SELECT motion.register_cite('circle:seat:remove', 'seat-member', 'membership-motion');

-- What a motion may decide of seats, registered with the motion feat
-- so its New form offers them: seating a member in a circle, in one of
-- its roles or as a plain member, and ending such a seat.
SELECT motion.register_carries('seat', 'Seat a member', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "member", "label": "Address", "type": "text"}, {"name": "role", "label": "Role", "type": "text", "optional": true}]', 'circle:seat:add', 'membership-motion');
SELECT motion.register_carries('unseat', 'End a seat', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "member", "label": "Address", "type": "text"}, {"name": "role", "label": "Role", "type": "text", "optional": true}]', 'circle:seat:remove', 'membership-motion');

-- A circle a motion creates, carried out by core's circle:circle:create
-- under the collective mandate `create-circle`: its id, name and purpose.
-- A later `seat` of the same motion may name it.
SELECT motion.register_cite('circle:circle:create', 'create-circle', 'membership-motion');
SELECT motion.register_carries('circle', 'Create a circle', '[{"name": "id", "label": "Id", "type": "text"}, {"name": "name", "label": "Name", "type": "text"}, {"name": "purpose", "label": "Purpose", "type": "text", "optional": true}]', 'circle:circle:create', 'membership-motion');

-- The seats motions give and end: an admission makes the member a
-- member of the root circle, whatever the motion's circle, a plain
-- member, or by a tenure of the role `member` while the root circle
-- holds one, as Lanterne's does (the membership feat's `admitting`); a
-- `seat` or `unseat` action names its circle, member and role, none for
-- a plain seat.
CREATE VIEW membership_motion.seating WITH (security_invoker = true) AS
SELECT m.motion, m.n, m.kind, m.args ->> 'circle' AS circle, m.args ->> 'member' AS member, m.args ->> 'role' AS role
FROM motion.actions m
WHERE m.kind IN ('seat', 'unseat')
UNION ALL
SELECT a.motion, a.n, 'seat', circle.assembly(), a.member,
  (SELECT r.id FROM circle.role r WHERE r.id = 'member' AND r.circle = circle.assembly())
FROM membership_motion.action a
JOIN motion.docket d ON d.id = a.motion
WHERE a.kind = 'admit';

-- Each guard's WHENs are membership-motion's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly, and the guards it
-- lists sqlOnly whole; _tests/conformance.test.ts holds them equal. A
-- write citing a motion that has not carried is the motion feat's to
-- refuse, so each WHEN of such a guard holds only where it has.

-- circle:seat:add — the seat is one the cited motion gives,
-- to an active member, from the verdict date, where they held no such
-- seat before.
CREATE FUNCTION membership_motion.seats(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN membership_motion.uncarried(payload ->> 'motion') THEN NULL
    WHEN s.id IS NULL THEN 'no seat ' || coalesce(p.seat::text, 'is named')
    WHEN s.since IS DISTINCT FROM cella.verdict_date() OR s.until IS NOT NULL
      THEN 'seat ' || s.id || ' was not added by this write'
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(p.motion, 'is cited')
    WHEN NOT EXISTS (
      SELECT FROM membership_motion.seating g
      WHERE g.motion = d.id AND g.kind = 'seat' AND g.circle = s.circle AND g.member = s.member AND g.role IS NOT DISTINCT FROM s.role
    ) THEN d.id || ' does not seat the member in ' || s.circle || coalesce(' as ' || s.role, '')
    WHEN NOT EXISTS (SELECT FROM membership.roster m WHERE m.address = s.member AND m.status = 'active')
      THEN 'the member is not an active member'
    WHEN EXISTS (
      SELECT FROM circle.seat o
      WHERE o.id <> s.id AND o.circle = s.circle AND o.member = s.member AND o.role IS NOT DISTINCT FROM s.role
        AND (o.until IS NULL OR o.until > cella.verdict_date())
    ) THEN 'the member already sits in ' || s.circle || coalesce(' as ' || s.role, '')
  END
  FROM (SELECT (payload ->> 'seat')::bigint AS seat, payload ->> 'motion' AS motion) p
  LEFT JOIN circle.seat s ON s.id = p.seat
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

-- circle:seat:remove — the seat ended on the verdict date, and
-- the cited motion ends it.
CREATE FUNCTION membership_motion.unseats(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND s.id IS NULL THEN 'no seat ' || coalesce(p.seat::text, 'none') || ' of the member''s is held in ' || coalesce(p.circle::text, 'none') || '. Name the seat the write ended.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND s.until IS DISTINCT FROM cella.verdict_date() THEN 'seat ' || coalesce(s.id::text, 'none') || ' was not ended by this write. End the seat on ' || coalesce(cella.verdict_date()::text, 'none') || '.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite the motion that carries the write.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND NOT EXISTS (
      SELECT FROM membership_motion.seating g
      WHERE g.motion = d.id AND g.kind = 'unseat' AND g.circle = s.circle AND g.member = s.member AND g.role IS NOT DISTINCT FROM s.role
    ) THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not end the member''s seat in ' || coalesce(s.circle::text, 'none') || '. Cite the motion that ends it.'
  END
  FROM (SELECT (payload ->> 'seat')::bigint AS seat, payload ->> 'circle' AS circle,
               payload ->> 'member' AS member, payload ->> 'motion' AS motion) p
  LEFT JOIN circle.seat s ON s.id = p.seat
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle:seat:add', 'membership_motion.seats(jsonb)', 'membership-motion'),
  ('circle:seat:remove', 'membership_motion.unseats(jsonb)', 'membership-motion');

GRANT SELECT ON membership_motion.seating TO cella_app, cella_guards;

-- circle:role:seat and :unseat cite a motion with the same power: a role
-- made a member of another circle, so whoever holds it sits there, and
-- that seat ended, every tenure of the role standing. What a motion may
-- decide of them, registered so its New form offers them: the circle and
-- the role.
SELECT motion.register_cite('circle:role:seat', 'seat-member', 'membership-motion');
SELECT motion.register_cite('circle:role:unseat', 'seat-member', 'membership-motion');
SELECT motion.register_carries('seat-role', 'Seat a role in a circle', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "role", "label": "Role", "type": "text"}]', 'circle:role:seat', 'membership-motion');
SELECT motion.register_carries('unseat-role', 'End a role''s seat', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "role", "label": "Role", "type": "text"}]', 'circle:role:unseat', 'membership-motion');

-- The terms of a role's seat in a circle, judged at the proposal and
-- again as the seat is written: the circle is one there is, or `made`, one
-- an earlier action of the same motion creates; the role is one there is;
-- a seat is never in the role's own circle, where its holders sit by
-- their tenures, and a role sits in a circle once, the seat `seat`, the
-- one being written, aside; an unseat names a seat the role holds there.
CREATE FUNCTION membership_motion.role_terms(kind text, circle text, role text, made boolean, seat bigint) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL AND NOT role_terms.made
      THEN 'no circle ' || coalesce(role_terms.circle, 'is named') || ': a role is seated in a circle there is'
    WHEN r.id IS NULL
      THEN 'no role ' || coalesce(role_terms.role, 'is named') || ': a role is seated by the id of one there is'
    WHEN role_terms.kind = 'seat-role' AND r.circle = role_terms.circle
      THEN 'the ' || r.id || ' role is ' || r.circle || '''s own, where its holders sit by their tenures: seat it in another circle'
    WHEN role_terms.kind = 'seat-role' AND o.id IS NOT NULL
      THEN 'the ' || r.id || ' role sits in ' || role_terms.circle || ' already'
        || coalesce(', since ' || to_char(o.since, 'YYYY-MM-DD'), '') || ': a role sits in a circle once, so end that seat first'
    WHEN role_terms.kind = 'unseat-role' AND o.id IS NULL
      THEN 'the ' || r.id || ' role holds no seat in ' || role_terms.circle || ' to end'
  END
  FROM (SELECT role_terms.circle AS circle, role_terms.role AS role) p
  LEFT JOIN circle.circle c ON c.id = p.circle
  LEFT JOIN circle.role r ON r.id = p.role
  LEFT JOIN LATERAL (
    SELECT m.id, m.since FROM circle.member m
    WHERE m.circle = p.circle AND m.role = p.role AND m.id IS DISTINCT FROM role_terms.seat
      AND (m.until IS NULL OR m.until > cella.verdict_date())
    ORDER BY m.id
    LIMIT 1
  ) o ON true;
END;

-- motion:motion:propose — a role seated in a circle or unseated is the
-- motion of a circle that may decide who sits there (`motion.decides`),
-- on the terms `role_terms` judges.
CREATE FUNCTION membership_motion.role_asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT coalesce(
      membership_motion.role_terms(g.kind, g.circle, g.role, g.made, NULL),
      CASE WHEN NOT g.made AND NOT motion.decides(d.circle, g.circle)
        THEN d.circle || ' may not decide who sits in ' || g.circle END
    ) AS r
    FROM (
      SELECT m.motion, m.n, m.kind, m.args ->> 'circle' AS circle, m.args ->> 'role' AS role,
             EXISTS (
               SELECT FROM motion.actions o
               WHERE o.motion = m.motion AND o.n < m.n AND o.kind = 'circle' AND o.args ->> 'id' = m.args ->> 'circle'
             ) AS made
      FROM motion.actions m
      WHERE m.motion = payload ->> 'motion' AND m.kind IN ('seat-role', 'unseat-role')
    ) g
    JOIN motion.docket d ON d.id = g.motion
    ORDER BY g.n
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

-- circle:role:seat — the seat is a role's membership this write added
-- from the verdict date, which the cited motion gives, on its terms.
CREATE FUNCTION membership_motion.seats_role(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND (s.id IS NULL OR s.role IS NULL) THEN 'no seat of a role ' || coalesce(p.seat::text, 'none') || '. Name the role''s seat the write added.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND (s.since IS DISTINCT FROM cella.verdict_date() OR s.until IS NOT NULL)
      THEN 'seat ' || coalesce(s.id::text, 'none') || ' was not added by this write. Add the seat from ' || coalesce(cella.verdict_date()::text, 'none') || '.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite the motion that carries the write.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'seat-role' AND m.args ->> 'circle' = s.circle AND m.args ->> 'role' = s.role
    ) THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not seat the ' || coalesce(s.role::text, 'none') || ' role in ' || coalesce(s.circle::text, 'none') || '. Cite the motion that seats it.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND membership_motion.role_terms('seat-role', s.circle, s.role, false, s.id) IS NOT NULL
      THEN 'the ' || coalesce(s.role::text, 'none') || ' role''s seat is not on the terms a role sits by: ' || coalesce(membership_motion.role_terms('seat-role', s.circle, s.role, false, s.id)::text, 'none') || '. Seat a role there is in another circle, once.'
  END
  FROM (SELECT (payload ->> 'seat')::bigint AS seat, payload ->> 'motion' AS motion) p
  LEFT JOIN circle.member s ON s.id = p.seat
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

-- circle:role:unseat — the role's seat ended on the verdict date, and the
-- cited motion ends it.
CREATE FUNCTION membership_motion.unseats_role(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND (s.id IS NULL OR s.role IS NULL)
      THEN 'the ' || coalesce(p.role::text, 'none') || ' role holds no seat in ' || coalesce(p.circle::text, 'none') || ' to end. Name the role''s seat the write ended.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND s.until IS DISTINCT FROM cella.verdict_date() THEN 'seat ' || coalesce(s.id::text, 'none') || ' was not ended by this write. End the seat on ' || coalesce(cella.verdict_date()::text, 'none') || '.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite the motion that carries the write.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'unseat-role' AND m.args ->> 'circle' = s.circle AND m.args ->> 'role' = s.role
    ) THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not end the ' || coalesce(s.role::text, 'none') || ' role''s seat in ' || coalesce(s.circle::text, 'none') || '. Cite the motion that ends it.'
  END
  FROM (SELECT (payload ->> 'seat')::bigint AS seat, payload ->> 'circle' AS circle,
               payload ->> 'role' AS role, payload ->> 'motion' AS motion) p
  LEFT JOIN circle.member s ON s.id = p.seat
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:motion:propose', 'membership_motion.role_asks(jsonb)', 'membership-motion'),
  ('circle:role:seat', 'membership_motion.seats_role(jsonb)', 'membership-motion'),
  ('circle:role:unseat', 'membership_motion.unseats_role(jsonb)', 'membership-motion');

-- circle:circle:create — the circle the write made is one the cited
-- motion creates, by its id, name and purpose, and its entry names the
-- default bundle in force on the verdict date (`circle.bundle`) and
-- carries the circle's own copies of it (`circle.copies`), the mandates
-- its members and its roles hold there from that day.
CREATE FUNCTION membership_motion.creates(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND c.id IS NULL THEN 'no circle ' || coalesce(p.circle::text, 'none') || '. Name the circle the write made.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND c.assembly = TRUE THEN coalesce(c.id::text, 'none') || ' is the assembly, which the founding makes. Create a working circle.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite the motion that carries the write.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'circle' AND m.args ->> 'id' = c.id
        AND m.args ->> 'name' = c.name AND coalesce(m.args ->> 'purpose', '') = c.purpose
    ) THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not create ' || coalesce(c.id::text, 'none') || ' as ' || coalesce(c.name::text, 'none') || '. Cite the motion that creates it.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND p.bundle IS DISTINCT FROM to_jsonb(circle.bundle(cella.verdict_date()))
      THEN 'the creation of ' || coalesce(c.id::text, 'none') || ' names no bundle but the one in force on ' || coalesce(cella.verdict_date()::text, 'none') || '. Name the bundle in force.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND (p.copies IS DISTINCT FROM circle.copies(c.id)
        OR ARRAY(SELECT (x ->> 'template')::bigint FROM jsonb_array_elements(circle.copies(c.id)) x ORDER BY 1)
          IS DISTINCT FROM circle.bundle(cella.verdict_date()))
      THEN 'the creation of ' || coalesce(c.id::text, 'none') || ' carries no copies but its own, one of each mandate of the bundle in force on ' || coalesce(cella.verdict_date()::text, 'none') || '. Issue the circle its copy of the bundle in force.'
  END
  FROM (SELECT payload ->> 'circle' AS circle, payload ->> 'motion' AS motion, payload -> 'bundle' AS bundle, payload -> 'copies' AS copies) p
  LEFT JOIN circle.circle c ON c.id = p.circle
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle:circle:create', 'membership_motion.creates(jsonb)', 'membership-motion');

-- A circle a motion amends, carried out by core's circle:circle:amend
-- under the collective mandate `amend-circle`: its id, and any of its new
-- name, purpose and procedure.
SELECT motion.register_cite('circle:circle:amend', 'amend-circle', 'membership-motion');
SELECT motion.register_carries('amend-circle', 'Change a circle', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "name", "label": "Name", "type": "text", "optional": true}, {"name": "purpose", "label": "Purpose", "type": "text", "optional": true}, {"name": "procedure", "label": "Procedure", "type": "text", "optional": true}]', 'circle:circle:amend', 'membership-motion');

-- The procedures a circle may decide by on `day`: those built in, and
-- those a procedure policy in force that day makes.
CREATE FUNCTION membership_motion.procedures(day date) RETURNS SETOF text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT o.id
  FROM motion.followed o
  LEFT JOIN policy.policy r ON r.id = o.policy
  WHERE o.policy IS NULL OR (r.applies <= procedures.day AND (r.ends IS NULL OR r.ends > procedures.day))
  ORDER BY o.id;
END;

-- The terms of a circle's amendment, `args` as the motion carries them,
-- judged at the proposal and again as it is written: the circle is one
-- there is; it changes the name, the purpose or the procedure, and
-- nothing else, a circle's features being arranged apart
-- (`arrange-features`); a name given is not blank and no other circle's;
-- a procedure given is one in force on the verdict date (`procedures`),
-- whose policy carries no `until`, since a circle's procedure never
-- lapses; and it changes something of `was`, the circle's terms before it.
CREATE FUNCTION membership_motion.amend_terms(circle text, args jsonb, was jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL
      THEN 'no circle ' || coalesce(amend_terms.circle, 'is named') || ': a motion amends a circle there is, by its id'
    WHEN x.key = 'features'
      THEN 'an amendment of ' || c.id || ' changes its name, its purpose or its procedure, not its features: arrange them by an arrange-features action'
    WHEN x.key IS NOT NULL
      THEN 'an amendment of ' || c.id || ' changes its name, its purpose or its procedure, not its ' || x.key
    WHEN NOT (amend_terms.args ?| ARRAY['name', 'purpose', 'procedure'])
      THEN 'the amendment of ' || c.id || ' gives no new name, purpose or procedure: give at least one'
    WHEN amend_terms.args ? 'name' AND coalesce(amend_terms.args ->> 'name', '') !~ '\S'
      THEN 'the amendment of ' || c.id || ' gives it a blank name: give it a name'
    WHEN o.id IS NOT NULL
      THEN o.id || ' is named ' || o.name || ' already: give ' || c.id || ' a name no other circle has'
    WHEN amend_terms.args ? 'procedure' AND (amend_terms.args ->> 'procedure') NOT IN (SELECT membership_motion.procedures(cella.verdict_date()))
      THEN coalesce(amend_terms.args ->> 'procedure', 'none') || ' is no procedure in force on ' || to_char(cella.verdict_date(), 'YYYY-MM-DD')
        || ': give ' || c.id || ' one of ' || (SELECT string_agg(q, ', ') FROM membership_motion.procedures(cella.verdict_date()) q)
    WHEN l.id IS NOT NULL
      THEN l.procedure || ' lapses on ' || to_char(l.ends, 'YYYY-MM-DD') || ', the until of ' || l.id
        || ': give ' || c.id || ' a procedure whose policy carries no until, so it never decides by a lapsed one'
    WHEN NOT EXISTS (
      SELECT FROM jsonb_each(amend_terms.args - 'circle') a WHERE a.value IS DISTINCT FROM amend_terms.was -> a.key
    ) THEN 'the amendment of ' || c.id || ' changes nothing: it is named ' || c.name || ', for ' || coalesce(nullif(c.purpose, ''), 'no purpose')
      || ', deciding by ' || c.procedure || ' already; give a term it does not have'
  END
  FROM (SELECT amend_terms.circle AS circle) p
  LEFT JOIN circle.circle c ON c.id = p.circle
  LEFT JOIN LATERAL (
    SELECT k.key FROM jsonb_object_keys(amend_terms.args) k(key)
    WHERE k.key NOT IN ('circle', 'name', 'purpose', 'procedure') ORDER BY k.key = 'features' DESC, k.key LIMIT 1
  ) x ON true
  LEFT JOIN LATERAL (
    SELECT y.id, y.name FROM circle.circle y
    WHERE y.id <> p.circle AND lower(btrim(y.name)) = lower(btrim(amend_terms.args ->> 'name'))
    ORDER BY y.id
    LIMIT 1
  ) o ON true
  LEFT JOIN LATERAL (
    SELECT r.id, r.ends, n.id AS procedure FROM motion.followed n
    JOIN policy.policy r ON r.id = n.policy
    WHERE n.id = amend_terms.args ->> 'procedure' AND r.ends IS NOT NULL
      AND NOT EXISTS (SELECT FROM policy.policy q WHERE q.replaces = r.id)
  ) l ON true;
END;

-- A circle's terms as an amendment reads them, `was`.
CREATE FUNCTION membership_motion.terms(circle text) RETURNS jsonb
LANGUAGE sql STABLE
RETURN (SELECT jsonb_build_object('name', c.name, 'purpose', c.purpose, 'procedure', c.procedure)
        FROM circle.circle c WHERE c.id = terms.circle);


-- motion:motion:propose — a circle amended is the motion of a circle
-- that may decide about it (`motion.decides`), on the terms
-- `amend_terms` judges against the circle as it stands.
CREATE FUNCTION membership_motion.amend_asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT coalesce(
      membership_motion.amend_terms(m.args ->> 'circle', m.args, membership_motion.terms(m.args ->> 'circle')),
      CASE WHEN NOT motion.decides(d.circle, m.args ->> 'circle')
        THEN d.circle || ' may not decide about ' || (m.args ->> 'circle') || ': put its amendment to the assembly, or to another circle holding amend-circle' END
    ) AS r
    FROM motion.actions m
    JOIN motion.docket d ON d.id = m.motion
    WHERE m.motion = payload ->> 'motion' AND m.kind = 'amend-circle'
    ORDER BY m.n
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

-- circle:circle:amend — the circle the write changed is one the cited
-- motion amends, to the terms its entry carries, but the versions the
-- notary stamped on it (`$v`), and the circle now has, on the
-- terms `amend_terms` judges against what its entry says it was.
CREATE FUNCTION membership_motion.amends(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL THEN 'no circle ' || coalesce(p.circle::text, 'none') || ': a motion amends a circle there is. Name a circle by its id.'
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite the motion that carries the write.'
    WHEN NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'amend-circle' AND m.args ->> 'circle' = c.id
        AND (m.args - 'circle') = p.terms
        AND NOT EXISTS (SELECT FROM jsonb_each(p.terms) t WHERE t.value IS DISTINCT FROM membership_motion.terms(c.id) -> t.key)
    ) THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not amend ' || coalesce(c.id::text, 'none') || ' to ' || coalesce(p.terms::text, 'none') || '. Cite the motion that amends it.'
    WHEN membership_motion.amend_terms(c.id, p.terms, p.was) IS NOT NULL THEN 'the amendment of ' || coalesce(c.id::text, 'none') || ' is not on the terms a circle is amended by: ' || coalesce(membership_motion.amend_terms(c.id, p.terms, p.was)::text, 'none') || '. Amend it as amend_terms allows.'
  END
  FROM (SELECT payload ->> 'circle' AS circle, payload ->> 'motion' AS motion,
               payload - ARRAY['circle', 'motion', 'was', '$v'] AS terms, payload -> 'was' AS was) p
  LEFT JOIN circle.circle c ON c.id = p.circle
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:motion:propose', 'membership_motion.amend_asks(jsonb)', 'membership-motion'),
  ('circle:circle:amend', 'membership_motion.amends(jsonb)', 'membership-motion');

-- The coop's features a motion arranges, carried out by core's
-- circle:circle:arrange under the collective mandate `arrange-features`
-- over the root: the root's id and its layout, one listing in its order,
-- every menu item under a group. And what a circle shows of it, one row an
-- action, each carried out by core's write of that row under the same
-- mandate over the circle: a group shown or not (`show-group`,
-- circle:circle:show), a menu item hidden or not (`hide-item`,
-- circle:circle:hide-item), each `yes` or `no`; and what a circle enables,
-- its own setting apart from what it shows, one feature an action,
-- carried out by core's circle:circle:enable under the same mandate
-- (`enable-feature`, `yes` or `no`). Apart from `amend-circle`, so a
-- circle holding it over itself chooses what it shows and enables.
SELECT motion.register_cite('circle:circle:arrange', 'arrange-features', 'membership-motion');
SELECT motion.register_cite('circle:circle:show', 'arrange-features', 'membership-motion');
SELECT motion.register_cite('circle:circle:hide-item', 'arrange-features', 'membership-motion');
SELECT motion.register_cite('circle:circle:enable', 'arrange-features', 'membership-motion');
SELECT motion.register_carries('arrange-features', 'Arrange the coop''s features', '[{"name": "circle", "label": "Root circle", "type": "text"}, {"name": "features", "label": "Menu items, in order, each under its group (Group: feature.collection, b.c; Other: d.e)", "type": "text"}]', 'circle:circle:arrange', 'membership-motion');
SELECT motion.register_carries('show-group', 'Show a group of features in a circle', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "group", "label": "Group", "type": "text"}, {"name": "shown", "label": "Shown (yes or no)", "type": "text"}]', 'circle:circle:show', 'membership-motion');
SELECT motion.register_carries('hide-item', 'Hide a menu item in a circle', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "item", "label": "Menu item (feature.collection)", "type": "text"}, {"name": "hidden", "label": "Hidden (yes or no)", "type": "text"}]', 'circle:circle:hide-item', 'membership-motion');
SELECT motion.register_carries('enable-feature', 'Enable a feature in a circle', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "feature", "label": "Feature", "type": "text"}, {"name": "enabled", "label": "Enabled (yes or no)", "type": "text"}]', 'circle:circle:enable', 'membership-motion');

-- Why a motion of `decider` may not arrange `subject`'s features, or
-- null: it holds no `arrange-features` whose scope covers the subject, and
-- the circle that does is named (`circle.arranger`). That it holds the
-- power at all is the motion feat's guard (`motion.empowers`); this is
-- the mandate's scope.
CREATE FUNCTION membership_motion.arrange_flaw(decider text, subject text) RETURNS text
LANGUAGE sql STABLE
RETURN CASE WHEN NOT circle.arranges(arrange_flaw.decider, arrange_flaw.subject, cella.verdict_date())
  THEN coalesce(arrange_flaw.decider, 'no circle') || ' holds arrange-features by no mandate covering ' || coalesce(arrange_flaw.subject, 'no circle')
    || coalesce(': put the arrangement to ' || circle.arranger(arrange_flaw.subject, cella.verdict_date()) || ', which holds it over ' || arrange_flaw.subject,
      ': no circle holds it over ' || coalesce(arrange_flaw.subject, 'none') || ', so a motion of the assembly granting one would allow it')
  END;

-- A row's `yes` or `no` as a motion gives it, or null for anything else.
CREATE FUNCTION membership_motion.yes(said text) RETURNS boolean
LANGUAGE sql IMMUTABLE
RETURN CASE lower(btrim(yes.said)) WHEN 'yes' THEN true WHEN 'no' THEN false END;

-- motion:motion:propose — the coop's features arranged are the motion of
-- a circle holding `arrange-features` over the root (`arrange_flaw`), and
-- a sound listing of them that changes something
-- (`circle.listing_flaw`), judged against the layout as it stands; a
-- circle's row shown or hidden, the motion of a circle holding it over
-- that circle, a sound row (`circle.row_flaw`), `yes` or `no`, that
-- changes what the circle shows; a feature a circle enables or not, the
-- motion of a circle holding it over that circle, a sound row
-- (`circle.enable_flaw`), `yes` or `no`, that changes what the circle
-- enables. A motion carries each once: one
-- arranging the coop's features twice, or setting one row twice, is
-- refused, since its second action could only be forgone: a row by its
-- key, a group's by its circle and group, a feature's by its circle and
-- feature, the layout once a motion.
CREATE FUNCTION membership_motion.arrange_asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT coalesce(
      CASE WHEN EXISTS (
        SELECT FROM motion.actions o
        WHERE o.motion = m.motion AND o.n < m.n AND o.kind = m.kind
          AND CASE m.kind
            WHEN 'show-group' THEN (o.args ->> 'circle', o.args ->> 'group') IS NOT DISTINCT FROM (m.args ->> 'circle', m.args ->> 'group')
            WHEN 'hide-item' THEN (o.args ->> 'circle', o.args ->> 'item') IS NOT DISTINCT FROM (m.args ->> 'circle', m.args ->> 'item')
            WHEN 'enable-feature' THEN (o.args ->> 'circle', o.args ->> 'feature') IS NOT DISTINCT FROM (m.args ->> 'circle', m.args ->> 'feature')
            ELSE true
          END
      ) THEN 'the motion ' || CASE m.kind WHEN 'arrange-features' THEN 'arranges the coop''s features'
          WHEN 'show-group' THEN 'sets whether ' || coalesce(m.args ->> 'circle', 'a circle') || ' shows ' || coalesce(m.args ->> 'group', 'a group')
          WHEN 'enable-feature' THEN 'sets whether ' || coalesce(m.args ->> 'circle', 'a circle') || ' enables ' || coalesce(m.args ->> 'feature', 'a feature')
          ELSE 'sets whether ' || coalesce(m.args ->> 'circle', 'a circle') || ' hides ' || coalesce(m.args ->> 'item', 'a menu item') END
        || ' twice: carry it once' END,
      CASE m.kind
      WHEN 'arrange-features' THEN coalesce(
        CASE WHEN NOT (m.args ? 'features') THEN 'the arrangement of ' || coalesce(m.args ->> 'circle', 'the coop') || ' gives no features: list them, or none' END,
        circle.listing_flaw(m.args ->> 'circle', m.args ->> 'features', circle.layout(), ARRAY(SELECT circle.waiting())),
        membership_motion.arrange_flaw(d.circle, m.args ->> 'circle'))
      WHEN 'show-group' THEN coalesce(
        circle.row_flaw(m.args ->> 'circle', m.args ->> 'group'),
        CASE WHEN membership_motion.yes(m.args ->> 'shown') IS NULL
          THEN 'say whether ' || (m.args ->> 'circle') || ' shows ' || (m.args ->> 'group') || ': shown yes or no' END,
        CASE WHEN EXISTS (SELECT FROM circle.shown s WHERE s.circle = m.args ->> 'circle' AND s."group" = m.args ->> 'group') = membership_motion.yes(m.args ->> 'shown')
          THEN (m.args ->> 'circle') || CASE WHEN membership_motion.yes(m.args ->> 'shown') THEN ' shows ' ELSE ' does not show ' END
            || (m.args ->> 'group') || ' already: show or hide another group' END,
        membership_motion.arrange_flaw(d.circle, m.args ->> 'circle'))
      WHEN 'enable-feature' THEN coalesce(
        circle.enable_flaw(m.args ->> 'circle', m.args ->> 'feature'),
        CASE WHEN membership_motion.yes(m.args ->> 'enabled') IS NULL
          THEN 'say whether ' || (m.args ->> 'circle') || ' enables ' || (m.args ->> 'feature') || ': enabled yes or no' END,
        CASE WHEN circle.enabled(m.args ->> 'circle', m.args ->> 'feature') = membership_motion.yes(m.args ->> 'enabled')
          THEN (m.args ->> 'circle') || CASE WHEN membership_motion.yes(m.args ->> 'enabled') THEN ' enables ' ELSE ' does not enable ' END
            || (m.args ->> 'feature') || ' already: enable or disable another feature' END,
        membership_motion.arrange_flaw(d.circle, m.args ->> 'circle'))
      ELSE coalesce(
        circle.item_flaw(m.args ->> 'circle', coalesce(m.args ->> 'item', '')),
        CASE WHEN membership_motion.yes(m.args ->> 'hidden') IS NULL
          THEN 'say whether ' || (m.args ->> 'circle') || ' hides ' || (m.args ->> 'item') || ': hidden yes or no' END,
        CASE WHEN EXISTS (SELECT FROM circle.hidden h WHERE h.circle = m.args ->> 'circle' AND h.feat = m.args ->> 'item') = membership_motion.yes(m.args ->> 'hidden')
          THEN (m.args ->> 'circle') || CASE WHEN membership_motion.yes(m.args ->> 'hidden') THEN ' hides ' ELSE ' does not hide ' END
            || (m.args ->> 'item') || ' already: hide or show another menu item' END,
        membership_motion.arrange_flaw(d.circle, m.args ->> 'circle'))
    END) AS r
    FROM motion.actions m
    JOIN motion.docket d ON d.id = m.motion
    WHERE m.motion = payload ->> 'motion' AND m.kind IN ('arrange-features', 'show-group', 'hide-item', 'enable-feature')
    ORDER BY m.n
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

-- circle:circle:arrange — the layout the write arranged is one the cited
-- motion arranges, to the listing its entry carries, compared as spelt;
-- the motion's circle holds `arrange-features` over the root still
-- (`arrange_flaw`). That the listing is sound and the coop has it is
-- core's guard (`circle.arranged`).
CREATE FUNCTION membership_motion.arranges(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce((payload ->> 'motion')::text, 'none') || '. Cite the motion that carries the write.'
    WHEN NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'arrange-features' AND m.args ->> 'circle' = payload ->> 'circle'
        AND circle.spelt(m.args ->> 'features') = circle.spelt(payload ->> 'features')
    )
      THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not arrange ' || coalesce((payload ->> 'circle')::text, 'none') || '''s features as ' || coalesce((payload ->> 'features')::text, 'none') || '. Cite the motion that arranges them.'
    WHEN membership_motion.arrange_flaw(d.circle, payload ->> 'circle') IS NOT NULL THEN 'motion ' || coalesce(d.id::text, 'none') || ' may not arrange ' || coalesce((payload ->> 'circle')::text, 'none') || ' any longer: ' || coalesce(membership_motion.arrange_flaw(d.circle, payload ->> 'circle')::text, 'none') || '. Put it to a circle holding it.'
  END
  FROM (SELECT) one
  LEFT JOIN motion.docket d ON d.id = payload ->> 'motion';
END;

-- circle:circle:show, circle:circle:hide-item and circle:circle:enable — the
-- row the write set is
-- one the cited motion sets so, and the motion's circle holds
-- `arrange-features` over the circle still (`arrange_flaw`). That the row
-- is sound and the circle has it is core's guard (`circle.showed`,
-- `circle.hid`, `circle.enabled_as`).
CREATE FUNCTION membership_motion.shows(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce((payload ->> 'motion')::text, 'none') || '. Cite the motion that carries the write.'
    WHEN NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'show-group' AND m.args ->> 'circle' = payload ->> 'circle'
        AND m.args ->> 'group' = payload ->> 'group' AND membership_motion.yes(m.args ->> 'shown') = (payload ->> 'shown')::boolean
    )
      THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not set whether ' || coalesce((payload ->> 'circle')::text, 'none') || ' shows ' || coalesce((payload ->> 'group')::text, 'none') || ' so. Cite the motion that sets it.'
    WHEN membership_motion.arrange_flaw(d.circle, payload ->> 'circle') IS NOT NULL THEN 'motion ' || coalesce(d.id::text, 'none') || ' may not arrange ' || coalesce((payload ->> 'circle')::text, 'none') || ' any longer: ' || coalesce(membership_motion.arrange_flaw(d.circle, payload ->> 'circle')::text, 'none') || '. Put it to a circle holding it.'
  END
  FROM (SELECT) one
  LEFT JOIN motion.docket d ON d.id = payload ->> 'motion';
END;

CREATE FUNCTION membership_motion.hides(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce((payload ->> 'motion')::text, 'none') || '. Cite the motion that carries the write.'
    WHEN NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'hide-item' AND m.args ->> 'circle' = payload ->> 'circle'
        AND m.args ->> 'item' = payload ->> 'item' AND membership_motion.yes(m.args ->> 'hidden') = (payload ->> 'hidden')::boolean
    )
      THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not set whether ' || coalesce((payload ->> 'circle')::text, 'none') || ' hides ' || coalesce((payload ->> 'item')::text, 'none') || ' so. Cite the motion that sets it.'
    WHEN membership_motion.arrange_flaw(d.circle, payload ->> 'circle') IS NOT NULL THEN 'motion ' || coalesce(d.id::text, 'none') || ' may not arrange ' || coalesce((payload ->> 'circle')::text, 'none') || ' any longer: ' || coalesce(membership_motion.arrange_flaw(d.circle, payload ->> 'circle')::text, 'none') || '. Put it to a circle holding it.'
  END
  FROM (SELECT) one
  LEFT JOIN motion.docket d ON d.id = payload ->> 'motion';
END;

CREATE FUNCTION membership_motion.enables(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce((payload ->> 'motion')::text, 'none') || '. Cite the motion that carries the write.'
    WHEN NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'enable-feature' AND m.args ->> 'circle' = payload ->> 'circle'
        AND m.args ->> 'feature' = payload ->> 'feature' AND membership_motion.yes(m.args ->> 'enabled') = (payload ->> 'enabled')::boolean
    )
      THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not set whether ' || coalesce((payload ->> 'circle')::text, 'none') || ' enables ' || coalesce((payload ->> 'feature')::text, 'none') || ' so. Cite the motion that sets it.'
    WHEN membership_motion.arrange_flaw(d.circle, payload ->> 'circle') IS NOT NULL THEN 'motion ' || coalesce(d.id::text, 'none') || ' may not arrange ' || coalesce((payload ->> 'circle')::text, 'none') || ' any longer: ' || coalesce(membership_motion.arrange_flaw(d.circle, payload ->> 'circle')::text, 'none') || '. Put it to a circle holding it.'
  END
  FROM (SELECT) one
  LEFT JOIN motion.docket d ON d.id = payload ->> 'motion';
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:motion:propose', 'membership_motion.arrange_asks(jsonb)', 'membership-motion'),
  ('circle:circle:arrange', 'membership_motion.arranges(jsonb)', 'membership-motion'),
  ('circle:circle:show', 'membership_motion.shows(jsonb)', 'membership-motion'),
  ('circle:circle:hide-item', 'membership_motion.hides(jsonb)', 'membership-motion'),
  ('circle:circle:enable', 'membership_motion.enables(jsonb)', 'membership-motion');

-- A role a motion makes, carried out by core's circle:role:make, and one
-- it changes, by core's circle:role:amend, both under the collective
-- mandate `amend-circle`: a new role's circle, `*` for every working
-- circle, its name, duty and cap, its id taken from the name at the
-- proposal; a role changed by its id, and any
-- of its new name, duty and cap. A later `seat` of the same motion may
-- name a role an earlier `role` action makes, by the id the proposal
-- gave it (`circle.role_key`).
SELECT motion.register_cite('circle:role:make', 'amend-circle', 'membership-motion');
SELECT motion.register_cite('circle:role:amend', 'amend-circle', 'membership-motion');
SELECT motion.register_carries('role', 'Make a role', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "name", "label": "Name", "type": "text"}, {"name": "duty", "label": "Duty", "type": "text", "optional": true}, {"name": "holders", "label": "Cap", "type": "number", "optional": true}]', 'circle:role:make', 'membership-motion');
SELECT motion.register_carries('amend-role', 'Change a role', '[{"name": "role", "label": "Role", "type": "text"}, {"name": "name", "label": "Name", "type": "text", "optional": true}, {"name": "duty", "label": "Duty", "type": "text", "optional": true}, {"name": "holders", "label": "Cap", "type": "number", "optional": true}]', 'circle:role:amend', 'membership-motion');

-- Why a role's name or cap, as `args` give them, would not do in
-- `circle`, the role `self` aside, or none: a name given is not blank
-- and no other role's in the circle, where a `*` role is in every one;
-- a cap is a whole count above none, and not below the tenures of the
-- role running on the verdict date in any circle it is held in, or none,
-- JSON's null, which lifts the role's.
CREATE FUNCTION membership_motion.duty_terms(self text, circle text, args jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN duty_terms.args ? 'name' AND coalesce(duty_terms.args ->> 'name', '') !~ '\S'
      THEN 'the ' || p.label || ' role is given a blank name: give it a name'
    WHEN o.id IS NOT NULL
      THEN 'the ' || o.id || ' role is named ' || o.name || ' already in ' || CASE o.circle WHEN '*' THEN 'every working circle' ELSE o.circle END
        || ': give the ' || p.label || ' role a name no other role of ' || CASE duty_terms.circle WHEN '*' THEN 'a working circle' ELSE duty_terms.circle END || ' has'
    WHEN duty_terms.args ? 'holders' AND jsonb_typeof(duty_terms.args -> 'holders') <> 'null' AND (p.cap IS NULL OR p.cap <> trunc(p.cap) OR p.cap <= 0)
      THEN (duty_terms.args ->> 'holders') || ' is no cap: give the ' || p.label || ' role a whole count of holders above none, or no cap'
    WHEN h.held > p.cap
      THEN 'the ' || p.label || ' role is held by ' || h.held || ' in ' || h.circle || ' on ' || to_char(cella.verdict_date(), 'YYYY-MM-DD')
        || ': give it a cap of ' || h.held || ' or more, or end a tenure of it first'
  END
  FROM (SELECT coalesce(duty_terms.self, CASE WHEN duty_terms.args ->> 'name' ~ '\S' THEN duty_terms.args ->> 'id' END, 'new') AS label,
               CASE WHEN jsonb_typeof(duty_terms.args -> 'holders') = 'number' THEN (duty_terms.args ->> 'holders')::numeric END AS cap) p
  LEFT JOIN LATERAL (
    SELECT y.id, y.name, y.circle FROM circle.role y
    WHERE y.id IS DISTINCT FROM duty_terms.self
      AND (duty_terms.circle = '*' OR y.circle IN (duty_terms.circle, '*'))
      AND lower(btrim(y.name)) = lower(btrim(duty_terms.args ->> 'name'))
    ORDER BY y.id
    LIMIT 1
  ) o ON true
  LEFT JOIN LATERAL (
    SELECT t.circle, count(*) AS held FROM circle.tenure t
    WHERE t.role = duty_terms.self
      AND coalesce(t.since, '-infinity') <= cella.verdict_date() AND coalesce(t.until, 'infinity') > cella.verdict_date()
    GROUP BY t.circle
    ORDER BY count(*) DESC, t.circle
    LIMIT 1
  ) h ON duty_terms.args ? 'holders';
END;

-- The terms of a role made, `args` as the motion carries them, judged at
-- the proposal and again as it is written, where `made` is the role the
-- write made, aside: it names a circle there is, or `*` for every working
-- circle, and nothing but its circle, id, name, duty and cap; it has a
-- name; at the proposal, its id is the one its name gives
-- (`circle.role_key`) past every circle and role there is and those the
-- motion's earlier actions make, `n` being its own, which the proposal
-- gives it, so no reader chooses it; and its name and cap do
-- (`duty_terms`). As it is written the make refuses an id taken since
-- (`circle.free`).
CREATE FUNCTION membership_motion.make_terms(motion text, n int, args jsonb, made text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(CASE
    WHEN p.circle IS DISTINCT FROM '*' AND c.id IS NULL
      THEN 'no circle ' || coalesce(p.circle, 'is named') || ': a role is made in a circle there is, by its id, or in every working circle, *'
    WHEN x.key IS NOT NULL
      THEN 'a role is made with its circle, name, duty and cap, not its ' || x.key
    WHEN NOT (make_terms.args ? 'name')
      THEN 'a role is made with no name: give it a name'
    WHEN make_terms.made IS NULL AND p.id IS DISTINCT FROM k.id
      THEN 'the role named ' || (make_terms.args ->> 'name') || ' takes the id ' || k.id || ' from its name, not ' || coalesce(p.id, 'none')
        || ': propose it by its name alone'
  END, membership_motion.duty_terms(make_terms.made, p.circle, make_terms.args))
  FROM (SELECT make_terms.args ->> 'circle' AS circle, make_terms.args ->> 'id' AS id) p
  LEFT JOIN circle.circle c ON c.id = p.circle
  LEFT JOIN LATERAL (
    SELECT k.key FROM jsonb_object_keys(make_terms.args) k(key)
    WHERE k.key NOT IN ('circle', 'id', 'name', 'duty', 'holders') ORDER BY k.key LIMIT 1
  ) x ON true
  CROSS JOIN LATERAL (
    SELECT circle.role_key(make_terms.args ->> 'name', ARRAY(
      SELECT o.args ->> 'id' FROM motion.actions o
      WHERE o.motion = make_terms.motion AND o.n < make_terms.n AND o.kind IN ('circle', 'role') AND o.args ? 'id'
    )) AS id
  ) k;
END;

-- The terms of a role's amendment, `args` as the motion carries them,
-- judged at the proposal and again as it is written: the role is one
-- there is, never `participant`, built in, nor one a slice registered
-- (`circle.register_role`); it changes the name, the
-- duty or the cap, and nothing else; its name and cap do (`duty_terms`);
-- and it changes something of `was`, the role's terms before it.
CREATE FUNCTION membership_motion.remake_terms(role text, args jsonb, was jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(CASE
    WHEN r.id IS NULL
      THEN 'no role ' || coalesce(remake_terms.role, 'is named') || ': a motion amends a role there is, by its id'
    WHEN r.id = 'participant'
      THEN 'the participant role is built in, every seat''s in its circle, and never changed: amend another role'
    WHEN r.owner IS NOT NULL
      THEN 'the ' || r.id || ' role is registered by ' || r.owner || ', its name, duty and cap its own, and never changed by motion: amend another role, or grant it mandates by motion'
    WHEN x.key IS NOT NULL
      THEN 'an amendment of the ' || r.id || ' role changes its name, its duty or its cap, not its ' || x.key
    WHEN NOT (remake_terms.args ?| ARRAY['name', 'duty', 'holders'])
      THEN 'the amendment of the ' || r.id || ' role gives no new name, duty or cap: give at least one'
  END, membership_motion.duty_terms(r.id, r.circle, remake_terms.args), CASE
    WHEN NOT EXISTS (
      SELECT FROM jsonb_each(remake_terms.args - 'role') a WHERE a.value IS DISTINCT FROM remake_terms.was -> a.key
    ) THEN 'the amendment of the ' || r.id || ' role changes nothing: it is named ' || r.name
      || ', capped at ' || coalesce(r.holders::text, 'no count') || ', with the duty it has already; give a term it does not have'
  END)
  FROM (SELECT remake_terms.role AS role) p
  LEFT JOIN circle.role r ON r.id = p.role
  LEFT JOIN LATERAL (
    SELECT k.key FROM jsonb_object_keys(remake_terms.args) k(key)
    WHERE k.key NOT IN ('role', 'name', 'duty', 'holders') ORDER BY k.key LIMIT 1
  ) x ON true;
END;

-- A role's terms as an amendment reads them, `was`.
CREATE FUNCTION membership_motion.duties(role text) RETURNS jsonb
LANGUAGE sql STABLE
RETURN (SELECT jsonb_build_object('name', r.name, 'duty', r.duty, 'holders', r.holders) FROM circle.role r WHERE r.id = duties.role);

-- motion:motion:propose — a role made or amended is the motion of a
-- circle that may decide about the role's circle (`motion.decides`), and
-- a `*` role, every working circle's, the assembly's alone; on the terms
-- `make_terms` and `remake_terms` judge against the role as it stands.
CREATE FUNCTION membership_motion.role_making_asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT coalesce(
      CASE m.kind
        WHEN 'role' THEN membership_motion.make_terms(m.motion, m.n, m.args, NULL)
        ELSE membership_motion.remake_terms(m.args ->> 'role', m.args, membership_motion.duties(m.args ->> 'role'))
      END,
      CASE WHEN NOT motion.decides(d.circle, w.circle) THEN
        CASE WHEN w.circle = '*'
          THEN 'a role of every working circle is the assembly''s alone: put the ' || coalesce(m.args ->> 'id', m.args ->> 'role') || ' role to it'
          ELSE d.circle || ' may not decide about ' || w.circle || ': put the ' || coalesce(m.args ->> 'id', m.args ->> 'role') || ' role to the assembly, or to another circle holding amend-circle'
        END
      END
    ) AS r
    FROM motion.actions m
    JOIN motion.docket d ON d.id = m.motion
    CROSS JOIN LATERAL (
      SELECT CASE m.kind WHEN 'role' THEN m.args ->> 'circle' ELSE (SELECT x.circle FROM circle.role x WHERE x.id = m.args ->> 'role') END AS circle
    ) w
    WHERE m.motion = payload ->> 'motion' AND m.kind IN ('role', 'amend-role')
    ORDER BY m.n
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

-- circle:role:make — the role the write made is one the cited motion
-- makes, by its circle, id, name, duty and cap, on the terms
-- `make_terms` judges.
CREATE FUNCTION membership_motion.makes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN membership_motion.uncarried(p.motion) <> TRUE AND r.id IS NULL THEN 'no role ' || coalesce(p.role::text, 'none') || '. Name the role the write made or changed.'
    WHEN membership_motion.uncarried(p.motion) <> TRUE AND d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite the motion that carries the write.'
    WHEN membership_motion.uncarried(p.motion) <> TRUE AND m.n IS NULL
      THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not make the ' || coalesce(r.id::text, 'none') || ' role in ' || coalesce(r.circle::text, 'none') || ' as ' || coalesce(r.name::text, 'none') || '. Cite the motion that makes it.'
    WHEN membership_motion.uncarried(p.motion) <> TRUE AND membership_motion.make_terms(d.id, m.n, m.args, r.id) IS NOT NULL
      THEN 'the ' || coalesce(r.id::text, 'none') || ' role is not on the terms a role is made by: ' || coalesce(membership_motion.make_terms(d.id, m.n, m.args, r.id)::text, 'none') || '. Make it as make_terms allows.'
  END
  FROM (SELECT payload ->> 'role' AS role, payload ->> 'motion' AS motion) p
  LEFT JOIN circle.role r ON r.id = p.role
  LEFT JOIN motion.docket d ON d.id = p.motion
  LEFT JOIN LATERAL (
    SELECT o.n, o.args FROM motion.actions o
    WHERE o.motion = d.id AND o.kind = 'role' AND o.args ->> 'id' = r.id AND o.args ->> 'circle' = r.circle
      AND o.args ->> 'name' = r.name AND coalesce(o.args ->> 'duty', '') = r.duty
      AND (o.args ->> 'holders')::int IS NOT DISTINCT FROM r.holders
    ORDER BY o.n
    LIMIT 1
  ) m ON true;
END;

-- circle:role:amend — the role the write changed is one the cited motion
-- amends, to the terms its entry carries, but the versions the notary
-- stamped on it (`$v`), and the role now has, on the
-- terms `remake_terms` judges against what its entry says it was.
CREATE FUNCTION membership_motion.remakes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN membership_motion.uncarried(p.motion) <> TRUE AND r.id IS NULL THEN 'no role ' || coalesce(p.role::text, 'none') || '. Name the role the write made or changed.'
    WHEN membership_motion.uncarried(p.motion) <> TRUE AND d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite the motion that carries the write.'
    WHEN membership_motion.uncarried(p.motion) <> TRUE AND NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'amend-role' AND m.args ->> 'role' = r.id
        AND (m.args - 'role') = p.terms
        AND NOT EXISTS (SELECT FROM jsonb_each(p.terms) t WHERE t.value IS DISTINCT FROM membership_motion.duties(r.id) -> t.key)
    ) THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not amend the ' || coalesce(r.id::text, 'none') || ' role to ' || coalesce(p.terms::text, 'none') || '. Cite the motion that amends it.'
    WHEN membership_motion.uncarried(p.motion) <> TRUE AND membership_motion.remake_terms(r.id, p.terms, p.was) IS NOT NULL
      THEN 'the amendment of the ' || coalesce(r.id::text, 'none') || ' role is not on the terms a role is amended by: ' || coalesce(membership_motion.remake_terms(r.id, p.terms, p.was)::text, 'none') || '. Amend it as remake_terms allows.'
  END
  FROM (SELECT payload ->> 'role' AS role, payload ->> 'motion' AS motion,
               payload - ARRAY['role', 'motion', 'was', '$v'] AS terms, payload -> 'was' AS was) p
  LEFT JOIN circle.role r ON r.id = p.role
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:motion:propose', 'membership_motion.role_making_asks(jsonb)', 'membership-motion'),
  ('circle:role:make', 'membership_motion.makes(jsonb)', 'membership-motion'),
  ('circle:role:amend', 'membership_motion.remakes(jsonb)', 'membership-motion');

-- Feats a motion installs in the coop, or whole categories, carried out
-- by core's circle:circle:install under the collective mandate
-- `install-feats` over the root: `feats`, feats and categories
-- separated by commas. That the motion's circle holds the power is the
-- motion feat's guard (`motion.empowers`); that its mandate covers the
-- root, this graft's (`install_root_flaw`).
SELECT motion.register_cite('circle:circle:install', 'install-feats', 'membership-motion');
SELECT motion.register_carries('install-feat', 'Install feats or categories', '[{"name": "feats", "label": "Feats or categories, separated by commas", "type": "text"}]', 'circle:circle:install', 'membership-motion');

-- Why a motion of `decider` may not install feats in the coop, or null:
-- it holds no `install-feats` whose scope covers the root
-- (`circle.installs_over_root`). That it holds the power at all is the
-- motion feat's guard; this is the mandate's scope.
CREATE FUNCTION membership_motion.install_root_flaw(decider text) RETURNS text
LANGUAGE sql STABLE
RETURN CASE WHEN NOT circle.installs_over_root(install_root_flaw.decider, cella.verdict_date())
  THEN coalesce(install_root_flaw.decider, 'no circle') || ' holds install-feats by no mandate covering the coop''s root, '
    || coalesce(circle.assembly(), 'none') || ': put the motion to a circle holding it over the root'
  END;

-- motion:motion:propose — an install is the motion of a circle holding
-- `install-feats` over the root (`install_root_flaw`), and is sound and installs a feat not
-- installed yet (`circle.install_flaw`), against the coop's installs as
-- it stands; a motion carries one install, which may name several feats
-- and categories, since a second could only repeat it or be named in it.
CREATE FUNCTION membership_motion.install_asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT coalesce(
      CASE WHEN EXISTS (SELECT FROM motion.actions o WHERE o.motion = m.motion AND o.n < m.n AND o.kind = m.kind)
        THEN 'the motion installs feats twice: name them all in one install-feat' END,
      circle.install_flaw(m.args ->> 'feats', ARRAY(SELECT circle.live())),
      membership_motion.install_root_flaw(d.circle)) AS r
    FROM motion.actions m
    JOIN motion.docket d ON d.id = m.motion
    WHERE m.motion = payload ->> 'motion' AND m.kind = 'install-feat'
    ORDER BY m.n
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

-- circle:circle:install — the names the write installs are those the
-- cited motion's install-feat carries, compared as written. That they are
-- sound and the coop has them installed is core's guard
-- (`circle.installs`); that the motion's circle holds the power still,
-- the motion feat's, and that its mandate still covers the root, this
-- one's (`install_root_flaw`).
CREATE FUNCTION membership_motion.installs(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce((payload ->> 'motion')::text, 'none') || '. Cite the motion that carries the write.'
    WHEN NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'install-feat' AND m.args ->> 'feats' = payload ->> 'names'
    )
      THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not install ' || coalesce((payload ->> 'names')::text, 'none') || '. Cite the motion that installs them.'
    WHEN membership_motion.install_root_flaw(d.circle) IS NOT NULL THEN 'motion ' || coalesce(d.id::text, 'none') || ' may not install ' || coalesce((payload ->> 'names')::text, 'none') || ': ' || coalesce(membership_motion.install_root_flaw(d.circle)::text, 'none') || '. Put the install to a circle holding it over the root.'
  END
  FROM (SELECT) one
  LEFT JOIN motion.docket d ON d.id = payload ->> 'motion';
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:motion:propose', 'membership_motion.install_asks(jsonb)', 'membership-motion'),
  ('circle:circle:install', 'membership_motion.installs(jsonb)', 'membership-motion');

-- Feats a motion retires in the coop, or whole categories, carried out
-- by core's circle:circle:retire under the same collective mandate as an
-- install, `install-feats` over the root: `feats`, feats and categories
-- separated by commas.
SELECT motion.register_cite('circle:circle:retire', 'install-feats', 'membership-motion');
SELECT motion.register_carries('retire-feat', 'Retire feats or categories', '[{"name": "feats", "label": "Feats or categories, separated by commas", "type": "text"}]', 'circle:circle:retire', 'membership-motion');

-- motion:motion:propose — a retire is the motion of a circle holding
-- `install-feats` over the root (`install_root_flaw`), and is sound and
-- retires a feat installed that no installed feat requires
-- (`circle.retire_flaw`), against the coop's installs as it stands; a
-- motion carries one retire, as it carries one install.
CREATE FUNCTION membership_motion.retire_asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT coalesce(
      CASE WHEN EXISTS (SELECT FROM motion.actions o WHERE o.motion = m.motion AND o.n < m.n AND o.kind = m.kind)
        THEN 'the motion retires feats twice: name them all in one retire-feat' END,
      circle.retire_flaw(m.args ->> 'feats', ARRAY(SELECT circle.live())),
      membership_motion.install_root_flaw(d.circle)) AS r
    FROM motion.actions m
    JOIN motion.docket d ON d.id = m.motion
    WHERE m.motion = payload ->> 'motion' AND m.kind = 'retire-feat'
    ORDER BY m.n
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

-- circle:circle:retire — the names the write retires are those the cited
-- motion's retire-feat carries, compared as written. That they are sound
-- and the coop has them retired is core's guard (`circle.retires`); that
-- the motion's circle holds the power still, the motion feat's, and that
-- its mandate still covers the root, this one's (`install_root_flaw`).
CREATE FUNCTION membership_motion.retires(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce((payload ->> 'motion')::text, 'none') || '. Cite the motion that carries the write.'
    WHEN NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'retire-feat' AND m.args ->> 'feats' = payload ->> 'names'
    )
      THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not retire ' || coalesce((payload ->> 'names')::text, 'none') || '. Cite the motion that retires them.'
    WHEN membership_motion.install_root_flaw(d.circle) IS NOT NULL THEN 'motion ' || coalesce(d.id::text, 'none') || ' may not retire ' || coalesce((payload ->> 'names')::text, 'none') || ': ' || coalesce(membership_motion.install_root_flaw(d.circle)::text, 'none') || '. Put the retire to a circle holding it over the root.'
  END
  FROM (SELECT) one
  LEFT JOIN motion.docket d ON d.id = payload ->> 'motion';
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:motion:propose', 'membership_motion.retire_asks(jsonb)', 'membership-motion'),
  ('circle:circle:retire', 'membership_motion.retires(jsonb)', 'membership-motion');
