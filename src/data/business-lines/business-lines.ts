import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { TABLE } from "@/config/tables";
import { STALE, actorEmail, sb } from "@/data/client";
import { useFeatureGate } from "@/data/use-feature";
import { PERMISSIONS } from "@/config/permissions";
import { requiredReason } from "@/data/shared";
import { queryKeys } from "@/data/keys";

export type VatTreatment = "taxable" | "exempt" | "mixed";

export interface BusinessLine {
  id: string;
  code: string;
  name: string;
  name_en: string | null;
  vat_treatment: VatTreatment;
}

export interface PropertyAssignment {
  id: string;
  property_id: string;
  business_line_id: string;
  company_id: string;
  note: string | null;
}

export interface PropertyAssignmentInput {
  property_id: string;
  business_line_id: string;
  company_id: string;
  note: string | null;
}

export interface BusinessLineInput {
  code: string;
  name: string;
  name_en: string | null;
  vat_treatment: VatTreatment;
}

export const BUSINESS_LINE_CODE_PATTERN = /^[A-Z0-9_-]{1,8}$/;

export function normalizeBusinessLineCode(code: string): string {
  return code.trim().toUpperCase();
}

function invalidateBusinessLines(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: queryKeys.businessLines.all });
}

export function useBusinessLines() {
  const enabled = useFeatureGate(PERMISSIONS.pageBusinessLines);
  return useQuery({
    queryKey: queryKeys.businessLines.all,
    staleTime: STALE,
    enabled,
    queryFn: async (): Promise<BusinessLine[]> => {
      const { data, error } = await sb
        .from(TABLE.businessLine)
        .select("id, code, name, name_en, vat_treatment")
        .is("deleted_at", null)
        .order("code", { ascending: true });
      if (error) throw error;
      return (data ?? []) as BusinessLine[];
    },
  });
}

export function usePropertyAssignments() {
  return useQuery({
    queryKey: queryKeys.businessLines.assignments,
    staleTime: STALE,
    queryFn: async (): Promise<PropertyAssignment[]> => {
      const { data, error } = await sb
        .from(TABLE.propertyAssignment)
        .select("id, property_id, business_line_id, company_id, note")
        .is("deleted_at", null);
      if (error) throw error;
      return (data ?? []) as PropertyAssignment[];
    },
  });
}

export function useCreateBusinessLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: BusinessLineInput) => {
      const { error } = await sb.from(TABLE.businessLine).insert({
        code: normalizeBusinessLineCode(input.code),
        name: input.name.trim(),
        name_en: input.name_en?.trim() || null,
        vat_treatment: input.vat_treatment,
      });
      if (error) throw error;
    },
    onSuccess: () => invalidateBusinessLines(qc),
  });
}

export function useUpdateBusinessLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id: string; previousCode: string; input: BusinessLineInput }) => {
      const code = normalizeBusinessLineCode(args.input.code);
      if (code !== args.previousCode) {
        const { error: renameError } = await sb.rpc("rename_business_line_code", {
          p_id: args.id,
          p_code: code,
        });
        if (renameError) throw renameError;
      }
      const { error } = await sb
        .from(TABLE.businessLine)
        .update({
          name: args.input.name.trim(),
          name_en: args.input.name_en?.trim() || null,
          vat_treatment: args.input.vat_treatment,
          updated_at: new Date().toISOString(),
        })
        .eq("id", args.id);
      if (error) throw error;
    },
    onSuccess: () => invalidateBusinessLines(qc),
  });
}

export function useSoftDeleteBusinessLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id: string; reason: string }) => {
      const actor = await actorEmail();
      const { error } = await sb
        .from(TABLE.businessLine)
        .update({
          deleted_at: new Date().toISOString(),
          deleted_by: actor,
          delete_reason: requiredReason(args.reason),
        })
        .eq("id", args.id);
      if (error) throw error;
    },
    onSuccess: () => invalidateBusinessLines(qc),
  });
}

export function useSavePropertyAssignment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id: string | null; input: PropertyAssignmentInput }) => {
      const row = {
        property_id: args.input.property_id,
        business_line_id: args.input.business_line_id,
        company_id: args.input.company_id,
        note: args.input.note?.trim() || null,
      };
      const { error } = args.id
        ? await sb
            .from(TABLE.propertyAssignment)
            .update({ ...row, updated_at: new Date().toISOString() })
            .eq("id", args.id)
        : await sb.from(TABLE.propertyAssignment).insert(row);
      if (error) throw error;
    },
    onSuccess: () => invalidateBusinessLines(qc),
  });
}

export function useSoftDeletePropertyAssignment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id: string; reason: string }) => {
      const actor = await actorEmail();
      const { error } = await sb
        .from(TABLE.propertyAssignment)
        .update({
          deleted_at: new Date().toISOString(),
          deleted_by: actor,
          delete_reason: requiredReason(args.reason),
        })
        .eq("id", args.id);
      if (error) throw error;
    },
    onSuccess: () => invalidateBusinessLines(qc),
  });
}
