import { CalculatorIcon, ClockIcon } from "@heroicons/react/24/solid";
import { useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { PageHeader, PageMain, PageToolbar, ScreenTabs, V2Page } from "~/components/v2/layout";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { ALL_TOTAL_ASSUALT_BOSS } from "~/domain/raid-score";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { getKoreanRaidSchedules } from "~/models/raid-season.server";
import { ScoreToTimeCalculator } from "./utils.raidscore._components/ScoreToTimeCalculator";
import { TimeToScoreCalculator } from "./utils.raidscore._components/TimeToScoreCalculator";

export const loader = async ({ context }: LoaderFunctionArgs) => {
  const { env } = context.cloudflare;
  const allRaids = await getKoreanRaidSchedules(env);
  const bossNameByUid = new Map(allRaids.map((raid) => [raid.raidBoss.uid, raid.raidBoss.name]));

  return {
    bossOptions: ALL_TOTAL_ASSUALT_BOSS.flatMap((boss) => {
      const name = bossNameByUid.get(boss);
      return name ? [{ uid: boss, name }] : [];
    }),
  };
};

export const meta: MetaFunction = ({ location, matches }) => {
  const title = "총력전/대결전 점수 계산기";
  const description = "블루 아카이브 총력전/대결전 시간과 점수를 변환할 수 있어요";
  return [
    { title: pageDocumentTitle(`${title} | 몰루로그`, { location, matches }) },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

export default function RaidScoreUtil() {
  const [mode, setMode] = useState<"timeToScore" | "scoreToTime">("timeToScore");
  const { bossOptions } = useLoaderData<typeof loader>();
  return (
    <V2Page width="reading">
      <PageHeader title="총력전 점수 계산기" description="총력전/대결전 시간과 점수를 변환할 수 있어요" />
      <PageToolbar>
        <ScreenTabs
          items={[
            {
              key: "timeToScore",
              text: "시간 → 점수",
              Icon: CalculatorIcon,
              active: mode === "timeToScore",
              onClick: () => setMode("timeToScore"),
            },
            {
              key: "scoreToTime",
              text: "점수 → 시간",
              Icon: ClockIcon,
              active: mode === "scoreToTime",
              onClick: () => setMode("scoreToTime"),
            },
          ]}
        />
      </PageToolbar>
      <PageMain>
        {mode === "timeToScore" && <TimeToScoreCalculator bossOptions={bossOptions} />}
        {mode === "scoreToTime" && <ScoreToTimeCalculator bossOptions={bossOptions} />}
      </PageMain>
    </V2Page>
  );
}
