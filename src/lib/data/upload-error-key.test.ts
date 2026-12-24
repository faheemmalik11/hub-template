import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { uploadErrorKey } from "./upload-error-key.ts";

const tusMessage = (code: number) =>
  `tus: unexpected response while creating upload, originated from request (method: POST, url: http://x/storage/v1/upload/resumable, response code: ${code}, response text: nope, request id: n/a)`;

describe("uploadErrorKey", () => {
  it("names a missing storage service", () => {
    assert.equal(uploadErrorKey(tusMessage(404)), "errors.uploadServiceMissing");
  });

  it("names a refused upload", () => {
    assert.equal(uploadErrorKey(tusMessage(403)), "errors.uploadNotAllowed");
    assert.equal(uploadErrorKey(tusMessage(401)), "errors.uploadNotAllowed");
  });

  it("names a file that is too large", () => {
    assert.equal(uploadErrorKey(tusMessage(413)), "errors.uploadTooLarge");
  });

  it("names an ended session", () => {
    assert.equal(uploadErrorKey("not signed in"), "errors.uploadSessionEnded");
  });

  it("names a lost connection", () => {
    assert.equal(
      uploadErrorKey(
        "tus: failed to upload chunk at offset 0, caused by TypeError: Failed to fetch",
      ),
      "errors.uploadConnectionLost",
    );
  });

  it("falls back to a general upload message for any other upload failure", () => {
    assert.equal(uploadErrorKey(tusMessage(500)), "errors.uploadFailed");
  });

  it("leaves unrelated errors alone", () => {
    assert.equal(uploadErrorKey("duplicate key value"), null);
  });
});
