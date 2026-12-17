export const norm = (s) =>
  String(s || "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const blocked =
  /password|passcode|passphrase|captcha|verification|one time|authenticat|security|payment|credit card|debit card|bank|account number|cardholder|card number|expiry|expiration|social security|national id|passport|tax id|license number|secret|recovery|medical|health|insurance|biometric|religion|ethnicity|disability|sexual|income|salary|routing number|government id|aadh?aar|pan card|\b(cc|pwd|otp|cvv2?|cvc2?|ssn|iban|mfa|2fa|totp|token|upi|swift|pin|code|card|pan|auth|routing|ifsc|csc|payment|login|signin)\b/;
export function sensitive(s) {
  return (
    blocked.test(
      norm(s)
        .replace(/\b(?:postal|zip|post|pin|country|area) code\b/g, "")
        .replace(/\bpincode\b/g, ""),
    ) ||
    /ccnum|cardnum|cardno|onetimecode|securitycode|acnumber|creditcard|api key|sign in|log in/.test(
      norm(s),
    )
  );
}
export function unsafeValue(s) {
  return sensitive(s) || /(?:\d[ -]?){12,19}|\b\d{3}-\d{2}-\d{4}\b/.test(s);
}
