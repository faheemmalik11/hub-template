import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";

export function NoticeFilterBar({ text, onShowAll }: { text: string; onShowAll: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
      <span>{text}</span>
      <Button size="sm" variant="outline" onClick={onShowAll}>
        {t("noticeFocus.showAll")}
      </Button>
    </div>
  );
}
