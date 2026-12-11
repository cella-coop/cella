-- Why an agent's operator does not give it the power its stance or its
-- action citing `motion` uses, the command `op`, on a day, or null where
-- it does, or where the actor is no agent or `op` neither a stance nor
-- cited. An agent's is bounded by
-- its operator, as one with a power is by `circle_person.acting`: neither
-- is in `cella.power`, so core judges neither, and its operator gives the
-- power the write uses only where it would use it itself in the motion's
-- circle. A stance's `vote`: a person operating the agent is on the
-- motion's roll, with a seat that counts there on the verdict date; a
-- role is one of the motion's circle, or of every circle, whose seats the
-- motion's procedure calls to its roll; a circle is the motion's own. A
-- cited action's power, a collective mandate of the motion's circle: a
-- person operating the agent sits in that circle on the verdict date; a
-- role is one of that circle or of every circle; a circle is that circle.
-- With no operator, an agent uses neither. That its entry names its
-- operator is core's agent check, `circle_person.human`, on every
-- command; a motion not there is refused by `on_roll` and `carried`. It
-- names the role or the circle, never a person.
CREATE FUNCTION motion.unoperated(actor text, op text, motion text, day date) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT circle_person.agent(unoperated.actor) OR d.id IS NULL OR w.power IS NULL THEN NULL
    WHEN o.agent IS NULL
      THEN 'the actor is an agent with no operator: an agent acts only for the person, role or circle that answers for it, and an operator giving it '
        || w.power || ' in ' || d.circle || ' would allow it'
    WHEN o.person IS NOT NULL AND w.stance AND NOT (
      EXISTS (SELECT FROM motion.roll r WHERE r.motion = d.id AND r.member = o.person)
      AND circle_person.counts(o.person, d.circle, unoperated.day))
      THEN 'the actor is an agent, and its operator, a person, may not vote on ' || d.id
        || ': an agent holds no more than its operator gives it, and its operator on the roll with a seat that counts in '
        || d.circle || ' would allow it'
    WHEN o.person IS NOT NULL AND NOT w.stance AND NOT circle_person.sits_in(o.person, d.circle, unoperated.day)
      THEN 'the actor is an agent, and its operator, a person, holds no seat in ' || d.circle || ', whose collective mandate for '
        || w.power || ' ' || unoperated.op || ' uses: an agent holds no more than its operator gives it, and its operator seated in '
        || d.circle || ' would allow it'
    WHEN o.role IS NOT NULL AND NOT EXISTS (
      SELECT FROM circle.role r
      WHERE r.id = o.role AND r.circle IN ('*', d.circle)
        AND (NOT w.stance OR motion.calls(d.procedure) IS NULL OR r.id = ANY (motion.calls(d.procedure))))
      THEN 'the actor is an agent operated by ' || o.role || CASE WHEN w.stance
        THEN ', whose seats ' || d.id || '''s procedure does not call to vote in ' || d.circle
        ELSE ', which is no role of ' || d.circle || ', whose collective mandate for ' || w.power || ' ' || unoperated.op || ' uses' END
        || ': an agent holds no more than its operator gives it, and an operator that is a role of '
        || d.circle || CASE WHEN w.stance THEN ' voting on it' ELSE '' END || ' would allow it'
    WHEN o.operating IS NOT NULL AND o.operating <> d.circle
      THEN 'the actor is an agent operated by ' || o.operating || ', and ' || d.id || ' is ' || d.circle
        || '''s: an agent holds no more than its operator gives it, and ' || o.operating || ' gives ' || w.power
        || ' only in its own motions'
  END
  FROM (
    SELECT coalesce(s.power, c.power) AS power, s.op IS NOT NULL AS stance
    FROM (SELECT unoperated.op AS op) a
    LEFT JOIN motion.stance_power s ON s.op = a.op
    LEFT JOIN motion.cites c ON c.op = a.op
  ) w
  LEFT JOIN motion.motion d ON d.id = unoperated.motion
  LEFT JOIN (
    SELECT o.agent, o.person, CASE g.kind WHEN 'role' THEN g.id END AS role, CASE g.kind WHEN 'circle' THEN g.id END AS operating
    FROM circle_person.operator o
    LEFT JOIN circle.grantee g ON g.id = o.grantee
  ) o ON o.agent = unoperated.actor;
END;

-- Every stance and every action a motion cites — `unoperated` for the
-- entry's actor, its command and the motion its payload names, on the
-- verdict date. It covers the vote, every action listed in motion.cites,
-- those registered before this file migrated and after, and every stance
-- motion.register_stance lists.
CREATE FUNCTION motion.operated(payload jsonb) RETURNS text
LANGUAGE sql STABLE
RETURN motion.unoperated(cella.actor(), cella.action(), payload ->> 'motion', cella.verdict_date());

INSERT INTO cella.guard (op, fn, owner) VALUES ('motion:motion:vote', 'motion.operated(jsonb)', 'motion');

SELECT motion.register_cite_guard('motion.operated(jsonb)', 'motion');

-- Lists an action of another feat's as giving a member's stance, whose
-- power is a stance's, `vote`, which the motion's procedure gives the
-- seats on its roll: a ballot a graft takes in its place, which its
-- reaction gives as the member's stance. A graft's migration calls it,
-- and never inserts into motion.stance_power itself; it attaches
-- `motion.operated` to the action, so an agent's ballot is bounded by
-- its operator as its vote is.
CREATE FUNCTION motion.register_stance(action text, owner text) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO motion.stance_power (op, power, owner) VALUES (register_stance.action, 'vote', register_stance.owner);
  INSERT INTO cella.guard (op, fn, owner) VALUES (register_stance.action, 'motion.operated(jsonb)', 'motion');
END;

REVOKE EXECUTE ON FUNCTION motion.register_stance(text, text) FROM PUBLIC;
