import { useCallback, useMemo } from "react";

import type { AccessPermission } from "@/components/access/types";
import { groupPermissions, groupState } from "@/config/permission-groups";
import type { PermissionRow } from "@/data";
import { useTranslation } from "@/lib/i18n";

// The Switch + tooltip alone, shared by the desktop table cell and the mobile card row below —
// same control, two different wrappers around it. forcedByRole: admins are always trusted for all
// three -- shown as on-and-disabled rather than hidden, so it's still visible *why* an admin can
// book/approve/pay, instead of that answer only existing implicitly in the role column.
/**
 * What each ROLE grants. Renders the shared, project-agnostic `PermissionMatrix`; this wrapper only
 * supplies this Hub's data source and labels.
 *
 * Changing a cell moves everyone holding that role who has no personal exception — the one control
 * here with blast radius beyond a single employee, hence the note and the change_history entry
 * `useSetRolePermission` writes.
 */
/**
 * A catalogue row -> what the admin actually reads beside the checkbox.
 *
 * The wording comes from the LOCALE, keyed by the permission key, not from the database. It is UI
 * copy: rewording "Rechnungen freigeben" into something a layman follows should be a front-end
 * edit, not a migration against production. The `permissions` table's own label/description
 * columns stay as the FALLBACK, so a key added by a future seed still renders a sentence rather
 * than a raw key.
 *
 * The key's dots nest, so `invoices.book` resolves `permissions.invoices.book.label`.
 */
function usePermissionText() {
  const { t, i18n } = useTranslation();
  const german = i18n.language.startsWith("de");
  return useCallback(
    (p: PermissionRow): AccessPermission => ({
      key: p.key,
      category: p.category,
      label: t(`permissions.${p.key}.label`, {
        defaultValue: (german ? p.label_de : p.label_en) ?? p.key,
      }),
      description: t(`permissions.${p.key}.desc`, {
        // Falls back to the German text rather than showing nothing, for a Hub whose seed has not
        // supplied the English half yet.
        defaultValue: (german ? p.description_de : p.description_en) ?? p.description_de ?? "",
      }),
    }),
    [t, german],
  );
}

export function usePermissionRows(catalogue: PermissionRow[] | undefined) {
  const { t } = useTranslation();
  const permissionText = usePermissionText();
  return useMemo(() => {
    const byKey = new Map((catalogue ?? []).map((p) => [p.key, p]));
    const groups = groupPermissions([...byKey.keys()]);
    const members = new Map(groups.map((group) => [group.id, group.keys]));
    const rows: AccessPermission[] = groups.map((group) => {
      const own = byKey.get(group.id);
      if (own) return { ...permissionText(own), category: "rights" };
      return {
        key: group.id,
        category: "rights",
        label: t(`team.permissions.group.${group.id}.label`),
        description: t(`team.permissions.group.${group.id}.desc`),
      };
    });
    const rowsIn = (held: string[], state: "all" | "some") => {
      const heldSet = new Set(held);
      return groups
        .filter((group) => groupState(group.keys, heldSet) === state)
        .map((group) => group.id);
    };
    return {
      rows,
      membersOf: (rowId: string) => members.get(rowId) ?? [],
      fullRows: (held: string[]) => rowsIn(held, "all"),
      partialRows: (held: string[]) => rowsIn(held, "some"),
      partialNotes: (held: string[]) => {
        const heldSet = new Set(held);
        return Object.fromEntries(
          rowsIn(held, "some").map((rowId) => {
            const missing = (members.get(rowId) ?? [])
              .filter((key) => !heldSet.has(key))
              .map((key) => permissionText(byKey.get(key)!).label);
            return [rowId, t("team.permissions.without", { list: missing.join("; ") })];
          }),
        );
      },
    };
  }, [catalogue, permissionText, t]);
}
