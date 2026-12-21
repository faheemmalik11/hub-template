import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { TABLE } from "@/config/tables";
import { STALE, actorEmail, sb } from "@/data/client";
import { queryKeys } from "@/data/keys";
import { searchTokens, searchWasDropped } from "@/data/shared";
import type { CommissionSide } from "@/kit/lib/commission";

export type DealStatus = "incomplete" | "ready" | "approved" | "invoiced" | "cancelled" | "settled";
export const DEAL_STATUSES: DealStatus[] = [
  "incomplete",
  "ready",
  "approved",
  "invoiced",
  "cancelled",
  "settled",
];
export type FeeKind = "percent" | "fixed";

export interface DealParty {
  id: string;
  customer_id: string;
  share_percent: number | null;
  discount_gross: number;
  discount_reason: string | null;
  position: number;
  customer: { name: string } | null;
}

export interface DealSide {
  id: string;
  side: CommissionSide;
  fee_kind: FeeKind;
  fee_net_rate: number | null;
  fee_net_amount: number | null;
  deal_parties: DealParty[];
}

export type DealCostKind = "city_fee" | "photos" | "energy_certificate" | "voucher" | "other";

export const DEAL_COST_KINDS: DealCostKind[] = [
  "city_fee",
  "photos",
  "energy_certificate",
  "voucher",
  "other",
];

export interface DealCost {
  id: string;
  kind: DealCostKind;
  description: string | null;
  amount: number;
  incurred_on: string | null;
}

export interface Deal {
  id: string;
  company_id: string | null;
  property_id: string | null;
  property_label: string | null;
  status: DealStatus;
  notarised_on: string | null;
  purchase_price: number | null;
  purchase_price_due_date: string | null;
  vat_rate: number;
  note: string | null;
  note_key: string | null;
  note_params: Record<string, unknown>;
  acquired_by: string | null;
  handled_by: string | null;
  own_lead: boolean;
  from_viewing: boolean;
  referrer_customer_id: string | null;
  costs_closed_at: string | null;
  ready_for_bookkeeping_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  property: {
    code: string;
    name: string;
    external_id: string | null;
    payment_due_date: string | null;
    payment_due_date_note: string | null;
    referrer_contact_external_id: string | null;
    referrer_tier_from_crm: number | null;
    commission_share_user_external_id: string | null;
    commission_share_model: "ten_percent_no_cost_deduction" | "fifty_percent_after_costs" | null;
    handover_bonus_user_external_id: string | null;
    cover_image_url: string | null;
  } | null;
  deal_sides: DealSide[];
  deal_costs: DealCost[];
}

export interface DealSideInput {
  side: CommissionSide;
  fee_kind: FeeKind;
  fee_net_rate: number | null;
  fee_net_amount: number | null;
  parties: Array<{
    customer_id: string;
    share_percent: number | null;
    discount_gross: number;
    discount_reason: string | null;
  }>;
}

export interface DealCostInput {
  kind: DealCostKind;
  description: string | null;
  amount: number;
  incurred_on: string | null;
}

export interface DealInvoiceInput {
  deal_party_id: string;
  customer_id: string;
  amount_net: number;
  amount_gross: number;
}

export interface DealInput {
  company_id: string | null;
  notarised_on: string | null;
  purchase_price: number | null;
  purchase_price_due_date: string | null;
  vat_rate: number;
  note: string | null;
  note_key: string | null;
  note_params: Record<string, unknown>;
  acquired_by: string | null;
  handled_by: string | null;
  own_lead: boolean;
  from_viewing: boolean;
  referrer_customer_id: string | null;
  costs_closed: boolean;
  ready_for_bookkeeping: boolean;
}

const DEAL_SELECT =
  `id, company_id, property_id, property_label, status, notarised_on, purchase_price, ` +
  `purchase_price_due_date, vat_rate, ` +
  `note, note_key, note_params, acquired_by, handled_by, own_lead, from_viewing, referrer_customer_id, costs_closed_at, ` +
  `ready_for_bookkeeping_at, approved_by, approved_at, created_at, ` +
  `property:${TABLE.properties}(code, name, external_id, payment_due_date, payment_due_date_note, ` +
  `referrer_contact_external_id, referrer_tier_from_crm, commission_share_user_external_id, ` +
  `commission_share_model, ` +
  `handover_bonus_user_external_id, cover_image_url:crm_data->images->0->>medium_url), ` +
  `deal_sides:${TABLE.dealSides}(id, side, fee_kind, fee_net_rate, fee_net_amount, ` +
  `deal_parties:${TABLE.dealParties}(id, customer_id, share_percent, discount_gross, ` +
  `discount_reason, position, customer:${TABLE.customers}(name))), ` +
  `deal_costs:${TABLE.dealCosts}(id, kind, description, amount, incurred_on)`;

