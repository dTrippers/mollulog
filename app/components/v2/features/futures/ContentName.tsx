import type { ReactNode } from "react";
import type { ContentNameSegments } from "~/domain/english-content-name";
import { gameTextLang, gameTextValue } from "~/lib/game-text";
import { GameTextSpan } from "../../primitives/GameTextSpan";
import { TrailingIconText } from "../../primitives/TrailingIconText";

/**
 * A content's title. On the English site it can mix English with a name the game has only in another language, so each
 * run is marked with its own language. Without segments the title is in the language of the page.
 */
export function ContentName({
  name,
  segments,
  singleLine = false,
}: {
  name: string;
  segments?: ContentNameSegments;
  singleLine?: boolean;
}) {
  if (!segments) return singleLine ? name.replace(/\r?\n/g, " ") : name;
  return segments.map((segment, index) => {
    const text = singleLine && segment === "\n" ? " " : segment;
    // biome-ignore lint/suspicious/noArrayIndexKey: the runs of one title never reorder
    return <GameTextSpan key={index} text={text} />;
  });
}

/** A title with an icon after it that never starts a line of its own. */
export function ContentNameWithIcon({
  name,
  segments,
  children,
}: {
  name: string;
  segments?: ContentNameSegments;
  children: ReactNode;
}) {
  const last = segments?.at(-1);
  if (!segments || !last) return <TrailingIconText text={name}>{children}</TrailingIconText>;
  const text = gameTextValue(last);
  const lang = gameTextLang(last);
  return (
    <>
      <ContentName name={name} segments={segments.slice(0, -1)} />
      {lang ? (
        // Japanese has no spaces to break at, so the icon holds on to the last character only.
        <span lang={lang}>
          {text.slice(0, -1)}
          <span className="whitespace-nowrap">
            {text.slice(-1)}
            {children}
          </span>
        </span>
      ) : (
        <TrailingIconText text={text}>{children}</TrailingIconText>
      )}
    </>
  );
}
