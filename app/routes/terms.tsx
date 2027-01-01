import { type MetaFunction, useLoaderData } from "react-router";
import { LegalDocument } from "~/components/v2/features/legal/LegalDocument";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import terms from "~/content/legal/terms.md?raw";
import { renderLegalDocument } from "~/lib/legal-document.server";
import { socialMeta } from "~/lib/seo";

export const loader = () => renderLegalDocument(terms);

export const meta: MetaFunction = ({ location }) => {
  const title = "서비스 이용 약관";
  const description = "몰루로그 서비스 이용 약관입니다.";
  return [
    { title: `${title} | 몰루로그` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname }),
  ];
};

export default function Terms() {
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
