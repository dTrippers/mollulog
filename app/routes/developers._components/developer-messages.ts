import type { OAuthApplicationInputReason } from "~/models/mollulog-oauth";

/** The English of each reason an application's input is refused; the Korean text comes with the error itself. */
export const applicationInputErrorsInEnglish = {
  name_length: "Enter a name of 1 to 80 characters.",
  redirect_uri_count: "Register 1 to 5 redirect URIs.",
  redirect_uri_invalid:
    "Enter an HTTPS URL, or an HTTP URL on localhost or 127.0.0.1, without a fragment, username or password.",
  redirect_uri_duplicate: "The same redirect URI can't be registered more than once.",
  scope_unknown: "Check the permissions.",
  scope_required: "Select at least one permission.",
} as const satisfies Record<OAuthApplicationInputReason, string>;
