import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export type CompanyAccessCheck = (companyId: string) => Promise<boolean>;

export function companyAccessCheckFor(req: Request): CompanyAccessCheck {
  return async (companyId) => {
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const authorization = req.headers.get("Authorization");
    if (!url || !anonKey || !authorization) return false;
    const asCaller = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await asCaller.rpc("has_company_access", { p_company_id: companyId });
    return !error && data === true;
  };
}
