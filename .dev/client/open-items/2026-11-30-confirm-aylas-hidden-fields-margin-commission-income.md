# 2026-11-30, ASK, confirm Ayla's hidden fields are exactly margin + commission income

Confirmed live: `deals.commission_read` (the one gate) hides exactly the per-deal commission
column on the deal list, the draft-invoice amounts and commission overview card on the deal
detail page, and the matching figures on the agent reporting tabs -- nothing broader. Checked
the live grant table: `bookkeeper` does not have it, no personal override exists on Ayla's user
row either. Matches "hide the margin of a single sale and the agency's commission income, leave
the rest" exactly -- purchase price itself stays visible, only commission figures are gated.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done
