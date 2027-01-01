import { CalculatorIcon, ClockIcon } from "@heroicons/react/24/solid";
import { useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { PageHeader, PageMain, PageToolbar, ScreenTabs, V2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { ALL_TOTAL_ASSUALT_BOSS, type Boss, normalizeBossUid } from "~/domain/raid-score";
import type { GameText } from "~/lib/game-text";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { isTranslatedLanguage, parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { messages } from "~/messages/raid-score/page";
import { getTranslatedRaidBossNames } from "~/models/raid";
import { getKoreanRaidSchedules } from "~/models/raid-season.server";
import { ScoreToTimeCalculator } from "./utils.raidscore._components/ScoreToTimeCalculator";
import { TimeToScoreCalculator } from "./utils.raidscore._components/TimeToScoreCalculator";

/** The names of the Korean server's bosses in the language of the page. */
async function readBossNames(env: Env, language: SiteLanguage): Promise<Map<Boss | string, GameText | null>> {
  const [raids, translatedNames] = await Promise.all([
    getKoreanRaidSchedules(env),
    isTranslatedLanguage(language) ? getTranslatedRaidBossNames(env, language) : null,
  ]);
  if (translatedNames === null) return new Map(raids.map(({ raidBoss }) => [raidBoss.uid, raidBoss.name]));

  const translation = new Map(translatedNames.map(({ uid, name }) => [normalizeBossUid(uid) ?? uid, name]));
  return new Map(
    raids.map(({ raidBoss }) => [raidBoss.uid, translation.get(normalizeBossUid(raidBoss.uid) ?? raidBoss.uid) ?? null]),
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
