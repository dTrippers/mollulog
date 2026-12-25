import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import type { FutureViewContent } from "./types";

const messages = defineMessages({
  ko: { permanentEvent: "이벤트 상설화", rerun: (type: string) => `복각 ${type}` },
  en: { permanentEvent: "Permanent Event", rerun: (type: string) => `${type} Rerun` },
});

// Type label of a content. A rerun of an event or pickup gets the 복각 prefix, and a permanent event shows 이벤트 상설화.
export function getFutureMediaTypeLabel(
  content: Pick<FutureViewContent, "contentType" | "runType">,
  language: SiteLanguage = "ko",
): string {
  const t = messages[language];
  if (content.contentType === "event" && content.runType === "permanent") {
    return t.permanentEvent;
  }
  const type = gameTerms[language].contentType[content.contentType];
  const isRerun = (content.contentType === "event" || content.contentType === "pickup") && content.runType === "rerun";
  return isRerun ? t.rerun(type) : type;
}
