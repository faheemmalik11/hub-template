export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;
export const EMAIL_MAX_LENGTH = 254;

export type LoginInputProblem = "missing_credentials" | "invalid_login";
export type NewPasswordProblem = "password_too_short" | "password_too_long";

function passwordByteLength(password: string): number {
  return new TextEncoder().encode(password).length;
}

export function loginInputProblem(email: string, password: string): LoginInputProblem | null {
  if (!email.trim() || !password) return "missing_credentials";
  if (
    email.trim().length > EMAIL_MAX_LENGTH ||
    passwordByteLength(password) > PASSWORD_MAX_LENGTH
  ) {
    return "invalid_login";
  }
  return null;
}

export function newPasswordProblem(password: string): NewPasswordProblem | null {
  if (password.length < PASSWORD_MIN_LENGTH) return "password_too_short";
  if (passwordByteLength(password) > PASSWORD_MAX_LENGTH) return "password_too_long";
  return null;
}
