-- The membership-task graft's analytical contract: who each task is
-- assigned to, and each end's circle, the task's and the membership's.
CREATE VIEW membership_task.assignments AS
SELECT a.task, a.member, t.circle, m.circle AS member_circle
FROM membership_task.assignment a
JOIN task.tasks t ON t.id = a.task
JOIN membership.members m ON m.address = a.member;
COMMENT ON VIEW membership_task.assignments IS 'audience: scoped by circle';
