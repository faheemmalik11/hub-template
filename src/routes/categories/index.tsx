import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useMemo, useState } from "react";
import { Loader2, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  useCostAnalysisCategories,
  useLexofficeCategories,
  useSoftDeleteCostAnalysisCategory,
  useUpdateCostAnalysisCategory,
} from "@/data";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/documents/query-states";
import { useTranslation } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import type { CostAnalysisCategory } from "@/lib/data/types";
import { LEER } from "@/components/assignment/rule-row";
import { ChartOfAccountsTab } from "@/components/assignment/chart-of-accounts-tab";
import { NewCategoryDialog } from "@/components/categories/new-category-dialog";
import { shouldShowCategoryTypeColumn } from "@/components/categories/category-columns";
import { pageTitle } from "@/config/brand";
import { errorText } from "@/lib/data/format";
import { useFeature } from "@/data/use-feature";
import { PERMISSIONS } from "@/config/permissions";
import { tabSearch, useTabParam } from "@/lib/use-tab-param";

export const Route = createFileRoute("/categories/")({
  validateSearch: tabSearch,
  head: () => ({ meta: [{ title: pageTitle("Kategorien") }] }),
  staticData: { titleKey: "categories" },
  component: CategoriesPage,
});

const CATEGORY_TABS = ["categories", "chartOfAccounts"] as const;

function CategoriesPage() {
  const { t } = useTranslation();
  const chartOfAccountsTabOn = useFeature(PERMISSIONS.categoriesChartOfAccountsTab);
  const [tab, setTab] = useTabParam(CATEGORY_TABS, "categories");
  return (
    <div>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
        {t("categories.list.title")}
      </h1>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        {t("categories.list.subtitle")}
      </p>

      <div data-tour="assignment-categories" className="mt-6">
        {chartOfAccountsTabOn ? (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="categories">{t("categories.tab.categories")}</TabsTrigger>
              <TabsTrigger value="chartOfAccounts">
                {t("categories.tab.chartOfAccounts")}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="categories" className="mt-6">
              <CategoriesTab />
            </TabsContent>
            <TabsContent value="chartOfAccounts" className="mt-6">
              <ChartOfAccountsTab />
            </TabsContent>
          </Tabs>
        ) : (
          <CategoriesTab />
        )}
      </div>
    </div>
  );
}

