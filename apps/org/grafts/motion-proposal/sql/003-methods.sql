-- The ranked ballot of instant-runoff and Schulze, the graded ballot of
-- majority judgment, and the quadratic ballot, its votes paid for in
-- voice credits.
INSERT INTO motion_proposal.method (id, label, mark, n) VALUES
  ('instant-runoff', 'Instant-runoff', 'rank', 5),
  ('schulze', 'Schulze', 'rank', 6),
  ('majority-judgment', 'Majority judgment', 'grade', 7),
  ('quadratic', 'Quadratic', 'votes', 8);

-- Instant-runoff: each round, each ballot counts for the option it ranks
-- highest among those left, an exhausted one for none. An option with
-- more than half of those counting wins, its round the last; otherwise
-- every option with the fewest goes, all of them where several tie for
-- fewest, unless none would be left, when those left are tied.
CREATE FUNCTION motion_proposal.runoff(ref text) RETURNS TABLE (round integer, option text, value numeric)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  left_ text[] := ARRAY(SELECT o.option FROM motion_proposal.option o WHERE o.motion = ref ORDER BY o.option);
  opts text[];
  ns numeric[];
  k integer := 0;
BEGIN
  LOOP
    k := k + 1;
    SELECT array_agg(c.o ORDER BY c.o), array_agg(c.n ORDER BY c.o) INTO opts, ns
    FROM (
      SELECT l.o, count(f.member)::numeric AS n
      FROM unnest(left_) l(o)
      LEFT JOIN (
        SELECT DISTINCT ON (p.member) p.member, p.option
        FROM motion_proposal.preferences(ref) p
        WHERE p.option = ANY (left_) AND p.value > 0
        ORDER BY p.member, p.value DESC
      ) f ON f.option = l.o
      GROUP BY l.o
    ) c;
    RETURN QUERY SELECT k, x.o, x.n FROM unnest(opts, ns) x(o, n);
    IF (SELECT max(x) * 2 > sum(x) FROM unnest(ns) x) OR (SELECT min(x) = max(x) FROM unnest(ns) x) THEN
      RETURN;
    END IF;
    left_ := ARRAY(SELECT x.o FROM unnest(opts, ns) x(o, n) WHERE x.n > (SELECT min(y) FROM unnest(ns) y) ORDER BY x.o);
  END LOOP;
END
$$;

-- For each ordered pair of a choice's options, the counting ballots
-- preferring the first to the second: Schulze's pairwise table.
CREATE FUNCTION motion_proposal.pairs(ref text) RETURNS TABLE (a text, b text, n integer)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.option, y.option, count(*) FILTER (WHERE x.value > y.value)::integer
  FROM motion_proposal.preferences(ref) x
  JOIN motion_proposal.preferences(ref) y ON y.member = x.member AND y.option <> x.option
  GROUP BY x.option, y.option;
END;

-- Schulze: a link from one option to another where more ballots prefer
-- it than the other, as strong as those that do; a path as strong as its
-- weakest link; and the strongest path between each two, by widest
-- paths. An option is chosen where no other has a stronger path to it
-- than it has back; its value, in one round, is how many do, negated, so
-- the chosen read 0.
CREATE FUNCTION motion_proposal.schulze(ref text) RETURNS TABLE (round integer, option text, value numeric)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  o text[] := ARRAY(SELECT x.option FROM motion_proposal.option x WHERE x.motion = ref ORDER BY x.option);
  n integer := coalesce(array_length(o, 1), 0);
  d integer[];
  p integer[];
  r record;
