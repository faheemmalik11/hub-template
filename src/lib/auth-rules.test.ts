import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  loginInputProblem,
  newPasswordProblem,
} from "./auth-rules.ts";

test("an empty or blank email or an empty password is missing credentials", () => {
  assert.equal(loginInputProblem("", "secret123"), "missing_credentials");
  assert.equal(loginInputProblem("   ", "secret123"), "missing_credentials");
  assert.equal(loginInputProblem("a@b.de", ""), "missing_credentials");
});

test("a normal email and password pass", () => {
  assert.equal(loginInputProblem("  a@b.de  ", "secret123"), null);
});

test("an oversized email or password is treated as a wrong login", () => {
  assert.equal(loginInputProblem("a".repeat(EMAIL_MAX_LENGTH + 1), "secret123"), "invalid_login");
  assert.equal(loginInputProblem("a@b.de", "x".repeat(PASSWORD_MAX_LENGTH + 1)), "invalid_login");
});

test("the email limit counts the trimmed text and the password is never trimmed", () => {
  const email = `${"a".repeat(EMAIL_MAX_LENGTH)}`;
  assert.equal(loginInputProblem(`  ${email}  `, "secret123"), null);
  assert.equal(loginInputProblem("a@b.de", `  ${"x".repeat(PASSWORD_MAX_LENGTH - 2)}`), null);
});

test("a new password must be between the minimum and maximum length", () => {
  assert.equal(newPasswordProblem("x".repeat(PASSWORD_MIN_LENGTH - 1)), "password_too_short");
  assert.equal(newPasswordProblem("x".repeat(PASSWORD_MIN_LENGTH)), null);
  assert.equal(newPasswordProblem("x".repeat(PASSWORD_MAX_LENGTH)), null);
  assert.equal(newPasswordProblem("x".repeat(PASSWORD_MAX_LENGTH + 1)), "password_too_long");
  assert.equal(newPasswordProblem(""), "password_too_short");
});

test("the password limit counts bytes, as the server does", () => {
  const wide = "ä".repeat(40);
  assert.equal(wide.length, 40);
  assert.equal(newPasswordProblem(wide), "password_too_long");
  assert.equal(loginInputProblem("a@b.de", wide), "invalid_login");
  assert.equal(newPasswordProblem("a".repeat(72)), null);
  assert.equal(newPasswordProblem("a".repeat(73)), "password_too_long");
});
