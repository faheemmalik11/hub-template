# 2026-11-11, QUESTION, audit trail missing from the panel's feature-switch tab

Neither `updated_by` nor `change_history` appears anywhere in the panel's `hub-features-tab.tsx`
or `tenant-features.ts`. A switch can be flipped and saved with no record of who did it or when.
Status: open
Source: .dev/history/feature-catalogue/phases.md
