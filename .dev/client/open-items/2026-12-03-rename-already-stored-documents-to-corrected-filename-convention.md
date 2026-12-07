# 2026-12-03, QUESTION, rename already-stored documents to the corrected filename convention

Found while fixing "file naming in bookkeeping" (now archived, done): the pipeline config fix
only applies to documents stored from now on. Nothing in book-keeping renames an already-stored
Supabase Storage object after the fact. Retroactively renaming everything already there would be
new code, and needs Fabian's decision first: is it wanted at all, and what happens to anything
that already references the old storage path (a link already sent, a copy already pushed to
Lexware). Not built, not assumed either way.
Source: book-keeping/.dev/plans/features/vanopen-filename-convention-sync.md

Decided against by Fabian, 7 Dec 2026 (see `.dev/client/conversation/2026-12-07-1942-client.md`):
not before go-live, most likely not at all. Anything already pushed to Lexware or already linked
would point at a path that no longer exists, and the gain is cosmetic -- the Hub finds documents
by their metadata, not their filename. The convention matters from here forward only.

Status: done (decided against)
