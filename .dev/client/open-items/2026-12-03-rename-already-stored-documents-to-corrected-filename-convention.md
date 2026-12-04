# 2026-12-03, QUESTION, rename already-stored documents to the corrected filename convention

Found while fixing "file naming in bookkeeping" (now archived, done): the pipeline config fix
only applies to documents stored from now on. Nothing in book-keeping renames an already-stored
Supabase Storage object after the fact. Retroactively renaming everything already there would be
new code, and needs Fabian's decision first: is it wanted at all, and what happens to anything
that already references the old storage path (a link already sent, a copy already pushed to
Lexware). Not built, not assumed either way.
Source: book-keeping/.dev/plans/features/vanopen-filename-convention-sync.md
Status: open
