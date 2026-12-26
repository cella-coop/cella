CREATE SCHEMA employment_membership;

-- A worker's candidacy for membership: the probation they serve as a
-- candidate, from and to, both included, and the shares they subscribe if
-- the assembly admits them; opened on a day, once. One opened on an
-- application runs from the hire to the day before it. The worker is
-- named by address, with no foreign key into either feat.
CREATE TABLE employment_membership.candidacy (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  worker text PRIMARY KEY,
  "from" date NOT NULL,
  "to" date NOT NULL,
  shares integer NOT NULL CHECK (shares > 0),
  opened date NOT NULL,
  CHECK ("to" >= "from")
);
COMMENT ON TABLE employment_membership.candidacy IS 'record: a worker''s candidacy for membership, its probation and the shares they subscribe';

-- Where each person who works here or belongs stands on the way to
-- membership, and each member on the way back: hired, a candidate on
-- probation, invited, a member, gone. A worker with no membership is an
-- employee or a candidate; a member with no employment was never employed
-- by the org. One who applied is invited, from the day they applied.
CREATE VIEW employment_membership.path WITH (security_invoker = true) AS
SELECT x.address, x.name,
       w.start AS hired, w.until AS left, c."from" AS probation, c."to" AS probation_end, c.shares AS pledged,
       m.invited, m.applied, m.since AS admitted, m.exited, m.status,
       CASE
         WHEN m.status = 'exited' THEN 'gone'
         WHEN m.status IN ('active', 'suspended') THEN 'member'
         WHEN m.status = 'invited' THEN 'invited'
         WHEN c.worker IS NOT NULL THEN 'candidate'
         ELSE 'employee'
       END AS stage
FROM person.person x
LEFT JOIN employment.contracts w ON w.address = x.address
LEFT JOIN membership.roster m ON m.address = x.address
LEFT JOIN employment_membership.candidacy c ON c.worker = x.address
WHERE w.address IS NOT NULL OR m.address IS NOT NULL;

-- Each guard's WHENs are employment-membership's rules,
-- shared/models/rules.ts, compiled by its driver;
-- _tests/conformance.test.ts holds them equal.

-- membership:member:apply — the applicant has worked a year: hired a year
-- or more before the verdict date, and employed on it. The year is this
-- guard's; the policy granting the right marks no value for it.
CREATE FUNCTION employment_membership.serves(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN w.address IS NULL THEN 'the applicant is no worker: an employee applies to join. Apply once employed.'
    WHEN w.until IS NOT NULL AND w.until < cella.verdict_date()
      THEN 'the applicant''s contract ended on ' || coalesce(w.until::text, 'none') || ': an employee applies to join. Apply while employed.'
    WHEN w.start > cella.verdict_date() - interval '1 year'
      THEN 'the applicant was hired on ' || coalesce(w.start::text, 'none') || ': an employee applies to join after a year''s employment, from '
        || coalesce(((w.start + interval '1 year')::date)::text, 'none') || '. Apply a year after the hire.'
  END
  FROM (SELECT payload ->> 'member' AS member) p
  LEFT JOIN employment.contracts w ON w.address = p.member;
END;

-- employment-membership:candidacy:open — the worker's candidacy opened on
-- the day they applied, as the payload names it: from their hire to the
-- day before, pledging shares. That it is the actor's own is core's
-- guard on the power's: the op registers whose record it concerns
-- (006-own.sql).
CREATE FUNCTION employment_membership.opens(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN w.address IS NULL THEN 'a candidate is a worker. Open a worker''s candidacy.'
    WHEN m.status IN ('active', 'suspended', 'exited') THEN 'the candidate is ' || coalesce(m.status::text, 'none') || ' as a member: a candidate is not yet one. Open the candidacy of one who has applied and is not yet admitted.'
    WHEN m.applied IS DISTINCT FROM cella.verdict_date()
      THEN 'a candidacy opens on an application, the day it is made. Apply to join today.'
    WHEN c.worker IS NULL OR c.opened IS DISTINCT FROM cella.verdict_date()
      THEN 'the candidacy was not opened by this write. Open the candidacy in the write that names it.'
    WHEN c."from" IS DISTINCT FROM p."from" OR c."to" IS DISTINCT FROM p."to" OR c.shares IS DISTINCT FROM p.shares
      THEN 'the candidacy is not what the write names. Open it as the write names it.'
    WHEN c."from" IS DISTINCT FROM w.start OR c."to" IS DISTINCT FROM cella.verdict_date() - 1
      THEN 'a candidacy runs from the hire on ' || coalesce(w.start::text, 'none') || ' to the day before the application. Open it from the hire to the day before.'
  END
  FROM (
    SELECT payload ->> 'worker' AS worker, (payload ->> 'from')::date AS "from", (payload ->> 'to')::date AS "to",
           (payload ->> 'shares')::integer AS shares
  ) p
  LEFT JOIN employment.contracts w ON w.address = p.worker
  LEFT JOIN membership.roster m ON m.address = p.worker
  LEFT JOIN employment_membership.candidacy c ON c.worker = p.worker;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('membership:member:apply', 'employment_membership.serves(jsonb)', 'employment-membership'),
  ('employment-membership:candidacy:open', 'employment_membership.opens(jsonb)', 'employment-membership');

-- The power opening a candidacy needs, the right to apply, every
-- employee's, reaching only one's own candidacy (006-own.sql); `opens`
-- holds it to one's application.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('employment-membership:candidacy:open', 'apply-membership', NULL, 'employment-membership');

-- A candidacy is this graft's own record, in the circle of the contract
-- it is of, judged there by apply-membership, and binds nothing past it
-- but its worker, a person, which is no end: it registers no end
-- (architecture/grafts.md, "Permission propagation").
SELECT circle_person.register_unbound('employment-membership:candidacy:open', 'worker', 'employment-membership');

GRANT USAGE ON SCHEMA employment_membership TO cella_app, cella_guards;
GRANT SELECT ON employment_membership.candidacy, employment_membership.path TO cella_app, cella_guards;
GRANT INSERT ON employment_membership.candidacy TO cella_app;

-- Its record's own feat is an end too (architecture/grafts.md, "Permission
-- propagation"): the circle of the worker's contract, read from the employment by the id the payload's `worker`
-- names through employment's published query, `employment.contracts`, never its table, null
-- where there is none, so circle-person's guard judges apply-membership over the
-- circle the employment is in, and not only over the one the payload names.
CREATE FUNCTION employment_membership.owning(id text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM employment.contracts r WHERE r.address = owning.id;
END;

SELECT circle_person.register_binding('employment-membership:candidacy:open', 'worker', 'employment_membership.owning(text)', 'apply-membership', 'employment-membership');
