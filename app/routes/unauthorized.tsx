import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { UnauthorizedState } from "./unauthorized._components/UnauthorizedState";

export default function Unauthorized() {
  return (
    <V2Page width="reading">
      <PageHeader title="로그인 후 이용해주세요." titleHidden />
      <PageMain>
        <UnauthorizedState />
      </PageMain>
    </V2Page>
  );
}
