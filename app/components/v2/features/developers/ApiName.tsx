import { PageTitleText } from "~/components/v2/layout";

export function ApiName() {
  return (
    <span className="whitespace-nowrap">
      몰루로그 API<sup className="ml-1 text-xs font-medium text-v2-fg-tertiary">베타</sup>
    </span>
  );
}

export function DeveloperCenterName() {
  return (
    <span className="whitespace-nowrap">
      <PageTitleText>몰루로그 개발자 센터</PageTitleText>
      <sup className="ml-1 text-xs font-medium text-v2-fg-tertiary">베타</sup>
    </span>
  );
}
