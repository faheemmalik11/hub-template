import { useEffect, useState } from "react";

import type { DocumentSource } from "@/kit/adapters/document-sources";
import type { ExtraState } from "@/kit/pages/document-sources";
import { Label } from "@/components/ui/label";
import { FilingTargetPicker } from "@/components/companies/filing-target-picker";
import { useAuth } from "@/lib/auth";
import { PERMISSIONS } from "@/config/permissions";
import { useChannelFolders, useChannels, useSaveChannelFolders, useUpdateChannel } from "@/data";
import { useCopyGraphCredentialsForFiling } from "@/data/folders/sharepoint";
import type { SharePointSite } from "@/lib/graph/drive-folders.server";
import { useTranslation } from "@/lib/i18n";

const FILEABLE_KINDS = new Set(["mailbox", "upload", "portal"]);

export function FilingDestinationSection({
  source,
  onStateChange,
  canEdit,
  precededByFields,
}: {
  source: DocumentSource;
  onStateChange: (state: ExtraState | null) => void;
  canEdit: boolean;
  precededByFields: boolean;
}) {
  const { can } = useAuth();
  const { t } = useTranslation();
  const channelKey = source.channelKey;
  const applies = Boolean(channelKey) && FILEABLE_KINDS.has(source.kind);
  const allowed = can(PERMISSIONS.sourcesFilingDestination);

  const channelsQuery = useChannels();
  const foldersQuery = useChannelFolders();
  const updateChannel = useUpdateChannel();
  const saveFolders = useSaveChannelFolders();
  const copyCredentials = useCopyGraphCredentialsForFiling();

  const channel = channelsQuery.data?.find((one) => one.key === channelKey);
  const settings = (channel?.settings ?? {}) as Record<string, unknown>;
  const storedAccount = typeof settings.filing_account === "string" ? settings.filing_account : "";
  const storedSiteUrl =
    typeof settings.filing_site_url === "string" ? settings.filing_site_url : "";
  const filed = (foldersQuery.data ?? []).find(
    (one) => one.channel_key === channelKey && one.role === "filed",
  );

  const [siteId, setSiteId] = useState<string | null>(null);
  const [siteUrl, setSiteUrl] = useState<string | null>(null);
  const [siteTouched, setSiteTouched] = useState(false);
  const [binding, setBinding] = useState<string | null>(null);
  const [bindingName, setBindingName] = useState<string | null>(null);
  const [bindingTouched, setBindingTouched] = useState(false);

  const effectiveSiteId = siteTouched ? siteId : storedAccount || null;
  const effectiveSiteUrl = siteTouched ? siteUrl : storedSiteUrl || null;
  const effectiveBinding = bindingTouched ? binding : (filed?.external_id ?? null);
  const effectiveBindingName = bindingTouched ? bindingName : (filed?.display_name ?? null);
  const dirty = (siteTouched || bindingTouched) && Boolean(effectiveBinding);

  async function save() {
    if (!channelKey || !effectiveBinding) return;
    await copyCredentials.mutateAsync(channelKey);
    await updateChannel.mutateAsync({
      key: channelKey,
      settings: {
        filing_destination: "graph",
        filing_account_kind: "site",
        filing_account: effectiveSiteId ?? "",
        filing_site_url: effectiveSiteUrl ?? "",
      },
    });
    await saveFolders.mutateAsync({
      channelKey,
      role: "filed",
      ids: [effectiveBinding],
      names: effectiveBindingName ? { [effectiveBinding]: effectiveBindingName } : undefined,
    });
    setSiteTouched(false);
    setBindingTouched(false);
  }

  const applicable = applies && allowed;

  useEffect(() => {
    onStateChange(applicable ? { isDirty: dirty, save } : null);
    return () => onStateChange(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    applicable,
    dirty,
    effectiveSiteId,
    effectiveSiteUrl,
    effectiveBinding,
    effectiveBindingName,
  ]);

  if (!applicable) return null;

  return (
    <div className={precededByFields ? "mt-2 space-y-3 border-t border-border pt-4" : "space-y-3"}>
      <div>
        <Label className="text-sm font-semibold text-foreground">
          {t("sources.filingDestination.title")}
        </Label>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {t("sources.filingDestination.hint")}
        </p>
      </div>
      <FilingTargetPicker
        siteId={effectiveSiteId ?? ""}
        onSiteChange={(_next, site: SharePointSite | null) => {
          setSiteTouched(true);
          setSiteId(site ? hostnameOf(site.url) || site.id : "");
          setSiteUrl(site?.url ?? "");
          setBindingTouched(true);
          setBinding(null);
          setBindingName(null);
        }}
        binding={effectiveBinding ?? ""}
        onBindingChange={(next, name) => {
          setBindingTouched(true);
          setBinding(next);
          setBindingName(name);
        }}
        disabled={!canEdit}
        stacked
        folderLabel={t("sources.filingDestination.folder")}
        folderPlaceholder={t("sources.filingDestination.folderPlaceholder")}
        folderPlaceholderNoSite={t("sources.filingDestination.folderPlaceholderNoSite")}
        folderHint={t("sources.filingDestination.folderHint")}
      />
    </div>
  );
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}
