import { Button } from "@/components/ui/button";
import { usePropstackContactDetails } from "@/data";
import { useTranslation } from "@/lib/i18n";
import type { Customer } from "@/lib/data/types";
import type { PropstackContactDetails } from "@/data/properties/listings";
import type { Deal } from "@/data/deals/deals";

// Manual-match, never automatic: shows what PropStack lists as the referrer for this property and
// lets a human link the matching Hub customer or create one, but never links or creates anything
// on its own. See propstack-seven-fields.md section 2 for why this is a deliberate first slice,
// not the full automation.
export function ReferrerContactSuggestion({
  property,
  customers,
  value,
  onLinkExisting,
  onCreateFromContact,
  disabled,
}: {
  property: Deal["property"];
  customers: Customer[];
  value: string | null;
  onLinkExisting: (customerId: string) => void;
  onCreateFromContact: (contact: PropstackContactDetails) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const externalId = property?.referrer_contact_external_id ?? null;
  const matched = externalId
    ? (customers.find((customer) => customer.crm_external_id === externalId) ?? null)
    : null;

  const contactQ = usePropstackContactDetails(matched ? null : externalId);

  if (!externalId || (matched && value === matched.id)) return null;

  return (
    <div className="mt-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-xs text-warning">
      {matched ? (
        <>
          <p>{t("commissionDeals.facts.referrerCrmMatchFound", { name: matched.name })}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-2"
            disabled={disabled}
            onClick={() => onLinkExisting(matched.id)}
          >
            {t("commissionDeals.facts.referrerCrmUseMatch")}
          </Button>
        </>
      ) : contactQ.isLoading ? (
        <p>{t("commissionDeals.facts.referrerCrmLoading")}</p>
      ) : contactQ.isError ? (
        <p>{t("commissionDeals.facts.referrerCrmLookupFailed")}</p>
      ) : contactQ.data ? (
        <>
          <p>
            {t("commissionDeals.facts.referrerCrmUnmatched", {
              name: contactQ.data.name ?? t("commissionDeals.facts.referrerCrmNoName"),
            })}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-2"
            disabled={disabled || !contactQ.data.name}
            onClick={() => onCreateFromContact(contactQ.data)}
          >
            {t("commissionDeals.facts.referrerCrmCreateCustomer")}
          </Button>
        </>
      ) : null}
    </div>
  );
}
