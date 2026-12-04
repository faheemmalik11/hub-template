# 2026-11-27, QUESTION, does van Oepen's book-keeping tenant run date_type_issuer naming

Resolved, 30 Nov 2026 -- the earlier note that this needed book-keeping's own admin-registry
database was wrong. Checked `book-keeping`'s own code directly
(`src/adapters/db/filename_settings.py`): the pipeline reads `public.filename_settings` straight
from the tenant's own Hub database, "so the pipeline reads that row rather than carrying a second
copy that would silently disagree" -- no separate registry lookup involved for this question.
`date_type_issuer` is a real, implemented naming module in book-keeping
(`src/composition/registry/naming.py`), registered alongside `code_and_amount`. Since van Oepen's
live `filename_settings.convention` is `code_and_amount` (the default, never changed), book-keeping
is definitively using `code_and_amount` for van Oepen, not `date_type_issuer`. No longer needs
asking Fabian -- answerable from code alone.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md
Status: answered
