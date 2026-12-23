import { type MetaFunction, useLoaderData } from "react-router";
import { LegalDocument } from "~/components/v2/features/legal/LegalDocument";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import privacy from "~/content/legal/privacy.md?raw";
import { renderLegalDocument } from "~/lib/legal-document.server";
import { socialMeta } from "~/lib/seo";

export const loader = () => renderLegalDocument(privacy);

export const meta: MetaFunction = ({ location }) => {
  const title = "개인정보처리방침";
  const description = "몰루로그 개인정보처리방침입니다.";
  return [
    { title: `${title} | 몰루로그` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname }),
  ];
};

export default function Privacy() {
  const { title, html } = useLoaderData<typeof loader>();
  return (
    <V2Page width="reading">
      <PageHeader title={title} />
      <PageMain>
        <LegalDocument html={html} />
      </PageMain>
    </V2Page>
  );
}
