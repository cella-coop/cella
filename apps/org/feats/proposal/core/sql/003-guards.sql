-- Who changes a proposal: its authors, and, where a circle authors it
-- jointly, every person seated there on the day. Everyone else who may
-- discuss it in its circle reads it and comments on it.
CREATE FUNCTION proposal.authored(proposal text, person text, day date) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT EXISTS (SELECT FROM proposal.author a WHERE a.proposal = authored.proposal AND a.person = authored.person)
    OR coalesce((SELECT circle_person.sits_in(authored.person, p.joint, authored.day)
                 FROM proposal.proposal p WHERE p.id = authored.proposal AND p.joint IS NOT NULL), false);
END;

-- Why the actor may not change a proposal, or nothing: they are none of
-- its authors, nor seated in the circle that authors it jointly. It names
-- no one, and says what would let them.
CREATE FUNCTION proposal.author_flaw(proposal text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'only the authors of ' || p.id || coalesce(', and those seated in ' || p.joint || ', which authors it jointly,', '')
      || ' change it: one of them may add you as an author'
  FROM proposal.proposal p
  WHERE p.id = author_flaw.proposal AND NOT proposal.authored(p.id, cella.actor(), cella.verdict_date());
END;

-- Why a proposal takes no more changes, or nothing: an adopted or a
-- withdrawn proposal is final, and what would take it further is a new
-- one.
CREATE FUNCTION proposal.final_flaw(proposal text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT p.id || CASE p.state
      WHEN 'adopted' THEN ' was adopted by ' || p.motion || ' at ' || p.id || '@' || p.adopted || ' on ' || p.ended
      ELSE ' was withdrawn on ' || p.ended
    END || ': its text is final, and a new proposal takes it further'
  FROM proposal.proposal p
  WHERE p.id = final_flaw.proposal AND p.state IN ('adopted', 'withdrawn');
END;

-- Each guard's WHENs are proposal's rules, core/ts/shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly;
-- core/ts/_tests/conformance.test.ts holds them equal.

-- proposal:proposal:draft: the proposal its payload names was drafted on
-- the verdict date, its drafter its first author, in the circle and
-- authored jointly by the circle the payload names, if any: a circle, in
-- which the drafter is seated that day.
CREATE FUNCTION proposal.drafts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.id IS NULL THEN 'no proposal ' || coalesce(x.proposal, 'is named')
    WHEN p.state <> 'draft' OR p.created <> cella.verdict_date()
      OR p.circle IS DISTINCT FROM x.circle OR p.joint IS DISTINCT FROM x.joint
      OR a.person IS NULL
      THEN p.id || ' was drafted otherwise than its payload names'
    WHEN p.joint IS NOT NULL AND c.id IS NULL
      THEN p.joint || ' is a role, and a proposal is authored jointly by a circle: name its circle, or none'
    WHEN p.joint IS NOT NULL AND NOT circle_person.sits_in(cella.actor(), p.joint, cella.verdict_date())
      THEN 'a proposal ' || p.joint || ' authors jointly is drafted by one of its seats, and the drafter holds none there on '
        || cella.verdict_date() || ': draft it as its authors alone, or ask someone seated in ' || p.joint
  END
  FROM (SELECT payload ->> 'proposal' AS proposal, payload ->> 'circle' AS circle, payload ->> 'joint' AS joint) x
  LEFT JOIN proposal.proposal p ON p.id = x.proposal
  LEFT JOIN proposal.author a ON a.proposal = p.id AND a.person = cella.actor()
  LEFT JOIN circle.circle c ON c.id = p.joint;
END;

-- proposal:body:save: an author saves the body of a proposal still in
-- the making, and every person its entry names as a contributor since the
-- last save is an author too, so only its authors write its text. That
-- the save merged the body it replaces, and that each contributor may
-- discuss it, are the body's own guards (`005-body.sql`).
CREATE FUNCTION proposal.edits(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.id IS NULL THEN 'no proposal ' || coalesce(x.proposal, 'is named')
    WHEN p.state IN ('adopted', 'withdrawn') THEN proposal.final_flaw(p.id)
    WHEN proposal.author_flaw(p.id) IS NOT NULL THEN proposal.author_flaw(p.id)
    WHEN EXISTS (
      SELECT FROM jsonb_array_elements_text(coalesce(x.contributors, '[]')) c
      WHERE NOT proposal.authored(p.id, c, cella.verdict_date())
    ) THEN 'a body''s save names a contributor who is no author of ' || p.id
      || ': an author adding them, or saving without their edits, would allow it'
  END
  FROM (SELECT payload ->> 'proposal' AS proposal, payload -> 'contributors' AS contributors) x
  LEFT JOIN proposal.proposal p ON p.id = x.proposal;
END;

-- proposal:proposal:revise: an author freezes a proposal's saved text as
-- its next revision, on the verdict date, as its payload names it by its
-- number and its hash; a proposal with no text yet, or whose text is the
-- last revision's, has none to save.
CREATE FUNCTION proposal.revises(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.id IS NULL THEN 'no proposal ' || coalesce(x.proposal, 'is named')
    WHEN p.state IN ('adopted', 'withdrawn') THEN proposal.final_flaw(p.id)
    WHEN proposal.author_flaw(p.id) IS NOT NULL THEN proposal.author_flaw(p.id)
    WHEN x.revision IS NULL THEN p.id || ' has no text yet: write it in its body before saving a revision'
    WHEN r.n IS NULL OR encode(r.hash, 'hex') IS DISTINCT FROM x.hash OR r.revised <> cella.verdict_date()
      THEN p.id || '@' || x.revision || ' was saved otherwise than its payload names'
    WHEN b.hash = r.hash
      THEN p.id || '@' || r.n || ' holds the text ' || p.id || '@' || b.n || ' holds: change its text before saving a revision'
  END
  FROM (SELECT payload ->> 'proposal' AS proposal, (payload ->> 'revision')::integer AS revision, payload ->> 'hash' AS hash) x
  LEFT JOIN proposal.proposal p ON p.id = x.proposal
  LEFT JOIN proposal.revision r ON r.proposal = p.id AND r.n = x.revision
  LEFT JOIN proposal.revision b ON b.proposal = p.id AND b.n = x.revision - 1;
END;

-- proposal:proposal:publish: an author opens a draft for discussion on
-- the verdict date, once it holds a revision a motion can weigh.
CREATE FUNCTION proposal.publishes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.id IS NULL THEN 'no proposal ' || coalesce(x.proposal, 'is named')
    WHEN proposal.author_flaw(p.id) IS NOT NULL THEN proposal.author_flaw(p.id)
    WHEN x.opened IS NULL AND p.state = 'open' THEN p.id || ' is open since ' || p.opened || ': it is published already'
    WHEN x.opened IS NULL THEN coalesce(proposal.final_flaw(p.id), p.id || ' was not published')
    WHEN (SELECT count(*) FROM proposal.revision r WHERE r.proposal = p.id) = 0
      THEN p.id || ' has no revision yet: save one of its text, which a motion can weigh, before publishing it'
    WHEN p.state <> 'open' OR p.opened <> cella.verdict_date() OR p.opened <> x.opened
      THEN p.id || ' was published otherwise than its payload names'
  END
  FROM (SELECT payload ->> 'proposal' AS proposal, (payload ->> 'opened')::date AS opened) x
  LEFT JOIN proposal.proposal p ON p.id = x.proposal;
END;

-- proposal:proposal:withdraw: an author withdraws a proposal not yet
-- adopted, on the verdict date. Whether a motion is weighing it is
-- motion-proposal's guard.
CREATE FUNCTION proposal.withdraws(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.id IS NULL THEN 'no proposal ' || coalesce(x.proposal, 'is named')
    WHEN proposal.author_flaw(p.id) IS NOT NULL THEN proposal.author_flaw(p.id)
    WHEN x.ended IS NULL AND p.state = 'adopted'
      THEN p.id || ' was adopted by ' || p.motion || ' on ' || p.ended || ', and an adopted proposal stands: a later motion may decide otherwise'
    WHEN x.ended IS NULL THEN coalesce(proposal.final_flaw(p.id), p.id || ' was not withdrawn')
    WHEN p.state <> 'withdrawn' OR p.ended <> cella.verdict_date() OR p.ended <> x.ended
      THEN p.id || ' was withdrawn otherwise than its payload names'
  END
  FROM (SELECT payload ->> 'proposal' AS proposal, (payload ->> 'ended')::date AS ended) x
  LEFT JOIN proposal.proposal p ON p.id = x.proposal;
END;

-- proposal:author:add: an author adds a person the coop knows as another
-- author of a proposal still in the making, on the verdict date.
CREATE FUNCTION proposal.adds(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.id IS NULL THEN 'no proposal ' || coalesce(x.proposal, 'is named')
    WHEN p.state IN ('adopted', 'withdrawn') THEN proposal.final_flaw(p.id)
    WHEN proposal.author_flaw(p.id) IS NOT NULL THEN proposal.author_flaw(p.id)
    WHEN q.address IS NULL
      THEN '@[' || coalesce(x.person, '') || '] names no one the coop knows: add someone the picker offers'
    WHEN x.joined IS NULL THEN 'the person named is an author of ' || p.id || ' already'
    WHEN a.joined IS DISTINCT FROM cella.verdict_date()
      THEN 'an author of ' || p.id || ' was added otherwise than its payload names'
  END
  FROM (SELECT payload ->> 'proposal' AS proposal, payload ->> 'person' AS person, (payload ->> 'joined')::date AS joined) x
  LEFT JOIN proposal.proposal p ON p.id = x.proposal
  LEFT JOIN person.person q ON q.address = x.person
  LEFT JOIN proposal.author a ON a.proposal = p.id AND a.person = x.person;
END;

-- proposal:proposal:adopt: an open proposal adopted on the verdict date
-- at a revision it holds, by the motion its payload cites. That the
-- motion weighs that revision is motion-proposal's guard; that it closed
-- and passed, and that its circle holds `adopt-proposal`, the motion
-- feat's, through `motion.cites`.
CREATE FUNCTION proposal.adopts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.id IS NULL THEN 'no proposal ' || coalesce(x.proposal, 'is named')
    WHEN x.adopted IS NULL AND p.state = 'draft'
      THEN p.id || ' is a draft: its authors publish it before a motion adopts it'
    WHEN x.adopted IS NULL AND p.state = 'adopted'
      THEN p.id || ' was adopted by ' || p.motion || ' on ' || p.ended || ' already'
    WHEN x.adopted IS NULL AND p.state = 'withdrawn'
      THEN p.id || ' was withdrawn by its authors on ' || p.ended || ', so a motion adopts none of it'
    WHEN x.adopted IS NULL THEN p.id || ' has no revision ' || coalesce(x.revision::text, 'named') || ' to adopt'
    WHEN p.state <> 'adopted' OR p.ended <> cella.verdict_date() OR p.motion IS DISTINCT FROM x.motion OR p.adopted IS DISTINCT FROM x.revision
      THEN p.id || ' was adopted otherwise than its payload names'
  END
  FROM (SELECT payload ->> 'proposal' AS proposal, (payload ->> 'revision')::integer AS revision,
               payload ->> 'motion' AS motion, (payload ->> 'adopted')::date AS adopted) x
  LEFT JOIN proposal.proposal p ON p.id = x.proposal;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('proposal:proposal:draft', 'proposal.drafts(jsonb)', 'proposal'),
  ('proposal:body:save', 'proposal.edits(jsonb)', 'proposal'),
  ('proposal:proposal:revise', 'proposal.revises(jsonb)', 'proposal'),
  ('proposal:proposal:publish', 'proposal.publishes(jsonb)', 'proposal'),
  ('proposal:proposal:withdraw', 'proposal.withdraws(jsonb)', 'proposal'),
  ('proposal:author:add', 'proposal.adds(jsonb)', 'proposal'),
  ('proposal:proposal:adopt', 'proposal.adopts(jsonb)', 'proposal');
