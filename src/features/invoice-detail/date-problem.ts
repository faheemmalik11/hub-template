export type DateProblem = "dueBeforeInvoice" | "periodReversed";

type DateFields = {
  document_date: string;
  due_date: string;
  service_period_from: string;
  service_period_to: string;
};

export function dateProblems(
  form: DateFields,
  original: DateFields,
): Partial<Record<"due_date" | "service_period_to", DateProblem>> {
  const found: Partial<Record<"due_date" | "service_period_to", DateProblem>> = {};
  const dueTouched =
    form.due_date !== original.due_date || form.document_date !== original.document_date;
  if (dueTouched && form.due_date && form.document_date && form.due_date < form.document_date) {
    found.due_date = "dueBeforeInvoice";
  }
  const periodTouched =
    form.service_period_from !== original.service_period_from ||
    form.service_period_to !== original.service_period_to;
  if (
    periodTouched &&
    form.service_period_from &&
    form.service_period_to &&
    form.service_period_to < form.service_period_from
  ) {
    found.service_period_to = "periodReversed";
  }
  return found;
}
