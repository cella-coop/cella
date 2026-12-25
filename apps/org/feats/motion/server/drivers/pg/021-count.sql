-- The count of a motion of two or more options (index.md, "The count"):
-- by its procedure's ranked method, Ranked Pairs or instant runoff, over
-- the ballots that count, each option and none of these a candidate.
-- Nothing here reads randomness: the same ballots always count the same.

-- A motion's candidates, in order: its options by their numbers, then
-- none of these.
CREATE FUNCTION motion.candidates(ref text) RETURNS text[]
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT array_append(ARRAY(SELECT o.n::text FROM motion.option o WHERE o.motion = ref ORDER BY o.n), 'none');
END;

-- Each ballot that counts, each candidate by the rank it gives.
CREATE FUNCTION motion.preferences(ref text) RETURNS TABLE (member text, candidate text, rank integer)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT b.member, e.key, e.value::integer
  FROM motion.ballots(ref) b
  CROSS JOIN LATERAL jsonb_each_text(b.ranks::jsonb) e;
END;

-- For each ordered pair of candidates, the ballots that count ranking the
-- first above the second: the head-to-head table.
CREATE FUNCTION motion.pairs(ref text) RETURNS TABLE (a text, b text, n integer)
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH p AS MATERIALIZED (SELECT * FROM motion.preferences(ref)),
  c AS (SELECT k FROM unnest(motion.candidates(ref)) k)
  SELECT x.k, y.k, count(*) FILTER (WHERE pa.rank < pb.rank)::integer
  FROM c x
  CROSS JOIN c y
  LEFT JOIN p pa ON pa.candidate = x.k
  LEFT JOIN p pb ON pb.candidate = y.k AND pb.member = pa.member
  WHERE x.k <> y.k
  GROUP BY x.k, y.k;
END;

-- Whether the locked pairs, each 'a>b', lead from one candidate to
-- another: locking a pair from b to a would close a cycle.
CREATE FUNCTION motion.leads(locked text[], src text, dst text) RETURNS boolean
LANGUAGE sql IMMUTABLE
BEGIN ATOMIC
  WITH RECURSIVE r(k) AS (
    SELECT src
    UNION
    SELECT split_part(e, '>', 2) FROM r JOIN unnest(locked) e ON split_part(e, '>', 1) = r.k
  )
  SELECT EXISTS (SELECT FROM r WHERE r.k = dst);
END;

-- Ranked Pairs' locking, from the pairs already locked on: `groups` holds
-- the pairs still to take, each 'a>b', one group per margin, largest
-- first. A group's pairs that close no cycle are locked together where
-- every order of them locks the same, that is where all of them together
-- close none; otherwise the count follows every order, each of the
-- group's pairs taken next in turn. One row per order's end: the
-- candidates no locked pair beats, `chosen`, and the pairs locked.
CREATE FUNCTION motion.settle(candidates text[], locked text[], groups jsonb) RETURNS SETOF jsonb
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  free text[];
  joint text[] := locked;
  whole boolean := true;
  p text;
BEGIN
  IF jsonb_array_length(groups) = 0 THEN
    RETURN NEXT jsonb_build_object(
      'chosen', to_jsonb(ARRAY(SELECT c FROM unnest(candidates) c WHERE NOT EXISTS (SELECT FROM unnest(locked) e WHERE split_part(e, '>', 2) = c))),
      'locked', to_jsonb(locked));
    RETURN;
  END IF;
  free := ARRAY(SELECT x FROM jsonb_array_elements_text(groups -> 0) x
                WHERE NOT motion.leads(locked, split_part(x, '>', 2), split_part(x, '>', 1)));
  FOREACH p IN ARRAY free LOOP
    IF motion.leads(joint, split_part(p, '>', 2), split_part(p, '>', 1)) THEN
      whole := false;
      EXIT;
    END IF;
    joint := joint || p;
  END LOOP;
  IF whole THEN
    RETURN QUERY SELECT * FROM motion.settle(candidates, joint, groups - 0);
    RETURN;
  END IF;
  FOREACH p IN ARRAY free LOOP
    RETURN QUERY SELECT * FROM motion.settle(candidates, locked || p, jsonb_set(groups, '{0}', to_jsonb(array_remove(free, p))));
  END LOOP;
END
$$;

