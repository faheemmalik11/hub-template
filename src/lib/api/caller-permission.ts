import { requirePermission } from "./require-permission";
import { ForbiddenError } from "./errors";

export async function requireAnyPermission(
  claims: unknown,
  anyOfPermissions: string[],
): Promise<void> {
  const denied = `This account does not have the '${anyOfPermissions[0]}' permission`;
  const email = (claims as { email?: string } | undefined)?.email;
  if (!email) throw new ForbiddenError(denied);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  for (const permission of anyOfPermissions) {
    try {
      await requirePermission(supabaseAdmin, email, permission, denied);
      return;
    } catch (error) {
      if (!(error instanceof ForbiddenError)) throw error;
    }
  }
  throw new ForbiddenError(denied);
}
