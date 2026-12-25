import { mergedRecruitmentGroupEntryUid } from "~/domain/pyroxene-recruitment-group-entry";
import { getRecruitmentFavoriteKey } from "~/domain/recruitment-identity";
import {
  CALL_CHARGE_ANCHOR_TIMELINE_UID,
  getRecruitmentRuleSet,
  type RecruitmentRuleSet,
} from "~/domain/recruitment-cost";
import { buildRecruitmentPoolSnapshot, type SimulationRecruitmentGroup } from "~/domain/recruitment-simulator";
import type { RecruitmentTypeEnum } from "~/graphql/graphql";
import { compareInstantAsc, compareInstantDesc, nowUtcIso, toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { bossImageUrl } from "~/models/assets";
import type { RaidType } from "~/models/content.d";
import { formatMainStoryVolumeTitle, type MainStoryPart, type MainStoryVolume } from "~/models/main-story";
import { getKoreanMainStories } from "~/models/main-story.server";
import { getRaidRowScheduleDetail, loadRaidRowResolver } from "~/models/raid-season.server";
import { showRecruitmentGroups } from "~/models/non-pickup-students.server";
import {
  type PageRecruitment,
  pageRecruitmentGroupUids,
  pageRecruitmentList,
  pageSimulationGroup,
  pageSimulationPeriod,
  type RecruitmentGroupPageIndex,
  readPageRecruitments,
  readRecruitmentGroupPageIndex,
} from "~/models/recruitment-pages.server";
import { getRecruitmentGroupsByUids, type ShownRecruitmentGroup as RecruitmentGroup } from "~/models/recruitment";
import { getKoreanRecruitmentPoolStudents } from "~/models/forecast-release-dates.server";
import { getAllStudentsMap } from "~/models/student";
import { getStudentDirectoryStudents } from "~/models/student-directory";
import type { TimelineContent, TimelineContentType } from "~/models/timeline-content";
import { findEventsForRecruitmentStudent } from "~/models/timeline-content.server";
import { getFutureRaidRows, getTimelineContent, getTimelineContents } from "~/models/timeline-dates.server";
import { KOREAN_PLANNER_NAMER, type PlannerNamer } from "~/views/planner-names";

const EVENT_CONTENT_TYPES: TimelineContentType[] = ["event", "main_story", "pickup"];
const MAIN_STORY_PYROXENE_PER_EPISODE = 60;
const MAIN_STORY_REWARD_ACTIVE_MS = 24 * 60 * 60 * 1000;

export type PyroxenePlannerContent =
  | {
      kind: "event";
      uid: string;
      recruitmentGroupUid: string | null;
      name: string;
      imageUrl?: string | null;
      since: UtcIsoString;
      until: UtcIsoString;
      rewardAt?: UtcIsoString;
      earnablePyroxene: number | null;
      tags: string[];
      recruitmentRuleSet: RecruitmentRuleSet;
      recruitments: {
        recruitmentType: RecruitmentTypeEnum;
        pickup: boolean;
        rerun: boolean;
        until: UtcIsoString | null;
        student: {
          uid: string;
          imageUid: string | null;
          name: string;
          initialTier: number | null;
          // BAQL acquisition type for the GL region (regular, limited, festival, ...). Null when unknown.
          acquisitionType: string | null;
        } | null;
        // Which event this recruitment "belongs to" when its group is shared by multiple
        // events. Only set on the merged recruitment entry (see buildGroupRecruitmentContent);
        // absent elsewhere, where recruitment.uid === content.uid already disambiguates.
        sourceContentUid?: string;
      }[];
      recruitmentPool?: {
        tier2Count: number;
        tier3Count: number;
      };
    }
  | {
      kind: "raid";
      uid: string;
      name: string;
      imageUrl?: string | null;
      type: RaidType;
      seasonIndex?: number | null;
      since: UtcIsoString;
      until: UtcIsoString;
    };

export function buildMainStoryRewardContents(
  volumes: MainStoryVolume[],
  namer: PlannerNamer = KOREAN_PLANNER_NAMER,
): PyroxenePlannerContent[] {
  const contents: PyroxenePlannerContent[] = [];

  for (const volume of volumes) {
    const volumeTitle = formatMainStoryVolumeTitle(volume);
    for (const chapter of volume.chapters) {
      for (const part of chapter.parts) {
        const releasedAt = part.koreanRelease?.releasedAt;
        const episodeCount = getMainStoryPartEpisodeCount(part);
        if (!releasedAt || episodeCount === null) {
          continue;
        }

        const rewardAt = toUtcIso(releasedAt);
        contents.push({
          kind: "event",
          uid: `main-story-reward:${part.uid}`,
          recruitmentGroupUid: null,
          name: namer.content({
            contentType: "main_story",
            contentUid: part.uid,
            name: formatMainStoryRewardName(volumeTitle, chapter.chapterNumber, chapter.name, part.name),
          }),
          imageUrl: null,
          since: rewardAt,
          until: toUtcIso(new Date(new Date(rewardAt).getTime() + MAIN_STORY_REWARD_ACTIVE_MS)),
          rewardAt,
          earnablePyroxene: episodeCount * MAIN_STORY_PYROXENE_PER_EPISODE,
          tags: ["main_story_reward"],
          recruitmentRuleSet: "legacy_points",
          recruitments: [],
        });
      }
    }
  }

  return contents.sort((a, b) => compareInstantAsc(a.since, b.since));
}

function getMainStoryPartEpisodeCount(part: MainStoryPart): number | null {
  if (part.episodeStart === null || part.episodeEnd === null || part.episodeEnd < part.episodeStart) {
    return null;
  }

  return part.episodeEnd - part.episodeStart + 1;
}

function formatMainStoryRewardName(
  volumeTitle: string,
  chapterNumber: number,
  chapterName: string | null,
  partName: string | null,
) {
  return [volumeTitle, `제${chapterNumber}장`, chapterName, partName].filter(Boolean).join(" ");
}

function getContentStartAt(content: TimelineContent | PyroxenePlannerContent) {
  return "kind" in content ? content.since : content.startAt;
}

/**
 * The BAQL group a planner entry of `content` belongs to, which its record and completion match: the first group of its
 * link rows, else of the forecast periods GL banners confirm (`pageRecruitmentGroupUids`). A page that shows several
 * groups takes the first.
 */
function getContentRecruitmentGroupUid(
  index: RecruitmentGroupPageIndex,
  content: TimelineContent | PyroxenePlannerContent,
): string | null {
  if ("kind" in content) {
    return content.kind === "event" ? content.recruitmentGroupUid : null;
  }

  return pageRecruitmentGroupUids(index, content)[0] ?? null;
}

type PyroxeneEventVariant = Extract<PyroxenePlannerContent, { kind: "event" }>;
type PyroxeneRecruitmentDetail = PyroxeneEventVariant["recruitments"][number];

function toRecruitmentDetail(
  recruitment: RecruitmentGroup["recruitments"][number],
  studentsMap: Awaited<ReturnType<typeof getAllStudentsMap>>,
  acquisitionTypes: Map<string, string | null>,
  namer: PlannerNamer,
  sourceContentUid?: string,
): PyroxeneRecruitmentDetail {
  return {
    recruitmentType: recruitment.recruitmentType,
    pickup: recruitment.pickup,
    rerun: recruitment.rerun,
    until: recruitment.until ? toUtcIso(recruitment.until) : null,
    // A featured student named only by name is listed under its provisional favorite key, with no image or attributes.
    student: recruitment.pickup
      ? {
          uid: getRecruitmentFavoriteKey(recruitment),
          imageUid: recruitment.student?.uid ?? null,
          name: namer.student(
            recruitment.student?.uid ?? null,
            recruitment.student?.name ?? recruitment.studentName,
          ),
          // A featured student named only by name has no confirmed tier.
          initialTier: recruitment.student
            ? (studentsMap[recruitment.student.uid]?.initialTier ?? recruitment.student.initialTier ?? null)
            : null,
          acquisitionType: recruitment.student ? (acquisitionTypes.get(recruitment.student.uid) ?? null) : null,
        }
      : null,
    ...(sourceContentUid ? { sourceContentUid } : {}),
  };
}

function buildRecruitmentPoolInfo(
  group: SimulationRecruitmentGroup,
  recruitmentPoolStudents: Awaited<ReturnType<typeof getKoreanRecruitmentPoolStudents>>,
): PyroxeneEventVariant["recruitmentPool"] {
  const snapshot = buildRecruitmentPoolSnapshot({ recruitmentGroup: group, students: recruitmentPoolStudents });
  // A featured student named only by name is not in the pool's students, so it is counted here.
  const namedTier3PickupCount = group.recruitments.filter(
    (recruitment) => recruitment.pickup && recruitment.recruitmentType !== "given" && recruitment.student === null,
  ).length;
  return {
    tier2Count: snapshot.nonPickupStudentsByTier.tier2.length,
    tier3Count: snapshot.nonPickupStudentsByTier.tier3.length + namedTier3PickupCount,
  };
}

export async function getPyroxenePlannerContents(
  env: Env,
  forceRefresh = false,
  ctx?: ExecutionContext,
  // The names of the page's language. Without it the contents carry their Korean names.
  namer: PlannerNamer = KOREAN_PLANNER_NAMER,
): Promise<PyroxenePlannerContent[]> {
  const now = nowUtcIso();
  const [eventContents, raidContents, mainStories, callChargeAnchor] = await Promise.all([
    getTimelineContents(env, now, { forceRefresh, ctx }),
    getFutureRaidRows(env, now, { forceRefresh, ctx }),
    getKoreanMainStories(env, { forceRefresh, ctx }),
    getTimelineContent(env, CALL_CHARGE_ANCHOR_TIMELINE_UID, { forceRefresh, ctx }),
  ]);
  if (!callChargeAnchor) {
    throw new Error(`call-charge anchor timeline is missing: ${CALL_CHARGE_ANCHOR_TIMELINE_UID}`);
  }
  const raidUids = new Set(raidContents.map((c) => c.uid));
  const raidRowsByUid = new Map(raidContents.map((row) => [row.uid, row]));
  const mainStoryRewardContents = buildMainStoryRewardContents(mainStories, namer);
  const allContents: (TimelineContent | PyroxenePlannerContent)[] = [
    ...eventContents.filter((c) => !raidUids.has(c.uid)),
    ...raidContents,
    ...mainStoryRewardContents,
  ].sort((a, b) => compareInstantAsc(getContentStartAt(a), getContentStartAt(b)));

  const index = await readRecruitmentGroupPageIndex(env, { ctx, forceRefresh });
  const groupUidByContentUid = new Map(
    allContents.map((content) => [content.uid, getContentRecruitmentGroupUid(index, content)] as const),
  );
  const recruitmentGroupUids = [
    ...new Set([...groupUidByContentUid.values()].filter((uid) => uid !== null)),
  ] as string[];
  const recruitmentPagesPromise = getRecruitmentGroupsByUids(env, recruitmentGroupUids, forceRefresh).then(
    async (groups): Promise<[RecruitmentGroup[], Map<string, PageRecruitment>]> => {
      const pageContents = eventContents.filter(
        (content) => !raidUids.has(content.uid) && EVENT_CONTENT_TYPES.includes(content.contentType),
      );
      return Promise.all([
        // A shared group's "픽업 외 모집 가능" students come from MolluLog's lists, merged over the contents that show it.
        showRecruitmentGroups(env, groups, { ctx, forceRefresh }),
        // A content's own recruitment: its group, its forecast periods and the students its run hands out.
        readPageRecruitments(env, pageContents, new Map(groups.map((group) => [group.uid, group])), {
          ctx,
          forceRefresh,
        }),
      ]);
    },
  );
  const [
    [recruitmentGroups, recruitmentPages],
    studentsMap,
    recruitmentPoolStudents,
    directoryStudents,
    { resolve: resolveRaidRow },
  ] = await Promise.all([
    recruitmentPagesPromise,
    getAllStudentsMap(env, true),
    getKoreanRecruitmentPoolStudents(env, forceRefresh),
    getStudentDirectoryStudents(env, true),
    loadRaidRowResolver(env, raidContents, { forceRefresh }),
  ]);
  const acquisitionTypes = new Map(directoryStudents.map((student) => [student.uid, student.acquisitionType]));

  const recruitmentGroupMap = new Map(recruitmentGroups.map((g) => [g.uid, g]));
  const eventsByRecruitmentGroupUid = new Map<string, TimelineContent[]>();
  for (const content of eventContents) {
    const groupUid = groupUidByContentUid.get(content.uid);
    if (!groupUid) continue;
    eventsByRecruitmentGroupUid.set(groupUid, [...(eventsByRecruitmentGroupUid.get(groupUid) ?? []), content]);
  }
  // Multiple events can share one BAQL recruitment group (e.g. a rerun and its permanent
  // counterpart). Each event still gets its own reward-only entry (earnablePyroxene is tied
  // to that specific event, not the recruitment), but the group's recruitments are only
  // surfaced once, as a separate merged entry, so pickup cost isn't double-counted.
  const emittedGroupRecruitmentUids = new Set<string>();

  const results = await Promise.all(
    allContents.map(async (content): Promise<PyroxenePlannerContent[]> => {
      if ("kind" in content) {
        return [content];
      }

      if (EVENT_CONTENT_TYPES.includes(content.contentType)) {
        const contentGroupUid = groupUidByContentUid.get(content.uid) ?? null;
        const group = contentGroupUid ? recruitmentGroupMap.get(contentGroupUid) : undefined;
        const page = recruitmentPages.get(content.uid);
        const earnablePyroxene = content.earnablePyroxene ?? null;
        const siblingEvents = contentGroupUid ? (eventsByRecruitmentGroupUid.get(contentGroupUid) ?? []) : [];
        const shared = siblingEvents.length > 1;
        // A shared group is surfaced once, as the merged entry below; the content keeps its other periods.
        const ownPage: PageRecruitment | undefined =
          page && shared
            ? {
                ...page,
                periods: page.periods.filter(
                  (period) => !(period.kind === "group" && period.group.uid === contentGroupUid),
                ),
                handedOut: [],
              }
            : page;
        const ownRecruitments = pageRecruitmentList(ownPage, content.recruitmentGroupStudentUids);
        // The period the simulator runs on (`pageSimulationPeriod`); an untyped forecast part gives no rule set or pool.
        const ownPrimaryPeriod = pageSimulationPeriod(ownPage);
        const ownRecruitmentGroup = ownPrimaryPeriod ? pageSimulationGroup(ownPrimaryPeriod) : undefined;

        // Use the latest recruitment until date when endAt is missing.
        const until =
          content.endAt ??
          [...(shared ? (group?.recruitments ?? []) : []), ...ownRecruitments].reduce<UtcIsoString | null>(
            (max, r) => (r.until ? (max && compareInstantDesc(max, r.until) < 0 ? max : toUtcIso(r.until)) : max),
            null,
          );
        if (!until) return [];

        if (!shared) {
          const recruitments = ownRecruitments.map((r) =>
            toRecruitmentDetail(r, studentsMap, acquisitionTypes, namer),
          );

          return [
            {
              kind: "event" as const,
              uid: content.uid,
              recruitmentGroupUid: contentGroupUid,
              name: namer.content(content),
              imageUrl: content.imageUrl,
              since: content.startAt,
              until,
              earnablePyroxene,
              tags: content.tags,
              recruitmentRuleSet: ownRecruitmentGroup
                ? getRecruitmentRuleSet(ownRecruitmentGroup.startAt, callChargeAnchor.startAt)
                : "legacy_points",
              recruitments,
              recruitmentPool: ownRecruitmentGroup
                ? buildRecruitmentPoolInfo(ownRecruitmentGroup, recruitmentPoolStudents)
                : undefined,
            },
          ];
        }

        const rewardOnlyEntry: PyroxenePlannerContent = {
          kind: "event" as const,
          uid: content.uid,
          recruitmentGroupUid: contentGroupUid,
          name: namer.content(content),
          imageUrl: content.imageUrl,
          since: content.startAt,
          until,
          earnablePyroxene,
          tags: content.tags,
          recruitmentRuleSet: ownRecruitmentGroup
            ? getRecruitmentRuleSet(ownRecruitmentGroup.startAt, callChargeAnchor.startAt)
            : "legacy_points",
          recruitments: ownRecruitments.map((r) => toRecruitmentDetail(r, studentsMap, acquisitionTypes, namer)),
          ...(ownRecruitmentGroup
            ? { recruitmentPool: buildRecruitmentPoolInfo(ownRecruitmentGroup, recruitmentPoolStudents) }
            : {}),
        };

        const recruitmentGroupUid = contentGroupUid as string;
        if (emittedGroupRecruitmentUids.has(recruitmentGroupUid)) {
          return [rewardOnlyEntry];
        }
        emittedGroupRecruitmentUids.add(recruitmentGroupUid);

        const sortedSiblings = [...siblingEvents].sort((a, b) => compareInstantAsc(a.startAt, b.startAt));
        const mergedRecruitments = (group?.recruitments ?? []).map((r) =>
          toRecruitmentDetail(
            r,
            studentsMap,
            acquisitionTypes,
            namer,
            findEventsForRecruitmentStudent(siblingEvents, r.student?.uid ?? null)[0]?.uid,
          ),
        );

        return [
          rewardOnlyEntry,
          {
            kind: "event" as const,
            uid: mergedRecruitmentGroupEntryUid(recruitmentGroupUid),
            recruitmentGroupUid,
            name: sortedSiblings.map((sibling) => namer.content(sibling)).join(" / "),
            imageUrl: null,
            since: group?.startAt ? toUtcIso(group.startAt) : content.startAt,
            until: group?.endAt ? toUtcIso(group.endAt) : until,
            earnablePyroxene: null,
            tags: [...new Set(sortedSiblings.flatMap((sibling) => sibling.tags))],
            recruitmentRuleSet: group
              ? getRecruitmentRuleSet(group.startAt, callChargeAnchor.startAt)
              : "legacy_points",
            recruitments: mergedRecruitments,
            recruitmentPool: group ? buildRecruitmentPoolInfo(group, recruitmentPoolStudents) : undefined,
          },
        ];
      }
      if (content.contentType === "raid") {
        let raidName = content.name;
        let raidType = content.contentType as RaidType;
        let seasonIndex: number | null = null;
        let until: UtcIsoString | null = content.endAt;
        let raidBossImageUrl: string | null = null;

        // A raid row resolves by the JP schedule its `content_uid` names; read with its raid columns, a forecast season
        // also gets the Korean-server season number it owns.
        const raidRow = raidRowsByUid.get(content.uid) ?? content;
        const schedule = await getRaidRowScheduleDetail(env, raidRow, resolveRaidRow(raidRow), forceRefresh);
        if (schedule) {
          // A boss BAQL has no name for in any language keeps the row's own name.
          raidName = schedule.raidBoss.name ?? raidName;
          raidType = schedule.raidType as RaidType;
          seasonIndex = schedule.seasonIndex ?? null;
          until = until ?? schedule.endAt;
          raidBossImageUrl = bossImageUrl(schedule.raidBoss.uid);
        }
        raidName = namer.content({
          contentType: "raid",
          contentUid: raidRow.contentUid,
          name: raidName,
          nameI18n: { ...content.nameI18n, ko: raidName },
          raidBossUid: schedule?.raidBoss.uid,
        });

        if (!until) return [];

        return [
          {
            kind: "raid" as const,
            uid: content.uid,
            name: raidName,
            imageUrl: raidBossImageUrl ?? content.imageUrl,
            type: raidType,
            seasonIndex,
            since: content.startAt,
            until,
          },
        ];
      }
      return [];
    }),
  );

  return results.flat();
}
