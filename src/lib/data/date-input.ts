export const SUPPORTED_MIN_DATE = "1990-01-01";
export const SUPPORTED_MAX_DATE = "2099-12-31";
export const SUPPORTED_MIN_YEAR = Number(SUPPORTED_MIN_DATE.slice(0, 4));
export const SUPPORTED_MAX_YEAR = Number(SUPPORTED_MAX_DATE.slice(0, 4));

export type DateInputProblem = "notADate" | "outsideSupportedYears" | "beforeMin" | "afterMax";

export type DateBounds = { min?: string; max?: string };

const ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isRealIsoDate(iso: string): boolean {
  const match = ISO_PATTERN.exec(iso);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function dateInputProblem(iso: string, bounds: DateBounds = {}): DateInputProblem | null {
  if (iso === "") return null;
  if (!isRealIsoDate(iso)) return "notADate";
  if (iso < SUPPORTED_MIN_DATE || iso > SUPPORTED_MAX_DATE) return "outsideSupportedYears";
  if (bounds.min && iso < bounds.min) return "beforeMin";
  if (bounds.max && iso > bounds.max) return "afterMax";
  return null;
}

export function dateInputProblemMessageKey(problem: DateInputProblem): string {
  return `dateField.problem.${problem}`;
}

function buildIso(year: number, month: number, day: number): string | null {
  if (year < 1000 || year > 9999) return null;
  const iso = `${String(year)}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isRealIsoDate(iso) ? iso : null;
}

function expandYear(part: string): number {
  return part.length === 2 ? 2000 + Number(part) : Number(part);
}

export function parseDateText(raw: string, language: "de" | "en"): string | null {
  const text = raw.trim();

  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (iso) return buildIso(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(text);
  if (dotted) return buildIso(expandYear(dotted[3]), Number(dotted[2]), Number(dotted[1]));

  const slashed = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(text);
  if (slashed) {
    const [first, second] = [Number(slashed[1]), Number(slashed[2])];
    return language === "en"
      ? buildIso(expandYear(slashed[3]), first, second)
      : buildIso(expandYear(slashed[3]), second, first);
  }

  const compact = /^(\d{2})(\d{2})(\d{4})$/.exec(text);
  if (compact) {
    return language === "en"
      ? buildIso(Number(compact[3]), Number(compact[1]), Number(compact[2]))
      : buildIso(Number(compact[3]), Number(compact[2]), Number(compact[1]));
  }

  return null;
}
