-- A choice policy, a rule its circle adopts by motion, its values named
-- for this graft and copied here as it is adopted: the one voting method
-- its choices are counted by and that method's settings, the voice
-- credits each member spends on a quadratic one. A circle's choices are
-- counted by the rule that applies latest there on the day a motion is
-- proposed.
CREATE TABLE motion_proposal.choices (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  -- The rule they copy, `m-2026-013/1`, by its id in the policy register.
  policy text PRIMARY KEY,
  "from" date NOT NULL,
  method text NOT NULL REFERENCES motion_proposal.method,
  credits integer CHECK (credits > 0),
  adopted date NOT NULL,
  CHECK ((credits IS NOT NULL) = (method = 'quadratic'))
);
COMMENT ON TABLE motion_proposal.choices IS 'record: a choice policy its circle adopted, its values copied here at adoption';

GRANT SELECT ON motion_proposal.choices TO cella_app, cella_guards;
GRANT INSERT ON motion_proposal.choices TO cella_app;

-- A rule's values in the register, by name as written.
CREATE FUNCTION motion_proposal.marked_by(ref text) RETURNS jsonb
LANGUAGE sql STABLE
RETURN (SELECT jsonb_object_agg(v.name, v.literal) FROM policy.value v WHERE v.policy = ref);

