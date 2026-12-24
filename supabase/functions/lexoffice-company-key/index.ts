import { serviceClient } from "../_shared/supabase.ts";
import { companyAccessCheckFor } from "../_shared/company-access.ts";
import { handleCompanyKey } from "../_shared/lexoffice-company-key-handler.ts";

Deno.serve((req) =>
  handleCompanyKey(req, { db: serviceClient(), accessCheckFor: companyAccessCheckFor })
);
