// Written by scripts/build-messages.mjs from "copyTextButton" in messages/*/developers.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    copy: "복사하기",
    copiedText: "복사됨",
    copiedStatus: "복사됐어요",
    failed: "복사하지 못했어요. 텍스트를 직접 선택해 복사해주세요.",
    named: ({ context, label }: { context: string | number; label: string | number }) => `${context} ${label}`,
    namedCopied: ({ context }: { context: string | number }) => `${context} 복사됐어요`,
  },
  en: {
    copy: "Copy",
    copiedText: "Copied",
    copiedStatus: "Copied",
    failed: "Couldn't copy. Select the text and copy it yourself.",
    named: ({ context, label }: { context: string | number; label: string | number }) => `${label} ${context}`,
    namedCopied: ({ context }: { context: string | number }) => `${context} copied`,
  },
  ja: {
    copy: "コピー",
    copiedText: "コピー済み",
    copiedStatus: "コピーしました",
    failed: "コピーできませんでした。テキストを直接選択してコピーしてください。",
    named: ({ context, label }: { context: string | number; label: string | number }) => `${context}を${label}`,
    namedCopied: ({ context }: { context: string | number }) => `${context}をコピーしました`,
  },
});
