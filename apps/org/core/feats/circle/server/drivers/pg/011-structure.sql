-- Who reads the structure: core's circles, roles and grantees, the
-- mandates and open books' values, the members and the tenures
-- are the members of the scope's, and so is the register of policies,
-- which core's graft `circle-policy` puts under the same test. A member
-- reads every row; anyone else signed in, none of it, not even their
-- own seats, but the parts the org publishes by motion; no one signed
-- in, none. A write's transaction and a superuser's session read the
-- whole, and the guards role every row.

-- What says whether a circle counts a person among its members on a
-- day, `(person, circle, day) → boolean`: the one function core's graft
-- joining the circles to the people registers, `circle_person.counts`,
-- by `register_counting`, never inserted by hand. Where none is
-- registered, every member counts.
CREATE TABLE circle.counting (
  one boolean PRIMARY KEY DEFAULT true CHECK (one),
  fn regprocedure NOT NULL,
  owner text NOT NULL
);

COMMENT ON TABLE circle.counting IS 'registry: what says whether a circle counts a member on a day, as core''s circle-person registers it';

GRANT SELECT ON circle.counting TO cella_app, cella_guards;
ALTER TABLE circle.counting ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY registry ON circle.counting FOR SELECT TO cella_app USING (true);
CREATE POLICY registry_guards ON circle.counting FOR SELECT TO cella_guards USING (true);

CREATE FUNCTION circle.register_counting(fn regprocedure, owner text) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO circle.counting (fn, owner) VALUES (register_counting.fn, register_counting.owner);
END;

REVOKE EXECUTE ON FUNCTION circle.register_counting(regprocedure, text) FROM PUBLIC;

-- What reads the law's mandates: the legal mandates of the org's legal
-- form in force on a day, `(day) → rows`, each with its id, its grantee
-- as a grantee of the circles (`person`, or the members of a circle or of
-- every circle, `circle.members_of`), its power, scope, limit, days, what
-- it lets its holder do and the law it states. The circles know no policy:
-- core's graft joining them to the register, `circle_policy.law`, is the
-- one function registered, by `register_law`, never inserted by hand.
-- Where none is registered, no law grants anything.
CREATE TABLE circle.law (
  one boolean PRIMARY KEY DEFAULT true CHECK (one),
  fn regprocedure NOT NULL,
  owner text NOT NULL
);

COMMENT ON TABLE circle.law IS 'registry: what reads the legal mandates of the org''s legal form, as core''s circle-policy registers it';

GRANT SELECT ON circle.law TO cella_app, cella_guards;
ALTER TABLE circle.law ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY registry ON circle.law FOR SELECT TO cella_app USING (true);
CREATE POLICY registry_guards ON circle.law FOR SELECT TO cella_guards USING (true);

CREATE FUNCTION circle.register_law(fn regprocedure, owner text) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO circle.law (fn, owner) VALUES (register_law.fn, register_law.owner);
END;

REVOKE EXECUTE ON FUNCTION circle.register_law(regprocedure, text) FROM PUBLIC;

-- The legal mandates in force on a day, as the registered function reads
-- them, or none where none is registered. Its issuer is the law, no
-- circle: nothing is issued under one, and no motion grants or ends it.
CREATE FUNCTION circle.legal(day date) RETURNS TABLE (
  id text, grantee text, power text, scope text, currency char(3), "limit" cella.amount, "from" date, until date, says text, source text
)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  call text;
BEGIN
  SELECT format('SELECT * FROM %I.%I($1::date)', p.nspname, p.proname)
  INTO call
  FROM circle.law c
  CROSS JOIN LATERAL (SELECT p.proname, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = c.fn OFFSET 0) p;
  IF call IS NOT NULL THEN
    RETURN QUERY EXECUTE call USING legal.day;
  END IF;
END
$$;

GRANT EXECUTE ON FUNCTION circle.legal(date) TO cella_app, cella_guards;

