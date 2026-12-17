-- The document-meeting graft's analytical contract: which document holds
-- each meeting's minutes, and each end's circle, the meeting's and the
-- document's.
CREATE VIEW document_meeting.minuted AS
SELECT n.meeting, n.document, m.circle, d.circle AS document_circle
FROM document_meeting.minutes n
JOIN meeting.meetings m ON m.id = n.meeting
JOIN document.documents d ON d.id = n.document;
COMMENT ON VIEW document_meeting.minuted IS 'audience: scoped by circle';
