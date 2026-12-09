import { Link } from "@tanstack/react-router";
import { CheckCircle2, EyeOff, Landmark, Link2Off, Search } from "lucide-react";

import { DashboardPanel } from "@/components/dashboard/panel";
import { CHIP, StatRow } from "@/components/dashboard/stat-tile";
import { useBankMatchingCounts } from "@/data";
import { useFeature } from "@/data/use-feature";
import { PERMISSIONS } from "@/config/permissions";
import { useTranslation } from "@/lib/i18n";

/**
 * The bank side of the dashboard: how many movements the bank delivered, what is not linked to a
 * receipt yet, what has a suggestion waiting for a person, and what is settled. Every row opens
 * the transactions list already filtered to that state, the same pattern as the stage tiles.
 */
export function BankCard() {
  const { t } = useTranslation();
  const canViewBankTransactions = useFeature(PERMISSIONS.pageBankTransactions);
  const countsQ = useBankMatchingCounts();

  if (!canViewBankTransactions || countsQ.isError) return null;

  const loading = countsQ.isLoading;
  const c = countsQ.data;
  const val = (n: number | undefined) => (loading || n === undefined ? "—" : String(n));

  return (
    <DashboardPanel title={t("home.bank.title")}>
      <div className="mt-3 flex flex-1 flex-col gap-1.5">
        <StatRow
          to="/bank-transactions"
          icon={Landmark}
          iconCls={CHIP.brand}
          label={t("home.bank.total")}
          value={val(c?.total)}
        />
        <StatRow
          to="/bank-transactions"
          search={{ matching: "open" }}
          icon={Link2Off}
          iconCls={c && c.open > 0 ? CHIP.warning : CHIP.neutral}
          label={t("home.bank.unlinked")}
          value={val(c?.open)}
        />
        <StatRow
          to="/bank-transactions"
          search={{ matching: "suggestion" }}
          icon={Search}
          iconCls={c && c.suggestion > 0 ? CHIP.brand : CHIP.neutral}
          label={t("home.bank.suggested")}
          value={val(c?.suggestion)}
        />
        <StatRow
          to="/bank-transactions"
          search={{ matching: "matched" }}
          icon={CheckCircle2}
          iconCls={CHIP.success}
          label={t("home.bank.linked")}
          value={val(c?.matched)}
        />
        <StatRow
          to="/bank-transactions"
          search={{ matching: "ignored" }}
          icon={EyeOff}
          iconCls={CHIP.neutral}
          label={t("home.bank.ignored")}
          value={val(c?.ignored)}
        />
      </div>
      <Link
        to="/bank-transactions"
        className="mt-auto pt-2 text-sm font-medium text-brand-dark hover:underline"
      >
        {t("home.bank.all")}
      </Link>
    </DashboardPanel>
  );
}
