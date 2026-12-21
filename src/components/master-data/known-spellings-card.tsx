import { Loader2, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SectionSkeleton } from "@/components/records/section-skeleton";
import {
  useAddEntityAlias,
  useDeactivateEntityAlias,
  useEntityAliases,
  type EntityAliasType,
} from "@/data";
import { errorText } from "@/lib/data/format";
import { useAuth } from "@/lib/auth";
import { PERMISSIONS } from "@/config/permissions";

// Not the pipeline's own shortest_alias_worth_finding (8) -- that only gates ONE of its two
// matching paths, finding an alias embedded inside a longer line, and the pipeline already
// enforces it there itself, at matching time, regardless of what is stored. A short alias is
// never unsafe to store: the OTHER path, an exact whole-line match, has no length risk at all, and
// blocking short aliases here would only stop a legitimate short exact match (a nickname, a first
// name alone) from ever being entered. This is a sanity floor only, the same for every type.
const ALIAS_MIN_LENGTH = 3;
const ALIAS_MAX_LENGTH = 200;

/**
 * The spellings one entity is known by, as its own card.
 *
 * One component for companies, properties and suppliers, because the table behind it is one table
 * and the rules are the same for all three. It used to exist only on the supplier page, inline --
 * where it mattered least: the pipeline's resolver reads 'gesellschaft' and 'objekt' aliases to map
 * a name on a document to a code, and never reads 'lieferant' ones at all.
 *
 * `entityCode` is the CODE for companies and properties ('IMKO', 'DO-SUM') and the uuid for
 * suppliers, matching what entity_aliases.entity_code holds for each type.
 */
