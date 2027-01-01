// The labels shown to everyone next to an account, such as the check badge of the official account.
export const ACCOUNT_LABELS = ["official"] as const;

export type AccountLabel = (typeof ACCOUNT_LABELS)[number];

// The labels that open a feature to an account. Nobody else may see which accounts have one.
export const ACCOUNT_ACCESS_LABELS = ["chat_access", "timeline_extractor_access"] as const;

export type AccountAccessLabel = (typeof ACCOUNT_ACCESS_LABELS)[number];

/** What `senseis.labels` holds. Read it as `displayAccountLabels` wherever the labels can reach a browser. */
export type StoredAccountLabel = AccountLabel | AccountAccessLabel;

export function displayAccountLabels(stored: readonly StoredAccountLabel[] | null | undefined): AccountLabel[] {
  return ACCOUNT_LABELS.filter((label) => stored?.includes(label));
}

export type AccountLabelPresentation = {
  label: AccountLabel;
  name: string;
  profileImageUrl: string | null;
  profileImageAlt: string | null;
};

export const ACCOUNT_LABEL_PRESENTATIONS: Record<AccountLabel, AccountLabelPresentation> = {
  official: {
    label: "official",
    name: "공식 계정",
    profileImageUrl: "/android-chrome-192x192.png",
    profileImageAlt: "몰루로그 로고",
  },
};

export function hasAccountLabel(
  labels: readonly string[] | null | undefined,
  label: AccountLabel,
): boolean {
  return labels?.includes(label) ?? false;
}

export function getPrimaryAccountLabel(labels: readonly string[] | null | undefined): AccountLabel | null {
  return ACCOUNT_LABELS.find((label) => hasAccountLabel(labels, label)) ?? null;
}