function CategoriesTab() {
  const { t } = useTranslation();
  const categoriesQ = useCostAnalysisCategories();
  const categories = useMemo(() => categoriesQ.data ?? [], [categoriesQ.data]);
  const { can } = useAuth();
  const canWriteMasterData = can(PERMISSIONS.masterDataWrite);
  const lexofficeDocumentSyncOn = useFeature(PERMISSIONS.lexofficeDocumentSync);
  const lexofficeCategoriesQ = useLexofficeCategories(lexofficeDocumentSyncOn);
  const showTypeColumn = useMemo(() => shouldShowCategoryTypeColumn(categories), [categories]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const coarse = useMemo(
    () => categories.filter((c) => !c.parent_id).sort((a, b) => a.name.localeCompare(b.name)),
    [categories],
  );
  const childrenOf = useMemo(() => {
    const m = new Map<string, CostAnalysisCategory[]>();
    for (const c of categories) {
      if (!c.parent_id) continue;
      const list = m.get(c.parent_id) ?? [];
      list.push(c);
      m.set(c.parent_id, list);
    }
    for (const list of m.values()) list.sort((a, b) => a.name.localeCompare(b.name));
    return m;
  }, [categories]);

  // Filtering a two-level tree, not a flat list, so a match has two shapes. A group whose own name
  // or note matches keeps ALL of its children -- searching "Raumkosten" should show that group
  // whole, not an empty one. A group that only matches through a child shows just the children
  // that matched, and is force-opened at the render sites below: a result you cannot see is not a
  // result. Drag order is untouched -- `coarse` is already in sort_order and this only removes
  // rows from it.
  const q = search.trim().toLowerCase();
  const match = useMemo(() => {
    const matches = (c: CostAnalysisCategory) =>
      `${c.name} ${c.note ?? ""}`.toLowerCase().includes(q);
    const out: { group: CostAnalysisCategory; kids: CostAnalysisCategory[]; onlyKind: boolean }[] =
      [];
    for (const group of coarse) {
      const kids = childrenOf.get(group.id) ?? [];
      if (!q || matches(group)) {
        out.push({ group, kids, onlyKind: false });
        continue;
      }
      const kinder = kids.filter(matches);
      if (kinder.length > 0) out.push({ group, kids: kinder, onlyKind: true });
    }
    return out;
  }, [coarse, childrenOf, q]);

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div>
      {/* ~19 coarse groups today, several with double-digit child counts, and no way to jump to
          one by name. Same client-side bar the other master-data tables use. */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("categories.search")}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          {lexofficeDocumentSyncOn && (
            <Button
              type="button"
              variant="outline"
              disabled={lexofficeCategoriesQ.isFetching}
              onClick={async () => {
                const result = await lexofficeCategoriesQ.refetch();
                if (result.error) {
                  toast.error(t("categories.toast.lexwareCategoriesRefreshFailed"), {
                    description: errorText(result.error),
                  });
                } else {
                  toast.success(t("categories.toast.lexwareCategoriesRefreshed"));
                }
              }}
            >
              <RefreshCw
                className={cn("size-4", lexofficeCategoriesQ.isFetching && "animate-spin")}
              />
              {t("categories.field.lexwareCategoryRefresh")}
            </Button>
          )}
          {canWriteMasterData && <NewCategoryDialog categories={categories} />}
        </div>
      </div>

      {categoriesQ.isError ? (
        <div className="mt-6">
          <ErrorState error={categoriesQ.error} onRetry={() => categoriesQ.refetch()} />
        </div>
      ) : categoriesQ.isLoading ? (
        <div className="mt-6">
          <TableSkeleton
            rows={8}
            cols={(lexofficeDocumentSyncOn ? 4 : 3) + (showTypeColumn ? 1 : 0)}
          />
        </div>
      ) : coarse.length === 0 ? (
        <p className="mt-6 rounded-xl border border-border p-8 text-center text-sm text-muted-foreground">
          {t("categories.empty")}
        </p>
      ) : (
        <>
          <div className="mt-6 hidden rounded-xl border border-border sm:block overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("categories.col.name")}</TableHead>
                  {showTypeColumn && <TableHead>{t("categories.col.type")}</TableHead>}
                  <TableHead>{t("categories.col.hint")}</TableHead>
                  {lexofficeDocumentSyncOn && (
                    <TableHead>{t("categories.col.lexwareCategory")}</TableHead>
                  )}
                  <TableHead className="text-right">{t("categories.col.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {match.map(({ group, kids, onlyKind }) => {
                  // Force-opened when the group itself did not match: the row that matched is a
                  // child, so collapsing it would hide the only reason this group is on screen.
                  const isOpen = expanded.has(group.id) || onlyKind;
                  return (
                    <Fragment key={group.id}>
                      <TableRow className={cn(!group.is_active && "opacity-60")}>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggle(group.id)}
                              className="flex items-center gap-1.5 font-medium text-foreground"
                            >
                              {kids.length > 0 && (
                                <span className="text-muted-foreground">{isOpen ? "▾" : "▸"}</span>
                              )}
                              {group.name}
                              <span className="text-xs font-normal text-muted-foreground">
                                ({kids.length})
                              </span>
                            </button>
                          </div>
                        </TableCell>
                        {showTypeColumn && (
                          <TableCell className="text-xs text-muted-foreground">
                            {t(
                              `categories.block.${group.direction === "incoming" ? "einnahmen" : "kosten"}`,
                            )}
                          </TableCell>
                        )}
                        <TableCell className="text-xs text-muted-foreground">
                          {group.note}
                        </TableCell>
                        {lexofficeDocumentSyncOn && (
                          <TableCell>
                            <LexwareCategoryCell category={group} readOnly={!canWriteMasterData} />
                          </TableCell>
                        )}
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {/* The spec's "+ on a parent adds a subcategory beneath it". */}
                            {canWriteMasterData && (
                              <NewCategoryDialog
                                categories={categories}
                                presetParentId={group.id}
                              />
                            )}
                            {canWriteMasterData && <CategoryActions category={group} />}
                          </div>
                        </TableCell>
                      </TableRow>
                      {isOpen
                        ? kids.map((k) => (
                            <TableRow key={k.id} className={cn(!k.is_active && "opacity-60")}>
                              <TableCell className="pl-8 text-sm text-foreground">
                                {k.name}
                              </TableCell>
                              {showTypeColumn && (
                                <TableCell className="text-xs text-muted-foreground">
                                  {t(
                                    `categories.block.${k.direction === "incoming" ? "einnahmen" : "kosten"}`,
                                  )}
                                </TableCell>
                              )}
                              <TableCell className="text-xs text-muted-foreground">
                                {k.note}
                              </TableCell>
                              {lexofficeDocumentSyncOn && (
                                <TableCell>
                                  <LexwareCategoryCell
                                    category={k}
                                    readOnly={!canWriteMasterData}
                                  />
                                </TableCell>
                              )}
                              <TableCell className="text-right">
                                {canWriteMasterData && <CategoryActions category={k} />}
                              </TableCell>
                            </TableRow>
                          ))
                        : null}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Below `sm`: one card per top-level category, children nested inside when expanded. */}
          <div className="mt-6 space-y-3 sm:hidden">
            {match.map(({ group, kids, onlyKind }) => {
              const isOpen = expanded.has(group.id) || onlyKind;
              return (
                <div
                  key={group.id}
                  className={cn(
                    "rounded-xl border border-border bg-card p-4",
                    !group.is_active && "opacity-60",
                  )}
                >
                  {/* Name on its own full-width row (wraps rather than truncates — the actions
                      below used to sit alongside it and crowded even mid-length names down to a
                      few characters plus an ellipsis) and the actions on the row underneath. */}
                  <button
                    type="button"
                    onClick={() => toggle(group.id)}
                    className="flex w-full items-start gap-1.5 text-left font-medium text-foreground"
                  >
                    {kids.length > 0 && (
                      <span className="mt-px shrink-0 text-muted-foreground">
                        {isOpen ? "▾" : "▸"}
                      </span>
                    )}
                    <span>
                      {group.name}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        ({kids.length})
                      </span>
                    </span>
                  </button>
                  {showTypeColumn && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t(
                        `categories.block.${group.direction === "incoming" ? "einnahmen" : "kosten"}`,
                      )}
                    </p>
                  )}
                  {group.note && <p className="mt-1 text-xs text-muted-foreground">{group.note}</p>}
                  {lexofficeDocumentSyncOn && (
                    <div className="mt-2">
                      <LexwareCategoryCell category={group} readOnly={!canWriteMasterData} />
                    </div>
                  )}
                  <div className="mt-2 flex items-center gap-1">
                    {canWriteMasterData && (
                      <NewCategoryDialog categories={categories} presetParentId={group.id} />
                    )}
                    {canWriteMasterData && <CategoryActions category={group} />}
                  </div>
                  {isOpen && kids.length > 0 && (
                    <div className="mt-3 space-y-3 border-t border-border pt-3">
                      {kids.map((k) => (
                        <div key={k.id} className={cn("pl-3", !k.is_active && "opacity-60")}>
                          <p className="text-sm text-foreground">{k.name}</p>
                          {showTypeColumn && (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {t(
                                `categories.block.${k.direction === "incoming" ? "einnahmen" : "kosten"}`,
                              )}
                            </p>
                          )}
                          {k.note && (
                            <p className="mt-0.5 text-xs text-muted-foreground">{k.note}</p>
                          )}
                          {lexofficeDocumentSyncOn && (
                            <div className="mt-1.5">
                              <LexwareCategoryCell category={k} readOnly={!canWriteMasterData} />
                            </div>
                          )}
                          <div className="mt-1.5">
                            {canWriteMasterData && <CategoryActions category={k} />}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {match.length === 0 ? (
            <div className="mt-6">
              <EmptyState title={t("categories.noMatches")} hint={t("categories.noMatchesHint")} />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function CategoryActions({ category }: { category: CostAnalysisCategory }) {
  const { t } = useTranslation();
  const update = useUpdateCostAnalysisCategory();
  const remove = useSoftDeleteCostAnalysisCategory();
  const [editOpen, setEditOpen] = useState(false);
  // One input box (German — the audience for this admin screen). name_en has no separate entry
  // point here and is simply kept equal to name for a category created or renamed this way; it
  // only carries a real translation for the categories seeded from Appendix A3 (migration 0030).
  const [name, setName] = useState(category.name);
  const [note, setNote] = useState(category.note ?? "");
  const [reason, setReason] = useState("");

  const normalizedNote = note.trim() === "" ? null : note.trim();
  const formIsUnchanged = name.trim() === category.name && normalizedNote === category.note;

  // Opening the dialog always starts from this category's current saved values, never from
  // whatever was left over from the last time it was opened or from a different row's edit.
  function handleEditOpenChange(open: boolean) {
    if (open) {
      setName(category.name);
      setNote(category.note ?? "");
    }
    setEditOpen(open);
  }

  return (
    <div className="flex justify-end gap-1">
      <Dialog open={editOpen} onOpenChange={handleEditOpenChange}>
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm">
            {t("categories.action.edit")}
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("categories.edit.title")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>{t("categories.field.name")}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t("categories.field.note")}</Label>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              {t("assignmentRules.action.cancel")}
            </Button>
            <Button
              disabled={update.isPending || name.trim() === "" || formIsUnchanged}
              onClick={() =>
                update.mutate(
                  {
                    id: category.id,
                    // name_en deliberately not sent: the ~106 categories seeded from Appendix A3
                    // carry a real English translation, and overwriting it with the German text on
                    // every edit would destroy that. It only ever gets set once, at creation.
                    changes: {
                      name: name.trim(),
                      note: normalizedNote,
                    },
                  },
                  {
                    onSuccess: () => {
                      toast.success(t("categories.toast.saved"));
                      setEditOpen(false);
                    },
                    onError: (e) =>
                      toast.error(
                        t("assignmentRules.toast.failed", {
                          error: errorText(e),
                        }),
                      ),
                  },
                )
              }
            >
              {t("categories.edit.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="size-4" />
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("categories.delete.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("categories.delete.desc", { name: category.name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("assignmentRules.action.reasonPlaceholder")}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>
              {t("assignmentRules.action.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!reason.trim() || remove.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() =>
                remove.mutate(
                  { id: category.id, reason: reason.trim() },
                  {
                    onSuccess: () => toast.success(t("categories.toast.deleted")),
                    onError: (e) =>
                      toast.error(
                        t("assignmentRules.toast.failed", {
                          error: errorText(e),
                        }),
                      ),
                  },
                )
              }
            >
              {t("assignmentRules.action.deleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function LexwareCategoryCell({
  category,
  readOnly,
}: {
  category: CostAnalysisCategory;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const lexofficeCategories = useLexofficeCategories(true);
  const update = useUpdateCostAnalysisCategory();

  if (lexofficeCategories.isLoading) {
    return <Loader2 className="size-4 animate-spin text-muted-foreground" />;
  }

  if (lexofficeCategories.isError) {
    return <p className="text-xs text-destructive">{t("categories.field.lexwareCategoryError")}</p>;
  }

  return (
    <Combobox
      value={category.lexware_category_id}
      onValueChange={(next) =>
        update.mutate(
          { id: category.id, changes: { lexware_category_id: next === LEER ? null : next } },
          {
            onError: (e) => toast.error(t("assignmentRules.toast.failed", { error: errorText(e) })),
          },
        )
      }
      disabled={update.isPending || readOnly}
      className="w-full max-w-[16rem] min-w-[12rem]"
      options={[
        { value: LEER, label: t("categories.field.lexwareCategoryNone") },
        ...(lexofficeCategories.data ?? []).map((c) => ({ value: c.id, label: c.name })),
      ]}
    />
  );
}
