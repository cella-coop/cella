-- expense-project:expense:rebill names only its expense, which expense's
-- guard holds to its claimant, so it registers its record as its actor's
-- own (`circle.lets_actor_own`), as tools/whose.mjs lists it.
SELECT circle.lets_actor_own('expense-project:expense:rebill', 'expense-project');
