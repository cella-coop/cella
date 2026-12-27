-- The agent's mandate: its operator grants it, the agent renews it by
-- its own key, and its operator revokes it (`002-authority.sql` keeps its
-- table, `circle_person.agent_mandate`, and core's agent check reads it,
-- `circle_person.unmandated`). Each is a command of this graft's, through
-- the notary, ordered: a renewal or a grant must not survive a revocation
-- made before it.

-- Keeping an agent's mandate is every person's right, `keep-agents`, as
-- keeping their devices is: its guards check that the actor answers for
-- the agent's operator, or, for a renewal, is the agent itself.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('circle-person:mandate:grant', 'keep-agents', NULL, 'circle-person'),
  ('circle-person:mandate:renew', 'keep-agents', NULL, 'circle-person'),
  ('circle-person:mandate:revoke', 'keep-agents', NULL, 'circle-person');

-- Who answers for an agent's operator, as a reason says it: its role or
-- circle, or "a person" for a person, never naming them.
CREATE FUNCTION circle_person.answerer(agent text) RETURNS text
LANGUAGE sql STABLE
RETURN CASE
  WHEN circle_person.operator_of(answerer.agent) LIKE 'person:%' THEN 'the person operating it'
  WHEN circle_person.operator_of(answerer.agent) LIKE 'role:%' THEN 'a holder of ' || substr(circle_person.operator_of(answerer.agent), 6)
  ELSE 'a seat of ' || substr(circle_person.operator_of(answerer.agent), 8)
END;

