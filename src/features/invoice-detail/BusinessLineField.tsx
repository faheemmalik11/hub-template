import { Combobox } from "@/components/ui/combobox";
import { useBusinessLines } from "@/data";
import { useTranslation } from "@/lib/i18n";

const NO_LINE = "__none";

export function BusinessLineField({
  isEditing,
  value,
  onChange,
}: {
  isEditing: boolean;
  value: string;
  onChange: (businessLineId: string) => void;
}) {
  const { t } = useTranslation();
  const linesQuery = useBusinessLines();
  const lines = linesQuery.data ?? [];
  if (lines.length === 0) return null;

  const selected = lines.find((line) => line.id === value);
  const label = t("documents.detail.field.businessLine");

  return (
    <div className="space-y-1">
      <span className="text-sm text-muted-foreground">{label}</span>
      {isEditing ? (
        <Combobox
          value={value || NO_LINE}
          onValueChange={(next) => onChange(next === NO_LINE ? "" : next)}
          options={[
            { value: NO_LINE, label: t("documents.detail.field.ohne") },
            ...lines.map((line) => ({ value: line.id, label: `${line.code} · ${line.name}` })),
          ]}
        />
      ) : (
        <div className="text-base text-foreground">
          {selected ? `${selected.code} · ${selected.name}` : "—"}
        </div>
      )}
    </div>
  );
}
