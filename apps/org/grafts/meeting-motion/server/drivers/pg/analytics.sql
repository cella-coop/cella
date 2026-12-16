-- The meeting-motion graft's analytical contract: which motion each
-- meeting's agenda item tables, and each end's circle, the meeting's,
-- which owns its item, and the motion's.
CREATE VIEW meeting_motion.tablings AS
SELECT t.item, t.meeting, t.motion, i.circle, d.circle AS motion_circle
FROM meeting_motion.tabled t
JOIN meeting.items i ON i.id = t.item
JOIN motion.motions d ON d.id = t.motion;
COMMENT ON VIEW meeting_motion.tablings IS 'audience: scoped by circle';
