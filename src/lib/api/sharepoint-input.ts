import { z } from "zod";

export const sharePointAddressInput = z.string().trim().min(1).max(500);
export const sharePointSiteIdInput = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .regex(/^[A-Za-z0-9.,_-]+$/);
export const sharePointSearchInput = z.string().trim().min(1).max(200);
