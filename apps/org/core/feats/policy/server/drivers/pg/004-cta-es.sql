-- The cooperativa de trabajo asociado in Spain: a sociedad cooperativa
-- under the state's law, Ley 27/1999 de Cooperativas, whose members work
-- in it, and its default policies, in the SCOP SARL's order: the
-- procedures, the mandates of every circle's members, the assembly's collective
-- mandates, the open mandates, whose grantee the org names, and the law's floors on the surplus. Each names
-- the law it states, by its article, or none where it is cella's
-- practice, worded as the SCOP SARL's are. Every source is the building
-- lane's reading of Ley 27/1999 and the GDPR, not settled law: none is
-- reviewed by a coop lawyer yet (_corpus/doc/forms.md). Its assembly, the
-- asamblea general, is the circle `ag`, as the form's founding makes its
-- root.
INSERT INTO policy.form (id, label, region) VALUES ('cta-es', 'Cooperativa de trabajo asociado', 'Spain');

SELECT policy.offer('cta-es', 'consent', 'procedure',
  'By {procedure: consent}, a motion is decided by {method: consent}, with a quorum of {quorum: none}: it passes if no member on its roll objects at its close',
  'A motion passes if no one objects.', NULL, NULL);
SELECT policy.offer('cta-es', 'majority', 'procedure',
  'By {procedure: majority}, a motion is decided by a {method: majority} of the votes cast, with a quorum of {quorum: none}: it passes with more for than against',
  'A motion passes with more for than against.', NULL, NULL);
SELECT policy.offer('cta-es', 'two-thirds', 'procedure',
  'By {procedure: two-thirds}, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: none}',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'election', 'procedure',
  'By {procedure: election}, a person is elected or removed by a {method: majority} of the votes cast, with a quorum of {quorum: none}, by {ballot: secret} ballot',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'ordinary', 'procedure',
  'By the {label: ordinary assembly}''s procedure, {procedure: ordinary}, a motion is decided by a {method: majority} of the votes cast, with a quorum of {quorum: 1/2} of the members on its roll',
  NULL, NULL, 'Ley 27/1999 art. 23 and 28.1');
SELECT policy.offer('cta-es', 'extraordinary', 'procedure',
  'By the {label: extraordinary assembly}''s procedure, {procedure: extraordinary}, which amends the statutes, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: 1/2} of the members on its roll',
  NULL, NULL, 'Ley 27/1999 art. 28.2');
SELECT policy.offer('cta-es', 'propose', 'mandate',
  'The members of {members: every} circle hold {power: propose}, to propose a motion of the circle and close it',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'discuss', 'mandate',
  'The members of {members: every} circle hold {power: discuss}, to discuss the circle''s motions, write in its channel and draw up its meetings'' agendas',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'read', 'mandate',
  'The members of {members: every} circle hold {power: read}, to read the records of their {scope: own} circle',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'admit-member', 'mandate',
  'The {circle: ag} circle holds {power: admit-member}, to admit members, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'suspend-member', 'mandate',
  'The {circle: ag} circle holds {power: suspend-member}, to suspend a member or reinstate one, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'exclude-member', 'mandate',
  'The {circle: ag} circle holds {power: exclude-member}, to exclude a member, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'adopt-policy', 'mandate',
  'The {circle: ag} circle holds {power: adopt-policy}, to adopt policies, the statutes'' among them, by motion',
  NULL, 'extraordinary', 'Ley 27/1999 art. 21.2');
SELECT policy.offer('cta-es', 'end-policy', 'mandate',
  'The {circle: ag} circle holds {power: end-policy}, to end policies, by motion',
  NULL, 'extraordinary', 'Ley 27/1999 art. 21.2');
SELECT policy.offer('cta-es', 'approve-distribution', 'mandate',
  'The {circle: ag} circle holds {power: approve-distribution}, to approve a year''s distribution, by motion',
  NULL, NULL, 'Ley 27/1999 art. 21.2');
