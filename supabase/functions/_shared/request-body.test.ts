import { assertEquals } from "jsr:@std/assert@1";
import {
  asAmount,
  asBoundedText,
  asHttpsOrLocalOrigin,
  asHttpsUrl,
  asIdentifier,
  asUuid,
  readJsonObject,
} from "./request-body.ts";

const id = "123e4567-e89b-12d3-a456-426614174000";

Deno.test("ids must be uuids", () => {
  assertEquals(asUuid(id), id);
  assertEquals(asUuid(`${id}x`), null);
  assertEquals(asUuid("1 or 1=1"), null);
  assertEquals(asUuid(["a"]), null);
  assertEquals(asUuid(undefined), null);
});

Deno.test("identifiers are one plain token", () => {
  assertEquals(asIdentifier("abc-123_X", 20), "abc-123_X");
  assertEquals(asIdentifier(42, 20), "42");
  assertEquals(asIdentifier("a/b", 20), null);
  assertEquals(asIdentifier("../me", 20), null);
  assertEquals(asIdentifier("a b", 20), null);
  assertEquals(asIdentifier("", 20), null);
  assertEquals(asIdentifier("x".repeat(21), 20), null);
  assertEquals(asIdentifier(1.5, 20), null);
  assertEquals(asIdentifier({}, 20), null);
});

Deno.test("text is trimmed and limited", () => {
  assertEquals(asBoundedText("  key  ", 10), "key");
  assertEquals(asBoundedText("   ", 10), null);
  assertEquals(asBoundedText("x".repeat(11), 10), null);
  assertEquals(asBoundedText(5, 10), null);
});

Deno.test("amounts are positive, finite and capped", () => {
  assertEquals(asAmount(12.5, 100), 12.5);
  assertEquals(asAmount(0, 100), null);
  assertEquals(asAmount(-1, 100), null);
  assertEquals(asAmount(101, 100), null);
  assertEquals(asAmount("5", 100), null);
  assertEquals(asAmount(Number.NaN, 100), null);
  assertEquals(asAmount(Infinity, 100), null);
});

Deno.test("urls must be https, origins may be local http", () => {
  assertEquals(asHttpsUrl("https://hub.example/x"), "https://hub.example/x");
  assertEquals(asHttpsUrl("http://hub.example/x"), null);
  assertEquals(asHttpsUrl("javascript:alert(1)"), null);
  assertEquals(asHttpsOrLocalOrigin("http://localhost:3031/a"), "http://localhost:3031");
  assertEquals(asHttpsOrLocalOrigin("http://evil.example"), null);
});

Deno.test("a body that is not a json object reads as empty", async () => {
  const post = (text: string) => new Request("https://x.test", { method: "POST", body: text });
  assertEquals(await readJsonObject(post('{"a":1}')), { a: 1 });
  assertEquals(await readJsonObject(post("[1]")), {});
  assertEquals(await readJsonObject(post("null")), {});
  assertEquals(await readJsonObject(post("nope")), {});
  assertEquals(await readJsonObject(post(`{"a":"${"x".repeat(25000)}"}`)), {});
});
