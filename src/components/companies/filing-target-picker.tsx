import { useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FolderTreePicker } from "@/components/inbox/folder-tree-picker";
import { Input } from "@/components/ui/input";
import {
  useDefaultSharePointSite,
  useFindSharePointSite,
  useSharePointFolders,
  useSharePointSiteById,
} from "@/data/folders/sharepoint";
import type { SharePointSite } from "@/lib/graph/drive-folders.server";
import { useTranslation } from "@/lib/i18n";

// Sites.Selected has no "list what I can see" endpoint, so a site is resolved by its address, not searched.
function siteErrorKey(code: string | undefined): string {
  switch (code) {
    case "SITE_NOT_FOUND":
      return "companies.detail.field.filingSiteNotFound";
    case "SITE_ACCESS_DENIED":
      return "companies.detail.field.filingSiteAccessDenied";
    case "SITE_NETWORK_ERROR":
      return "companies.detail.field.filingSiteNetworkError";
    default:
      return "companies.detail.field.filingLoadFailed";
  }
}

export function FilingTargetPicker({
  siteId,
  onSiteChange,
  binding,
  onBindingChange,
  disabled,
  stacked = false,
  folderLabel,
  folderPlaceholder,
  folderPlaceholderNoSite,
  folderHint,
}: {
  siteId: string;
  onSiteChange: (siteId: string, site: SharePointSite | null) => void;
  binding: string;
  onBindingChange: (binding: string, displayName: string | null) => void;
  disabled?: boolean;
  // One control per row instead of two side by side, for a narrow column.
  stacked?: boolean;
  folderLabel?: string;
  folderPlaceholder?: string;
  folderPlaceholderNoSite?: string;
  folderHint?: string;
}) {
  const { t } = useTranslation();
  const [addressDraft, setAddressDraft] = useState("");
  const connected = useSharePointSiteById(disabled ? null : siteId || null);
  const connect = useFindSharePointSite();
  const detected = useDefaultSharePointSite(!disabled && !siteId);
  const folders = useSharePointFolders(disabled ? null : siteId || null);

  const connectedName = connected.data?.name;
  const trimmedDraft = addressDraft.trim();

  function tryConnect() {
    if (!trimmedDraft || disabled || connect.isPending) return;
    connect.mutate(trimmedDraft, {
      onSuccess: (site) => {
        onSiteChange(site.id, site);
        onBindingChange("", null);
        setAddressDraft("");
      },
    });
  }

  function useDetectedSite() {
    if (!detected.data) return;
    onSiteChange(detected.data.id, detected.data);
    onBindingChange("", null);
  }

  function changeSite() {
    onSiteChange("", null);
    onBindingChange("", null);
  }

  // createServerFn ships only an Error's message to the client, so the server encodes the
  // error code as the message itself rather than a sentence (see sharepoint.functions.ts).
  const siteErrorCode = connect.isError
    ? connect.error instanceof Error
      ? connect.error.message
      : undefined
    : connected.isError
      ? connected.error instanceof Error
        ? connected.error.message
        : undefined
      : undefined;

  return (
    <div className={stacked ? "grid gap-4" : "grid gap-4 sm:grid-cols-2"}>
      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            {t("companies.detail.field.filingSite")}
          </h3>
          {siteId ? (
            <button
              type="button"
              onClick={() => connected.refetch()}
              disabled={connected.isFetching || disabled}
              className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className={connected.isFetching ? "size-3 animate-spin" : "size-3"} />
              {t("companies.detail.field.filingRefresh")}
            </button>
          ) : null}
        </div>

        {siteId && connectedName ? (
          <div className="space-y-1.5">
            <p className="truncate rounded-md border border-border bg-muted/50 px-3 py-2 text-sm font-medium">
              {connectedName}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={changeSite}
            >
              {t("companies.detail.field.filingChangeSite")}
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {detected.data ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/50 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">
                    {t("companies.detail.field.filingSiteDetectedLabel")}
                  </p>
                  <p className="truncate text-sm font-medium">{detected.data.name}</p>
                </div>
                <Button type="button" size="sm" disabled={disabled} onClick={useDetectedSite}>
                  {t("companies.detail.field.filingUseThisSite")}
                </Button>
              </div>
            ) : null}
            <div className="flex gap-2">
              <Input
                value={addressDraft}
                onChange={(e) => setAddressDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    tryConnect();
                  }
                }}
                placeholder={t("companies.detail.field.filingSiteAddressPlaceholder")}
                disabled={disabled || connect.isPending}
              />
              <Button
                type="button"
                variant="outline"
                disabled={disabled || !trimmedDraft || connect.isPending}
                onClick={tryConnect}
              >
                {connect.isPending && <Loader2 aria-hidden className="size-3.5 animate-spin" />}
                {connect.isPending
                  ? t("companies.detail.field.filingLoading")
                  : t("companies.detail.field.filingConnect")}
              </Button>
            </div>
          </div>
        )}

        {siteErrorCode ? (
          <p className="text-xs text-destructive">{t(siteErrorKey(siteErrorCode))}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("companies.detail.field.filingSiteHint")}
          </p>
        )}
      </div>

      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            {folderLabel ?? t("companies.detail.field.outgoingInvoiceFilingFolder")}
          </h3>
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
              ? (folderPlaceholderNoSite ??
                t("companies.detail.field.outgoingInvoiceFilingFolderNoSite"))
              : folders.isLoading
                ? t("companies.detail.field.filingLoading")
                : (folderPlaceholder ??
                  t("companies.detail.field.outgoingInvoiceFilingFolderPlaceholder"))
          }
          disabled={disabled || !siteId || folders.isLoading}
        />
        {folders.isError ? (
          <p className="text-xs text-destructive">{t("companies.detail.field.filingLoadFailed")}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {folderHint ?? t("companies.detail.field.outgoingInvoiceFilingFolderHint")}
          </p>
        )}
      </div>
    </div>
  );
}
