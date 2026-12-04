# 2026-11-23, ASK, bank-sync itself still calls getBanksapi() directly, not through the resolver

Flagged explicitly as large and high-risk, a separate future phase on its own: `bank-sync.ts`'s
account/transaction logic operates throughout on BANKSapi-specific shapes, not the generic
adapter interface. Migrating it means rewriting most of the function body, not swapping an
import — deliberately not bundled with the smaller Phase G work.
Status: open
Source: .dev/history/pluggable-engine/phases.md
