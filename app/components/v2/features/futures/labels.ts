import type { SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { messages } from "~/messages/futures/labels";
import type { FutureViewContent } from "./types";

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
  return isRerun ? t.rerun({ type }) : type;
}