-- Whether the reader is a member of the scope: the root circle counts
-- them among its members on the verdict date, seated there by a circle
-- membership, a role or a role that is its member, as the registered
-- counting says (`circle_person.counts`, which asks membership's
-- standing). So a member who has left, been excluded or is suspended
-- reads none of it, whatever seat of theirs still runs. It runs as its
-- owner, so a policy on the tenures asks it without reading them; the
-- counting is found by its oid alone, as `cella.covered` finds the
-- authority.
CREATE FUNCTION circle.inside() RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  call text;
  ok boolean;
BEGIN
  IF cella.reader() IS NULL OR NOT EXISTS (
    SELECT FROM circle.seated(circle.assembly(), cella.verdict_date()) s WHERE s = cella.reader()
  ) THEN
    RETURN false;
  END IF;
  SELECT format('SELECT %I.%I($1::%s, $2::%s, $3::%s)', p.nspname, p.proname,
           p.proargtypes[0]::regtype, p.proargtypes[1]::regtype, p.proargtypes[2]::regtype)
  INTO call
  FROM circle.counting c
  CROSS JOIN LATERAL (SELECT p.oid, p.proname, p.proargtypes, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = c.fn OFFSET 0) p;
  IF call IS NULL THEN
    RETURN true;
  END IF;
  EXECUTE call INTO ok USING cella.reader(), circle.assembly(), cella.verdict_date();
  RETURN coalesce(ok, false);
END
$$;
-- The grantees the reader's own seats make them, on any day: the role
-- of each tenure of theirs, also as its seat's circle's role where it is
-- a `*` role (`circle.circle_role`), and the members of each circle they
-- sit in and of every circle, where they sit in any
-- (`circle.members_of`). It runs as its owner, as `inside` does, and
-- says nothing of anyone else's seats.
CREATE FUNCTION circle.held() RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
RETURN ARRAY(
  SELECT t.role FROM circle.tenure t WHERE t.holder = cella.reader()
  UNION
  SELECT circle.members_of('*') FROM circle.seat p WHERE p.member = cella.reader() AND p.held IS NULL
  UNION
  SELECT circle.members_of(p.circle) FROM circle.seat p WHERE p.member = cella.reader() AND p.held IS NULL
  UNION
  SELECT g.id FROM circle.seat p
  JOIN circle.grantee g ON g.kind = 'circle_role' AND g.circle = p.circle AND g.role = p.role
  WHERE p.member = cella.reader()
  ORDER BY 1
);

