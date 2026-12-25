import { QuestionMarkCircleIcon } from "@heroicons/react/16/solid";
import { useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/raid-records/raid-record-trophy-help";
import { Button } from "../../primitives/Button";
import { Sheet } from "../../primitives/Sheet";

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
