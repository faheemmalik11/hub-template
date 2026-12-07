# 2026-12-01, QUESTION, name the due-date case Fabian should decide

Fabian: "You wrote that there is still no decision. From my side, E1 is decided, and
invoice_settings.buyer_payment_term_days is set to 7 in the live database: Buyers: Seven days.
Sellers: The purchase-price due date. So I think you mean a different case. Is it what should
happen when the purchase-price due date is set to 'no fixed date'? Name the case, and I'll decide
it today."
This is on me to answer, not Fabian -- he is waiting for the exact case named before he can
decide it.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: done

Resolved 2026-12-04: the case is "a deal's property has neither a purchase-price due date nor a
due-date note -- today the system only shows a soft, clickable-past warning, and the invoice goes
out with a NULL due date (exactly what happened on RE202611-0188)." Named against the actual code
(`src/routes/commission-deals/$id.tsx`'s `reviewLines`/`showCreateInvoices`), not guessed.

Correction, same day: built a hard block over this case first (D-012), without having yet read
Fabian's own 3 Dec message in full. That message (section A.2) already answers this exact
question, the opposite way: "An outgoing invoice with no due date goes out. Do not block it -- the
six-week reminder chases it." The hard block was reverted the same day (`dev` commit `4387e26`,
merged into this branch) -- see D-013, which supersedes D-012. The case was correctly named; the
decision built on top of it was not checked against the client's own already-written answer first.
