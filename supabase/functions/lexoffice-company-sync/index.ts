import { serviceClient } from "../_shared/supabase.ts";
import { companyAccessCheckFor } from "../_shared/company-access.ts";
import { handleCompanySync } from "../_shared/lexoffice-company-sync-handler.ts";

Deno.serve((req) =>
  handleCompanySync(req, { db: serviceClient(), accessCheckFor: companyAccessCheckFor })
);