function sortedParties(deal: Deal): Deal {
  return {
    ...deal,
    deal_costs: [...deal.deal_costs].sort((a, b) =>
      (a.incurred_on ?? "").localeCompare(b.incurred_on ?? ""),
    ),
    deal_sides: deal.deal_sides.map((side) => ({
      ...side,
      deal_parties: [...side.deal_parties].sort((a, b) => a.position - b.position),
    })),
  };
}

export function useDeals() {
  return useQuery({
    queryKey: queryKeys.deals.all,
    staleTime: STALE,
    queryFn: async (): Promise<Deal[]> => {
      const { data, error } = await sb
        .from(TABLE.deals)
        .select(DEAL_SELECT)
        .is("deleted_at", null)
        .order("notarised_on", { ascending: false, nullsFirst: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as Deal[]).map(sortedParties);
    },
  });
}

export function usePeriodCommissionTotal(
  fromDate: string | null | undefined,
  toDate: string | null | undefined,
) {
  return useQuery({
    queryKey: queryKeys.deals.periodCommissionTotal(fromDate, toDate),
    staleTime: STALE,
    enabled: Boolean(fromDate && toDate),
    queryFn: async (): Promise<number> => {
      const { data, error } = await sb.rpc("period_commission_total", {
        p_from: fromDate,
        p_to: toDate,
      });
      if (error) throw error;
      return (data as number) ?? 0;
    },
  });
}

export interface DealsListFilter {
  search?: string;
  status?: DealStatus | "";
  ids?: string[];
}

const DEAL_LIST_SELECT =
  `id, property_id, property_label, status, notarised_on, purchase_price, vat_rate, ` +
  `property:${TABLE.properties}(name), ` +
  `deal_sides:${TABLE.dealSides}(side, fee_kind, fee_net_rate, fee_net_amount, ` +
  `deal_parties:${TABLE.dealParties}(customer_id, share_percent, discount_gross, discount_reason))`;

export interface DealListRow {
  id: string;
  property_id: string | null;
  property_label: string | null;
  status: DealStatus;
  notarised_on: string | null;
  purchase_price: number | null;
  vat_rate: number;
  property: { name: string } | null;
  deal_sides: Array<{
    side: CommissionSide;
    fee_kind: FeeKind;
    fee_net_rate: number | null;
    fee_net_amount: number | null;
    deal_parties: Array<{
      customer_id: string;
      share_percent: number | null;
      discount_gross: number;
      discount_reason: string | null;
    }>;
  }>;
}

export interface DealsPage {
  rows: DealListRow[];
  total: number;
}

async function propertyIdsMatchingToken(token: string): Promise<string[]> {
  const { data, error } = await sb
    .from(TABLE.properties)
    .select("id")
    .or(`name.ilike.%${token}%,code.ilike.%${token}%,address.ilike.%${token}%`)
    .limit(500);
  if (error) throw error;
  return ((data ?? []) as Array<{ id: string }>).map((row) => row.id);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyDealsFilter<T extends { or: any; eq: any; neq: any }>(
  query: T,
  filter: { status?: DealStatus | ""; tokens: string[]; idsByToken: string[][] },
): T {
  let q = query;
  if (filter.status) q = q.eq("status", filter.status);
  else q = q.neq("status", "settled");
  filter.tokens.forEach((token, i) => {
    const ids = filter.idsByToken[i];
    const idsPart = ids.length ? `,property_id.in.(${ids.join(",")})` : "";
    q = q.or(`property_label.ilike.%${token}%${idsPart}`);
  });
  return q;
}

export function useDealsList(filter: DealsListFilter & { page: number; pageSize: number }) {
  const { search, status, ids, page, pageSize } = filter;
  const tokens = searchTokens(search ?? "");
  const searchMatchesNothing = searchWasDropped(search ?? "");
  return useQuery({
    queryKey: queryKeys.deals.list({
      tokens,
      searchMatchesNothing,
      status: status ?? "",
      ids: ids ?? [],
      page,
      pageSize,
    }),
    staleTime: STALE,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<DealsPage> => {
      if (searchMatchesNothing) return { rows: [], total: 0 };
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const idsByToken = await Promise.all(tokens.map(propertyIdsMatchingToken));
      const listed = sb
        .from(TABLE.deals)
        .select(DEAL_LIST_SELECT, { count: "exact" })
        .is("deleted_at", null);
      const query = ids
        ? listed.in("id", ids)
        : applyDealsFilter(listed, { status, tokens, idsByToken });
      const { data, error, count } = await query
        .order("notarised_on", { ascending: false, nullsFirst: true })
        .order("created_at", { ascending: false })
        .range(from, to);
      if (error) throw error;
      return { rows: (data ?? []) as unknown as DealListRow[], total: count ?? 0 };
    },
  });
}

export function useDeal(id: string) {
  return useQuery({
    queryKey: queryKeys.deals.one(id),
    staleTime: STALE,
    queryFn: async (): Promise<Deal | null> => {
      const { data, error } = await sb
        .from(TABLE.deals)
        .select(DEAL_SELECT)
        .eq("id", id)
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw error;
      return data ? sortedParties(data as Deal) : null;
    },
  });
}

export interface ActivePropertyDeal {
  id: string;
  status: DealStatus;
}

export function useActiveDealForProperty(propertyId: string | null) {
  return useQuery({
    queryKey: queryKeys.deals.activeForProperty(propertyId ?? ""),
    staleTime: STALE,
    enabled: !!propertyId,
    queryFn: async (): Promise<ActivePropertyDeal | null> => {
      const { data, error } = await sb
        .from(TABLE.deals)
        .select("id, status")
        .eq("property_id", propertyId as string)
        .is("deleted_at", null)
        .not("status", "in", "(cancelled,settled)")
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as ActivePropertyDeal | null;
    },
  });
}

export function useCreateDeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      propertyId: string;
      propertyLabel: string;
      companyId: string | null;
      purchasePrice: number | null;
    }): Promise<string> => {
      const { data, error } = await sb
        .from(TABLE.deals)
        .insert({
          property_id: input.propertyId,
          property_label: input.propertyLabel,
          company_id: input.companyId,
          purchase_price: input.purchasePrice,
          created_by: await actorEmail(),
        })
        .select("id")
        .single();
      if (error) throw error;
      return (data as { id: string }).id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.deals.all }),
  });
}

