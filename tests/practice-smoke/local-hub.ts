import { existsSync } from "node:fs";

import type { Page } from "@playwright/test";

import {
  isPracticeAvailable,
  PRACTICE_REQUIRED_KEYS,
} from "../../src/features/onboarding-practice/practice-availability";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing. Add it to .env.local for the local database.`);
  return value;
}

export const supabaseUrl = requiredEnv("VITE_SUPABASE_URL");

if (!LOCAL_HOSTS.has(new URL(supabaseUrl).hostname)) {
  throw new Error("The end-to-end tests only run against a local database. Refusing to continue.");
}

const serviceKey = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");
const adminHeaders = { apikey: serviceKey, authorization: `Bearer ${serviceKey}` };
const baseUrl = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3032";

export const testUserEmail = process.env.E2E_USER_EMAIL ?? "test.admin@example.test";

export async function signIn(page: Page): Promise<void> {
  const response = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: { ...adminHeaders, "content-type": "application/json" },
    body: JSON.stringify({ type: "magiclink", email: testUserEmail, redirect_to: baseUrl }),
  });
  if (!response.ok) throw new Error(`Could not create a sign-in link: ${response.status}`);
  const { action_link: link } = (await response.json()) as { action_link: string };
  await page.addInitScript(() => window.localStorage.setItem("hub.locale", "en"));
  await page.goto(link);
  await page.waitForURL(`${baseUrl}/**`);
  await page.waitForFunction(() =>
    Object.keys(window.localStorage).some((name) => name.startsWith("sb-")),
  );
}

async function rows<T>(path: string): Promise<T[]> {
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers: adminHeaders });
  if (!response.ok) throw new Error(`Could not read ${path}: ${response.status}`);
  return (await response.json()) as T[];
}

export async function offeredPracticeIds(): Promise<string[]> {
  const defaults = await rows<{ key: string; default_enabled: boolean }>(
    "permissions?select=key,default_enabled",
  );
  const chosen = await rows<{ feature_key: string; enabled: boolean }>(
    "feature_settings?select=feature_key,enabled",
  );
  const chosenByKey = new Map(chosen.map((row) => [row.feature_key, row.enabled]));
  const isOn = (key: string) =>
    chosenByKey.get(key) ?? defaults.find((row) => row.key === key)?.default_enabled ?? false;
  return Object.keys(PRACTICE_REQUIRED_KEYS).filter((id) => isPracticeAvailable(id, isOn));
}

export async function newestDemoDocumentId(): Promise<string> {
  const [newest] = await rows<{ id: string }>(
    "documents?select=id&is_demo=eq.true&order=created_at.desc&limit=1",
  );
  if (!newest) throw new Error("No practice document exists yet.");
  return newest.id;
}

export async function documentOutcome(id: string) {
  const [document] = await rows<{ workflow_status: string; paid_at: string | null }>(
    `documents?select=workflow_status,paid_at&id=eq.${id}`,
  );
  if (!document) throw new Error("The practice document is gone.");
  return document;
}
