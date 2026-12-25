import { useId, useState } from "react";
import { Button } from "~/components/v2/primitives/Button";
import { foreignTextLang } from "~/components/v2/primitives/ForeignText";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { parsePickupHistory } from "~/models/pickup-history";
import { textareaClassName } from "./pickup-record";

type PickupHistoryImporterProps = {
  // `koreanName` is set on the English site, where `name` is not the name the pasted text uses.
  tier3Students: { uid: string; name: string; koreanName?: string }[];
  onClose: () => void;
  onImport: (pickupData: { totalCount?: number; tier3Count: number; tier3StudentIds: string[] }) => void;
};

export const IMPORT_FAILED_MESSAGE =
  "붙여넣은 데이터를 읽지 못했어요. 한 줄에 10회 모집 결과가 하나씩, 성급별 학생 수(예: 1/2/7)와 함께 들어 있는지 확인해주세요.";

const messages = defineMessages({
  ko: {
    failed: IMPORT_FAILED_MESSAGE,
    label: "외부 데이터",
    close: "닫기",
    placeholder: "1/2/7 드요코\n1 3 6 밴즈사\n...",
    apply: "입력값 채우기",
  },
  en: {
    failed:
      "Couldn't read the pasted data. Check that each line is one 10-pull result with the number of students of each star level (for example 1/2/7).",
    label: "External Data",
    close: "Close",
    // The reader knows students only by their Korean names.
    placeholder: "1/2/7\n1 3 6\n...\nStudent names are read only in Korean.",
    apply: "Fill in values",
  },
});

// Fills the count and student inputs from pasted text. A text it cannot read changes nothing and says why.
export default function PickupHistoryImporter({ tier3Students, onClose, onImport }: PickupHistoryImporterProps) {
  const language = useSiteLanguage();
  const text = messages[language];
  const fieldId = useId();
  const [rawData, setRawData] = useState("");
  const [failed, setFailed] = useState(false);
  const hasRawData = rawData.trim().length > 0;

  const handleImport = () => {
    if (!hasRawData) return;
    const parsed = parsePickupHistory(
      rawData,
      tier3Students.map(({ uid, name, koreanName }) => ({ uid, name: koreanName ?? name })),
    );
    if (parsed.length === 0) {
      setFailed(true);
      return;
    }
    setFailed(false);
    onImport({
      totalCount: Math.max(...parsed.map((result) => result.trial)),
      tier3Count: parsed.reduce((acc, result) => acc + result.tier3Count, 0),
      tier3StudentIds: parsed.flatMap((result) => result.tier3StudentIds),
    });
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg bg-v2-inset p-v2-block-p">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={fieldId} className="text-sm font-semibold text-v2-fg">
          {text.label}
        </label>
        <Button variant="text" size="sm" onClick={onClose}>
          {text.close}
        </Button>
      </div>
      <textarea
        id={fieldId}
        value={rawData}
        lang={foreignTextLang(rawData, language)}
        rows={4}
        placeholder={text.placeholder}
        onChange={(event) => {
          setRawData(event.currentTarget.value);
          setFailed(false);
        }}
        className={textareaClassName}
      />
      {failed ? <StatusNotice tone="danger">{text.failed}</StatusNotice> : null}
      <div>
        <Button variant="secondary" disabled={!hasRawData} onClick={handleImport}>
          {text.apply}
        </Button>
      </div>
    </div>
  );
}
