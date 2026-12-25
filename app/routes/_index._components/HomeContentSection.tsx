import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { BookOpenIcon, MegaphoneIcon, ViewfinderCircleIcon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { ContentNameWithIcon } from "~/components/v2/features/futures/ContentName";
import { RaidSummary } from "~/components/v2/features/futures/FutureTimeline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  homeJointFiringDrillName,
  selectHomeCampaigns,
  selectHomeJointFiringDrill,
  selectHomeMainStory,
} from "~/domain/home-content";
import {
  getHomeOngoingChip,
  getHomePublishChip,
  getHomeUpcomingChip,
  type HomeTimeChip as HomeTimeChipValue,
} from "~/domain/home-portal";
import type { UtcIsoString } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import type { HomeOverviewSources, HomeSourceResult, HomeTimelineContent } from "~/views/home";
import { HomeFailure, HomeSection, HomeTile, HomeTileEmpty } from "./HomePrimitives";

const messages = defineMessages({
  ko: {
    failed: "일정을 불러오지 못했어요",
    drill: "종합전술시험",
    noDrill: "예정된 시즌이 없어요",
    campaign: "캠페인",
    noCampaign: "예정된 캠페인이 없어요",
    campaignName: (category: string, multiplier: number) => `${category} ${multiplier}배`,
    mainStory: "메인 스토리",
    mainStoryFailed: "메인 스토리를 불러오지 못했어요",
    noMainStory: "공개된 메인 스토리가 없어요",
    otherContent: "그 외 컨텐츠",
  },
  en: {
    failed: "Couldn't load the schedule",
    drill: "Joint Firing Drill",
    noDrill: "No season is scheduled",
    campaign: "Campaigns",
    noCampaign: "No campaigns are scheduled",
    campaignName: (category: string, multiplier: number) => `${category}: ${multiplier}x Rewards`,
    mainStory: "Main Story",
    mainStoryFailed: "Couldn't load the main story",
    noMainStory: "No main story is out yet",
    otherContent: "Other Content",
  },
});

function FailureTile({
  label,
  icon,
  message,
  onRetry,
}: {
  label: string;
  icon: ReactNode;
  message?: string;
  onRetry: () => void;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <HomeTile
      label={label}
      icon={icon}
      status={<HomeFailure className="mt-1" message={message ?? t.failed} onRetry={onRetry} />}
    />
  );
}

function iconFor(Icon: typeof MegaphoneIcon) {
  return <Icon aria-hidden="true" className="size-4 shrink-0" />;
}

