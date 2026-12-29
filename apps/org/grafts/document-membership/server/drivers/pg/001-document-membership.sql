CREATE SCHEMA document_membership;

-- A member's reading of a document's version, on a day: what joining asks
-- of a new member, to read the texts the coop adopted. The version is
-- named by id and the member by address, with no foreign key into either
-- feat. A member reads a version once; a later version is read anew. A
-- link, no record of its own: it keeps no circle and reads where its
-- version and its member both read, by core's policy ends.
CREATE TABLE document_membership.reading (
  version text NOT NULL,
  member text NOT NULL,
  read date NOT NULL,
  PRIMARY KEY (version, member)
);
COMMENT ON TABLE document_membership.reading IS 'link: version = document.version.id, member = membership.member.address';

-- The texts each member is to read: every document's binding version, its
-- latest adoption, with the day they read it, or none.
CREATE VIEW document_membership.texts WITH (security_invoker = true) AS
SELECT m.address AS member, d.id AS document, d.title, a.version, a.adopted, r.read
FROM membership.roster m
CROSS JOIN document.adopted a
JOIN document.written d ON d.id = a.document
LEFT JOIN document_membership.reading r ON r.version = a.version AND r.member = m.address;

-- Its guard's WHENs are document-membership's rules,
-- shared/models/rules.ts, compiled by its driver;
-- _tests/conformance.test.ts holds them equal.

-- document-membership:version:read — the member marks a version read
-- themselves, on the verdict date: one of their own, of a version that
-- exists. A member reads a version once, so the reading is one row.
CREATE FUNCTION document_membership.reads(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.member IS DISTINCT FROM cella.actor() THEN 'a member may mark only their own reading. Mark a text read as yourself.'
    WHEN v.id IS NULL THEN 'no version ' || coalesce(p.version::text, 'none') || '. Name a version the coop holds.'
    WHEN r.read IS DISTINCT FROM cella.verdict_date()
      THEN 'the write did not mark the reading of ' || coalesce(p.version::text, 'none') || ' on its day. Mark the version read.'
  END
  FROM (SELECT payload ->> 'member' AS member, payload ->> 'version' AS version) p
  LEFT JOIN document.versions v ON v.id = p.version
  LEFT JOIN document_membership.reading r ON r.version = p.version AND r.member = p.member;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('document-membership:version:read', 'document_membership.reads(jsonb)', 'document-membership');

-- Marking a text read is every person's right, so an invitee reads what
-- joining asks before their admission; document_membership.reads checks
-- the reading is their own.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('document-membership:version:read', 'mark-read', NULL, 'document-membership');

-- A reading is this graft's own record, in the circle of the version it
-- is of, judged there by mark-read, and binds nothing past it but its
-- member, which is no end, as a person is: it registers no end
-- (architecture/grafts.md, "Permission propagation").
SELECT circle_person.register_unbound('document-membership:version:read', 'member', 'document-membership');

GRANT USAGE ON SCHEMA document_membership TO cella_app, cella_guards;
GRANT SELECT ON document_membership.reading, document_membership.texts TO cella_app, cella_guards;
GRANT INSERT, UPDATE (read) ON document_membership.reading TO cella_app;

-- Its record's own feat is an end too (architecture/grafts.md, "Permission
-- propagation"): the version's circle, read from the document by the id the payload's `version`
-- names through document's published query, `document.versions`, never its table, null
-- where there is none, so circle-person's guard judges mark-read over the
-- circle the document is in, and not only over the one the payload names.
CREATE FUNCTION document_membership.owning(id text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM document.versions r WHERE r.id = owning.id;
END;

SELECT circle_person.register_binding('document-membership:version:read', 'version', 'document_membership.owning(text)', 'mark-read', 'document-membership');
