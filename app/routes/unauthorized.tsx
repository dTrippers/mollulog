import type { MetaFunction } from "react-router";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { UnauthorizedState } from "./unauthorized._components/UnauthorizedState";

// The Korean page has no title of its own.
export const meta: MetaFunction = (args) => {
  const title = pageDocumentTitle("", args);
  return title ? [{ title }] : [];
};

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
