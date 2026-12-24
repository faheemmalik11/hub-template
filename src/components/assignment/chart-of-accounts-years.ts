const FIRST_FISCAL_YEAR = 2020;

export function chartFiscalYears(currentYear: number): number[] {
  const years: number[] = [];
  for (let year = currentYear + 1; year >= FIRST_FISCAL_YEAR; year--) years.push(year);
  return years;
}

export function chartFiscalYearOptions(currentYear: number) {
  return chartFiscalYears(currentYear).map((year) => ({
    value: String(year),
    label: String(year),
  }));
}
