import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AppError } from "./errors";
import { requireAnyPermission } from "./caller-permission";
import { PERMISSIONS } from "@/config/permissions";
import {
  resolveSharePointSite,
  listSharePointSites,
  listSharePointFolders,
  type SharePointSite,
} from "@/lib/graph/drive-folders.server";
import { searchSharePoint, type SharePointSearchHit } from "@/lib/graph/search-sharepoint.server";
import type { FolderOption } from "@/lib/inbox/folder-option";
import { errorText } from "@/lib/data/format";
import {
  sharePointAddressInput,
  sharePointSearchInput,
  sharePointSiteIdInput,
} from "@/lib/api/sharepoint-input";

const SEARCH_RIGHTS = [PERMISSIONS.sourcesSharepoint];
const FOLDER_PICKER_RIGHTS = [
  PERMISSIONS.sourcesSharepoint,
  PERMISSIONS.sourcesFilingDestination,
  PERMISSIONS.outgoingInvoicesSharepointFiling,
];

async function callProvider<T>(fn: () => Promise<T>, code: string): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    throw new AppError(errorText(e), 502, code);
  }
}

const SITE_RESOLVE_CODES: Record<string, string> = {
  "site-address-empty": "SITE_ADDRESS_EMPTY",
  "site-not-found": "SITE_NOT_FOUND",
  "site-access-denied": "SITE_ACCESS_DENIED",
  "site-network-error": "SITE_NETWORK_ERROR",
};

export const findSharePointSite = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((address: unknown) => sharePointAddressInput.parse(address))
  .handler(async ({ data: address, context }): Promise<SharePointSite> => {
    await requireAnyPermission(context.claims, FOLDER_PICKER_RIGHTS);
    try {
      return await resolveSharePointSite(address);
    } catch (e) {
      // createServerFn only ships an Error's `message` to the client (its ShallowErrorPlugin
      // drops every other property), so the code itself has to travel as the message.
      const marker = e instanceof Error ? e.message : "";
      throw new Error(SITE_RESOLVE_CODES[marker] ?? "GRAPH_API_ERROR");
    }
  });

export const getSharePointSites = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SharePointSite[]> => {
    await requireAnyPermission(context.claims, SEARCH_RIGHTS);
    return callProvider(listSharePointSites, "GRAPH_API_ERROR");
  });

export const getSharePointFolders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((siteId: unknown) => sharePointSiteIdInput.parse(siteId))
  .handler(async ({ data: siteId, context }): Promise<FolderOption[]> => {
    await requireAnyPermission(context.claims, FOLDER_PICKER_RIGHTS);
    return callProvider(() => listSharePointFolders(siteId), "GRAPH_API_ERROR");
  });

export const searchSharePointDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((queryText: unknown) => sharePointSearchInput.parse(queryText))
  .handler(async ({ data: queryText, context }): Promise<SharePointSearchHit[]> => {
    await requireAnyPermission(context.claims, SEARCH_RIGHTS);
    return callProvider(() => searchSharePoint(queryText), "GRAPH_API_ERROR");
  });
