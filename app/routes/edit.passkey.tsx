import { type MetaFunction, Outlet, useLocation } from "react-router";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";

export const meta: MetaFunction = (args) => [{ title: pageDocumentTitle("Passkey 관리 | 몰루로그", args) }];

export default function EditPasskey() {
  const location = useLocation();
  const parentPath = location.pathname.split("/").slice(0, -1).join("/");
  return (
    <V2Page width="reading">
      <PageHeader
        title="Passkey 관리"
        back={{ title: parentPath === "/edit" ? "프로필 관리" : "Passkey 관리", to: parentPath }}
      />
      <PageMain>
        <Outlet />
      </PageMain>
    </V2Page>
  );
}
