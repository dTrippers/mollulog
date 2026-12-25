import { QuestionMarkCircleIcon } from "@heroicons/react/16/solid";
import { useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { Button } from "../../primitives/Button";
import { Sheet } from "../../primitives/Sheet";

const messages = defineMessages({
  ko: {
    open: "지난 기록 찾는 법",
    title: "게임에서 지난 기록 찾기",
    intro: "지난 총력전·대결전 기록은 카페의 트로피 진열장에서 볼 수 있어요.",
    step1:
      "제조 › 물질합성에서 필터를 가구로 바꾸고, 목록 아래쪽에 있는 트로피 진열장을 만들어요. 진열장 등급은 상관없어요.",
    step2: "카페에 트로피 진열장을 배치해요.",
    step3: "배치한 진열장을 선택한 뒤 돋보기 아이콘을 눌러 트로피 리스트를 열어요.",
    step4: "원하는 보스의 트로피를 선택한 뒤 돋보기 아이콘을 누르면 참여 정보가 열려요.",
    contents: "참여 정보에는 선택한 트로피의 시즌별 번호, 날짜, 순위, 점수가 나와요.",
    note1: "진열장을 만들려면 트로피가 재료로 필요해요.",
    note2:
      "높은 등급 트로피에서는 해당 등급 이상을 달성한 시즌만 보여요. 브론즈 트로피에서는 모든 시즌을 볼 수 있어요.",
  },
  en: {
    open: "Find past records",
    title: "Finding past records in the game",
    intro: "Your past Total Assault and Grand Assault records are in the Trophy Display Cabinet in your Cafe.",
    step1:
      "In Crafting › Material Synthesis, set the filter to furniture and craft the Trophy Display Cabinet near the bottom of the list. Any cabinet grade works.",
    step2: "Place the Trophy Display Cabinet in your Cafe.",
    step3: "Select the placed cabinet, then tap the magnifying glass icon to open the trophy list.",
    step4:
      "Select the trophy of the boss you want, then tap the magnifying glass icon to see your participation details.",
    contents: "The participation details show the number, date, rank and score of each season for the selected trophy.",
    note1: "Crafting a cabinet takes trophies as materials.",
    note2:
      "A higher-grade trophy shows only the seasons where you reached that grade or better. A Bronze trophy shows every season.",
  },
});

// The game keeps past 총력전 and 대결전 results only in the trophy cabinet, a cafe furniture, and the way there is long.
// The table screen opens it as help on demand instead of keeping it on the page.
export function RaidRecordTrophyHelp() {
  const [open, setOpen] = useState(false);
  const text = messages[useSiteLanguage()];
  return (
    <>
      <Button onClick={() => setOpen(true)} className="gap-1.5">
        <QuestionMarkCircleIcon className="size-4" aria-hidden="true" />
        {text.open}
      </Button>
      <Sheet open={open} title={text.title} Icon={QuestionMarkCircleIcon} onClose={() => setOpen(false)}>
        <div className="space-y-v2-block-gap text-sm leading-relaxed text-v2-fg">
          <p>{text.intro}</p>
          <ol className="list-decimal space-y-2 pl-5 marker:text-v2-fg-tertiary">
            {[text.step1, text.step2, text.step3, text.step4].map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p>{text.contents}</p>
          <ul className="list-disc space-y-1 pl-5 text-v2-fg-secondary marker:text-v2-fg-tertiary">
            {[text.note1, text.note2].map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </Sheet>
    </>
  );
}