-- The circles and roles the reader's own seats name, on any day, by id,
-- which circles and roles share: the circle of each seat of theirs, and
-- the roles they hold (`held`).
CREATE FUNCTION circle.own() RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
RETURN ARRAY(
  SELECT p.circle FROM circle.seat p WHERE p.member = cella.reader()
  UNION
  SELECT unnest(circle.held())
  ORDER BY 1
);
-- Whether the org publishes a part of its structure to the reader, who
-- is signed in: the one publication in force on the verdict date
-- (`circle.overlap_flaw`) names it. It runs as its owner, as `inside` does, and says no more than
-- whether.
CREATE FUNCTION circle.published(part text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
RETURN cella.reader() IS NOT NULL AND coalesce((
  SELECT published.part = ANY (o.parts) FROM circle.publication o
  WHERE o."from" <= cella.verdict_date()
    AND (o.until IS NULL OR o.until > cella.verdict_date())
    AND (o.revoked IS NULL OR o.revoked > cella.verdict_date())
  ORDER BY o."from" DESC, o.id DESC
  LIMIT 1
), false);

-- The org's particulars in force on the verdict date: those of the one
-- rule standing then (`circle.overlap_flaw`), none where no rule stands.
-- It runs as its owner, so every reader reads them, signed in or not:
-- the org's name and its mentions are what its every paper prints, and
-- its logo what the sign-in shows before anyone is signed in.
CREATE FUNCTION circle.particulars() RETURNS TABLE (policy text, name text, legal_name text, form text, capital text, siren text,
                                                    rcs text, vat text, qst text, seat text, logo text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT r.policy, r.name, r.legal_name, r.form, r.capital, r.siren, r.rcs, r.vat, r.qst, r.seat, r.logo
  FROM circle.particulars r
  WHERE r."from" <= cella.verdict_date()
    AND (r.until IS NULL OR r.until > cella.verdict_date())
    AND (r.revoked IS NULL OR r.revoked > cella.verdict_date())
  ORDER BY r."from" DESC, r.id DESC
  LIMIT 1;
END;
COMMENT ON FUNCTION circle.particulars() IS 'audience: shared: the org''s name and the mentions its every paper prints are no one''s to keep from a reader';
REVOKE EXECUTE ON FUNCTION circle.particulars() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION circle.particulars() TO cella_app;

-- The assembly an application is made to, its name and the procedure
-- that decides it, which a person reads before they are a member.
CREATE FUNCTION circle.applied() RETURNS TABLE (id text, name text, procedure text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT c.id, c.name, c.procedure FROM circle.circle c WHERE c.assembly;
END;
COMMENT ON FUNCTION circle.applied() IS 'audience: shared: whoever may apply reads the assembly they apply to, its name and the procedure that decides an application, and nothing of who sits in it';

REVOKE EXECUTE ON FUNCTION circle.inside(), circle.held(), circle.own(), circle.published(text), circle.applied() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION circle.inside(), circle.held(), circle.own(), circle.published(text), circle.applied() TO cella_app, cella_guards;

-- Every table of the structure under row-level security, enabled and
-- forced: `structure` for the app role, which reads the whole in a
-- write's transaction, every row as a member, and each part the org
-- publishes (`published`), never a non-member's own seats;
-- `structure_guards`, every row for the guards role.

ALTER TABLE circle.grantee ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.grantee TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())
    OR (kind IN ('circle', 'members', 'person') AND (SELECT circle.published('circles'))) OR (kind IN ('role', 'circle_role') AND (SELECT circle.published('roles')))) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.grantee FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.circle ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.circle TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())
    OR (SELECT circle.published('circles'))) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.circle FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.role ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.role TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())
    OR (SELECT circle.published('roles'))) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.role FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.member ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.member TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())
    OR (SELECT circle.published('seats'))) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.member FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.tenure ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.tenure TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())
    OR (SELECT circle.published('seats'))) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.tenure FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.mandate ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.mandate TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())
    OR (SELECT circle.published('mandates'))) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.mandate FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.batch ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.batch TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())
    OR mandate IN (SELECT m.id FROM circle.mandate m WHERE m.grantee = ANY ((SELECT circle.held())::text[]))
    OR (SELECT circle.published('mandates'))) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.batch FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.disclosure ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.disclosure TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.disclosure FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.disclosure_view ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.disclosure_view TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.disclosure_view FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.electorate ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.electorate TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.electorate FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.publication ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.publication TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.publication FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.particulars ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.particulars TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.particulars FOR SELECT TO cella_guards USING (true);

-- The settings and each circle's value of them are no one's secret:
-- every reader of a circle's records reads whether its comments take
-- reactions, as the thread draws them.
ALTER TABLE circle.setting ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY registry ON circle.setting TO cella_app USING (true) WITH CHECK (true);
CREATE POLICY registry_guards ON circle.setting FOR SELECT TO cella_guards USING (true);

ALTER TABLE circle.setting_value ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY registry ON circle.setting_value TO cella_app USING (true) WITH CHECK (true);
CREATE POLICY registry_guards ON circle.setting_value FOR SELECT TO cella_guards USING (true);

-- Which commands only a person makes is no one's secret: whoever acts,
-- or operates an agent that does, reads what the org's rules keep from
-- agents.
ALTER TABLE circle.human_only ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY registry ON circle.human_only TO cella_app USING (true) WITH CHECK (true);
CREATE POLICY registry_guards ON circle.human_only FOR SELECT TO cella_guards USING (true);
