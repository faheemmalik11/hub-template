const SITE_ID =
  /^[a-z0-9-]+(\.[a-z0-9-]+)+,[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12},[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PERSONAL_HOST = /-my\.sharepoint\./i;

export function isSharedSiteId(siteId: string): boolean {
  return SITE_ID.test(siteId) && !PERSONAL_HOST.test(siteId);
}

export function isPersonalSiteUrl(webUrl: string): boolean {
  return webUrl.includes("/personal/") || PERSONAL_HOST.test(webUrl);
}

export function hasDotSegment(address: string): boolean {
  return address.split("/").some((segment) => segment === "." || segment === "..");
}
