import { createFileRoute } from "@tanstack/react-router";

import { pageTitle } from "@/config/brand";
import { NewDraftPage } from "@/features/outgoing-invoices/new-draft/new-draft-page";

export const Route = createFileRoute("/outgoing-invoices/new")({
  head: () => ({ meta: [{ title: pageTitle("Neuer Rechnungsentwurf") }] }),
  staticData: { titleKey: "newOutgoingInvoiceDraft" },
  component: NewDraftPage,
});
