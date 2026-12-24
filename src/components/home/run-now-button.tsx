import { Link } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PERMISSIONS } from "@/config/permissions";
import { useChannels, useRunNowEnabled } from "@/data";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";

export function RunNowButton() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const runNowEnabled = useRunNowEnabled();
  const channels = useChannels();

  const anyChannelOn = (channels.data ?? []).some((channel) => channel.enabled);

  if (!runNowEnabled.data || !can(PERMISSIONS.settingsManage) || !anyChannelOn) return null;

  return (
    <Button asChild variant="outline" className="gap-2" title={t("home.runNow.title")}>
      <Link to="/inbox">
        <RefreshCw className="size-4" aria-hidden />
        {t("home.runNow.button")}
      </Link>
    </Button>
  );
}
