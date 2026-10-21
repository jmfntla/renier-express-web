// The email typed on Sign in, carried to Reset password and back, as mobile
// passes it through its route. Memory only: account data never goes in the
// URL or browser storage, so a full reload forgets it.
let carried = "";

export function carryEmail(email: string) {
  carried = email.trim();
}

export function carriedEmail() {
  return carried;
}
