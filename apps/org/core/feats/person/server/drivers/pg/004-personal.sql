-- What of a person is personal data, by class: their name, of class
-- `profile`, kept while they belong or work here and erased once they have
-- left; their email and phone, of class `contact`, which they may erase
-- themselves; and the label each of their devices goes by, their own
-- wording, of class `profile`. Their address is the pseudonym every entry
-- names them by.
INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES
  ('person', 'person', 'name', 'profile', 'address', 'person'),
  ('person', 'person', 'email', 'contact', 'address', 'person'),
  ('person', 'person', 'phone', 'contact', 'address', 'person'),
  ('person', 'device', 'label', 'profile', 'address', 'person');

COMMENT ON COLUMN person.person.address IS 'not personal: the pseudonymous address every log entry names the person by';

-- Its WHENs are person's rules, shared/models/rules.ts, compiled by its
-- driver; _tests/conformance.test.ts holds them equal. What an
-- erasure erases and restricts is JSON, compared as `jsonb`, which the
-- builder has no term for: that WHEN is its sqlOnly rule, by hand.

-- person:person:forget — the write erases someone's contact details, and
-- nothing more. Whose they are the op registers (circle-person's `008-own.sql`), and
-- core's guard on its power judges it: a right, or a mandate scoped
-- holder, covers the actor's own details alone.
CREATE FUNCTION person.forgets(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.subject IS NULL THEN 'the write erases nothing. Name whose contact details to erase.'
    WHEN p.erased IS DISTINCT FROM '["contact"]'::jsonb OR p.restricted IS DISTINCT FROM '[]'::jsonb
      THEN 'a person erases their contact details alone. Erase the class contact, and restrict nothing.'
  END
  FROM (
    SELECT payload -> 'erasure' -> '$erasure' ->> 'subject' AS subject,
           payload -> 'erasure' -> '$erasure' -> 'erased' AS erased,
           payload -> 'erasure' -> '$erasure' -> 'restricted' AS restricted
  ) p;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('person:person:forget', 'person.forgets(jsonb)', 'person');
