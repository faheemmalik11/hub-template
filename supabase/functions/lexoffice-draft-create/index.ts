import { serviceClient } from "../_shared/supabase.ts";
import { companyAccessCheckFor } from "../_shared/company-access.ts";
import { handleDraftCreate } from "../_shared/lexoffice-draft-handler.ts";
import { invoiceWording, taxDefaults } from "../_shared/tenant-config.ts";

Deno.serve((req) =>
  handleDraftCreate(req, {
    db: serviceClient(),
    accessCheckFor: companyAccessCheckFor,
    defaults: async () => ({
      country: (await taxDefaults()).country,
      paymentTermLabelTemplate: (await invoiceWording()).paymentTermLabelTemplate,
    }),
  })
);
