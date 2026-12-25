import { useState } from "react";
import { Link } from "react-router";
import { type CopyStatus, CopyStatusMessage, CopyTextButton } from "~/components/v2/features/developers/CopyTextButton";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { messages as userLayoutMessages } from "~/messages/profile/user-layout";

// The full-width lines under the @username row: the introduction, then the friend code with its copy button and the
// following and follower counts, each a bold number before a muted label. The units wrap as a whole when the header is
// narrow. Counts that failed to load (`null`) drop out instead of showing a wrong number.
export function UserHeaderDetails({
  username,
  bio,
  friendCode,
  counts,
}: {
  username: string;
  bio: string | null;
  friendCode: string | null;
  counts: { following: number; followers: number } | null;
}) {
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const hasMeta = friendCode !== null || counts !== null;
  const t = userLayoutMessages[useSiteLanguage()];

  return (
    <div className="flex flex-col gap-2">
      {bio ? (
        <p className="text-sm leading-6 break-keep whitespace-pre-wrap text-v2-fg [overflow-wrap:anywhere]">
          <ForeignText>{bio}</ForeignText>
        </p>
      ) : null}
      {hasMeta ? (
        <div data-region="profile-meta" className="text-sm text-v2-fg-tertiary">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            {friendCode ? (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span>{t.friendCode}</span>
                <span className="font-semibold text-v2-fg tabular-nums">{friendCode}</span>
                <CopyTextButton
                  value={friendCode}
                  variant="icon"
                  label={t.copyFriendCode}
                  className="-my-1 [&_button]:size-6"
                  onStatusChange={setCopyStatus}
                />
              </span>
            ) : null}
            {counts ? (
              <span className="inline-flex items-center gap-3 whitespace-nowrap">
                <CountLink to={`/@${username}/friends?tab=following`} label={t.following} value={counts.following} />
                <CountLink
                  to={`/@${username}/friends?tab=followers`}
                  label={t.followers({ count: counts.followers })}
                  value={counts.followers}
                />
              </span>
            ) : null}
          </div>
          <CopyStatusMessage status={copyStatus} />
        </div>
      ) : null}
    </div>
  );
}

function CountLink({ to, label, value }: { to: string; label: string; value: number }) {
  const language = useSiteLanguage();
  const text = value.toLocaleString(NUMBER_LOCALES[language]);
  const accessibleName = language === "en" ? `${text} ${label}` : `${label} ${text}`;
  return (
    <Link
      to={to}
      aria-label={accessibleName}
      className="rounded-md underline decoration-transparent hover:decoration-current v2-interaction-transition"
    >
      <span className="font-semibold text-v2-fg tabular-nums">{text}</span> {label}
    </Link>
  );
}