export function KnownSpellingsCard({
  entityType,
  entityCode,
  className,
  /**
   * Draw the card's outline.
   *
   * Off where the surrounding sections have none: on the supplier page the neighbouring cards are
   * plain `rounded-xl bg-card`, so an outlined card among them reads as a different kind of thing
   * rather than as one more section.
   */
  frame = true,
}: {
  entityType: EntityAliasType;
  entityCode: string;
  className?: string;
  frame?: boolean;
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const canWriteMasterData = can(PERMISSIONS.masterDataWrite);
  const aliasesQ = useEntityAliases(entityType, entityCode);
  const addAlias = useAddEntityAlias(entityType, entityCode);
  const deactivateAlias = useDeactivateEntityAlias(entityType, entityCode);
  const [newerAlias, setNewerAlias] = useState("");

  // undefined (not an empty array) means "still loading" -- an empty array is a real, confirmed
  // answer and must not render the same way a query that hasn't come back yet does.
  const aliasesReady = aliasesQ.data !== undefined;
  const active = useMemo(() => (aliasesQ.data ?? []).filter((a) => a.is_active), [aliasesQ.data]);

  // Case and inner spacing only -- the same fold entity_aliases_one_owner_uniq uses, so the
  // client-side duplicate check and the database's agree on what counts as the same spelling.
  const folded = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

  const trimmedNewerAlias = newerAlias.trim();
  const tooShort = trimmedNewerAlias.length > 0 && trimmedNewerAlias.length < ALIAS_MIN_LENGTH;
  const canAdd = trimmedNewerAlias.length >= ALIAS_MIN_LENGTH && !addAlias.isPending;

  return (
    <section
      className={`rounded-xl bg-card p-5 ${frame ? "border border-border" : ""} ${className ?? ""}`}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t(entityType === "private" ? "aliases.titlePrivate" : "aliases.title")}
        </h2>
        {active.length > 0 && (
          <span className="text-xs tabular-nums text-muted-foreground">
            {t("aliases.count", { count: active.length })}
          </span>
        )}
      </div>
      <p className="mb-4 text-xs text-muted-foreground">{t(`aliases.note.${entityType}`)}</p>

      {/* Capped so an empty text field doesn't stretch across a full-width tab panel -- this
          card used to only ever sit in a narrower grid column, which kept it short by accident. */}
      {canWriteMasterData && (
        <>
          <div className="mb-1 flex max-w-md items-center gap-2">
            <Input
              value={newerAlias}
              onChange={(e) => setNewerAlias(e.target.value)}
              placeholder={t("aliases.placeholder")}
              className="text-sm"
              maxLength={ALIAS_MAX_LENGTH}
              aria-invalid={tooShort}
              disabled={addAlias.isPending}
              onKeyDown={(e) => {
                if (e.key === "Enter" && canAdd) e.currentTarget.blur();
              }}
            />
            <Button
              size="sm"
              variant="outline"
              className="shrink-0 gap-1.5"
              disabled={!canAdd}
              onClick={() => {
                const value = trimmedNewerAlias;
                // Checked here first so an exact duplicate on THIS entity reads as a sentence rather
                // than a round-trip and a constraint name. A spelling another entity holds cannot be
                // checked from here -- that needs the whole table -- so it comes back as ALIAS_CLAIMED.
                if (active.some((a) => folded(a.alias) === folded(value))) {
                  toast.error(t("aliases.toast.alreadyExists"));
                  return;
                }
                addAlias.mutate(value, {
                  onSuccess: () => {
                    setNewerAlias("");
                    toast.success(t("aliases.toast.added", { alias: value }));
                  },
                  onError: (e) => {
                    const reason = errorText(e);
                    if (reason === "ALIAS_CLAIMED") {
                      toast.error(t("aliases.toast.claimedByOther", { alias: value }));
                    } else if (reason === "ALIAS_EXISTS") {
                      toast.error(t("aliases.toast.alreadyExists"));
                    } else if (reason === "ALIAS_TOO_SHORT") {
                      toast.error(t("aliases.toast.tooShort", { count: ALIAS_MIN_LENGTH }));
                    } else {
                      toast.error(t("aliases.toast.failed", { error: reason }));
                    }
                  },
                });
              }}
            >
              {addAlias.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Plus className="size-3.5" />
              )}
              {t("aliases.add")}
            </Button>
          </div>
          <p className="mb-3 min-h-[1rem] text-xs text-destructive">
            {tooShort ? t("aliases.toast.tooShort", { count: ALIAS_MIN_LENGTH }) : null}
          </p>
        </>
      )}

      {!aliasesReady ? (
        <SectionSkeleton className="h-16" />
      ) : (
        <ul className="max-h-[18rem] space-y-1.5 overflow-y-auto pr-1">
          {active.map((a) => {
            // One shared mutation for every row, so "which row" is read off its own variables
            // rather than a second piece of state that could drift from what is actually pending.
            const removingThis = deactivateAlias.isPending && deactivateAlias.variables === a.id;
            return (
              <li
                key={a.id}
                className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs"
              >
                <span className="min-w-0 truncate text-foreground">{a.alias}</span>
                {canWriteMasterData && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <button
                        className="flex size-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-destructive disabled:pointer-events-none disabled:opacity-60"
                        aria-label={t("aliases.remove")}
                        disabled={removingThis}
                      >
                        {removingThis ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <X className="size-3.5" />
                        )}
                      </button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t("aliases.confirm.title")}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {t("aliases.confirm.desc", { alias: a.alias })}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={deactivateAlias.isPending}>
                          {t("aliases.confirm.cancel")}
                        </AlertDialogCancel>
                        <AlertDialogAction
                          disabled={deactivateAlias.isPending}
                          onClick={() =>
                            deactivateAlias.mutate(a.id, {
                              onSuccess: () =>
                                toast.success(t("aliases.toast.removed", { alias: a.alias })),
                              onError: (e) =>
                                toast.error(t("aliases.toast.failed", { error: errorText(e) })),
                            })
                          }
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          {removingThis && <Loader2 className="size-3.5 animate-spin" />}
                          {t("aliases.confirm.confirm")}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </li>
            );
          })}
          {active.length === 0 && (
            <li className="rounded-md border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
              {t("aliases.empty")}
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
