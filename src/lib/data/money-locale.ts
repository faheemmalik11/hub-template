export function resolveMoneyLocale(setting: string | undefined, uiLocale: string): string {
  return setting || uiLocale;
}
