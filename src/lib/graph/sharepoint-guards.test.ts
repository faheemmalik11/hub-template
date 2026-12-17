import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { hasDotSegment, isPersonalSiteUrl, isSharedSiteId } from "./sharepoint-guards.ts";

const GUIDS = "0f8fad5b-d9cb-469f-a165-70867728950e,7c9e6679-7425-40de-944b-e07fc1f90ae7";

describe("SharePoint guards", () => {
  it("accepts a site id as Microsoft returns it", () => {
    assert.equal(isSharedSiteId(`contoso.sharepoint.com,${GUIDS}`), true);
  });

  it("refuses everything that is not a shared site id", () => {
    for (const siteId of [
      "",
      "root",
      "../users/someone/drives?#",
      `contoso.sharepoint.com,${GUIDS}/../../users`,
      `contoso.sharepoint.com,${GUIDS}?$select=id`,
      `contoso-my.sharepoint.com,${GUIDS}`,
    ]) {
      assert.equal(isSharedSiteId(siteId), false, siteId);
    }
  });

  it("recognises OneDrive addresses and leaves shared sites alone", () => {
    assert.equal(isPersonalSiteUrl("https://contoso-my.sharepoint.com/personal/a_b/x.pdf"), true);
    assert.equal(isPersonalSiteUrl("https://contoso.sharepoint.com/sites/Finance/x.pdf"), false);
  });

  it("finds path steps that climb or stay, not dots inside a name", () => {
    for (const address of ["host/..", "host/sites/../x", "host/./x", ".."]) {
      assert.equal(hasDotSegment(address), true, address);
    }
    assert.equal(hasDotSegment("contoso.sharepoint.com/sites/v1.2"), false);
  });
});
