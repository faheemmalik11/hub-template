import { useMemo } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import type { AccessPermission, AccessToggle } from "./types";

/**
 * What ONE subject may do, as checkboxes grouped by category.
 *
 * Props-only by design — see `types.ts`. The host passes the catalogue, the currently-held set and
 * a toggle callback; this file has no idea what a permission means or where it is stored.
 *
 * Checkboxes rather than switches: a switch reads as "turn this feature on", a checkbox as "this
 * one is included", and a permission list is a selection, not a set of appliances.
 */
export function PermissionChecklist({
  permissions,
  held,
  partialKeys,
  partialNotes,
  partialHint,
  onToggle,
  disabled = false,
  readOnlyNote,
  lockedKeys,
  lockedNote,
  categoryLabel = (c) => c,
  className,
}: {
  permissions: AccessPermission[];
  /** Keys currently in force for this subject. */
  held: string[];
  partialKeys?: string[];
  partialNotes?: Record<string, string>;
  partialHint?: string;
  onToggle: AccessToggle;
  /** Locks every box — used for a subject whose access is not editable (e.g. an owner account). */
  disabled?: boolean;
  /** Shown instead of nothing when `disabled`, so a locked list explains itself. */
  readOnlyNote?: string;
  /** Individually unavailable keys: the person editing does not hold them, so may not grant them. */
  lockedKeys?: string[];
  lockedNote?: string;
  categoryLabel?: (category: string) => string;
  className?: string;
}) {
  const groups = useMemo(() => {
    const byCategory = new Map<string, AccessPermission[]>();
    for (const p of permissions) {
      if (!byCategory.has(p.category)) byCategory.set(p.category, []);
      byCategory.get(p.category)!.push(p);
    }
    return [...byCategory.entries()];
  }, [permissions]);

  const heldSet = useMemo(() => new Set(held), [held]);
  const lockedKeySet = useMemo(() => new Set(lockedKeys ?? []), [lockedKeys]);

  const partialSet = new Set(partialKeys ?? []);

  if (groups.length === 0) return null;

  return (
    <div className={cn("space-y-3", className)}>
      {disabled && readOnlyNote && <p className="text-sm text-muted-foreground">{readOnlyNote}</p>}
      {!disabled && lockedNote && lockedKeySet.size > 0 && (
        <p className="text-sm text-muted-foreground">{lockedNote}</p>
      )}
      {partialSet.size > 0 && partialHint && (
        <p className="text-sm text-muted-foreground">{partialHint}</p>
      )}
      {groups.map(([category, entries]) => (
        <div key={category}>
          {groups.length > 1 && (
            <div className="text-sm font-semibold text-foreground">{categoryLabel(category)}</div>
          )}
          <div className="mt-1.5 grid gap-y-0.5">
            {entries.map((p) => {
              const locked = disabled || lockedKeySet.has(p.key);
              return (
                <label
                  key={p.key}
                  className={cn(
                    "flex items-start gap-2.5 rounded-md px-2 py-1.5 text-sm",
                    locked ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-muted/50",
                  )}
                >
                  <Checkbox
                    checked={partialSet.has(p.key) ? "indeterminate" : heldSet.has(p.key)}
                    disabled={locked}
                    onCheckedChange={(checked) => onToggle(p.key, checked === true)}
                    aria-label={p.label}
                  />
                  <span className="min-w-0 text-sm font-medium leading-snug text-foreground">
                    {p.label}
                    {p.description && (
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                        {p.description}
                      </span>
                    )}
                    {partialSet.has(p.key) && partialNotes?.[p.key] && (
                      <span className="mt-0.5 block text-xs font-normal text-foreground">
                        {partialNotes[p.key]}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