-- Whether a rule's values are this graft's to read: it marks a value
-- named `choice_…`.
CREATE FUNCTION motion_proposal.reads(marked jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE
RETURN EXISTS (SELECT FROM jsonb_object_keys(coalesce(marked, '{}')) k WHERE k LIKE 'choice\_%');

-- What is wrong with the choices a rule's values would make, or null: it
-- marks one method, one a choice takes, by `choice_method`; and voice
-- credits, a whole number, where that method is quadratic.
CREATE FUNCTION motion_proposal.choices_flaw(marked jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.other IS NOT NULL THEN 'a choice policy marks choice_method and choice_credits, not ' || x.other
    WHEN x.method = '' THEN 'a choice policy marks choice_method, the one voting method its choices are counted by'
    WHEN x.method NOT IN (SELECT id FROM motion_proposal.method)
      THEN x.method || ' is no voting method: choose one of ' || (SELECT string_agg(m.id, ', ' ORDER BY m.n) FROM motion_proposal.method m)
    WHEN x.method = 'quadratic' AND coalesce(marked ->> 'choice_credits', '') !~ '^[1-9][0-9]*$'
      THEN 'a choice policy counting by quadratic marks choice_credits, the voice credits each member spends, a whole number'
  END
  FROM (
    SELECT btrim(coalesce(marked ->> 'choice_method', '')) AS method,
           (SELECT k FROM jsonb_object_keys(coalesce(marked, '{}')) k
            WHERE k LIKE 'choice\_%' AND k NOT IN ('choice_method', 'choice_credits') ORDER BY k LIMIT 1) AS other
  ) x;
END;

-- Copies a choice policy's values into the choices they make, in the
-- write that adopts them, from the day the rule applies. Returns the
-- rule, or null for a policy that is no rule of this graft's; a rule
-- copied already, or values that make no choices, are refused.
CREATE FUNCTION motion_proposal.choices_from(ref text) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  marked jsonb := motion_proposal.marked_by(ref);
  wrong text;
BEGIN
  IF NOT EXISTS (SELECT FROM policy.policy p WHERE p.id = ref AND p.kind = 'rule') OR NOT motion_proposal.reads(marked) THEN
    RETURN NULL;
  END IF;
  IF EXISTS (SELECT FROM motion_proposal.choices c WHERE c.policy = ref) THEN
    RAISE EXCEPTION '% is copied into choices already', ref USING ERRCODE = 'triggered_action_exception';
  END IF;
  wrong := motion_proposal.choices_flaw(marked);
  IF wrong IS NOT NULL THEN
    RAISE EXCEPTION '%', wrong USING ERRCODE = 'triggered_action_exception';
  END IF;
  INSERT INTO motion_proposal.choices (circle, policy, "from", method, credits, adopted)
  SELECT p.circle, p.id, p.applies, btrim(marked ->> 'choice_method'),
         CASE WHEN btrim(marked ->> 'choice_method') = 'quadratic' THEN (marked ->> 'choice_credits')::integer END, p.adopted
  FROM policy.policy p WHERE p.id = ref;
  RETURN ref;
END
$$;

-- The choice policy counting a circle's choices proposed on a day: the
-- one applying there latest, on the day or before, as it stood before
-- the day: adopted before it, and not ended by it by an end decided
-- before it, a rule replacing it adopted, or the motion ending it
-- closed, so a rule adopted, ended or replaced on a day a choice is
-- proposed changes none proposed that day; none where none does. It runs
-- as its owner, so every reader of a choice reads the method its guards
-- count it by.
CREATE FUNCTION motion_proposal.in_force(circle text, day date) RETURNS SETOF motion_proposal.choices
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT x.* FROM motion_proposal.choices x
  LEFT JOIN policy.policy p ON p.id = x.policy
  LEFT JOIN policy.policy r ON r.replaces = p.id
  LEFT JOIN motion.docket e ON e.id = split_part(p.ended_by, '/', 1)
  WHERE x.circle = in_force.circle AND x."from" <= in_force.day AND x.adopted < in_force.day
    AND (p.ends IS NULL OR p.ends > in_force.day OR coalesce(r.adopted, e.closed, p.adopted) >= in_force.day)
  ORDER BY x."from" DESC, x.adopted DESC, x.policy DESC LIMIT 1;
END;

COMMENT ON FUNCTION motion_proposal.in_force(text, date) IS 'audience: shared by circle, day: the voting method and settings a circle''s choices are counted by, for whoever reads its choices';
REVOKE EXECUTE ON FUNCTION motion_proposal.in_force(text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION motion_proposal.in_force(text, date) TO cella_app, cella_guards;

-- The method a circle's choices proposed on a day are counted by: its
-- choice policy's, or plurality where none applies.
CREATE OR REPLACE FUNCTION motion_proposal.method_on(circle text, day date) RETURNS text
LANGUAGE sql STABLE
RETURN coalesce((SELECT c.method FROM motion_proposal.in_force(circle, day) c), 'plurality');

-- The voice credits each member spends on a quadratic choice: its
-- circle's policy's on the day it was proposed.
CREATE OR REPLACE FUNCTION motion_proposal.credits(ref text) RETURNS integer
LANGUAGE sql STABLE
RETURN (SELECT c.credits FROM motion.docket d CROSS JOIN LATERAL motion_proposal.in_force(d.circle, d.proposed) c WHERE d.id = ref);

-- Each guard's WHENs are motion-proposal's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly, and the guards it
-- lists sqlOnly whole; _tests/conformance.test.ts holds them equal.

-- motion-proposal:choices:adopt: the write copied the rule it names into
-- choices on the verdict date, as the rule marks them.
CREATE FUNCTION motion_proposal.copies(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.policy IS NULL THEN 'no choices copy ' || coalesce(x.policy, 'a rule')
    WHEN c.adopted IS DISTINCT FROM cella.verdict_date() OR p.applies IS DISTINCT FROM c."from" OR p.circle IS DISTINCT FROM c.circle
      OR c.method IS DISTINCT FROM btrim(motion_proposal.marked_by(c.policy) ->> 'choice_method')
      OR c.credits IS DISTINCT FROM CASE WHEN c.method = 'quadratic' THEN (motion_proposal.marked_by(c.policy) ->> 'choice_credits')::integer END
      THEN c.policy || ' is not copied as it marks its choices'
  END
  FROM (SELECT payload ->> 'policy' AS policy) x
  LEFT JOIN motion_proposal.choices c ON c.policy = x.policy
  LEFT JOIN policy.policy p ON p.id = c.policy;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion-proposal:choices:adopt', 'motion_proposal.copies(jsonb)', 'motion-proposal');

-- A rule's adoption copies the choices it marks, an effect citing it,
-- with the power a collective mandate of its circle grants adopting a
-- policy.
SELECT motion.register_cite('motion-proposal:choices:adopt', 'adopt-policy', 'motion-proposal');
SELECT cella.lets_follow('motion:policy:adopt', 'motion-proposal:choices:adopt', 'motion-proposal');

-- motion-proposal:choices:adopt: the choices the rule it names makes.
CREATE FUNCTION motion_proposal.fold_choices(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM motion_proposal.choices_from(entry -> 'payload' ->> 'policy');
END
$$;

SELECT cella.lets_fold('motion-proposal:choices:adopt', 1, 'motion_proposal.fold_choices(jsonb)', 'motion-proposal');

-- What a reader of a choice reads of its count: its rounds, its pairwise
-- table, what it chose or the options tied, and the proposal it adopts,
-- if any. A secret choice's is sealed, null, until its close. It runs as
-- its owner, since a member reads no other's secret ballot.
CREATE FUNCTION motion_proposal.count(ref text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT jsonb_build_object(
    'rounds', (SELECT coalesce(jsonb_agg(jsonb_build_object('round', r.round, 'option', r.option, 'value', r.value) ORDER BY r.round, r.option), '[]')
               FROM motion_proposal.rounds(d.id) r),
    'pairs', CASE WHEN c.mark = 'rank' THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('a', p.a, 'b', p.b, 'n', p.n) ORDER BY p.a, p.b), '[]')
                                             FROM motion_proposal.pairs(d.id) p) END,
    'chosen', o.chosen, 'tied', to_jsonb(o.tied), 'adopts', (SELECT a.proposal FROM motion_proposal.adopted(d.id) a))
  FROM motion.docket d
  JOIN motion_proposal.choice c ON c.motion = d.id
  CROSS JOIN LATERAL motion_proposal.outcome(d.id) o
  WHERE d.id = ref AND (d.closed IS NOT NULL OR NOT motion.secret(d.id))
    AND ((SELECT circle.whole()) OR d.circle = ANY ((SELECT circle.reads('{motion}'))::text[]));
END;

COMMENT ON FUNCTION motion_proposal.count(text) IS 'audience: shared by ref: a choice''s count, for whoever reads the motion';
REVOKE EXECUTE ON FUNCTION motion_proposal.count(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION motion_proposal.count(text) TO cella_app;