-- Why the actor may not keep the agent a payload names, or null: it is
-- an agent with an operator, and the actor answers for that operator on
-- the verdict date (`answers`).
CREATE FUNCTION circle_person.unanswered(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT circle_person.agent(payload ->> 'agent') THEN 'the write names no agent: an agent''s mandate is an agent''s'
    WHEN circle_person.operator_of(payload ->> 'agent') IS NULL
      THEN 'the agent has no operator, so no one answers for it: an operator would allow it'
    WHEN NOT circle_person.answers(cella.actor(), payload ->> 'agent', cella.verdict_date())
      THEN 'the actor does not answer for the agent''s operator: ' || circle_person.answerer(payload ->> 'agent') || ' keeps its mandate'
  END;
END;

-- Each guard below is circle-person's rules, shared/models/rules.ts, in
-- order, each sqlOnly and written by hand at its place;
-- _tests/conformance.test.ts holds each THEN its rule's words.

-- circle-person:mandate:grant: whoever answers for the agent's operator
-- grants it a mandate, of a term of 1 to 7 whole days, over a circle's
-- records or the whole coop's, and it was granted by this write.
CREATE FUNCTION circle_person.grants(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT circle_person.agent(payload ->> 'agent')
      THEN 'the write names no agent. Name an agent: whoever answers for its operator keeps its mandate and its devices, and a person keeps their own devices.'
    WHEN circle_person.unanswered(payload) IS NOT NULL
      THEN 'the actor may not keep the agent (' || coalesce(circle_person.unanswered(payload)::text, 'none') || '). Have whoever answers for its operator make it.'
    WHEN coalesce(payload ->> 'term', '') !~ '^[1-7]$'
      THEN 'an agent''s mandate holds 1 to 7 whole days, not ' || coalesce((payload ->> 'term')::text, 'none') || '. Grant it for 1 to 7 days.'
    WHEN m.agent IS NULL OR m.granted <> cella.verdict_date() OR m.renewed IS NOT NULL OR m.revoked IS NOT NULL
      OR m.term <> (payload ->> 'term')::int OR m.scope IS DISTINCT FROM payload ->> 'scope'
      THEN 'the agent''s mandate was not granted by this write. Grant it with this write, for the term and the scope it names.'
  END
  FROM (SELECT payload ->> 'agent' AS agent) p
  LEFT JOIN circle_person.agent_mandate m ON m.agent = p.agent;
END;

-- circle-person:mandate:renew: the agent renews its own mandate, signed
-- by its own key, which no person signs, and it was renewed by this
-- write; one past its end or revoked is renewed by no one
-- (`circle_person.lapses`), and core's agent check refuses an agent
-- holding none in force (`unmandated`).
CREATE FUNCTION circle_person.renews(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.agent IS DISTINCT FROM cella.actor() OR NOT circle_person.agent(cella.actor())
      THEN 'an agent renews its own mandate alone, by its own key. Renew it as the agent, or have its operator grant it again.'
    WHEN m.agent IS NULL OR m.renewed IS DISTINCT FROM cella.verdict_date()
      THEN 'the agent''s mandate was not renewed by this write. Renew it with this write.'
  END
  FROM (SELECT payload ->> 'agent' AS agent) p
  LEFT JOIN circle_person.agent_mandate m ON m.agent = p.agent;
END;

-- circle-person:mandate:revoke: whoever answers for the agent's operator
-- revokes its mandate on the verdict date, so the agent's next write is
-- refused, and it was revoked by this write.
CREATE FUNCTION circle_person.revokes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT circle_person.agent(payload ->> 'agent')
      THEN 'the write names no agent. Name an agent: whoever answers for its operator keeps its mandate and its devices, and a person keeps their own devices.'
    WHEN circle_person.unanswered(payload) IS NOT NULL
      THEN 'the actor may not keep the agent (' || coalesce(circle_person.unanswered(payload)::text, 'none') || '). Have whoever answers for its operator make it.'
    WHEN m.agent IS NULL
      THEN 'the agent holds no mandate to revoke. Revoke the mandate of an agent that holds one.'
    WHEN m.revoked IS DISTINCT FROM cella.verdict_date()
      THEN 'the agent''s mandate was not revoked by this write. Revoke it with this write, on the day it is made.'
  END
  FROM (SELECT payload ->> 'agent' AS agent) p
  LEFT JOIN circle_person.agent_mandate m ON m.agent = p.agent;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle-person:mandate:grant', 'circle_person.grants(jsonb)', 'circle-person'),
  ('circle-person:mandate:renew', 'circle_person.renews(jsonb)', 'circle-person'),
  ('circle-person:mandate:revoke', 'circle_person.revokes(jsonb)', 'circle-person');

-- How each applies to the state before it (architecture/commands.md, "Folds"),
-- its day the entry's: a grant replaces the agent's row, a past
-- revocation with it; a renewal moves its end; a revocation marks its
-- day, one revoked already staying as it was.
CREATE FUNCTION circle_person.fold_grant(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO circle_person.agent_mandate (circle, agent, scope, term, granted, renewed, until, revoked)
  SELECT coalesce(p ->> 'circle', circle.assembly()), p ->> 'agent', p ->> 'scope', (p ->> 'term')::int, d, NULL, d + (p ->> 'term')::int + 1, NULL
  FROM (SELECT fold_grant.entry -> 'payload' AS p, (fold_grant.entry ->> 'date')::date AS d) x
  ON CONFLICT (agent) DO UPDATE SET circle = excluded.circle, scope = excluded.scope, term = excluded.term,
    granted = excluded.granted, renewed = NULL, until = excluded.until, revoked = NULL;
END;

CREATE FUNCTION circle_person.fold_renew(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE circle_person.agent_mandate
  SET renewed = (fold_renew.entry ->> 'date')::date, until = (fold_renew.entry ->> 'date')::date + term + 1
  WHERE agent = fold_renew.entry -> 'payload' ->> 'agent';
END;

CREATE FUNCTION circle_person.fold_revoke(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE circle_person.agent_mandate
  SET revoked = (fold_revoke.entry ->> 'date')::date
  WHERE agent = fold_revoke.entry -> 'payload' ->> 'agent' AND revoked IS NULL;
END;

SELECT cella.lets_fold('circle-person:mandate:grant', 1, 'circle_person.fold_grant(jsonb)', 'circle-person');
SELECT cella.lets_fold('circle-person:mandate:renew', 1, 'circle_person.fold_renew(jsonb)', 'circle-person');
SELECT cella.lets_fold('circle-person:mandate:revoke', 1, 'circle_person.fold_revoke(jsonb)', 'circle-person');

-- The version of each domain event its commands make, which the notary
-- stamps on each of their entries (architecture/record-changes.md, "Domain events over
-- time"; shared/models/evolve.ts).
SELECT cella.lets_version('circle-person:mandate:grant', 'mandated', 1);
SELECT cella.lets_version('circle-person:mandate:renew', 'renewed', 1);
SELECT cella.lets_version('circle-person:mandate:revoke', 'withdrawn', 1);

-- Each agent's mandate as its reader reads it, under the table's
-- row-level policies, with the verdict date it is read on: the agent's
-- own, which `cella mcp` reads to renew it before it ends, and those of
-- the agents of the circles its reader reads.
CREATE VIEW circle_person.agent_mandates WITH (security_invoker = true) AS
SELECT m.agent, m.circle, m.scope, m.term, to_char(m.until, 'YYYY-MM-DD') AS until, to_char(m.revoked, 'YYYY-MM-DD') AS revoked,
  to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today
FROM circle_person.agent_mandate m;
COMMENT ON VIEW circle_person.agent_mandates IS 'audience: scoped by circle, and the agent its own';
GRANT SELECT ON circle_person.agent_mandates TO cella_app;

-- circle-person:device:enrol: whoever answers for the agent's operator
-- enrols a device for it, the key `cella mcp` names, whose private half
-- the OS keystore keeps, by person's published write (`person.fold_enrolling`
-- folds it), and the device was enrolled by this write: under the
-- agent's address, on the verdict date, by no device of the agent's. An
-- agent answers for no one, so a taken key enrols no other.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('circle-person:device:enrol', 'keep-agents', NULL, 'circle-person');

CREATE FUNCTION circle_person.enrols(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT circle_person.agent(payload ->> 'agent')
      THEN 'the write names no agent. Name an agent: whoever answers for its operator keeps its mandate and its devices, and a person keeps their own devices.'
    WHEN circle_person.unanswered(payload) IS NOT NULL
      THEN 'the actor may not keep the agent (' || coalesce(circle_person.unanswered(payload)::text, 'none') || '). Have whoever answers for its operator make it.'
    WHEN NOT EXISTS (
      SELECT FROM person.device d
      WHERE encode(d.key, 'hex') = p.key AND d.address = p.agent AND d.enrolled = cella.verdict_date() AND d.enrolled_by IS NULL
    ) THEN 'the agent''s device, ' || coalesce(left(p.key, 16)::text, 'none') || ', was not enrolled by this write. Enrol it with this write, under the agent''s address, by no device of the agent''s.'
  END
  FROM (SELECT payload ->> 'agent' AS agent, payload ->> 'key' AS key) p;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle-person:device:enrol', 'circle_person.enrols(jsonb)', 'circle-person');

-- It enrols core person's device, which person's evolve makes from what
-- the entry carries.
SELECT cella.lets_version('circle-person:device:enrol', 'enrolled', 2);

-- circle-person:device:unenrol: whoever answers for the agent's operator
-- revokes one of its devices, by person's published write
-- (`person.fold_revoke` folds it), so the next write its key signs is
-- refused by the keyring, and it was revoked by this write.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('circle-person:device:unenrol', 'keep-agents', NULL, 'circle-person');

CREATE FUNCTION circle_person.unenrols(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT circle_person.agent(payload ->> 'agent')
      THEN 'the write names no agent. Name an agent: whoever answers for its operator keeps its mandate and its devices, and a person keeps their own devices.'
    WHEN circle_person.unanswered(payload) IS NOT NULL
      THEN 'the actor may not keep the agent (' || coalesce(circle_person.unanswered(payload)::text, 'none') || '). Have whoever answers for its operator make it.'
    WHEN NOT EXISTS (
      SELECT FROM person.device d
      WHERE encode(d.key, 'hex') = p.key AND d.address = p.agent AND d.revoked = cella.verdict_date()
    ) THEN 'the agent''s device, ' || coalesce(left(p.key, 16)::text, 'none') || ', was not revoked by this write. Revoke it with this write, on the day it is made.'
  END
  FROM (SELECT payload ->> 'agent' AS agent, payload ->> 'key' AS key) p;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle-person:device:unenrol', 'circle_person.unenrols(jsonb)', 'circle-person');

SELECT cella.lets_version('circle-person:device:unenrol', 'revoked', 1);
