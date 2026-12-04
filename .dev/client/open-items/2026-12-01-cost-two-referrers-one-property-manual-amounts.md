# 2026-12-01, ASK, cost two referrers on one property with manual amounts

Client: rare case, no fixed splitting rule wanted -- they want to set each referrer's amount by
hand when it happens. Cost it, don't build on spec; Fabian decides with the client once he has a
number.
Costed, not built: PropStack side already supports a second referrer contact today, no CRM change
needed. The Hub side is single all the way down (one column on `deals`, one unique-bonus
constraint, one-field UI); "manual amount" is already free, the input is already editable before
a bonus is created. Recommended fix is a `deal_referrers` join table plus turning the single
referrer field/card into a repeatable list, same pattern the buyer/seller split table already
uses, roughly half a day. See `.dev/client/plans/features/deal-referrers.md` for the full
breakdown. This is a time estimate only, no documented billing rate for Fabian's dev work exists
in these files to convert it to a € figure.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: open
Note: costed, waiting on Fabian/client decision.
