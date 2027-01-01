import type { MetaFunction } from "react-router";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import StudentScanner from "./scanner.student._components/StudentScanner";

export const meta: MetaFunction = (args) => [{ title: pageDocumentTitle("학생 성장도 이미지·영상 인식 | 몰루로그", args) }];

export default function StudentScannerPage() {
  return <StudentScanner />;
}
