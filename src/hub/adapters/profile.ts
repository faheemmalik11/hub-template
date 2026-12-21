import { useCallback, useMemo } from "react";
import { BUCKET } from "@/config/buckets";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { WrongPasswordError, type ProfileAdapter, type ProfileUser } from "@/kit/adapters";

import { sb } from "@/data/client";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, useAuth } from "@/lib/auth";
import { usePermissionCatalogue } from "@/data";
import { usePermissionRows } from "@/hub/adapters/permission-rows";
import { useTranslation } from "@/lib/i18n";

const PICTURE_BUCKET = BUCKET.profilePictures;
const MAX_PICTURE_BYTES = 2 * 1024 * 1024;
const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp"];
// The same floor completePasswordChange enforces, so the form never offers a password it rejects.
const MIN_PASSWORD_LENGTH = PASSWORD_MIN_LENGTH;
const MAX_PASSWORD_LENGTH = PASSWORD_MAX_LENGTH;
const MAX_NAME_LENGTH = 120;

interface MyProfileRow {
  id: string;
  name: string | null;
  email: string;
  picture_url: string | null;
}

/** "https://…/object/public/profile-pictures/<uid>/x.png" -> "<uid>/x.png", or null. */
function picturePathFromUrl(url: string | null): string | null {
  if (!url) return null;
  const marker = `/${PICTURE_BUCKET}/`;
  const at = url.indexOf(marker);
  if (at === -1) return null;
  return url.slice(at + marker.length);
}

function useMyAccessRows(held: string[]) {
  const { t } = useTranslation();
  const catalogueQuery = usePermissionCatalogue();
  const { rows, fullRows, partialRows } = usePermissionRows(catalogueQuery.data);
  const full = new Set(fullRows(held));
  const partial = new Set(partialRows(held));
  return {
    data: catalogueQuery.data
      ? rows
          .filter((row) => full.has(row.key) || partial.has(row.key))
          .map((row) =>
            partial.has(row.key)
              ? { key: row.key, label: t(`team.permissions.group.${row.key}.topic`) }
              : { key: row.key, label: row.label, description: row.description ?? undefined },
          )
      : undefined,
    isLoading: catalogueQuery.isLoading,
    isError: catalogueQuery.isError,
    error: catalogueQuery.error,
    isRefreshing: catalogueQuery.isRefetching,
    refetch: () => void catalogueQuery.refetch(),
  };
}

/**
 * Mein Profil, backed by the three self-service RPCs from migration 20260911160000.
 *
 * The name and the picture go through those RPCs because app_users itself is admin-write only.
 * The email is deliberately not writable here: an administrator changes it on Team & Rollen, so
 * `updateEmail` is left out and the kit page shows the field locked.
 */
export function useProfileAdapter(): ProfileAdapter {
  const { t } = useTranslation();
  const { user, role, permissions, refreshProfile, completePasswordChange } = useAuth();
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ["my-profile", user?.email ?? ""],
    enabled: !!user?.email,
    queryFn: async (): Promise<MyProfileRow> => {
      const { data, error } = await sb.rpc("my_profile");
      if (error) throw error;
      const row = (data as MyProfileRow[] | null)?.[0];
      if (!row) throw new Error(t("profile.error.noAccount"));
      return row;
    },
  });

  const profile = useMemo<ProfileUser | undefined>(() => {
    const row = profileQuery.data;
    if (!row) return undefined;
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      roleName: role ?? "",
      permissions,
      pictureUrl: row.picture_url,
    };
  }, [profileQuery.data, role, permissions]);

  // Both the page and the header read the name and the picture, and the header takes them from the
  // auth context rather than from this query.
  const reload = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    await refreshProfile();
  }, [queryClient, refreshProfile]);

  const removeStoredPicture = useCallback(async (url: string | null) => {
    const path = picturePathFromUrl(url);
    if (!path) return;
    await sb.storage.from(PICTURE_BUCKET).remove([path]);
  }, []);

  return {
    useProfile: () => ({
      data: profile,
      isLoading: profileQuery.isLoading,
      isError: profileQuery.isError,
      error: profileQuery.error,
      isRefreshing: profileQuery.isRefetching,
      refetch: () => void profileQuery.refetch(),
    }),
    useAccessRows: useMyAccessRows,

    updateName: async ({ name }) => {
      const { error } = await sb.rpc("set_my_name", { p_name: name });
      if (error) throw error;
      await reload();
    },

    changePassword: async ({ currentPassword, newPassword }) => {
      const email = user?.email;
      if (!email) throw new Error(t("profile.error.noAccount"));
      // Supabase sets a new password without asking for the old one. Signing in with the current
      // password first is what makes "current password" mean something: a stolen open session
      // cannot change the password without knowing it.
      const { error: signInError } = await sb.auth.signInWithPassword({
        email,
        password: currentPassword,
      });
      if (signInError) throw new WrongPasswordError(t("profile.error.passwordWrong"));

      const result = await completePasswordChange(newPassword);
      if (!result.ok) throw new Error(result.raw ?? t("profile.error.passwordChangeFailed"));
    },

    uploadPicture: async ({ file }) => {
      const { data: authUser } = await sb.auth.getUser();
      const authUserId = authUser.user?.id;
      if (!authUserId) throw new Error(t("profile.error.noAccount"));

      // The folder is the caller's own auth id, which is what the storage policy checks.
      const extension = file.name.split(".").pop()?.toLowerCase() || "png";
      const path = `${authUserId}/profile-${Date.now()}.${extension}`;
      const { error: uploadError } = await sb.storage
        .from(PICTURE_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: true });
      if (uploadError) throw uploadError;

      const url = sb.storage.from(PICTURE_BUCKET).getPublicUrl(path).data.publicUrl;
      const { error } = await sb.rpc("set_my_picture_url", { p_url: url });
      if (error) throw error;

      // Only once the row points at the new file, so a failed write never leaves the person
      // without a picture at all.
      await removeStoredPicture(profileQuery.data?.picture_url ?? null);
      await reload();
      return url;
    },

    removePicture: async () => {
      const previous = profileQuery.data?.picture_url ?? null;
      const { error } = await sb.rpc("set_my_picture_url", { p_url: null });
      if (error) throw error;
      await removeStoredPicture(previous);
      await reload();
    },

    passwordMinLength: MIN_PASSWORD_LENGTH,
    passwordMaxLength: MAX_PASSWORD_LENGTH,
    nameMaxLength: MAX_NAME_LENGTH,
    maxPictureSizeBytes: MAX_PICTURE_BYTES,
    acceptedPictureTypes: PICTURE_TYPES,
  };
}
