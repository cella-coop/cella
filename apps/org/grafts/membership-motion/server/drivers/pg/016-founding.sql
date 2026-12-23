-- The founders of a coop founded by a motion: the members whose
-- membership began by the day it closed; whether each sat in its circle
-- with a vote that day, a seat counting then and, where its procedure
-- has roles that vote, holding one (`motion.votes`); and whether each gave it a
-- stance before its cutoff.
CREATE FUNCTION membership_motion.founders(ref text) RETURNS TABLE (member text, seated boolean, decided boolean)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT b.address,
    circle_person.sits_in(b.address, d.circle, d.closed) AND EXISTS (
      SELECT FROM circle.seat s
      JOIN motion.followed p ON p.id = d.procedure
      WHERE s.circle = d.circle AND s.member = b.address
        AND (s.since IS NULL OR s.since <= d.closed)
        AND (s.until IS NULL OR s.until > d.closed)
        AND motion.votes(p.id, s.role)
    ),
    EXISTS (
      SELECT FROM motion.votes v
      WHERE v.motion = d.id AND v.member = b.address AND v.receipt < d.cutoff AND v.stance <> 'redacted'
    )
  FROM motion.docket d
  JOIN membership.roster b ON b.since <= d.closed AND b.status <> 'invited'
  WHERE d.id = ref AND d.closed IS NOT NULL;
END;

-- Each guard's WHENs are membership-motion's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly, and the guards it
-- lists sqlOnly whole; _tests/conformance.test.ts holds them equal. A
-- write citing a motion that has not carried is the motion feat's to
-- refuse, so each WHEN of such a guard holds only where it has.

