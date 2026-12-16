-- The meeting-membership graft's analytical contract: who attended each
-- meeting, as marked, and each end's circle, the meeting's and the
-- membership's.
CREATE VIEW meeting_membership.attendance_marked AS
SELECT a.meeting, a.member, a.status, a.marked, m.circle, mm.circle AS member_circle
FROM meeting_membership.attendance a
JOIN meeting.meetings m ON m.id = a.meeting
JOIN membership.members mm ON mm.address = a.member;
COMMENT ON VIEW meeting_membership.attendance_marked IS 'audience: scoped by circle';
