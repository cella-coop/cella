-- A member's records on file, such as their signed subscription form or
-- the papers their admission asked for, are attachments on the member,
-- core blob's: each a blob of class profile about them, erased with their
-- profile, tied to `members/<address>` in the member's circle (blob's
-- index.md, "Attachments socket"). Membership plugs the socket for its
-- members, naming file-record, every person's right, which reaches only
-- a record of one's own: a member files their own records, by blob's own
-- command, while they are invited or a member.

-- A member's owning circle and the person their record concerns,
-- themselves; null for one who is no member, or has left.
CREATE FUNCTION membership.holding(id text) RETURNS jsonb
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT jsonb_build_object('circle', m.circle, 'subject', m.address)
  FROM membership.member m
  WHERE m.address = holding.id AND m.status <> 'exited';
END;

SELECT blob.lets_attach('members', 'file-record', 'profile', 'membership.holding(text)', 'membership');
