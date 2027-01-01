import { DocumentMagnifyingGlassIcon, LockClosedIcon, UserIcon } from "@heroicons/react/24/outline";
import { useParams, useRevalidator, useRouteError } from "react-router";
import { RaidRecordLoadFailure } from "~/components/v2/features/raid-records/RaidRecordLoadFailure";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { isServerRouteError, normalizeRouteError } from "~/lib/route-error";
import { messages } from "~/messages/raid-records/raid-record-page-error";
import { UserStateMessage } from "../$username._components/UserStateMessage";

// The error screen of a record page outside the profile layout: add, edit, table, and a visitor's record detail.
export function RaidRecordPageError({ title }: { title: string }) {
  const error = useRouteError();
  const params = useParams();
  const revalidator = useRevalidator();
  const language = useSiteLanguage();
  const text = messages[language];
  const normalized = normalizeRouteError(error, language);
  const back = { title: text.list, to: `/${params.username ?? ""}/raids` };

  let body: React.ReactNode;
  if (isServerRouteError(normalized)) {
    body = <RaidRecordLoadFailure onRetry={() => revalidator.revalidate()} retrying={revalidator.state !== "idle"} />;
  } else if (normalized.code === "sensei.profile_private") {
    body = <UserStateMessage Icon={LockClosedIcon} title={text.privateTitle} description={text.privateDescription} />;
  } else if (normalized.code === "sensei.not_found") {
    body = <UserStateMessage Icon={UserIcon} title={text.senseiTitle} description={text.senseiDescription} />;
  } else if (normalized.code === "raid_record.not_found") {
    body = (
      <UserStateMessage
        Icon={DocumentMagnifyingGlassIcon}
        title={text.recordTitle}
        description={text.recordDescription}
      />
    );
  } else {
    body = (
      <UserStateMessage Icon={DocumentMagnifyingGlassIcon} title={normalized.title} description={normalized.message} />
    );
  }
  return (
    <V2Page width="reading">
      <PageHeader back={back} title={title} titleHidden />
      <PageMain>{body}</PageMain>
    </V2Page>
  );
}
