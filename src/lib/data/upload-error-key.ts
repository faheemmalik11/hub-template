const UPLOAD_ERROR_KEYS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^not signed in$/, "errors.uploadSessionEnded"],
  [/^tus: .*response code: (401|403)\b/, "errors.uploadNotAllowed"],
  [/^tus: .*response code: 413\b/, "errors.uploadTooLarge"],
  [/^tus: .*response code: 404\b/, "errors.uploadServiceMissing"],
  [
    /^tus: .*(network error|failed to fetch|failed to upload chunk)/i,
    "errors.uploadConnectionLost",
  ],
  [/^tus: /, "errors.uploadFailed"],
];

export function uploadErrorKey(raw: string): string | null {
  return UPLOAD_ERROR_KEYS.find(([pattern]) => pattern.test(raw))?.[1] ?? null;
}