export function useSaveDeal(dealId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      deal: DealInput;
      sides: DealSideInput[];
      costs: DealCostInput[];
      complete: boolean;
    }) => {
      const { error } = await sb.rpc("save_deal", {
        p_deal_id: dealId,
        p_deal: input.deal,
        p_sides: input.sides,
        p_costs: input.costs,
        p_status: input.complete ? "ready" : "incomplete",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.deals.all }),
  });
}

export function useApproveDeal(dealId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await sb.rpc("approve_deal", { p_deal_id: dealId });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.deals.all }),
  });
}

export interface DealCrmChange {
  field: string;
  was: string | null;
  became: string | null;
}

export function useDealCrmChanges(dealId: string) {
  return useQuery({
    queryKey: queryKeys.deals.crmChanges(dealId),
    queryFn: async (): Promise<DealCrmChange[]> => {
      const { data, error } = await sb.rpc("deal_crm_changes", { p_deal_id: dealId });
      if (error) throw error;
      return (data ?? []) as DealCrmChange[];
    },
    enabled: !!dealId,
  });
}

export function useDealsWithCrmChanges() {
  return useQuery({
    queryKey: queryKeys.deals.dealsWithCrmChanges,
    staleTime: STALE,
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await sb.rpc("deals_with_crm_changes");
      if (error) throw error;
      return new Set((data ?? []).map((row: { deal_id: string }) => row.deal_id));
    },
  });
}

export function useAcknowledgeDealCrmChanges(dealId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await sb.rpc("acknowledge_deal_crm_changes", { p_deal_id: dealId });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.deals.crmChanges(dealId) });
      qc.invalidateQueries({ queryKey: queryKeys.deals.all });
    },
  });
}

export function useCreateDealInvoices(dealId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (invoices: DealInvoiceInput[]) => {
      const { error } = await sb.rpc("create_deal_invoices", {
        p_deal_id: dealId,
        p_invoices: invoices,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.deals.all });
      qc.invalidateQueries({ queryKey: ["outgoing_invoices"] });
    },
  });
}
