import type { SiteLanguage } from "~/lib/site-language";

/** The action's refusal of an overlapping AP charge exception. The event card shows it instead of its own notice. */
export const AP_CHARGE_EXCEPTION_OVERLAP_MESSAGES: Record<SiteLanguage, string> = {
  ko: "기간이 기존 AP 충전 예외와 겹쳐 적용하지 못했어요. 청휘석 플래너에서 기존 예외를 먼저 수정해주세요.",
  en: "Couldn't apply it because the dates overlap an existing AP refill exception. Edit that exception in the Pyroxene Planner first.",
};