-- membership-motion:scope:found — the founding, the log's first
-- entry, its check `first`: refused once the log holds any, so a coop is
-- founded once. It names the legal form the coop chose, one cella
-- offers, and the template it started from, if any, is of that form;
-- its policies take that form's defaults and no other form's,
-- at least one of them. Once its state is written, the coop can decide:
-- one assembly, deciding by a procedure a policy in force there makes,
-- never only one every scope starts with. It names its founding motion,
-- the root's, closed, carried by its procedure as its roll counts it, and
-- the one that adopted every policy taking a default; its founders, the
-- members whose membership began by the day it closed, each sit in the
-- root with a vote that day and gave a stance on it; and the founder who
-- signs it sits there with a vote, their seat counting on the verdict
-- date and, where the procedure names the roles that vote, in one of
-- them. A refusal names no one, and a founding refused leaves the log
-- empty.
CREATE FUNCTION membership_motion.founds(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.n > 0 THEN 'a coop is founded once, as its log''s first entry; the log holds ' || coalesce(x.n::text, 'none') || ' already. Found it on an empty log.'
    WHEN f.id IS NULL THEN 'the founding names ' || coalesce(x.form::text, 'none') || ', no legal form cella offers. Found it as a form cella offers.'
    WHEN x.started IS NOT NULL AND x.started IS DISTINCT FROM f.id THEN 'the founding is of ' || coalesce(f.id::text, 'none') || ', but the template it started from is of ' || coalesce(x.started::text, 'none') || '. Found it from a template of the form founded.'
    WHEN EXISTS (SELECT FROM policy.policy p JOIN policy.default d ON d.id = p.takes WHERE d.form <> f.id)
      THEN 'a policy takes the default of another form than ' || coalesce(f.id::text, 'none') || '. Take the defaults of the form founded.'
    WHEN NOT EXISTS (SELECT FROM policy.policy p JOIN policy.default d ON d.id = p.takes WHERE d.form = f.id)
      THEN 'no policy takes one of the defaults of ' || coalesce(f.id::text, 'none') || '. Take its defaults.'
    WHEN x.roots <> 1 THEN 'a coop is founded with one assembly; this founding makes ' || coalesce(x.roots::text, 'none') || '. Make one assembly.'
    WHEN NOT EXISTS (
      SELECT FROM motion.followed p
      JOIN policy.in_force(r.id, cella.verdict_date()) i ON i.id = p.policy AND i.kind = 'procedure'
      WHERE p.id = r.procedure
    ) THEN 'the root, ' || coalesce(r.id::text, 'none') || ', decides by ' || coalesce(r.procedure::text, 'none') || ', which no policy in force there makes. Found it with the procedure its root decides by.'
    WHEN x.motion IS NULL
      THEN 'the founding names no founding motion. Name the motion of ' || coalesce(r.id::text, 'none') || ' that adopted the form''s defaults.'
    WHEN m.id IS NULL
      THEN 'the founding names ' || coalesce(x.motion::text, 'none') || ', which is no motion. Name the motion of ' || coalesce(r.id::text, 'none') || ' that adopted the form''s defaults.'
    WHEN m.circle <> r.id
      THEN 'motion ' || coalesce(m.id::text, 'none') || ' is a motion of ' || coalesce(m.circle::text, 'none') || ', not of ' || coalesce(r.id::text, 'none') || ': a coop is founded by a motion of its root. Name a motion of the assembly.'
    WHEN m.closed IS NULL
      THEN 'motion ' || coalesce(m.id::text, 'none') || ' is not closed: a coop is founded by a motion its founders closed. Close the founding motion first.'
    WHEN NOT coalesce(motion.passes(m.id), false)
      THEN 'motion ' || coalesce(m.id::text, 'none') || ' is not carried by ' || coalesce(m.procedure::text, 'none') || ' as its roll counts it: a coop is founded by a motion its founders carried. Carry the founding motion.'
    WHEN EXISTS (SELECT FROM policy.policy p WHERE p.takes IS NOT NULL AND p.motion <> m.id)
      THEN coalesce(((SELECT p.id || ' takes ' || p.takes || ' but was adopted by ' || p.motion FROM policy.policy p WHERE p.takes IS NOT NULL AND p.motion <> m.id ORDER BY p.id LIMIT 1))::text, 'none') || ', not ' || coalesce(m.id::text, 'none') || ': the founding motion adopts every policy taking a default of the form. Adopt them all by it.'
    WHEN NOT EXISTS (SELECT FROM membership_motion.founders(m.id))
      THEN 'motion ' || coalesce(m.id::text, 'none') || ' closed on ' || coalesce(m.closed::text, 'none') || ' with no founder, a member whose membership began by then. Found it with members by the day it closes.'
    WHEN EXISTS (SELECT FROM membership_motion.founders(m.id) o WHERE NOT o.seated)
      THEN coalesce(((SELECT count(*) FROM membership_motion.founders(m.id) o WHERE NOT o.seated))::text, 'none') || ' of the ' || coalesce(((SELECT count(*) FROM membership_motion.founders(m.id) o))::text, 'none') || ' founders had no seat with a vote in ' || coalesce(r.id::text, 'none') || ' on ' || coalesce(m.closed::text, 'none') || '. Seat every founder in the root, in a role that votes by ' || coalesce(m.procedure::text, 'none') || '.'
    WHEN EXISTS (SELECT FROM membership_motion.founders(m.id) o WHERE NOT o.decided)
      THEN coalesce(((SELECT count(*) FROM membership_motion.founders(m.id) o WHERE NOT o.decided))::text, 'none') || ' of the ' || coalesce(((SELECT count(*) FROM membership_motion.founders(m.id) o))::text, 'none') || ' founders gave no stance on motion ' || coalesce(m.id::text, 'none') || '. Have each founder decide it before it closes.'
    WHEN NOT EXISTS (SELECT FROM membership_motion.founders(m.id) o WHERE o.member = cella.actor())
      THEN 'the founding''s signer is none of its founders, the members by ' || coalesce(m.closed::text, 'none') || '. Sign it as a founder.'
    WHEN NOT circle_person.sits_in(cella.actor(), r.id, cella.verdict_date())
      THEN 'the founding''s signer does not sit in ' || coalesce(r.id::text, 'none') || '. Sign it as a founder seated there.'
    WHEN NOT EXISTS (
      SELECT FROM circle.seat s
      JOIN motion.followed p ON p.id = r.procedure
      WHERE s.circle = r.id AND s.member = cella.actor()
        AND (s.since IS NULL OR s.since <= cella.verdict_date())
        AND (s.until IS NULL OR s.until > cella.verdict_date())
        AND motion.votes(p.id, s.role)
    ) THEN 'the founding''s signer has no vote in ' || coalesce(r.id::text, 'none') || '. Sign it as a founder seated in a role that votes by ' || coalesce(r.procedure::text, 'none') || '.'
  END
  FROM (
    SELECT payload ->> 'form' AS form, payload #>> '{template,parameters,form}' AS started,
           nullif(payload ->> 'motion', '') AS motion,
           coalesce((SELECT h.n FROM cella.head h), 0) AS n,
           (SELECT count(*) FROM circle.circle c WHERE c.assembly) AS roots
  ) x
  LEFT JOIN policy.form f ON f.id = x.form
  LEFT JOIN circle.circle r ON r.assembly AND x.roots = 1
  LEFT JOIN motion.docket m ON m.id = x.motion;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('membership-motion:scope:found', 'membership_motion.founds(jsonb)', 'membership-motion');