SELECT policy.offer('cta-es', 'adopt-document', 'mandate',
  'The {circle: ag} circle holds {power: adopt-document}, to adopt a document''s version, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'seat-member', 'mandate',
  'The {circle: ag} circle holds {power: seat-member}, to give and end seats, by motion',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'create-circle', 'mandate',
  'The {circle: ag} circle holds {power: create-circle}, to create a circle, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'amend-circle', 'mandate',
  'The {circle: ag} circle holds {power: amend-circle}, to change a circle''s name, purpose or procedure, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'arrange-features', 'mandate',
  'The {circle: ag} circle holds {power: arrange-features}, to arrange any circle''s features, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'install-feats', 'mandate',
  'The {circle: ag} circle holds {power: install-feats}, to install feats in the coop, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'keep-devices', 'mandate',
  'Those the org grants it to hold {power: keep-devices}, to enrol and revoke their own devices, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'keep-agents', 'mandate',
  'Those the org grants it to hold {power: keep-agents}, to grant, renew and revoke the mandates of the agents they answer for, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'upload-file', 'mandate',
  'Those the org grants it to hold {power: upload-file}, to upload a file of the coop''s',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'file-record', 'mandate',
  'Those the org grants it to hold {power: file-record}, to file a record of their own, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'mark-read', 'mandate',
  'Those the org grants it to hold {power: mark-read}, to mark a text the coop adopted read, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'record-import', 'mandate',
  'Those the org grants it to hold {power: record-import}, to record an import of their own, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'draw-account', 'mandate',
  'Those the org grants it to hold {power: draw-account}, to draw on their own account within its draw limit, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'spread-capital', 'mandate',
  'Those the org grants it to hold {power: spread-capital}, to spread what they owe for their shares over their pay, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'mark-attendance', 'mandate',
  'Those the org grants it to hold {power: mark-attendance}, to mark their own attendance at a meeting, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'save-report', 'mandate',
  'Those the org grants it to hold {power: save-report}, to save a report of their own, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'log-time', 'mandate',
  'Those the org grants it to hold {power: log-time}, to log, correct and submit their own time, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'claim-expense', 'mandate',
  'Those the org grants it to hold {power: claim-expense}, to claim their expenses and file their receipts, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'apply-membership', 'mandate',
  'Those the org grants it to hold {power: apply-membership}, to apply to join once they have worked a year, which the assembly must rule on, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('cta-es', 'reserves', 'rule',
  'At least {reserve_share: 20 % | more is stricter} of each year''s cooperative surplus goes to the compulsory reserve fund',
  'At least a fifth of the surplus is kept in reserve.', NULL, 'Ley 27/1999 art. 55 and 58.1');
SELECT policy.offer('cta-es', 'education-fund', 'rule',
  'At least {education_share: 5 % | more is stricter} of each year''s cooperative surplus goes to the education and promotion fund',
  'At least 5 % of the surplus goes to education and promotion.', NULL, 'Ley 27/1999 art. 56 and 58.1');

-- Cella's practice beside the law, which the templates the motion feat
-- generates take as their parameters call for: the five rules of what
-- only a person decides, whose commands core copies into
-- circle.human_only; open books, the assembly's members reading every
-- circle's records, and its disclosure rule at the disclosure study's
-- defaults.
SELECT policy.offer('cta-es', 'human-only-votes', 'rule',
  'Only a person, never an agent, votes: {human_only: motion:motion:vote, motion:ballot:cast}',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'human-only-approvals', 'rule',
  'Only a person, never an agent, approves or refuses: {human_only: bill:bill:approve, expense:expense:approve, expense:expense:refuse, payslip:run:approve, timesheet:period:approve}',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'human-only-payments', 'rule',
  'Only a person, never an agent, makes a payment: {human_only: account:capital:repay, bill:bill:pay, expense:expense:reimburse, payslip:run:pay, transaction:transaction:pay}',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'human-only-employment', 'rule',
  'Only a person, never an agent, hires or opens a candidacy: {human_only: employment:worker:hire, employment-membership:candidacy:open}',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'human-only-membership', 'rule',
  'Only a person, never an agent, decides who is a member: {human_only: account:own:withdraw, membership:member:admit, membership:member:exclude, membership:member:invite, membership:member:reinstate, membership:member:suspend, membership:member:withdraw}',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'open-books', 'mandate',
  'The members of the {members: ag} circle hold {power: read}, to read every circle''s records',
  NULL, NULL, NULL);
SELECT policy.offer('cta-es', 'disclosure', 'rule',
  'Open books shares a total of members'' own figures with every member where at least {disclosure_contributors: 5 | more is stricter} people put into it, none of them more than {disclosure_largest: 50 % | less is stricter} of it and no two more than {disclosure_two: 80 % | less is stricter}; and a month''s payroll where at least {disclosure_payslip__months_contributors: 8 | more is stricter} people put into it, none of them more than {disclosure_payslip__months_largest: 50 % | less is stricter} of it and no two more than {disclosure_payslip__months_two: 80 % | less is stricter}; and what a project''s members spent for it where at least {disclosure_expense_project__spent_contributors: 3 | more is stricter} people put into it, none of them more than {disclosure_expense_project__spent_largest: 80 % | less is stricter} of it and no two more than {disclosure_expense_project__spent_two: 100 % | less is stricter}',
  NULL, NULL, NULL);

-- The legal mandates, the powers the law prescribes, each the law's by its
-- article: held by every org of the form from its founding while the law
-- stands, adopted by no motion, each over its holder's own alone.
SELECT policy.enact('cta-es', 'withdraw-membership', 'person', 'withdraw-membership', 'holder',
  'to withdraw their own membership',
  'Ley 27/1999 art. 17');
SELECT policy.enact('cta-es', 'erase-own-data', 'person', 'erase-own-data', 'holder',
  'to erase their own personal data once they have left',
  'GDPR art. 17');
SELECT policy.enact('cta-es', 'keep-profile', 'person', 'keep-profile', 'holder',
  'to keep their own profile and contact details',
  'GDPR art. 16');
SELECT policy.enact('cta-es', 'post-approved', 'person', 'post-approved', 'holder',
  'to post the entry their own withdrawal makes to their own account, until it is settled',
  'Ley 27/1999 art. 17');
