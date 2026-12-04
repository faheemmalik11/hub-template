# D-005, 2026-11-12, bank and DATEV screens switched off

Decision: with the Lexware "paid" round-trip proven live, the bank/DATEV screens were switched
off and `bank.read`/`bank.write`/`payments.write` pulled from every role, per Fabian's explicit
ordering.
Why: Lexware now owns the paid status for this client, confirmed server-side that nobody,
including Super Admin, can still mark a document paid manually.
Source: .dev/client/history/sessions/2026-11/2026-11-12-lexware-live-testing-and-bank-switchoff.md
