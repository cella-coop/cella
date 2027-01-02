-- The days a membership moved: invited, applied, suspended, reinstated
-- and exited, beside `since`, the day it was admitted; `applied` is the
-- day an employee asked to join by their right. A suspension lifted keeps
-- its day, and `reinstated` the day it was lifted, until the next
-- suspension, which sets its own day and clears `reinstated`: the two
-- bound the latest suspension. An exited member's `exit` says how they left: `withdrew`
-- by their own right or `excluded` by a motion, set by the write that
-- made them exited and none before.
ALTER TABLE membership.member
  ADD COLUMN invited date,
  ADD COLUMN applied date,
  ADD COLUMN suspended date,
  ADD COLUMN reinstated date,
  ADD COLUMN exited date,
  ADD COLUMN exit text CHECK (exit IN ('withdrew', 'excluded')),
  ADD CONSTRAINT exits CHECK (exit IS NULL OR status = 'exited');

-- Each guard's WHENs are membership's rules, shared/models/rules.ts,
-- compiled by its driver; _tests/conformance.test.ts holds them
-- equal.

-- membership:member:invite — the write invited a new member on the verdict
-- date, by an address no one holds.
CREATE FUNCTION membership.invites(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.address IS NULL THEN 'no such member. Name a member the org holds.'
    WHEN m.status <> 'invited' OR m.invited IS DISTINCT FROM cella.verdict_date()
      THEN 'the write did not invite the member on its day. Invite someone by an address no one holds.'
  END
  FROM (SELECT payload ->> 'member' AS address) p
  LEFT JOIN membership.member m ON m.address = p.address;
END;

-- membership:member:suspend, membership:member:reinstate,
-- membership:member:exclude — the write left the member suspended on the
-- verdict date, its last suspension's lifting cleared, active again from
-- a suspension on the verdict date, or exited by exclusion on the verdict
-- date. The lifecycle lets an invited member become active
-- too, which only admit does, so one never suspended is reinstated by no
-- write. That the cited
-- motion asks it is the membership-motion graft's guard on the same ops.
-- A carried one refused is forgone in the log with its reason, so the
-- reason names no one: the member's status and its day.
CREATE FUNCTION membership.ends(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.address IS NULL THEN 'no such member. Name a member the org holds.'
    WHEN split_part(cella.action(), ':', 3) = 'suspend'
      AND (m.status <> 'suspended' OR m.suspended IS DISTINCT FROM cella.verdict_date())
      THEN 'the write did not suspend the member on its day. Suspend an active member.'
    WHEN split_part(cella.action(), ':', 3) = 'suspend' AND m.reinstated IS NOT NULL
      THEN 'a suspension clears the day the last was lifted. Clear the member''s reinstatement as you suspend them.'
    WHEN split_part(cella.action(), ':', 3) = 'reinstate' AND m.suspended IS NULL
      THEN 'only a suspended member is reinstated. Reinstate a suspended member.'
    WHEN split_part(cella.action(), ':', 3) = 'reinstate'
      AND (m.status <> 'active' OR m.reinstated IS DISTINCT FROM cella.verdict_date())
      THEN 'the write did not reinstate the member on its day. Reinstate a suspended member.'
    WHEN split_part(cella.action(), ':', 3) = 'exclude'
      AND (m.status <> 'exited' OR m.exited IS DISTINCT FROM cella.verdict_date() OR m.exit IS DISTINCT FROM 'excluded')
      THEN 'the write did not exclude the member on its day. Exclude an active or suspended member.'
  END
  FROM (SELECT payload ->> 'member' AS address) p
  LEFT JOIN membership.member m ON m.address = p.address;
END;

-- membership:member:withdraw — a member leaves by their own right: the
-- membership is the actor's own, and the write left it exited on the
-- verdict date, by withdrawal. The lifecycle (`membership.moves`) lets
-- only an active or a suspended member exit, so no one withdraws who was
-- not a member. Whose membership it is is identity, not a power, so this
-- guard keeps it whatever mandate grants withdraw-membership; the op
-- registers whose record it concerns too (023-own.sql), which core's
-- guard on the power judges first.
CREATE FUNCTION membership.withdraws(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.address IS DISTINCT FROM cella.actor()
      THEN 'a member withdraws and erases for themselves alone. Sign in as the member it is of.'
    WHEN m.address IS NULL THEN 'no such member. Name a member the org holds.'
    WHEN m.status <> 'exited' OR m.exited IS DISTINCT FROM cella.verdict_date() OR m.exit IS DISTINCT FROM 'withdrew'
      THEN 'the write did not withdraw the member on its day. Withdraw as an active or suspended member.'
  END
  FROM (SELECT payload ->> 'member' AS address) p
  LEFT JOIN membership.member m ON m.address = p.address;
END;

-- membership:member:apply — an employee asks to join by their own right:
-- the write left them invited, having applied on the verdict date. One
-- who is or was a member does not apply. That the applicant is the actor
-- is core's guard on the power's: the op registers whose record it
-- concerns (023-own.sql). That they have worked a year is the
-- employment-membership graft's guard, and that the write put the motion
-- to admit them, membership-motion's.
CREATE FUNCTION membership.applies(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.address IS NULL THEN 'no such member. Name a member the org holds.'
    WHEN m.status <> 'invited'
      THEN 'the applicant is ' || coalesce(m.status::text, 'none') || ', and only someone not yet a member applies. Apply before you are a member.'
    WHEN m.applied IS DISTINCT FROM cella.verdict_date() THEN 'the write did not apply on its day. Apply for yourself.'
  END
  FROM (SELECT payload ->> 'member' AS address) p
  LEFT JOIN membership.member m ON m.address = p.address;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('membership:member:invite', 'membership.invites(jsonb)', 'membership'),
  ('membership:member:apply', 'membership.applies(jsonb)', 'membership'),
  ('membership:member:suspend', 'membership.ends(jsonb)', 'membership'),
  ('membership:member:reinstate', 'membership.ends(jsonb)', 'membership'),
  ('membership:member:exclude', 'membership.ends(jsonb)', 'membership'),
  ('membership:member:withdraw', 'membership.withdraws(jsonb)', 'membership');
