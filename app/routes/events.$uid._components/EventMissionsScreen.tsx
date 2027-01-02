import { type ReactNode, useId } from "react";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { PageMain } from "~/components/v2/layout";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  type EventMission,
  type EventMissionContent,
  type EventMissionKind,
  type EventPointReward,
  eventMissionSentence,
} from "~/domain/event-missions";
import type { RewardItem } from "~/domain/event-shop";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/event-detail/event-missions";
import { messages as screenMessages } from "~/messages/event-detail/event-screens";

const MISSION_KINDS = ["daily", "event", "minigame"] as const satisfies readonly EventMissionKind[];

/** The missions of an event, one row each, and the rewards for the event points collected in total. */
export function EventMissionsScreen({ content }: { content: EventMissionContent | null | "unavailable" }) {
  const language = useSiteLanguage();
  const t = messages[language];
  if (content === "unavailable") {
    return (
      <PageMain>
        <StatusNotice tone="danger">{screenMessages[language].unavailable}</StatusNotice>
      </PageMain>
    );
  }
  if (!content || (content.missions.length === 0 && content.pointRewards.length === 0)) {
    return (
      <PageMain>
        <StatusNotice tone="neutral">{screenMessages[language].noMissionData}</StatusNotice>
      </PageMain>
    );
  }

  const { missions, pointRewards } = content;
  return (
    <PageMain>
      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] items-start gap-6",
          missions.length > 0 &&
            pointRewards.length > 0 &&
            "@min-[56rem]/page-available:grid-cols-[minmax(0,1fr)_22.75rem]",
        )}
      >
        {missions.length > 0 ? (
          <div className="flex min-w-0 flex-col gap-6">
            {MISSION_KINDS.map((kind) => {
              const ofKind = missions.filter((mission) => mission.kind === kind);
              return ofKind.length > 0 ? (
                <Section key={kind} title={t[kind]}>
                  <MissionList missions={ofKind} />
                </Section>
              ) : null;
            })}
          </div>
        ) : null}
        {pointRewards.length > 0 ? (
          <Section title={t.pointRewards}>
            <PointRewardList pointRewards={pointRewards} />
          </Section>
        ) : null}
      </div>
    </PageMain>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3">
      <h2 id={id} className="text-lg font-semibold tracking-[-0.2px] text-v2-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

function RewardThumb({ reward }: { reward: RewardItem }) {
  return (
    <ResourceThumb
      itemUid={reward.resourceUid}
      resourceType={reward.resourceType}
      name={reward.resourceName ?? undefined}
      imageUrl={reward.imageUrl ?? undefined}
      rarity={reward.rarity}
      quantity={reward.quantity}
      size="drop"
      labelPlacement="inset"
      nameTooltip
    />
  );
}

// The rows run down the first column and then the second, so the numbers stay in the game's order.
function MissionList({ missions }: { missions: EventMission[] }) {
  const language = useSiteLanguage();
  return (
    <ol className="gap-x-6 rounded-lg bg-v2-surface p-3 @min-[64rem]/page-available:columns-2">
      {missions.map((mission) => (
        <li key={mission.uid} className="flex break-inside-avoid items-center gap-2.5 py-1">
          <span className="w-6 shrink-0 text-right text-xs tabular-nums text-v2-fg-tertiary">{mission.number}</span>
          <RewardThumb reward={mission.reward} />
          {/* A mission the game data has no sentence for keeps its number and reward, and the sentence stays blank. */}
          {mission.text ? (
            <p lang={mission.text.language} className="min-w-0 text-sm break-keep wrap-anywhere text-v2-fg">
              {eventMissionSentence(mission.text, language)}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function PointRewardList({ pointRewards }: { pointRewards: EventPointReward[] }) {
  const language = useSiteLanguage();
  return (
    <ol className="grid grid-cols-[repeat(auto-fill,2rem)] justify-between gap-x-3 gap-y-2.5 rounded-lg bg-v2-surface p-3">
      {pointRewards.map(({ requiredAmount, rewards }) => (
        <li key={requiredAmount} className="flex flex-col items-center gap-0.5">
          <span className="text-[0.6875rem] leading-4 whitespace-nowrap tabular-nums text-v2-fg-tertiary">
            {requiredAmount.toLocaleString(NUMBER_LOCALES[language])}
          </span>
          {rewards.map((reward) => (
            <RewardThumb key={`${reward.resourceType}:${reward.resourceUid}`} reward={reward} />
          ))}
        </li>
      ))}
    </ol>
  );
}
