import type { TranslatedLanguage } from "~/lib/site-language";
import type { OAuthApplicationInputReason } from "~/models/mollulog-oauth";

/** Each reason an application's input is refused; the Korean text comes with the error itself. */
export const applicationInputErrors: Record<TranslatedLanguage, Record<OAuthApplicationInputReason, string>> = {
  en: {
  name_length: "Enter a name of 1 to 80 characters.",
  redirect_uri_count: "Register 1 to 5 redirect URIs.",
  redirect_uri_invalid:
    "Enter an HTTPS URL, or an HTTP URL on localhost or 127.0.0.1, without a fragment, username or password.",
  redirect_uri_duplicate: "The same redirect URI can't be registered more than once.",
  scope_unknown: "Check the permissions.",
  scope_required: "Select at least one permission.",
  },
  ja: {
    name_length: "名前は1〜80文字で入力してください。",
    redirect_uri_count: "リダイレクトURIを1〜5件登録してください。",
    redirect_uri_invalid:
      "HTTPSのURL、またはlocalhostか127.0.0.1のHTTP URLを入力してください。フラグメント、ユーザー名、パスワードは使用できません。",
    redirect_uri_duplicate: "同じリダイレクトURIは重複して登録できません。",
    scope_unknown: "権限を確認してください。",
    scope_required: "権限を1つ以上選択してください。",
  },
};
