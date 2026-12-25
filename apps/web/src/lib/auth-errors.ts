/** Maps an `?error=` code from an auth redirect to an Auth.* message key. */
const MAP: Record<string, string> = {
  invalid: "errInvalid",
  email: "errEmail",
  weak: "errWeakPassword",
  rate: "errRate",
  captcha: "errCaptcha",
  generic: "errGeneric",
  link: "errLink",
  unconfigured: "errUnconfigured",
  suspended: "errSuspended",
  phone: "errPhone",
  send: "errSend",
  wrongcode: "errWrongCode",
  expiredcode: "errExpiredCode",
  locked: "errLocked",
};
export const authErrorKey = (code: string | undefined): string | null =>
  code && code in MAP ? `Auth.${MAP[code]}` : code ? "Auth.errGeneric" : null;

export const first = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;
