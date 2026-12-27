import { PageHeader } from "../../layout/PageHeader";
import { PageTitleText } from "../../layout/untranslated-page-title";
import { AronaGradientMark } from "../ai/AronaMark";

// The extractor's title under the Arona Intelligence name, beside its mark, as the other Arona Intelligence pages head.
export function TimelineExtractionHeader() {
  return (
    <PageHeader
      media={<AronaGradientMark className="size-[3.25rem]" />}
      title={
        <>
          <span className="mb-0.5 block text-[0.8125rem] font-medium text-v2-fg-tertiary">Arona Intelligence</span>
          <PageTitleText>택틱 타임라인 추출기</PageTitleText>
        </>
      }
    />
  );
}
