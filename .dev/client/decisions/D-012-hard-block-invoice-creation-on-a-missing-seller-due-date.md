# D-012, 2026-12-04, Hard-block invoice creation on a missing seller due date

Decision: a deal's "Create invoices" action is now blocked whenever its property has neither a
purchase-price due date nor a due-date note set, the same gate mechanism already used for a
missing fee (`result.ok`) -- previously this was only a soft, clickable-past warning in the review
box.
Why: Fabian asked to name the exact undecided case before he could decide it (he had already
settled the general rule -- buyers 7 days, sellers the purchase-price due date -- and was waiting
on the edge case). Named it against the actual code, not a guess: today, a deal can reach "Create
invoices" with both fields empty, and the invoice is created with a NULL due_date -- exactly how
RE202611-0188 went out. Two options existed: hard-block until one of the two fields is filled, or
allow it through with a fallback label (the condition-only wording alone, no date). Hard-block was
chosen: a silently-NULL due date on a real invoice is worse than one extra click, and it matches
the pattern this form already uses for every other missing precondition (fee, etc.), so it is not
a new kind of gate, just the same one applied to a field it was missing from.
Built on `dev` (`bad43d7`, "Commission deals: block creating invoices until the seller due date or
note is set") -- `src/routes/commission-deals/$id.tsx`'s `showCreateInvoices` now also requires
`!dueDateMissing`, the same boolean already driving the existing review-box warning. Not
client-specific -- any client using this deal form has the same gap -- so it belongs on `dev`,
merged into this branch afterward.
Source: .dev/client/open-items/2026-12-01-name-the-due-date-case-fabian-should-decide.md
