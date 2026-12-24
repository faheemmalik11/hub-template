import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DuplicateChartAccountError, useCreateChartAccount, useUpdateChartAccount } from "@/data";
import { errorText } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";
import type { CostAnalysisAccountMapping, CostAnalysisCategory } from "@/lib/data/types";

export function ChartAccountDialog({
  open,
  onOpenChange,
  companyId,
  fiscalYear,
  categories,
  account,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  fiscalYear: number;
  categories: CostAnalysisCategory[];
  account: CostAnalysisAccountMapping | null;
}) {
  const { t } = useTranslation();
  const [accountNumber, setAccountNumber] = useState(account?.account_number ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(account?.category_id ?? null);
  const [note, setNote] = useState(account?.note ?? "");
  const create = useCreateChartAccount();
  const update = useUpdateChartAccount();
  const saving = create.isPending || update.isPending;

  const activeCategories = useMemo(
    () => categories.filter((c) => c.is_active || c.id === account?.category_id),
    [categories, account],
  );
  const category = categories.find((c) => c.id === categoryId);
  const canSave = accountNumber.trim() !== "" && !!category && !saving;

  async function save() {
    if (!category) return;
    const row = {
      account_number: accountNumber.trim(),
      category_id: category.id,
      direction: category.direction,
      note: note.trim() || null,
    };
    try {
      if (account) await update.mutateAsync({ id: account.id, companyId, fiscalYear, row });
      else await create.mutateAsync({ companyId, fiscalYear, row });
      toast.success(t("chartOfAccounts.addAccount.saved"));
      onOpenChange(false);
    } catch (e) {
      toast.error(
        e instanceof DuplicateChartAccountError
          ? t("chartOfAccounts.addAccount.alreadyMapped", { account: e.accountNumber })
          : errorText(e),
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {account
              ? t("chartOfAccounts.addAccount.editTitle")
              : t("chartOfAccounts.addAccount.title")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t("chartOfAccounts.accountNumber")}</Label>
            <Input
              value={accountNumber}
              maxLength={40}
              onChange={(e) => setAccountNumber(e.target.value)}
              className="font-mono text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("chartOfAccounts.col.category")}</Label>
            <Combobox
              value={categoryId}
              onValueChange={setCategoryId}
              options={activeCategories.map((c) => ({
                value: c.id,
                label: c.name,
                keywords: c.code,
              }))}
              placeholder={t("chartOfAccounts.aiImport.noCategory")}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("chartOfAccounts.col.note")}</Label>
            <Input value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("chartOfAccounts.cancel")}
          </Button>
          <Button disabled={!canSave} onClick={save}>
            {t("chartOfAccounts.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
