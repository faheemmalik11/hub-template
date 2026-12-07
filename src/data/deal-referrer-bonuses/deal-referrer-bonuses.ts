import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { TABLE } from "@/config/tables";
import { STALE, sb } from "@/data/client";
import { queryKeys } from "@/data/keys";

export type ReferrerBonusStatus = "suggested" | "awaiting_bank_details" | "paid" | "cancelled";

export interface DealReferrerBonus {
  id: string;
  deal_id: string;
  referrer_customer_id: string;
  tier: number;
  amount: number;
  earned_on: string;
  status: ReferrerBonusStatus;
  cancel_reason: string | null;
  paid_at: string | null;
  // Whether the referrer had other business turnover of their own this year, §19 UStG. Null until
  // answered; a payout must not be marked paid while this is still null.
  has_other_business_turnover: boolean | null;
}

const REFERRER_BONUS_SELECT =
  "id, deal_id, referrer_customer_id, tier, amount, earned_on, status, cancel_reason, paid_at, " +
  "has_other_business_turnover";

export function useDealReferrerBonus(dealId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.dealReferrerBonuses.forDeal(dealId),
    enabled,
    staleTime: STALE,
    queryFn: async (): Promise<DealReferrerBonus | null> => {
      const { data, error } = await sb
        .from(TABLE.dealReferrerBonuses)
        .select(REFERRER_BONUS_SELECT)
        .eq("deal_id", dealId)
        .neq("status", "cancelled")
        .maybeSingle();
      if (error) throw error;
      return data as DealReferrerBonus | null;
    },
  });
}

/** Which referral number this would be for that referrer this calendar year, for defaulting the amount field. */
export function useReferrerBonusTier(referrerCustomerId: string | null, earnedOn: string | null) {
  return useQuery({
    queryKey: queryKeys.dealReferrerBonuses.tier(referrerCustomerId ?? "", earnedOn ?? ""),
    enabled: !!referrerCustomerId && !!earnedOn,
    staleTime: STALE,
    queryFn: async (): Promise<number> => {
      const { data, error } = await sb.rpc("referrer_bonus_tier", {
        p_referrer_customer_id: referrerCustomerId,
        p_earned_on: earnedOn,
      });
      if (error) throw error;
      return data as number;
    },
  });
}

export function useSuggestReferrerBonus(dealId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      referrerCustomerId: string;
      tier: number;
      amount: number;
      earnedOn: string;
    }) => {
      const { error } = await sb.from(TABLE.dealReferrerBonuses).insert({
        deal_id: dealId,
        referrer_customer_id: input.referrerCustomerId,
        tier: input.tier,
        amount: input.amount,
        earned_on: input.earnedOn,
        status: "suggested",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.dealReferrerBonuses.forDeal(dealId) });
      qc.invalidateQueries({ queryKey: ["deal-referrer-bonuses", "tier"] });
    },
  });
}

export function useMarkReferrerBonusAwaitingBankDetails(dealId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb.rpc("mark_referrer_bonus_awaiting_bank_details", {
        p_bonus_id: id,
      });
      if (error) throw error;
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: queryKeys.dealReferrerBonuses.forDeal(dealId) }),
  });
}

export function useSetReferrerBonusTurnoverAnswer(dealId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; hasOtherBusinessTurnover: boolean }) => {
      const { error } = await sb.rpc("set_referrer_bonus_turnover_answer", {
        p_bonus_id: input.id,
        p_has_other_business_turnover: input.hasOtherBusinessTurnover,
      });
      if (error) throw error;
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: queryKeys.dealReferrerBonuses.forDeal(dealId) }),
  });
}

export function useMarkReferrerBonusPaid(dealId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb.rpc("mark_referrer_bonus_paid", { p_bonus_id: id });
      if (error) throw error;
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: queryKeys.dealReferrerBonuses.forDeal(dealId) }),
  });
}

/** Cancelling frees up that referral slot, so any cached next-tier preview must refetch too. */
export function useCancelReferrerBonus(dealId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; reason: string | null }) => {
      const { error } = await sb
        .from(TABLE.dealReferrerBonuses)
        .update({ status: "cancelled", cancel_reason: input.reason })
        .eq("id", input.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.dealReferrerBonuses.forDeal(dealId) });
      qc.invalidateQueries({ queryKey: ["deal-referrer-bonuses", "tier"] });
    },
  });
}

export interface ReferrerWithMissingAddress {
  id: string;
  name: string;
}

/**
 * Referrers with a real (non-cancelled) bonus who have no address on file -- the Hub-side half of
 * "take the addresses off the Lexware vouchers, and where one genuinely is not there, surface it
 * in the Hub so Ayla fills it in while she works" (Fabian, 3 Dec, section M.2). A cancelled bonus
 * is never paid, so its referrer is never chased here.
 */
export function useReferrersWithMissingAddress() {
  return useQuery({
    queryKey: queryKeys.dealReferrerBonuses.missingAddress,
    staleTime: STALE,
    queryFn: async (): Promise<ReferrerWithMissingAddress[]> => {
      const { data: bonuses, error: bonusError } = await sb
        .from(TABLE.dealReferrerBonuses)
        .select("referrer_customer_id")
        .neq("status", "cancelled");
      if (bonusError) throw bonusError;
      const referrerIds = [
        ...new Set(
          ((bonuses ?? []) as { referrer_customer_id: string }[]).map(
            (b) => b.referrer_customer_id,
          ),
        ),
      ];
      if (referrerIds.length === 0) return [];

      const { data: customers, error: customerError } = await sb
        .from(TABLE.customers)
        .select("id, name, address_street, address_zip, address_city")
        .in("id", referrerIds);
      if (customerError) throw customerError;
      type CustomerAddressRow = {
        id: string;
        name: string;
        address_street: string | null;
        address_zip: string | null;
        address_city: string | null;
      };
      return ((customers ?? []) as CustomerAddressRow[])
        .filter((c) => !c.address_street || !c.address_zip || !c.address_city)
        .map((c) => ({ id: c.id, name: c.name }));
    },
  });
}

export function useCreateReferrerCreditNote(dealId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (bonusId: string) => {
      const { error } = await sb.rpc("create_referrer_credit_note", { p_bonus_id: bonusId });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.dealReferrerBonuses.forDeal(dealId) });
      qc.invalidateQueries({ queryKey: ["outgoing_invoices"] });
    },
  });
}
