import { useMutation, useQuery } from "@tanstack/react-query";

import {
  findSharePointSite,
  getSharePointFolders,
  getSharePointSites,
  searchSharePointDocuments,
} from "@/lib/api/sharepoint.functions";
import { copyGraphCredentialsForFiling } from "@/lib/api/filing-destination.functions";

const SHAREPOINT_STALE = 5 * 60_000;

// Used by the inbox's SharePoint search panel, which needs Sites.Read.All/ReadWrite.All to return anything.
export function useSharePointSites(enabled = true) {
  return useQuery({
    queryKey: ["sharepoint_sites"],
    staleTime: SHAREPOINT_STALE,
    enabled,
    queryFn: () => getSharePointSites(),
  });
}

export function useFindSharePointSite() {
  return useMutation({
    mutationFn: (address: string) => findSharePointSite({ data: address }),
  });
}

export function useSharePointSiteById(siteId: string | null) {
  return useQuery({
    queryKey: ["sharepoint_site", siteId],
    staleTime: SHAREPOINT_STALE,
    enabled: !!siteId,
    queryFn: () => findSharePointSite({ data: siteId as string }),
  });
}

// Sites.Selected cannot list what the app can see, but "root" resolves the one site Microsoft
// treats as the tenant default -- worth trying automatically, since that is normally the one site
// an admin shares first. A failure here just means nothing to suggest, not an error to show.
export function useDefaultSharePointSite(enabled: boolean) {
  return useQuery({
    queryKey: ["sharepoint_site", "root"],
    staleTime: SHAREPOINT_STALE,
    enabled,
    retry: false,
    queryFn: () => findSharePointSite({ data: "root" }),
  });
}

export function useSharePointFolders(siteId: string | null) {
  return useQuery({
    queryKey: ["sharepoint_folders", siteId],
    staleTime: SHAREPOINT_STALE,
    enabled: !!siteId,
    queryFn: () => getSharePointFolders({ data: siteId as string }),
  });
}

// Makes the mailbox source's Microsoft app usable for filing on another source, copying its
// Graph credentials under that source's own name. A no-op when the target already has its own.
export function useCopyGraphCredentialsForFiling() {
  return useMutation({
    mutationFn: (targetChannelKey: string) =>
      copyGraphCredentialsForFiling({ data: { targetChannelKey } }),
  });
}

export function useSharePointSearch(queryText: string) {
  const trimmed = queryText.trim();
  return useQuery({
    queryKey: ["sharepoint_search", trimmed],
    enabled: trimmed.length > 0,
    queryFn: () => searchSharePointDocuments({ data: trimmed }),
  });
}
