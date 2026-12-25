import { CalculatorIcon, ClockIcon } from "@heroicons/react/24/solid";
import { useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { PageHeader, PageMain, PageToolbar, ScreenTabs, V2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { ALL_TOTAL_ASSUALT_BOSS, type Boss, normalizeBossUid } from "~/domain/raid-score";
import type { GameText } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { getEnglishRaidBossNames } from "~/models/raid";
import { getKoreanRaidSchedules } from "~/models/raid-season.server";
import { ScoreToTimeCalculator } from "./utils.raidscore._components/ScoreToTimeCalculator";
import { TimeToScoreCalculator } from "./utils.raidscore._components/TimeToScoreCalculator";

const messages = defineMessages({
  ko: {
    title: "총력전 점수 계산기",
    documentTitle: "총력전/대결전 점수 계산기",
    description: "총력전/대결전 시간과 점수를 변환할 수 있어요",
    metaDescription: "블루 아카이브 총력전/대결전 시간과 점수를 변환할 수 있어요",
    timeToScore: "시간 → 점수",
    scoreToTime: "점수 → 시간",
  },
  en: {
    title: "Raid Score Calculator",
    documentTitle: "Raid Score Calculator",
    description: "Convert between clear time and score in Total Assault and Grand Assault.",
    metaDescription: "Convert between clear time and score for Blue Archive Total Assault and Grand Assault.",
    timeToScore: "Time → Score",
    scoreToTime: "Score → Time",
  },
});

/** The names of the Korean server's bosses in the language of the page. */
async function readBossNames(env: Env, language: SiteLanguage): Promise<Map<Boss | string, GameText | null>> {
  const [raids, englishNames] = await Promise.all([
    getKoreanRaidSchedules(env),
    language === "en" ? getEnglishRaidBossNames(env) : null,
  ]);
  if (englishNames === null) return new Map(raids.map(({ raidBoss }) => [raidBoss.uid, raidBoss.name]));

  const english = new Map(englishNames.map(({ uid, name }) => [normalizeBossUid(uid) ?? uid, name]));
  return new Map(
    raids.map(({ raidBoss }) => [raidBoss.uid, english.get(normalizeBossUid(raidBoss.uid) ?? raidBoss.uid) ?? null]),
  );
}

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env } = context.cloudflare;
  const bossNameByUid = await readBossNames(env, parseSiteAddress(new URL(request.url).pathname).language);

  return {
    bossOptions: ALL_TOTAL_ASSUALT_BOSS.flatMap((boss) => {
      const name = bossNameByUid.get(boss);
      return name ? [{ uid: boss, name }] : [];
    }),
  };
};

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const { documentTitle: title, metaDescription: description } = messages[language];
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

export default function RaidScoreUtil() {
  const t = messages[useSiteLanguage()];
  const [mode, setMode] = useState<"timeToScore" | "scoreToTime">("timeToScore");
  const { bossOptions } = useLoaderData<typeof loader>();
  return (
    <V2Page width="reading">
      <PageHeader title={t.title} description={t.description} />
      <PageToolbar>
        <ScreenTabs
          items={[
            {
              key: "timeToScore",
              text: t.timeToScore,
              Icon: CalculatorIcon,
              active: mode === "timeToScore",
              onClick: () => setMode("timeToScore"),
            },
            {
              key: "scoreToTime",
              text: t.scoreToTime,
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
