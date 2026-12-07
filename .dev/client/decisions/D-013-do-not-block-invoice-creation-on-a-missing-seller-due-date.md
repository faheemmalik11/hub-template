# D-013, 2026-12-04, Do not block invoice creation on a missing seller due date

Decision: an outgoing invoice with no due date is allowed to go out -- not blocked. Supersedes
D-012, which hard-blocked it, built and shipped the same day before this correction.
Why: D-012 was reasoned from first principles (a NULL due date reaching a real invoice is worse
than one extra click) without having yet read the client's own written decision on this exact
question. Fabian's message of 3 Dec 2026 (section A.2, "Four decisions") answers it directly and
explicitly, dated before D-012 was built: "An outgoing invoice with no due date goes out. Do not
block it -- the six-week reminder chases it. That answers your question from the status
document." D-012 was reverted the same day it shipped (`dev` commit `4387e26`, "Commission deals:
revert the due-date hard block, per the client's own written decision", merged into `van-oepen`)
-- a clean revert back to the pre-D-012 code, confirmed by diff. The advisory warning in the
review box (missing due date, shown but not blocking) stays as it was before D-012 -- Fabian's
"the reminder chases it" already implies the system should still surface it, just never prevent
the invoice from being created. The underlying case named for task #9 (property has neither a
due date nor a note) turned out to already be answered, just not yet read at the time it was
named -- a reminder to check the client's own latest message in full before reasoning from
scratch on a question that might already be settled.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf (section A.2)
