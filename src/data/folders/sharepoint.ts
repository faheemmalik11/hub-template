import { useMutation, useQuery } from "@tanstack/react-query";

import {
  findSharePointSite,
  getSharePointFolders,
  getSharePointSites,
  searchSharePointDocuments,
} from "@/lib/api/sharepoint.functions";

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

export function useSharePointFolders(siteId: string | null) {
  return useQuery({
    queryKey: ["sharepoint_folders", siteId],
    staleTime: SHAREPOINT_STALE,
    enabled: !!siteId,
    queryFn: () => getSharePointFolders({ data: siteId as string }),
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
