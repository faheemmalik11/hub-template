import { RefreshCw } from "lucide-react";

import { Combobox } from "@/components/ui/combobox";
import { FolderTreePicker } from "@/components/inbox/folder-tree-picker";
import { Label } from "@/components/ui/label";
import { useSharePointFolders, useSharePointSites } from "@/data/folders/sharepoint";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";

/**
 * Pick a filing target in SharePoint: a site, then a folder inside it.
 *
 * The value is a binding, `driveId!itemId`, not a path. That is what the Graph upload call takes
 * and what the pipeline splits, and it survives someone renaming the folder in SharePoint. It
 * also names the document library, which matters because a company may end up with its own site.
 *
 * The folders are shown as the tree they are, the same way an Ablage card shows them: a document
 * library nests, and a flat list of names cannot tell two folders called "Rechnungen" apart.
 */
const NO_SITE = "__none__";

export function FilingTargetPicker({
  siteId,
  onSiteChange,
  binding,
  onBindingChange,
  disabled,
  stacked = false,
}: {
  siteId: string;
  onSiteChange: (siteId: string) => void;
  binding: string;
  onBindingChange: (binding: string, displayName: string | null) => void;
  disabled?: boolean;
  /** One control per row instead of two side by side, for a narrow column. */
  stacked?: boolean;
}) {
  const { t } = useTranslation();
  const sites = useSharePointSites(!disabled);
  const folders = useSharePointFolders(disabled ? null : siteId || null);

  return (
    <div className={cn("grid gap-4", !stacked && "sm:grid-cols-2")}>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label>{t("companies.detail.field.filingSite")}</Label>
          <button
            type="button"
            onClick={() => sites.refetch()}
            disabled={sites.isFetching}
            className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={sites.isFetching ? "size-3 animate-spin" : "size-3"} />
            {t("companies.detail.field.filingRefresh")}
          </button>
        </div>
        <Combobox
          value={siteId}
          onValueChange={(next) => {
            // A folder id belongs to one library, so changing the site invalidates the binding.
            onSiteChange(next === NO_SITE ? "" : next);
            if (binding) onBindingChange("", null);
          }}
          options={[
            { value: NO_SITE, label: t("companies.detail.field.filingNoSite") },
            ...(sites.data ?? []).map((site) => ({
              value: site.id,
              label: site.name,
              keywords: site.url,
            })),
          ]}
          placeholder={
            sites.isLoading
              ? t("companies.detail.field.filingLoading")
              : t("companies.detail.field.filingSitePlaceholder")
          }
          disabled={disabled || sites.isLoading}
        />
        {sites.isError ? (
          <p className="text-xs text-destructive">{t("companies.detail.field.filingLoadFailed")}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("companies.detail.field.filingSiteHint")}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label>{t("companies.detail.field.outgoingInvoiceFilingFolder")}</Label>
          <button
            type="button"
            onClick={() => folders.refetch()}
            disabled={folders.isFetching || !siteId}
            className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={folders.isFetching ? "size-3 animate-spin" : "size-3"} />
            {t("companies.detail.field.filingRefresh")}
          </button>
        </div>
        <FolderTreePicker
          folders={folders.data}
          multi={false}
          value={binding ? [binding] : []}
          onChange={(picked) => {
            const next = picked[0] ?? "";
            onBindingChange(next, folders.data?.find((f) => f.id === next)?.name ?? null);
          }}
          placeholder={
            !siteId
              ? t("companies.detail.field.filingSitePlaceholder")
              : folders.isLoading
                ? t("companies.detail.field.filingLoading")
                : t("companies.detail.field.outgoingInvoiceFilingFolderPlaceholder")
          }
          disabled={disabled || !siteId || folders.isLoading}
        />
        {folders.isError ? (
          <p className="text-xs text-destructive">{t("companies.detail.field.filingLoadFailed")}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("companies.detail.field.outgoingInvoiceFilingFolderHint")}
          </p>
        )}
      </div>
    </div>
  );
}
