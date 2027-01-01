// Written by scripts/build-messages.mjs from "import" in messages/*/data-connection.json. Do not edit.
import { formatNumber, pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "데이터 가져오기",
    description: "현재 SchaleDB와 Justin163 플래너를 지원해요",
    pending: "검토 대상 데이터 목록",
    input: "가져올 데이터",
    placeholder: "SchaleDB 또는 Justin163 플래너에서 내보낸 데이터를 이곳에 입력해주세요",
    importing: "처리 중…",
    submit: "가져오기",
    signInRequired: "로그인이 필요해요",
    failed: "데이터를 가져오지 못했어요. 잠시 후 다시 시도해주세요.",
    tooMany: ({ max }: { max: number }) => `한 번에 최대 ${formatNumber(max)}명의 학생 데이터만 가져올 수 있어요.`,
    unknownStudents: ({ count }: { count: number }) => `데이터를 가져오지 못했어요. 몰루로그에서 찾을 수 없는 학생 ${formatNumber(count)}명이 들어 있어요.`,
  },
  en: {
    title: "Import Data",
    description: "Currently supports SchaleDB and Justin163's planner.",
    pending: "Data Waiting for Review",
    input: "Data to import",
    placeholder: "Paste the data exported from SchaleDB or Justin163's planner here",
    importing: "Processing…",
    submit: "Import",
    signInRequired: "Please sign in.",
    failed: "Couldn't import the data. Please try again in a moment.",
    tooMany: ({ max }: { max: number }) => `You can import up to ${formatNumber(max)} students at a time.`,
    unknownStudents: ({ count }: { count: number }) => `Couldn't import the data. It contains ${formatNumber(count)} ${pluralForm("en", count) === "one" ? `student` : `students`} not found in MolluLog.`,
  },
  ja: {
    title: "データのインポート",
    description: "現在はSchaleDBとJustin163のプランナーに対応しています",
    pending: "確認待ちのデータ一覧",
    input: "インポートするデータ",
    placeholder: "SchaleDBまたはJustin163のプランナーからエクスポートしたデータをここに入力してください",
    importing: "処理中…",
    submit: "インポート",
    signInRequired: "ログインが必要です",
    failed: "データをインポートできませんでした。しばらくしてからもう一度お試しください。",
    tooMany: ({ max }: { max: number }) => `一度にインポートできる生徒データは最大${formatNumber(max)}人分です。`,
    unknownStudents: ({ count }: { count: number }) => `データをインポートできませんでした。MolluLogで見つからない生徒が${formatNumber(count)}人含まれています。`,
  },
});
