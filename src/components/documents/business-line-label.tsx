import { useBusinessLines } from "@/data";

export function BusinessLineLabel({
  businessLineId,
}: {
  businessLineId: string | null | undefined;
}) {
  const linesQuery = useBusinessLines();
  if (!businessLineId) return null;
  const line = (linesQuery.data ?? []).find((candidate) => candidate.id === businessLineId);
  if (!line) return null;
  return (
    <span className="mt-0.5 block text-xs text-muted-foreground" title={line.name}>
      {line.code}
    </span>
  );
}
