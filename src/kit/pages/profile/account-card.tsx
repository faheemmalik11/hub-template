import { useEffect, useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Avatar } from "../../ui/avatar";
import { Badge } from "../../ui/badge";
import { Button } from "../../ui/button";
import { Card, CardContent } from "../../ui/card";
import { Input } from "../../ui/input";
import { Label } from "../../ui/label";
import { Separator } from "../../ui/separator";
import { readableErrorMessage } from "../../components/feedback/query-states";
import type { ProfileAdapter, ProfileUser } from "../../adapters/profile";
import type { ProfileLabels } from "./labels";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type PictureDraft = { kind: "new"; file: File; previewUrl: string } | { kind: "removed" } | null;

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function isReadableImage(file: File): Promise<boolean> {
  try {
    (await createImageBitmap(file)).close();
    return true;
  } catch {
    return false;
  }
}

export function AccountCard({
  user,
  adapter,
  labels,
}: {
  user: ProfileUser;
  adapter: ProfileAdapter;
  labels: ProfileLabels;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(user.name ?? "");
  const [email, setEmail] = useState(user.email);
  const [picture, setPicture] = useState<PictureDraft>(null);
  const [pictureError, setPictureError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const detailLabels = labels.details;
  const pictureLabels = labels.picture;
  const maxSize = formatSize(adapter.maxPictureSizeBytes);
  const canChangeEmail = !!adapter.updateEmail;

  useEffect(() => setName(user.name ?? ""), [user.name]);
  useEffect(() => setEmail(user.email), [user.email]);

  const previewUrl = picture?.kind === "new" ? picture.previewUrl : null;
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const trimmedName = name.trim();
  const trimmedEmail = email.trim();
  const nameChanged = trimmedName !== (user.name ?? "").trim();
  const emailChanged = canChangeEmail && trimmedEmail.toLowerCase() !== user.email.toLowerCase();
  const isDirty = nameChanged || emailChanged || picture !== null;

  let nameError: string | null = null;
  if (!trimmedName) nameError = detailLabels.nameRequired;
  else if (trimmedName.length > adapter.nameMaxLength) {
    nameError = detailLabels.nameTooLong(adapter.nameMaxLength);
  }
  let emailError: string | null = null;
  if (canChangeEmail && !trimmedEmail) emailError = detailLabels.emailRequired;
  else if (canChangeEmail && !EMAIL_PATTERN.test(trimmedEmail)) {
    emailError = detailLabels.emailInvalid;
  }
  const hasErrors = (nameChanged && !!nameError) || (emailChanged && !!emailError);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  async function pickFile(file: File) {
    setPictureError(null);
    if (!adapter.acceptedPictureTypes.includes(file.type)) {
      setPictureError(pictureLabels.wrongType);
    } else if (file.size > adapter.maxPictureSizeBytes) {
      setPictureError(pictureLabels.tooBig(maxSize));
    } else if (!(await isReadableImage(file))) {
      setPictureError(pictureLabels.unreadable);
    } else {
      setPicture({ kind: "new", file, previewUrl: URL.createObjectURL(file) });
    }
  }

  function discard() {
    setName(user.name ?? "");
    setEmail(user.email);
    setPicture(null);
    setPictureError(null);
  }

  async function save() {
    setIsSaving(true);
    try {
      if (nameChanged) await adapter.updateName({ name: trimmedName });
      if (emailChanged) await adapter.updateEmail?.({ email: trimmedEmail });
      if (picture?.kind === "new") await adapter.uploadPicture({ file: picture.file });
      if (picture?.kind === "removed") await adapter.removePicture();
      setPicture(null);
      toast.success(detailLabels.saved);
    } catch (error) {
      toast.error(detailLabels.failed(readableErrorMessage(error, "")));
    } finally {
      setIsSaving(false);
    }
  }

  const shownPicture = picture?.kind === "removed" ? null : (previewUrl ?? user.pictureUrl);

  return (
    <Card>
      <CardContent className="space-y-5 p-6">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (isDirty && !hasErrors && !isSaving) void save();
          }}
          className="space-y-5"
        >
          <div className="flex flex-wrap items-center gap-4">
            <Avatar name={user.name} email={user.email} imageUrl={shownPicture} size="xl" />
            <div className="min-w-[11rem] flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-semibold text-foreground">
                  {user.name ?? user.email}
                </span>
                <Badge variant="secondary">{labels.access.roleLabelText(user.roleName)}</Badge>
              </div>
              <div className="truncate text-sm text-muted-foreground">{user.email}</div>
              {pictureError ? (
                <p role="alert" className="mt-1 text-xs text-destructive">
                  {pictureError}
                </p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">{pictureLabels.hint(maxSize)}</p>
              )}
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInput.current?.click()}
                disabled={isSaving}
              >
                <Camera className="size-4" />
                {shownPicture ? pictureLabels.replace : pictureLabels.choose}
              </Button>
              {shownPicture && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={pictureLabels.remove}
                  disabled={isSaving}
                  onClick={() => {
                    setPictureError(null);
                    setPicture(user.pictureUrl ? { kind: "removed" } : null);
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              className="hidden"
              accept={adapter.acceptedPictureTypes.join(",")}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void pickFile(file);
              }}
            />
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-name">{detailLabels.name}</Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={isSaving}
                aria-invalid={!!nameError}
              />
              {nameError && (
                <p role="alert" className="text-xs text-destructive">
                  {nameError}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-email">{detailLabels.email}</Label>
              <Input
                id="profile-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={isSaving || !canChangeEmail}
                aria-invalid={!!emailError}
              />
              {emailError && (
                <p role="alert" className="text-xs text-destructive">
                  {emailError}
                </p>
              )}
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            {canChangeEmail ? detailLabels.emailHint : detailLabels.emailLocked}
          </p>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={discard}
              disabled={isSaving || (!isDirty && !pictureError)}
            >
              {detailLabels.discard}
            </Button>
            <Button type="submit" size="sm" disabled={isSaving || !isDirty || hasErrors}>
              {isSaving ? detailLabels.saving : detailLabels.save}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
