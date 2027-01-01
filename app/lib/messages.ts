import type { SiteLanguage } from "./site-language";

type MessageFunction = (...parameters: never[]) => string;
type MessageTree = { [key: string]: string | MessageFunction | MessageTree };

/** What a screen reads: the same keys in every language, with the parameters the Korean text takes. */
type MessagesOf<Korean> = {
  readonly [Key in keyof Korean]: Korean[Key] extends (...parameters: infer Parameters) => string
    ? (...parameters: Parameters) => string
    : Korean[Key] extends string
      ? string
      : MessagesOf<Korean[Key]>;
};

type SameParameters<Left, Right> = [Left] extends [Right] ? ([Right] extends [Left] ? true : false) : false;

/** `never` where a translation has an extra key or a different parameter list, so the call does not compile. */
type MatchingMessages<Korean, Translation> = {
  [Key in keyof Translation]: Key extends keyof Korean
    ? Korean[Key] extends (...parameters: infer KoreanParameters) => string
      ? Translation[Key] extends (...parameters: infer Parameters) => string
        ? SameParameters<KoreanParameters, Parameters> extends true
          ? Translation[Key]
          : never
        : never
      : Korean[Key] extends string
        ? string
        : MatchingMessages<Korean[Key], Translation[Key]>
    : never;
};

type SameKeys<Korean> = {
  [Key in keyof Korean]: Korean[Key] extends string | MessageFunction ? unknown : SameKeys<Korean[Key]>;
};

/**
 * Defines the text of a component or route in every site language, beside the code that shows it.
 *
 * TypeScript refuses a missing key, an extra key, and a function whose parameters differ between the languages. Write
 * text with a value or a plural in it as a function.
 */
export function defineMessages<
  const Korean extends MessageTree,
  const English extends MessageTree,
  const Japanese extends MessageTree,
>(messages: {
  ko: Korean;
  en: English & SameKeys<Korean> & MatchingMessages<Korean, English>;
  ja: Japanese & SameKeys<Korean> & MatchingMessages<Korean, Japanese>;
}): Record<SiteLanguage, MessagesOf<Korean>> {
  return messages as unknown as Record<SiteLanguage, MessagesOf<Korean>>;
}
