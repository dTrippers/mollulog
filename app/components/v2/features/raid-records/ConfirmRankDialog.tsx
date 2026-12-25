import { type ReactNode, useEffect, useState } from "react";
import { useFetcher } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { RaidRecordRaidType, RaidRecordServer } from "~/domain/raid-record";
import { defineMessages } from "~/lib/messages";
import { Button } from "../../primitives/Button";
import { Dialog } from "../../primitives/Dialog";
import { StatusNotice } from "../../primitives/StatusNotice";
import { DigitsInput } from "./DigitsInput";
import { RaidRankTierBadge } from "./RaidRecordBits";

export type ConfirmRankTarget = {
  uid: string;
  // "#87 그레고리오 · 한국 서버 · 잠정 3,457위"
  summary: ReactNode;
  rank: number;
  // The season the rank belongs to, for the tier badge beside the input.
  season: { server: RaidRecordServer; raidType: RaidRecordRaidType; seasonIndex: number };
};

export type ConfirmRankActionData = { ok: true; uid: string } | { ok: false; uid: string; error: string };

const messages = defineMessages({
  ko: {
    title: "순위 확정하기",
    label: "확정 순위",
    suffix: "위",
    required: "순위를 입력해 주세요.",
    hint: "게임에서 확인한 순위와 같으면 그대로 저장해 주세요.",
    cancel: "취소",
    saving: "저장 중…",
    save: "확정 순위로 저장",
  },
  en: {
    title: "Confirm Rank",
    label: "Confirmed Rank",
    // English writes "#" before a rank, so the field has no unit after it.
    suffix: "",
    required: "Enter a rank.",
    hint: "If this matches the rank you saw in the game, save it as it is.",
    cancel: "Cancel",
    saving: "Saving…",
    save: "Save as confirmed rank",
  },
});

// "순위 확정하기": the 잠정 rank opens prefilled, and saving it makes it 확정.
export function ConfirmRankDialog({
  target,
  action,
  onClose,
}: {
  target: ConfirmRankTarget | null;
  action: string;
  onClose: () => void;
}) {
  const text = messages[useSiteLanguage()];
  const fetcher = useFetcher<ConfirmRankActionData>();
  const [rank, setRank] = useState<number | null>(target?.rank ?? null);
  const [touched, setTouched] = useState(false);
  const saving = fetcher.state !== "idle";
  const result = fetcher.data && fetcher.data.uid === target?.uid ? fetcher.data : null;

  useEffect(() => {
    setRank(target?.rank ?? null);
    setTouched(false);
  }, [target]);

  useEffect(() => {
    if (fetcher.state === "idle" && result?.ok) onClose();
  }, [fetcher.state, result, onClose]);

  const save = () => {
    setTouched(true);
    if (!target || rank === null) return;
    fetcher.submit({ intent: "confirm-rank", uid: target.uid, rank: String(rank) }, { method: "post", action });
  };

  return (
    <Dialog open={target !== null} onClose={onClose} title={text.title} size="sm">
      {target ? (
        <form
          className="flex flex-col gap-v2-block-gap"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <p className="text-sm text-v2-fg-secondary tabular-nums">{target.summary}</p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm-rank-input" className="text-sm font-semibold text-v2-fg">
              {text.label}
            </label>
            <div className="flex items-center gap-2">
              <DigitsInput
                id="confirm-rank-input"
                value={rank}
                onValueChange={setRank}
                suffix={text.suffix}
                invalid={touched && rank === null}
                containerClassName="max-w-40"
              />
              {target ? (
                <RaidRankTierBadge
                  server={target.season.server}
                  raidType={target.season.raidType}
                  seasonIndex={target.season.seasonIndex}
                  rank={rank}
                />
              ) : null}
            </div>
            {touched && rank === null ? (
              <p className="text-xs font-medium text-v2-danger">{text.required}</p>
            ) : (
              <p className="text-xs text-v2-fg-tertiary">{text.hint}</p>
            )}
          </div>
          {result && !result.ok ? <StatusNotice tone="danger">{result.error}</StatusNotice> : null}
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>{text.cancel}</Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? text.saving : text.save}
            </Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}
