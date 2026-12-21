import { createFileRoute, Link } from "@tanstack/react-router";

import { ProfilePage } from "@/kit/pages";
import { Button } from "@/components/ui/button";
import { PERMISSIONS } from "@/config/permissions";
import { useTranslation } from "@/lib/i18n";

import { useProfileAdapter } from "@/hub/adapters/profile";
import { useProfileLabels } from "@/hub/adapters/profile-labels";
import { useAuth } from "@/lib/auth";
import { useMfaRequirement } from "@/components/auth/use-mfa-gate";
import { TwoFactorPanel } from "@/components/auth/two-factor-dialog";
import { pageTitle } from "@/config/brand";

export const Route = createFileRoute("/profile/")({
  head: () => ({ meta: [{ title: pageTitle("Mein Profil") }] }),
  staticData: { titleKey: "profile" },
  component: ProfileRoute,
});

// No permission gate: this screen only ever shows and changes the signed-in person's own account,
// so everyone who can sign in may open it.
function ProfileRoute() {
  const { ready, can } = useAuth();
  const { t } = useTranslation();
  const adapter = useProfileAdapter();
  const labels = useProfileLabels();
  const mfaRequirement = useMfaRequirement(ready);
  if (!ready) return null;
  return (
    <ProfilePage
      adapter={adapter}
      labels={labels}
      accessAction={
        can(PERMISSIONS.pageTeam) ? (
          <Button asChild variant="outline" size="sm">
            <Link to="/team">{t("profile.access.openTeam")}</Link>
          </Button>
        ) : undefined
      }
      security={mfaRequirement.required ? <TwoFactorPanel /> : undefined}
    />
  );
}
