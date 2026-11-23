-- Each worker's split reads as their part does.
ALTER VIEW account_membership_returns.split SET (security_invoker = true);