-- Ranked Pairs: the head-to-head table, each ordered pair with the
-- ballots ranking its first above its second, whether it won, and, where
-- it won, whether it was locked in every order (true), in none (false)
-- or as the order falls (null); and the candidates chosen, one where
-- every order chooses it, else every one some order chooses, or every
-- one no locked pair beats.
CREATE FUNCTION motion.ranked_pairs(ref text, OUT pairs jsonb, OUT chosen text[])
LANGUAGE plpgsql STABLE AS $$
DECLARE
  cands text[] := motion.candidates(ref);
  ps jsonb;
  groups jsonb;
  ends jsonb[];
BEGIN
  SELECT coalesce(jsonb_agg(jsonb_build_object('a', x.a, 'b', x.b, 'n', x.n, 'against', y.n)), '[]') INTO ps
  FROM motion.pairs(ref) x JOIN motion.pairs(ref) y ON y.a = x.b AND y.b = x.a;
  SELECT coalesce(jsonb_agg(g.pairs ORDER BY g.margin DESC), '[]') INTO groups
  FROM (
    SELECT (e ->> 'n')::integer - (e ->> 'against')::integer AS margin,
           jsonb_agg((e ->> 'a') || '>' || (e ->> 'b') ORDER BY array_position(cands, e ->> 'a'), array_position(cands, e ->> 'b')) AS pairs
    FROM jsonb_array_elements(ps) e
    WHERE (e ->> 'n')::integer > (e ->> 'against')::integer
    GROUP BY 1
  ) g;
  ends := ARRAY(SELECT motion.settle(cands, '{}', groups));
  chosen := ARRAY(
    SELECT c FROM (SELECT DISTINCT jsonb_array_elements_text(x -> 'chosen') AS c FROM unnest(ends) x) w
    ORDER BY array_position(cands, w.c));
  SELECT jsonb_agg(jsonb_build_object(
           'a', e ->> 'a', 'b', e ->> 'b', 'n', (e ->> 'n')::integer,
           'won', (e ->> 'n')::integer > (e ->> 'against')::integer,
           'locked', CASE
             WHEN (e ->> 'n')::integer <= (e ->> 'against')::integer THEN NULL
             WHEN l.k = cardinality(ends) THEN true
             WHEN l.k = 0 THEN false
           END)
         ORDER BY array_position(cands, e ->> 'a'), array_position(cands, e ->> 'b')) INTO pairs
  FROM jsonb_array_elements(ps) e
  CROSS JOIN LATERAL (
    SELECT count(*) FILTER (WHERE x -> 'locked' ? ((e ->> 'a') || '>' || (e ->> 'b'))) AS k FROM unnest(ends) x
  ) l;
END
$$;

-- Instant runoff: round by round, each ballot counts for the candidate it
-- ranks highest among those left. One counted on more than half wins,
-- its round the last; otherwise every candidate with the fewest goes,
-- unless none would be left, when those left are tied.
CREATE FUNCTION motion.runoff(ref text) RETURNS TABLE (round integer, candidate text, n integer, gone boolean)
LANGUAGE plpgsql STABLE AS $$
#variable_conflict use_column
DECLARE
  cands text[] := motion.candidates(ref);
  ballots jsonb[] := ARRAY(SELECT b.ranks::jsonb FROM motion.ballots(ref) b);
  left_ text[] := cands;
  cs text[];
  ns integer[];
  low integer;
  k integer := 0;
BEGIN
  LOOP
    k := k + 1;
    SELECT array_agg(l.c ORDER BY array_position(cands, l.c)), array_agg(coalesce(t.v, 0) ORDER BY array_position(cands, l.c)) INTO cs, ns
    FROM unnest(left_) l(c)
    LEFT JOIN (
      SELECT f.top, count(*)::integer AS v
      FROM unnest(ballots) r(ranks)
      CROSS JOIN LATERAL (
        SELECT e.key AS top FROM jsonb_each_text(r.ranks) e WHERE e.key = ANY (left_) ORDER BY e.value::integer LIMIT 1
      ) f
      GROUP BY f.top
    ) t ON t.top = l.c;
    low := (SELECT min(x) FROM unnest(ns) x);
    IF (SELECT max(x) * 2 > sum(x) FROM unnest(ns) x) OR (SELECT min(x) = max(x) FROM unnest(ns) x) THEN
      RETURN QUERY SELECT k, x.c, x.v, false FROM unnest(cs, ns) x(c, v);
      RETURN;
    END IF;
    RETURN QUERY SELECT k, x.c, x.v, x.v = low FROM unnest(cs, ns) x(c, v);
    left_ := ARRAY(SELECT x.c FROM unnest(cs, ns) x(c, v) WHERE x.v > low);
  END LOOP;
