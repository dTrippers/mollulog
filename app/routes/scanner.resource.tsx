import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { isOcrLiveScanEnabled } from "~/domain/ocr";
import ResourceScanner from "./scanner.resource._components/ResourceScanner";

export const loader = ({ context }: LoaderFunctionArgs) => ({
  liveScanEnabled: isOcrLiveScanEnabled(context.cloudflare.env),
});

export const meta: MetaFunction = () => [{ title: "아이템 스크린샷 인식 | 몰루로그" }];

export default function ResourceScannerPage() {
  const { liveScanEnabled } = useLoaderData<typeof loader>();
  return <ResourceScanner liveScanEnabled={liveScanEnabled} />;
}
