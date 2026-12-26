-- A membership holds no personal data of its own: the person's name and
-- contact details are the person's. Its address is the pseudonym every
-- entry names the member by.
COMMENT ON COLUMN membership.member.address IS 'not personal: the pseudonymous address every log entry names the member by';

-- Each guard's WHENs are membership's rules, shared/models/rules.ts,
-- compiled by its driver; _tests/conformance.test.ts holds them
-- equal.

-- membership:member:erase — one who has left erases their own personal
-- data, by their right, every class: the member is the actor, they have
-- left, and the write erased it all, at once or restricted. No one
-- erases another, whatever mandate grants erase-own-data, and no motion
-- decides it. The op registers whose record it concerns too
-- (023-own.sql), which core's guard on the power judges first.
CREATE FUNCTION membership.erases(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.member IS DISTINCT FROM cella.actor()
      THEN 'a member withdraws and erases for themselves alone. Sign in as the member it is of.'
    WHEN m.address IS NULL THEN 'no such member. Name a member the org holds.'
    WHEN m.status <> 'exited' THEN 'the member is ' || coalesce(m.status::text, 'none') || ', and only a member who has left is erased. Withdraw first.'
    WHEN p.subject IS DISTINCT FROM m.address
      OR coalesce(jsonb_array_length(p.erased), 0) + coalesce(jsonb_array_length(p.restricted), 0)
        <> (SELECT count(*) FROM cella.retention)
      THEN 'the erasure is not of all of the member''s personal data. Erase or restrict every class the org retains.'
  END
  FROM (
    SELECT payload ->> 'member' AS member,
           payload -> 'erasure' -> '$erasure' ->> 'subject' AS subject,
           payload -> 'erasure' -> '$erasure' -> 'erased' AS erased,
           payload -> 'erasure' -> '$erasure' -> 'restricted' AS restricted
  ) p
  LEFT JOIN membership.member m ON m.address = p.member;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('membership:member:erase', 'membership.erases(jsonb)', 'membership');