END
$$;

-- What a motion of two or more options counts, by its procedure's ranked
-- method: the method; its rows, Ranked Pairs' head-to-head table or
-- instant runoff's rounds; the candidate chosen, or the tied; and its
-- outcome: `carried`, an option chosen that holds, head to head against
-- none of these, its procedure's share of the ballots, more than half
-- where it names none, or under consent any option chosen;
-- `not-carried`, an option chosen short of it; `none`, none of these
-- chosen; `tied`; or null where no ballot counts. Nothing for a motion of
-- fewer options.
CREATE FUNCTION motion.option_count(ref text, OUT method text, OUT rows jsonb, OUT chosen text, OUT tied text[], OUT outcome text)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  d record;
  won text[];
  f integer;
  a integer;
BEGIN
  SELECT m.id, m.method AS rule, p.ranked, p.share_num, p.share_den INTO d
  FROM motion.motion m JOIN motion.procedure p ON p.id = m.procedure
  WHERE m.id = ref AND (SELECT count(*) FROM motion.option o WHERE o.motion = m.id) > 1;
  IF d.id IS NULL THEN
    RETURN;
  END IF;
  method := d.ranked;
  IF d.ranked = 'instant-runoff' THEN
    SELECT jsonb_agg(jsonb_build_object('round', r.round, 'candidate', r.candidate, 'n', r.n, 'gone', r.gone) ORDER BY r.round, array_position(motion.candidates(ref), r.candidate)),
           (SELECT array_agg(l ->> 'candidate' ORDER BY array_position(motion.candidates(ref), l ->> 'candidate')) FROM jsonb_array_elements(jsonb_agg(to_jsonb(r))) l
            WHERE (l ->> 'round')::integer = max(r.round)
              AND (l ->> 'n')::integer = (SELECT max((y ->> 'n')::integer) FROM jsonb_array_elements(jsonb_agg(to_jsonb(r))) y WHERE (y ->> 'round')::integer = max(r.round)))
      INTO rows, won
    FROM motion.runoff(ref) r;
  ELSE
    SELECT x.pairs, x.chosen INTO rows, won FROM motion.ranked_pairs(ref) x;
  END IF;
  IF NOT EXISTS (SELECT FROM motion.ballots(ref)) THEN
    RETURN;
  END IF;
  IF cardinality(won) <> 1 THEN
    tied := won;
    outcome := 'tied';
    RETURN;
  END IF;
  chosen := won[1];
  IF chosen = 'none' THEN
    outcome := 'none';
    RETURN;
  END IF;
  SELECT count(*) FILTER (WHERE x.rank < y.rank), count(*) FILTER (WHERE x.rank > y.rank) INTO f, a
  FROM motion.preferences(ref) x
  JOIN motion.preferences(ref) y ON y.member = x.member AND y.candidate = 'none'
  WHERE x.candidate = chosen;
  outcome := CASE
    WHEN d.rule = 'consent' THEN 'carried'
    WHEN d.share_num IS NULL AND f > a THEN 'carried'
    WHEN d.share_num IS NOT NULL AND f + a > 0 AND f * d.share_den >= d.share_num * (f + a) THEN 'carried'
    ELSE 'not-carried'
  END;
END
$$;

-- What a reader of the motion reads of its count: `motion.option_count`'s,
-- sealed on a secret ballot, every field null, until its close. It runs
-- as its owner, since a member reads no other's secret ballot.
CREATE FUNCTION motion.option_tally(ref text, OUT method text, OUT rows jsonb, OUT chosen text, OUT tied text[], OUT outcome text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT c.method, c.rows, c.chosen, c.tied, c.outcome
  FROM motion.motion d
  CROSS JOIN LATERAL motion.option_count(d.id) c
  WHERE d.id = ref AND (d.closed IS NOT NULL OR NOT motion.secret(d.id))
    AND ((SELECT circle.whole()) OR d.circle = ANY ((SELECT circle.reads('{motion}'))::text[]));
END;

COMMENT ON FUNCTION motion.option_tally(text) IS 'audience: shared by ref: a motion''s count of its options, for whoever reads the motion';
REVOKE EXECUTE ON FUNCTION motion.option_tally(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION motion.option_tally(text) TO cella_app;
