import { CheckIcon } from "@heroicons/react/16/solid";
import { Link } from "react-router";
import { RankStatusPill } from "~/components/v2/features/raid-records/RaidRecordBits";
import {
  formatRaidRank,
  formatRaidScore,
  RAID_RECORD_SERVER_LABEL,
  RAID_RECORD_SERVER_SHORT_LABEL,
} from "~/components/v2/features/raid-records/raid-record-format";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { RAID_RECORD_SERVERS, type RaidRecordServer } from "~/domain/raid-record";
import { getHttpStatusMessage } from "~/lib/http-status";
import { defineMessages } from "~/lib/messages";
import { gameTerms } from "~/locales";
import type { RaidChartRecordView } from "~/views/raid-records";
import type { RaidChartMyScoreMode, RaidChartSaveStatus } from "./use-raid-chart-my-score";

const messages = defineMessages({
  ko: {
    recordServer: "기록 서버",
    serverShort: RAID_RECORD_SERVER_SHORT_LABEL,
    server: RAID_RECORD_SERVER_LABEL,
    // The API names what is wrong with the score, in Korean.
    saveFailed: (message: string) => message,
    scoreRejected: (message: string) => message,
    retry: "다시 시도",
    myRecord: "내 기록",
    total: (score: string) => `합산 ${score}`,
    viewRecord: "기록 보기",
    addRank: "순위·편성 입력하기",
    saved: "내 기록에 점수를 저장했어요",
  },
  en: {
    recordServer: "Record server",
    serverShort: { kr: "Korea", jp: "Japan" },
    server: { kr: "Korean server", jp: "Japanese server" },
    saveFailed: (_message: string) => "Couldn't save.",
    scoreRejected: (_message: string) => "Couldn't save this score. Check the number.",
    retry: "Try again",
    myRecord: "My record",
    total: (score: string) => `Total ${score}`,
    viewRecord: "View record",
    addRank: "Add rank and teams",
    saved: "Score saved to your records.",
  },
});

// "한국 | 일본" before "내 점수", shown only when the Sensei has a record of the matching Japanese season.
export function RaidChartServerChoice({
  value,
  onChange,
}: {
  value: RaidRecordServer;
  onChange: (server: RaidRecordServer) => void;
}) {
  const text = messages[useSiteLanguage()];
  return (
    <SegmentedControl
      label={text.recordServer}
      options={RAID_RECORD_SERVERS.map((server) => ({ value: server, label: text.serverShort[server] }))}
      value={value}
      onChange={onChange}
    />
  );
}

const linkClassName = "font-medium text-v2-accent underline underline-offset-2";

// The line under "내 점수": the record the score is saved to, a save failure, or why the score stays in the browser.
export function RaidChartRecordLine({
  mode,
  server,
  seasonIndex,
  showSeasonIndex,
  raidType,
  defenseType,
  record,
  savedScore,
  inputEmpty,
  status,
  onRetry,
  username,
}: {
  mode: RaidChartMyScoreMode;
  server: RaidRecordServer;
  seasonIndex: number | null;
  // With the server choice on screen, the line names the season, since the two servers number it differently.
  showSeasonIndex: boolean;
  raidType: string | null;
  defenseType: string;
  record: RaidChartRecordView | null;
  savedScore: number | null;
  inputEmpty: boolean;
  status: RaidChartSaveStatus;
  onRetry: () => void;
  username: string | null;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  const lineClassName =
    "flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1 text-right text-xs break-keep text-v2-fg-secondary";

  if (mode === "unstarted") {
    return null;
  }
  if (mode !== "record") return null;
  if (status.kind === "failed") {
    // In English, a session that ended is not a wrong number.
    const failure =
      language === "en" && status.signedOut
        ? getHttpStatusMessage(401, "en").message
        : status.retryable
          ? text.saveFailed(status.message)
          : text.scoreRejected(status.message);
    return (
      <p role="alert" className={`${lineClassName} font-medium text-v2-danger`}>
        <span>{failure}</span>
        {status.retryable ? (
          <button type="button" onClick={onRetry} className={`cursor-pointer ${linkClassName}`}>
            {text.retry}
          </button>
        ) : null}
      </p>
    );
  }
  if (!record || !username) return null;

  const parts = [
    text.myRecord,
    `${text.server[server]}${showSeasonIndex && seasonIndex !== null ? ` #${seasonIndex}` : ""}`,
  ];
  if (raidType === "elimination") {
    const defenseTypes = gameTerms[language].defenseType;
    parts.push(defenseTypes[defenseType as keyof typeof defenseTypes] ?? defenseType);
    parts.push(text.total(formatRaidScore(record.totalScore, language)));
  } else if (inputEmpty && savedScore !== null) {
    // The input was emptied, but the record keeps its score.
    parts.push(formatRaidScore(savedScore, language));
  }
  if (record.rank !== null) parts.push(formatRaidRank(record.rank, language));

  return (
    <p className={lineClassName}>
      <span>{parts.join(" · ")}</span>
      <RankStatusPill status={record.rankStatus} />
      {record.rank !== null ? (
        <Link to={`/@${username}/raids/${record.uid}`} className={linkClassName}>
          {text.viewRecord}
        </Link>
      ) : (
        <Link to={`/@${username}/raids/${record.uid}/edit`} className={linkClassName}>
          {text.addRank}
        </Link>
      )}
    </p>
  );
}

export function RaidChartSaveToast({ visible }: { visible: boolean }) {
  const text = messages[useSiteLanguage()];
  return (
    <div role="status" aria-live="polite" className="pointer-events-none">
      {visible ? (
        <div className="fixed bottom-[var(--mobile-bottom-offset)] left-1/2 z-layer-toast inline-flex -translate-x-1/2 items-center gap-2 v2-floating-inverse rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap shadow-lg lg:bottom-6">
          <CheckIcon className="size-4" aria-hidden="true" />
          {text.saved}
        </div>
      ) : null}
    </div>
  );
}
