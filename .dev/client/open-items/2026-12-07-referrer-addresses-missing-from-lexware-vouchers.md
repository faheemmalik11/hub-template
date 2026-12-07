# 2026-12-07, ASK, referrer addresses missing from Lexware vouchers

Fabian (section M.2): 15 referrer payouts across 14 distinct referrers, 12 of them legacy. Eleven
of those fourteen already carry a full address in `customers`, so at most three are missing, not
thirteen. Take the addresses off the existing Lexware vouchers for the eleven; where one genuinely
is not there, surface it in the Hub so Ayla fills it in while she works, not in a mail to Fabian.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: done

Full plan and findings: `.dev/client/plans/features/referrer-addresses-on-lexware-vouchers.md`.

Checked live, 7 Dec 2026, not assumed: 13 paid (all legacy) `deal_referrer_bonuses` rows, 12
distinct referrers. 11 have a complete address; 1 (Lukas Schneider) does not. Today's counts
differ slightly from Fabian's 3 Dec figures, plausibly because Lukas Schneider's payout was only
recorded into the Hub on 4 Dec -- today's live data is the source of truth.

Split into two halves, each handled differently:

- **The 11 existing vouchers**: not automatable. Every referrer customer has
  `accounting_external_id = null` -- the Hub holds no link to any Lexware voucher for any of them,
  because Ayla entered them by hand (confirmed by Fabian's own M.1 note, and separately by
  `lexoffice-invoice-push`'s pre-existing refusal to sync a referral credit note at all). The only
  possible fix is a handoff list, given to Ayla/Fabian to apply by hand -- the full name+address
  list is in the plan file above.
- **Surfacing the missing one**: built as a real, general Hub feature, not a one-off for Lukas
  Schneider. New notification item in `useNotificationItems()`
  (`src/lib/data/use-notification-items.ts`): one row per referrer customer with a non-cancelled
  bonus and an incomplete address, following the existing per-record (not aggregate-count)
  convention the `assigned`-receipts item already uses. Links straight into the existing
  `EditCustomerDialog`. New query `useReferrersWithMissingAddress()`
  (`src/data/deal-referrer-bonuses/deal-referrer-bonuses.ts`). New bell toggle
  (`settings.event.referrerAddress`), added to the `dokumente` group in
  `src/routes/notifications/index.tsx`. No dismiss-banner mechanism -- self-clears the moment the
  address is filled in, same as every other item in this list.

Tested live against real production data, no test writes needed (Lukas Schneider's incomplete
address was already the real state): the notification "Lukas Schneider has no address on file. It
is needed for the referrer credit note. Please add it." appeared under "Referrer bonuses" on
`/notifications`, and clicking it navigated to his real customer page
(`/customers/d466e7b2-5ba1-4c35-b85d-3d8723c1c019`), confirming the address field is empty and the
Edit button is right there. Typecheck, lint and `npm run build` all clean.

Committed on `dev` (`63485f8`), merged into `van-oepen`, pushed to `origin/van-oepen` and mirrored
to the client's own repo (`van-oepen-repo/main`), `9518200..01cece3`. Re-verified after deploy,
directly on `vanoepen.vercel.app`: the notification, the bell dropdown, the link to Lukas
Schneider's real customer page, and the new "Referrer missing an address" settings toggle all
confirmed live.
