# 2026-11-30, ASK, update book-keeping's own file-naming module

Checked directly in the book-keeping repo's own code, 30 Nov 2026: this is already done, not
outstanding. `src/adapters/storage/naming/by_code_and_amount.py` is a complete, tested
implementation (separators, VAT suffix, description cutting, cost centre, umlaut
transliteration), registered in `src/composition/registry/naming.py` alongside the other three
conventions. It reads its settings live from `public.filename_settings` on the Hub's own
database (`src/adapters/db/filename_settings.py`), no separate registry needed. Van Oepen's live
value is `code_and_amount`, the default, confirmed unchanged. Fabian still believes this is "the
last technical item before go-live" -- it is not, and he should be told so directly.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done
