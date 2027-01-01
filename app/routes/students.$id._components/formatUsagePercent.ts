import type { SiteLanguage } from "~/lib/site-language";

const percentFormatters: Record<SiteLanguage, Intl.NumberFormat> = {
  ko: new Intl.NumberFormat("ko-KR", { style: "percent", maximumFractionDigits: 1 }),
  en: new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 }),
  ja: new Intl.NumberFormat("ja-JP", { style: "percent", maximumFractionDigits: 1 }),
};

export function formatUsagePercent(value: number, language: SiteLanguage = "ko") {
  if (value > 0 && value < 0.001) {
    return "<0.1%";
  }
  return percentFormatters[language].format(value);
}
