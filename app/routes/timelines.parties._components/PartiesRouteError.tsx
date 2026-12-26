import { ExclamationCircleIcon } from "@heroicons/react/24/outline";
import { useRevalidator, useRouteError } from "react-router";
import { LoadFailureState } from "~/components/v2/features/students/LoadFailureState";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { isServerRouteError, normalizeRouteError } from "~/lib/route-error";
import { UserStateMessage } from "../$username._components/UserStateMessage";

// The error screen of the retired parties page. A missing or private profile shows the title and message it showed
// before: the status title, with the reason the profile loader gave ("선생님을 찾을 수 없어요", "이 프로필은 비공개예요").
export function PartiesRouteError() {
  const error = useRouteError();
  const revalidator = useRevalidator();
  const normalized = normalizeRouteError(error);

  return (
    <V2Page width="wide">
      <PageHeader back={{ title: "공략/택틱 영상", to: "/timelines" }} title="이전 편성·공략" titleHidden />
      <PageMain>
        {isServerRouteError(normalized) ? (
          <LoadFailureState title={normalized.title} onRetry={() => revalidator.revalidate()} />
        ) : (
          <UserStateMessage Icon={ExclamationCircleIcon} title={normalized.title} description={normalized.message} />
        )}
      </PageMain>
    </V2Page>
  );
}
