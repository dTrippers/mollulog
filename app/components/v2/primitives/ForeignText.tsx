import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { SiteLanguage } from "~/lib/site-language";

// A run of one script, with the spaces and punctuation inside it.
const HANGUL_RUN = /([가-힣ㄱ-ㅣ]+(?:[^A-Za-z\n぀-ヿ㐀-鿿가-힣ㄱ-ㅣ]*[가-힣ㄱ-ㅣ]+)*)/;
const JAPANESE_RUN = /([　-ヿ㐀-鿿＀-￯]+(?:[^A-Za-z\n가-힣　-ヿ㐀-鿿＀-￯]*[　-ヿ㐀-鿿＀-￯]+)*)/;

/** The `lang` of an element whose whole name is in another language than a translated page. */
export function foreignTextLang(text: string, language: SiteLanguage): "ko" | "ja" | undefined {
  if (language === "ko") return undefined;
  if (/[가-힣]/.test(text)) return "ko";
  return language !== "ja" && /[぀-ヿ㐀-鿿]/.test(text) ? "ja" : undefined;
}

/**
 * A text that can hold words the page's language does not have, such as a name the game has only in Japanese or a name
 * the user typed in Korean. On a translated page each such run is marked with its own language; a Korean page gets the
 * text as it is.
 */
export function ForeignText({ children }: { children: string }) {
  const language = useSiteLanguage();
  if (language === "ko") return children;

  return children.split(HANGUL_RUN).flatMap((part, hangulIndex) => {
    // The runs of one text never reorder, so their positions serve as keys.
    const key = `run-${hangulIndex}`;
    if (hangulIndex % 2 === 1) {
      return (
        <span key={key} lang="ko">
          {part}
        </span>
      );
    }
    if (language === "ja") return part;
    return part.split(JAPANESE_RUN).map((run, japaneseIndex) => {
      if (!run) return null;
      const japaneseKey = `${key}-${japaneseIndex}`;
      return japaneseIndex % 2 === 1 ? (
        <span key={japaneseKey} lang="ja">
          {run}
        </span>
      ) : (
        run
      );
    });
  });
}
