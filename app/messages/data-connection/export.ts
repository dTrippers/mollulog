// Written by scripts/build-messages.mjs from "export" in messages/*/data-connection.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "데이터 내보내기",
    description: "현재 SchaleDB와 Justin163 플래너를 지원해요",
    warningTitle: "외부 사이트의 데이터가 유실될 수 있어요",
    warning: "내보낸 데이터를 외부 사이트에 입력하면 해당 사이트의 기존 데이터를 덮어써요. 먼저 해당 사이트의 데이터를 몰루로그로 가져와서 합친 후 다시 내보내주세요.",
    site: "내보낼 사이트",
    exporting: "내보내는 중…",
    submit: "내보내기",
    output: "내보낸 데이터",
    placeholder: "내보내기 버튼을 누르면 이곳에 데이터가 표시돼요",
    copied: "복사됨",
    copy: "복사하기",
    emptyTitle: "내보낼 데이터가 없어요",
    emptyDescription: "모집한 학생을 등록하면 내보낼 수 있어요.",
  },
  en: {
    title: "Export Data",
    description: "Currently supports SchaleDB and Justin163's planner.",
    warningTitle: "Data on the other site may be lost",
    warning: "Entering the exported data into another site overwrites the data that's already there. First import that site's data into MolluLog to combine them, then export again.",
    site: "Export To",
    exporting: "Exporting…",
    submit: "Export",
    output: "Exported data",
    placeholder: "Press Export and the data appears here",
    copied: "Copied",
    copy: "Copy",
    emptyTitle: "No data to export",
    emptyDescription: "Add your recruited students to export them.",
  },
});