function JointFiringDrillTile({
  result,
  now,
  timeZone,
  onRetry,
}: {
  result: HomeSourceResult<Parameters<typeof selectHomeJointFiringDrill>[0]>;
  now: UtcIsoString;
  timeZone: string;
  onRetry: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const label = t.drill;
  const icon = iconFor(ViewfinderCircleIcon);
  if (result.status === "error") {
    return <FailureTile label={label} icon={icon} onRetry={onRetry} />;
  }
  const selection = selectHomeJointFiringDrill(result.data, now, language);
  if (selection.kind === "error") {
    return <FailureTile label={label} icon={icon} onRetry={onRetry} />;
  }
  if (selection.kind === "none") {
    return <HomeTile label={label} icon={icon} status={<HomeTileEmpty>{t.noDrill}</HomeTileEmpty>} />;
  }
  // A drill without a name to show (a forecast row without a Korean title) shows the failure state; no name is made up.
  const name = homeJointFiringDrillName(selection, language);
  if (name === null) {
    return <FailureTile label={label} icon={icon} onRetry={onRetry} />;
  }
  const chip: HomeTimeChipValue =
    selection.kind === "ongoing"
      ? getHomeOngoingChip(selection.endAt, now, timeZone)
      : getHomeUpcomingChip(selection.startAt, now, timeZone);
  // BAQL leaves the terrain and the defense type empty for a drill made from a notice that does not state them: an empty
  // one is left out, with no placeholder, and the detail line goes when both are.
  const { terrain, defenseType } = selection;
  return (
    <HomeTile
      label={label}
      icon={icon}
      chip={chip}
      name={name}
      detail={
        terrain === null && defenseType === null ? undefined : (
          <RaidSummary
            raid={{
              terrain,
              attackType: null,
              defenseTypes: defenseType === null ? [] : [{ defenseType, difficulty: null }],
            }}
          />
        )
      }
    />
  );
}

function CampaignTile({
  result,
  now,
  timeZone,
  onRetry,
}: {
  result: HomeSourceResult<Parameters<typeof selectHomeCampaigns>[0]>;
  now: UtcIsoString;
  timeZone: string;
  onRetry: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const label = t.campaign;
  const icon = iconFor(MegaphoneIcon);
  if (result.status === "error") {
    return <FailureTile label={label} icon={icon} onRetry={onRetry} />;
  }
  const selection = selectHomeCampaigns(result.data, now, language);
  if (selection.status === "error") {
    return <FailureTile label={label} icon={icon} onRetry={onRetry} />;
  }
  const [first] = selection.campaigns;
  if (!first) {
    return <HomeTile label={label} icon={icon} status={<HomeTileEmpty>{t.noCampaign}</HomeTileEmpty>} />;
  }
  return (
    <HomeTile
      label={label}
      icon={icon}
      chip={getHomeOngoingChip(first.endAt, now, timeZone)}
      name={selection.campaigns.map((campaign) => (
        <span key={campaign.uid} className="block">
          {t.campaignName(campaign.categoryLabel, campaign.multiplier)}
        </span>
      ))}
    />
  );
}

function MainStoryTile({
  result,
  now,
  timeZone,
  onRetry,
}: {
  result: HomeSourceResult<HomeTimelineContent | null>;
  now: UtcIsoString;
  timeZone: string;
  onRetry: () => void;
}) {
  const t = messages[useSiteLanguage()];
  const label = t.mainStory;
  const icon = iconFor(BookOpenIcon);
  if (result.status === "error") {
    return <FailureTile label={label} icon={icon} message={t.mainStoryFailed} onRetry={onRetry} />;
  }
  const story = selectHomeMainStory(result.data, now);
  if (!story) {
    return <HomeTile label={label} icon={icon} status={<HomeTileEmpty>{t.noMainStory}</HomeTileEmpty>} />;
  }
  return (
    <HomeTile
      label={label}
      icon={icon}
      chip={getHomePublishChip(story.startAt, timeZone)}
      name={
        <Link
          to="/story/main"
          className="-mx-1 rounded-md px-1 whitespace-pre-line hover:bg-v2-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
        >
          <ContentNameWithIcon name={story.name} segments={story.nameSegments}>
            <ChevronRightIcon
              aria-hidden="true"
              className="ml-0.5 inline-block size-4 align-middle text-v2-fg-tertiary"
            />
          </ContentNameWithIcon>
        </Link>
      }
    />
  );
}

// Other contents: each source is its own tile, so one failure leaves the other tiles as they are.
export function HomeContentSection({
  overview,
  now,
  timeZone,
  onRetry,
}: {
  overview: HomeOverviewSources;
  now: UtcIsoString;
  timeZone: string;
  onRetry: () => void;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <HomeSection id="home-content" title={t.otherContent}>
      <div className="grid gap-2 md:grid-cols-3">
        <JointFiringDrillTile result={overview.jointFiringDrills} now={now} timeZone={timeZone} onRetry={onRetry} />
        <CampaignTile result={overview.campaigns} now={now} timeZone={timeZone} onRetry={onRetry} />
        <MainStoryTile result={overview.mainStoryContent} now={now} timeZone={timeZone} onRetry={onRetry} />
      </div>
    </HomeSection>
  );
}
