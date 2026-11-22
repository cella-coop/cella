-- A choice policy, a rule its circle adopts by motion, its values named
-- for this graft and copied here as it is adopted: the methods its
-- choices may take, its default, and the voice credits each member
-- spends on a quadratic one. A circle's choices are held to the rule
-- that applies latest there on the day a motion is proposed.
CREATE TABLE motion_proposal.choices (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  -- The rule they copy, `m-2026-013/1`, by its id in the policy register.
  policy text PRIMARY KEY,
  "from" date NOT NULL,
  methods text[] NOT NULL CHECK (cardinality(methods) > 0),
  "default" text NOT NULL CHECK ("default" = ANY (methods)),
  credits integer CHECK (credits > 0),
  adopted date NOT NULL,
  CHECK (credits IS NOT NULL OR NOT 'quadratic' = ANY (methods))
);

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

-- The methods a rule's `choice_methods` names, separated by commas.
CREATE FUNCTION motion_proposal.named(literal text) RETURNS text[]
LANGUAGE sql IMMUTABLE
RETURN ARRAY(SELECT btrim(m) FROM unnest(string_to_array(literal, ',')) m WHERE btrim(m) <> '');

-- What is wrong with the choices a rule's values would make, or null: it
-- marks the methods, each one a choice takes, and its default among
-- them; and voice credits, a whole number, where it allows quadratic.
CREATE FUNCTION motion_proposal.choices_flaw(marked jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.other IS NOT NULL THEN 'a choice policy marks choice_methods, choice_default and choice_credits, not ' || x.other
    WHEN cardinality(x.methods) = 0 THEN 'a choice policy marks choice_methods, the methods its choices may take'
    WHEN x.unknown IS NOT NULL
      THEN x.unknown || ' is no voting method: choose among ' || (SELECT string_agg(m.id, ', ' ORDER BY m.n) FROM motion_proposal.method m)
    WHEN NOT coalesce(marked ->> 'choice_default', '') = ANY (x.methods)
      THEN 'choice_default is one of the methods it allows, ' || array_to_string(x.methods, ', ') || ', not ' || coalesce(marked ->> 'choice_default', 'none')
    WHEN 'quadratic' = ANY (x.methods) AND coalesce(marked ->> 'choice_credits', '') !~ '^[1-9][0-9]*$'
      THEN 'a choice policy allowing quadratic marks choice_credits, the voice credits each member spends, a whole number'
  END
  FROM (
    SELECT motion_proposal.named(coalesce(marked ->> 'choice_methods', '')) AS methods,
           (SELECT k FROM jsonb_object_keys(coalesce(marked, '{}')) k
            WHERE k LIKE 'choice\_%' AND k NOT IN ('choice_methods', 'choice_default', 'choice_credits') ORDER BY k LIMIT 1) AS other,
           (SELECT m FROM unnest(motion_proposal.named(coalesce(marked ->> 'choice_methods', ''))) m
            WHERE m NOT IN (SELECT id FROM motion_proposal.method) LIMIT 1) AS unknown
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
  INSERT INTO motion_proposal.choices (circle, policy, "from", methods, "default", credits, adopted)
  SELECT p.circle, p.id, p.applies, motion_proposal.named(marked ->> 'choice_methods'), marked ->> 'choice_default',
         CASE WHEN 'quadratic' = ANY (motion_proposal.named(marked ->> 'choice_methods')) THEN (marked ->> 'choice_credits')::integer END, p.adopted
  FROM policy.policy p WHERE p.id = ref;
  RETURN ref;
END
$$;

-- What a circle's choices may take on a day: the methods, the default
-- and the voice credits of the choice policy applying there latest, on
-- the day or before; plurality alone where none does.
CREATE FUNCTION motion_proposal.allowed(circle text, day date, OUT methods text[], OUT "default" text, OUT credits integer)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(c.methods, '{plurality}'), coalesce(c."default", 'plurality'), c.credits
  FROM (SELECT 1) one
  LEFT JOIN LATERAL (
    SELECT * FROM motion_proposal.choices x
    WHERE x.circle = allowed.circle AND x."from" <= allowed.day
    ORDER BY x."from" DESC, x.adopted DESC, x.policy DESC LIMIT 1
  ) c ON true;
END;

-- The voice credits each member spends on a quadratic choice: its
-- circle's policy's on the day it was proposed.
CREATE OR REPLACE FUNCTION motion_proposal.credits(ref text) RETURNS integer
LANGUAGE sql STABLE
RETURN (SELECT a.credits FROM motion.motion d CROSS JOIN LATERAL motion_proposal.allowed(d.circle, d.proposed) a WHERE d.id = ref);

-- motion:motion:propose, and every action that puts a motion: a choice's
-- method is one its circle's choice policy allows on the day it is
-- proposed.
CREATE FUNCTION motion_proposal.allows(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT c.method || ' is not a method ' || d.circle || '''s choices take on ' || d.proposed || ': choose one of ' || array_to_string(a.methods, ', ')
  FROM motion.motion d
  JOIN motion_proposal.choice c ON c.motion = d.id
  CROSS JOIN LATERAL motion_proposal.allowed(d.circle, d.proposed) a
  WHERE d.id = payload ->> 'motion' AND c.mark IS NOT NULL AND NOT c.method = ANY (a.methods);
END;

-- motion-proposal:choices:adopt: the write copied the rule it names into
-- choices on the verdict date, as the rule marks them.
CREATE FUNCTION motion_proposal.copies(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.policy IS NULL THEN 'no choices copy ' || coalesce(x.policy, 'a rule')
    WHEN c.adopted IS DISTINCT FROM cella.verdict_date() OR p.applies IS DISTINCT FROM c."from" OR p.circle IS DISTINCT FROM c.circle
      OR c.methods IS DISTINCT FROM motion_proposal.named(motion_proposal.marked_by(c.policy) ->> 'choice_methods')
      OR c."default" IS DISTINCT FROM motion_proposal.marked_by(c.policy) ->> 'choice_default'
      THEN c.policy || ' is not copied as it marks its choices'
  END
  FROM (SELECT payload ->> 'policy' AS policy) x
  LEFT JOIN motion_proposal.choices c ON c.policy = x.policy
  LEFT JOIN policy.policy p ON p.id = c.policy;
END;

SELECT motion.register_ask_guard('motion_proposal.allows(jsonb)', 'motion-proposal');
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
  FROM motion.motion d
  JOIN motion_proposal.choice c ON c.motion = d.id
  CROSS JOIN LATERAL motion_proposal.outcome(d.id) o
  WHERE d.id = ref AND (d.closed IS NOT NULL OR NOT motion.secret(d.id))
    AND ((SELECT circle.whole()) OR d.circle = ANY ((SELECT circle.reads('{motion}'))::text[]));
END;

COMMENT ON FUNCTION motion_proposal.count(text) IS 'audience: shared by ref: a choice''s count, for whoever reads the motion';
REVOKE EXECUTE ON FUNCTION motion_proposal.count(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION motion_proposal.count(text) TO cella_app;
