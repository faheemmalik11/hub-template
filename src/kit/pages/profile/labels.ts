export interface ProfileLabels {
  title: string;
  subtitle: string;
  picture: {
    choose: string;
    replace: string;
    remove: string;
    hint: (maxSize: string) => string;
    wrongType: string;
    unreadable: string;
    tooBig: (maxSize: string) => string;
    saved: string;
    failed: (error: string) => string;
  };
  details: {
    title: string;
    description: string;
    name: string;
    email: string;
    emailHint: string;
    emailLocked: string;
    nameRequired: string;
    discard: string;
    nameTooLong: (maxLength: number) => string;
    emailRequired: string;
    emailInvalid: string;
    save: string;
    saving: string;
    saved: string;
    failed: (error: string) => string;
  };
  password: {
    title: string;
    description: string;
    current: string;
    next: string;
    repeat: string;
    show: string;
    hide: string;
    tooShort: (minLength: number) => string;
    doesNotMatch: string;
    sameAsCurrent: string;
    discard: string;
    currentRequired: string;
    repeatRequired: string;
    change: string;
    changing: string;
    changed: string;
    failed: (error: string) => string;
    locked: string;
  };
  access: {
    title: string;
    description: string;
    /** Sits next to the "Permissions" heading, so the bare number reads as a count. */
    /** Says where a change is made, which differs per viewer: an owner holds everything anyway, an
     *  administrator changes it themselves, everybody else has to ask one. */
    readOnlyNote: string;
    roleLabelText: (roleName: string) => string;
    empty: string;
  };
}

export const englishProfileLabels: ProfileLabels = {
  title: "My profile",
  subtitle: "Your name, your sign-in details and what your account may do.",
  picture: {
    choose: "Upload a picture",
    replace: "Replace picture",
    remove: "Remove",
    hint: (maxSize) => `A square image works best. At most ${maxSize}.`,
    wrongType: "That file is not an image we can use.",
    unreadable: "This file is not a picture that can be opened.",
    tooBig: (maxSize) => `That picture is larger than ${maxSize}.`,
    saved: "Profile picture updated.",
    failed: (error) => `Saving the picture failed: ${error}`,
  },
  details: {
    title: "Name and email",
    description: "How you appear to your colleagues and how you sign in.",
    name: "Name",
    email: "Email",
    emailHint: "Changing the email also changes the address you sign in with.",
    emailLocked: "Your email is managed outside this app and cannot be changed here.",
    nameRequired: "A name is required.",
    discard: "Discard",
    nameTooLong: (maxLength) => `Use at most ${maxLength} characters.`,
    emailRequired: "An email address is required.",
    emailInvalid: "This email address does not look valid.",
    save: "Save",
    saving: "Saving …",
    saved: "Saved.",
    failed: (error) => `Saving failed: ${error}`,
  },
  password: {
    title: "Password",
    description: "Choose a password you do not use anywhere else.",
    current: "Current password",
    next: "New password",
    repeat: "Repeat the new password",
    show: "Show passwords",
    hide: "Hide passwords",
    tooShort: (minLength) => `The new password needs at least ${minLength} characters.`,
    doesNotMatch: "The two new passwords are not the same.",
    sameAsCurrent: "The new password is the same as the current one.",
    discard: "Discard",
    currentRequired: "Enter your current password.",
    repeatRequired: "Enter the new password again.",
    change: "Change password",
    changing: "Changing …",
    changed: "Password changed.",
    failed: (error) => `Changing the password failed: ${error}`,
    locked: "Your password is managed outside this app and cannot be changed here.",
  },
  access: {
    title: "Role and permissions",
    description: "What your account may do.",
    readOnlyNote: "This list shows what you hold. It is not changed on this screen.",
    roleLabelText: (roleName) => roleName,
    empty: "No permissions are set for your account.",
  },
};
