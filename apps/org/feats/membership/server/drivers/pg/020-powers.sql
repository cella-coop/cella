-- The powers a person holds on the verdict date, as their page's Powers
-- tab lists them, written once: each mandate a seat gives them
-- (`circle_person.holds`), in the circle of the seat that holds it, with
-- the tenure it is held by where it is a role's, the one held for the
-- record `holds` names, or for none, so a role held for many records
-- lists a line for each and never one per pair, and each right they hold
-- as one of the people it names (`circle_person.rights`). It reads as
-- its caller, under the seats' and the mandates' row-level policies, so
-- the tab shows another person only what its reader reads.
CREATE FUNCTION membership.powers_of(person text)
RETURNS TABLE (id text, power text, mandate text, circle text, circle_name text, role text, role_name text, tenure text,
  since text, until text, "limit" bigint, budget bigint, per text, scope text, scope_name text, "right" text)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'm' || md.id || '@' || h.circle || coalesce('#' || t.id, ''), md.power, md.id::text,
    h.circle, c.name, t.role, r.name, t.id::text,
    to_char(t.since, 'YYYY-MM-DD'), to_char(t.until, 'YYYY-MM-DD'),
    cella.minor(md."limit"), cella.minor(md.budget), md.per, md.scope, sc.name, NULL::text
  FROM circle_person.holds(powers_of.person, cella.verdict_date()) h
  JOIN circle.mandate md ON md.id = h.mandate
  JOIN circle.circle c ON c.id = h.circle
  LEFT JOIN circle.grantee cg ON cg.id = md.grantee AND cg.kind = 'circle_role'
  LEFT JOIN circle.tenure t ON t.holder = powers_of.person AND t.role = coalesce(cg.role, md.grantee) AND t.circle = h.circle
    AND t.held IS NOT DISTINCT FROM h.record
    AND (t.since IS NULL OR t.since <= cella.verdict_date()) AND (t.until IS NULL OR t.until > cella.verdict_date())
  LEFT JOIN circle.role r ON r.id = t.role
  LEFT JOIN circle.circle sc ON sc.id = md.scope
  UNION ALL
  SELECT 'r' || g.id, g.power, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    cella.minor(g."limit"), NULL, NULL, NULL, NULL, g."right"
  FROM circle_person.rights(powers_of.person, cella.verdict_date()) g;
END;

-- The reader's own powers, served as a query, `GET
-- /api/membership/powers`: what a client with no page reads to know which
-- commands its person may make, as the user commands do
-- (architecture/shells.md, "User commands"). Showing is a convenience: the
-- notary judges every call.
CREATE VIEW membership.powers WITH (security_invoker = true) AS
SELECT p.id, p.power, p.mandate, p.circle, p.circle_name, p.role, p.role_name, p.tenure, p.since, p.until,
  p."limit" AS limit_minor, p.budget AS budget_minor, p.per, p.scope, p.scope_name, p."right" AS right_kind
FROM membership.powers_of(cella.reader()) p;

GRANT SELECT ON membership.powers TO cella_app;
