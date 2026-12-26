import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { isOcrLiveScanEnabled } from "~/domain/ocr";
import ResourceScanner from "./scanner.resource._components/ResourceScanner";

export const loader = ({ context }: LoaderFunctionArgs) => ({
  liveScanEnabled: isOcrLiveScanEnabled(context.cloudflare.env),
});

export const meta: MetaFunction = (args) => [{ title: pageDocumentTitle("아이템 인식 | 몰루로그", args) }];

export default function ResourceScannerPage() {
  const { liveScanEnabled } = useLoaderData<typeof loader>();
  return <ResourceScanner liveScanEnabled={liveScanEnabled} />;
}
