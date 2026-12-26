import type { GameText } from "~/lib/game-text";

/** Shows a text of the game data, marked with its language when that is not the language of the page. */
export function GameTextSpan({ text }: { text: GameText }) {
  return typeof text === "string" ? text : <span lang={text.language}>{text.value}</span>;
}
