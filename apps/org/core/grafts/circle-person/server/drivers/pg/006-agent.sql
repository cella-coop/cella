-- Bringing an agent in: whoever would answer for an operator enters its
-- agent, a person of kind `agent`, by person's published write, and
-- writes its operator (`002-authority.sql` keeps its table,
-- `circle_person.operator`). A command of this graft's, through the
-- notary, ordered: an agent's address is unique in the scope, and who
-- answers for its operator is read on the verdict date.

-- Bringing an agent in is every person's right, `keep-agents`, as
-- keeping its mandate and its device is: its guard checks that the
-- actor answers for the operator it names.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('circle-person:agent:add', 'keep-agents', NULL, 'circle-person');

-- circle-person:agent:add: no agent brings one in; the payload names an
-- operator, `operated`, as `operator_of` names one; the write brought in
-- an agent at the address it names, of kind agent, operated as it names,
-- added on the verdict date, which an address a person or an agent held
-- already leaves undone; and the actor answers for that operator, a
-- refusal naming who does by role or circle, never a person. Its WHENs
-- are its rules, shared/models/rules.ts, compiled by its driver;
-- _tests/conformance.test.ts holds them equal.
CREATE FUNCTION circle_person.adds(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN circle_person.agent(cella.actor()) <> FALSE
      THEN 'an agent brings no agent in. Have a person who answers for its operator bring it in.'
    WHEN p.operated IS NULL
      THEN 'the write names no operator for the agent. Name a person, a role or a circle as its operator.'
    WHEN x.kind IS DISTINCT FROM 'agent' OR circle_person.operator_of(p.agent) IS DISTINCT FROM p.operated OR o.added IS DISTINCT FROM cella.verdict_date()
      THEN 'the write did not bring in an agent at an address no one held, operated as it names. Bring the agent in at an address no one holds.'
    WHEN circle_person.answers(cella.actor(), p.agent, cella.verdict_date()) <> TRUE
      THEN 'the actor does not answer for the operator it names, as ' || coalesce(circle_person.answerer(p.agent)::text, 'none')
        || ' does. Have one who answers for it bring the agent in, or name an operator you answer for.'
  END
  FROM (SELECT payload ->> 'agent' AS agent, payload ->> 'operated' AS operated) p
  LEFT JOIN person.person x ON x.address = p.agent
  LEFT JOIN circle_person.operator o ON o.agent = p.agent;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle-person:agent:add', 'circle_person.adds(jsonb)', 'circle-person');

-- How it applies to the state before it (architecture/commands.md, "Folds"), its
-- day the entry's: person's fold enters the agent, by its name's
-- commitment, then its operator is written, the person or the grantee
-- its `operated` names, added on the entry's day.
CREATE FUNCTION circle_person.fold_add(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  operated text := p ->> 'operated';
BEGIN
  PERFORM person.fold_agent(entry);
  INSERT INTO circle_person.operator (circle, agent, person, grantee, added)
  VALUES (coalesce(p ->> 'circle', circle.assembly()), p ->> 'agent',
          CASE WHEN operated LIKE 'person:%' THEN substr(operated, 8) END,
          CASE WHEN operated NOT LIKE 'person:%' THEN substr(operated, strpos(operated, ':') + 1) END,
          (entry ->> 'date')::date);
END
$$;

SELECT cella.lets_fold('circle-person:agent:add', 1, 'circle_person.fold_add(jsonb)', 'circle-person');

-- The versions of the domain events it makes, which the notary stamps on
-- each of its entries (architecture/record-changes.md, "Domain events over time"): its
-- own, which shared/models/evolve.ts evolves, and core person's
-- `entered`, which person's evolve makes from what the entry carries.
SELECT cella.lets_version('circle-person:agent:add', 'added', 1);
SELECT cella.lets_version('circle-person:agent:add', 'entered', 1);