BEGIN
  IF n = 0 OR NOT EXISTS (SELECT FROM motion_proposal.ballots(ref)) THEN
    RETURN;
  END IF;
  d := array_fill(0, ARRAY[n, n]);
  FOR r IN SELECT * FROM motion_proposal.pairs(ref) LOOP
    d[array_position(o, r.a)][array_position(o, r.b)] := r.n;
  END LOOP;
  p := array_fill(0, ARRAY[n, n]);
  FOR i IN 1..n LOOP
    FOR j IN 1..n LOOP
      IF i <> j AND d[i][j] > d[j][i] THEN
        p[i][j] := d[i][j];
      END IF;
    END LOOP;
  END LOOP;
  FOR i IN 1..n LOOP
    FOR j IN 1..n LOOP
      IF i <> j THEN
        FOR k IN 1..n LOOP
          IF i <> k AND j <> k THEN
            p[j][k] := greatest(p[j][k], least(p[j][i], p[i][k]));
          END IF;
        END LOOP;
      END IF;
    END LOOP;
  END LOOP;
  FOR i IN 1..n LOOP
    round := 1;
    option := o[i];
    value := -(SELECT count(*) FROM generate_series(1, n) j WHERE j <> i AND p[j][i] > p[i][j]);
    RETURN NEXT;
  END LOOP;
END
$$;

-- Majority judgment: each option's median grade, the lower of the two
-- middle ones for an even count. Where several share the highest, one
-- grade of that median is taken from each of them and their medians read
-- again, the next round, until one is highest, or their grades run out
-- and they are tied.
CREATE FUNCTION motion_proposal.judgment(ref text) RETURNS TABLE (round integer, option text, value numeric)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  opts text[];
  grades jsonb;
  best integer;
  k integer := 0;
  g integer[];
  m integer;
BEGIN
  SELECT array_agg(x.option ORDER BY x.option), jsonb_object_agg(x.option, x.gs) INTO opts, grades
  FROM (SELECT p.option, jsonb_agg(p.value ORDER BY p.value) AS gs FROM motion_proposal.preferences(ref) p GROUP BY p.option) x;
  IF opts IS NULL THEN
    RETURN;
  END IF;
  LOOP
    k := k + 1;
    best := NULL;
    FOR i IN 1..array_length(opts, 1) LOOP
      g := ARRAY(SELECT jsonb_array_elements_text(grades -> opts[i])::integer);
      m := g[(array_length(g, 1) + 1) / 2];
      round := k;
      option := opts[i];
      value := m;
      RETURN NEXT;
      best := greatest(best, m);
    END LOOP;
    opts := ARRAY(
      SELECT x FROM unnest(opts) x
      WHERE (SELECT y[(array_length(y, 1) + 1) / 2] FROM (SELECT ARRAY(SELECT jsonb_array_elements_text(grades -> x)::integer) AS y) z) = best
      ORDER BY x
    );
    IF array_length(opts, 1) = 1 THEN
      RETURN;
    END IF;
    FOR i IN 1..array_length(opts, 1) LOOP
      g := ARRAY(SELECT jsonb_array_elements_text(grades -> opts[i])::integer);
      g := g[1:array_position(g, best) - 1] || g[array_position(g, best) + 1:];
      IF coalesce(array_length(g, 1), 0) = 0 THEN
        RETURN;
      END IF;
      grades := jsonb_set(grades, ARRAY[opts[i]], to_jsonb(g));
    END LOOP;
  END LOOP;
END
$$;

-- The voice credits each member spends on a quadratic choice.
CREATE FUNCTION motion_proposal.credits(ref text) RETURNS integer
LANGUAGE sql STABLE
RETURN 100;

-- motion-proposal:ballot:cast: a quadratic ballot's votes cost their
-- squares, never more than the voice credits each member has.
CREATE FUNCTION motion_proposal.spends(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'these votes cost ' || s.cost || ' voice credits, and each member has ' || motion_proposal.credits(c.motion) || ' on ' || c.motion
      || ': give fewer votes'
  FROM motion_proposal.ballot b
  JOIN motion_proposal.choice c ON c.motion = b.motion AND c.mark = 'votes'
  CROSS JOIN LATERAL (
    SELECT coalesce(sum(e.value::integer ^ 2), 0)::integer AS cost FROM jsonb_each_text(b.marks::jsonb) e WHERE e.value ~ '^[0-9]+$'
  ) s
  WHERE b.receipt = (payload ->> 'receipt')::bigint AND b.marks <> 'redacted' AND s.cost > motion_proposal.credits(c.motion);
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion-proposal:ballot:cast', 'motion_proposal.spends(jsonb)', 'motion-proposal');
