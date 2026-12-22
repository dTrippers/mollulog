import { getPostgresWalkthroughTimelineLikeSummaries } from "~/db/postgres/walkthrough-timeline-likes";
import { listPostgresVisibleWalkthroughTimelines } from "~/db/postgres/walkthrough-timelines";
import {
  canClearWithRecruitedTiers,
  canFieldRaidFormation,
  compareRaidFormations,
  isRecruitedStudent,
  type RaidFormationCard,
  type RaidFormationCardVideo,
  type RaidFormationEntry,
  type RaidFormationParties,
  type RaidFormationSort,
  type RaidFormationTierSlot,
  raidFormationBoss,
  raidFormationId,
  raidFormationKey,
  raidFormationVideoCursor,
} from "~/domain/raid-formation";
import {
  WALKTHROUGH_TIMELINE_TERRAINS,
  type WalkthroughTimelineDefenseType,
  type WalkthroughTimelineDifficulty,
  type WalkthroughTimelineRecord,
  type WalkthroughTimelineTerrain,
} from "~/domain/walkthrough-timeline";
import { decodeYoutubeHtmlEntities } from "~/lib/raid-videos/youtube.server";
import { getUserParties } from "~/models/party.server";
import { getKoreanRaidSchedules } from "~/models/raid-season.server";
import {
  getRaidFormationVideos,
  getRaidVideoFormationRows,
  type RaidFormationVideo,
  type RaidVideoFormationFilterInput,
} from "~/models/raid-video-formations.server";
import { getRecruitedStudentTiers } from "~/models/recruited-student";
import { getVisibleSenseisById } from "~/models/sensei";
import { getAllStudentsMap, getStudentForms, type StudentForm } from "~/models/student";
import { walkthroughStudentNameLookup } from "~/routes/timelines._components/timeline-route-data.server";

export const TACTIC_VIDEOS_PAGE_SIZE = 20;
/** Videos a card shows before "더 보기", and how many each "더 보기" adds. */
export const TACTIC_VIDEOS_FIRST_VIDEOS = 1;
export const TACTIC_VIDEOS_MORE_VIDEOS = 10;

export type TacticVideosFilters = {
  bossUid: string | null;
  terrain: WalkthroughTimelineTerrain | null;
  defenseType: WalkthroughTimelineDefenseType | null;
  maxDifficulty: WalkthroughTimelineDifficulty | null;
  autoOnly: boolean;
  likedOnly: boolean;
  mineOnly: boolean;
  /** Only formations the Sensei can field with their recruited students and one helper. */
  recruitedOnly: boolean;
};

type Sensei = { id: number; username: string };

/** Whether the viewing Sensei can clear a guide or video with these slots, by `canClearWithRecruitedTiers`. */
export type TierCheck = (slots: RaidFormationTierSlot[] | null) => boolean;

/** The check for one Sensei's students; signed out, nothing is clearable. */
export function tierCheck(
  sensei: Sensei | null,
  recruitedStudentTiers: Record<string, number>,
  studentForms: Record<string, StudentForm>,
): TierCheck {
  if (!sensei) return () => false;
  return (slots) => canClearWithRecruitedTiers(slots, recruitedStudentTiers, studentForms);
}

/** The check for one Sensei, reading their students; signed out, it reads nothing. */
export async function getTierCheck(env: Env, sensei: Sensei | null): Promise<TierCheck> {
  if (!sensei) return tierCheck(null, {}, {});
  const [recruitedStudentTiers, studentForms] = await Promise.all([
    getRecruitedStudentTiers(env, sensei.id),
    getStudentForms(env),
  ]);
  return tierCheck(sensei, recruitedStudentTiers, studentForms);
}

/** A guide's students with the total tier each was saved with; empty slots are left out. */
export function guideTierSlots(timeline: Pick<WalkthroughTimelineRecord, "document">): RaidFormationTierSlot[] {
  return timeline.document.parties.flatMap((party) =>
    party.units.flatMap((unit) =>
      unit.studentUid ? [{ uid: unit.studentUid, tier: unit.snapshot?.tier ?? null }] : [],
    ),
  );
}

/** A video's students with the total tier each was cleared with, or null when its parties carry no tiers. */
export function videoTierSlots(
  video: Pick<RaidFormationVideo, "parties" | "partyTiers">,
): RaidFormationTierSlot[] | null {
  const { parties, partyTiers } = video;
  if (!partyTiers || partyTiers.length !== parties.length) return null;
  const slots: RaidFormationTierSlot[] = [];
  for (const [partyIndex, party] of parties.entries()) {
    const tiers = partyTiers[partyIndex];
    if (tiers.length !== party.length) return null;
    for (const [slotIndex, uid] of party.entries()) {
      if (typeof uid !== "string") return null;
      slots.push({ uid, tier: tiers[slotIndex] ?? null });
    }
  }
  return slots;
}

export function guideParties(timeline: Pick<WalkthroughTimelineRecord, "document">): RaidFormationParties {
  return [...timeline.document.parties]
    .sort((left, right) => left.order - right.order)
    .map((party) =>
      [...party.units]
        .sort((left, right) => left.slot - right.slot)
        .flatMap((unit) => (unit.studentUid ? [unit.studentUid] : [])),
    )
    .filter((party) => party.length > 0);
}

// Videos the ranks import brought in keep the HTML escapes YouTube's search gave their titles ("&amp;"); they are
// stored as they came and read as text here.
export function cardVideo(video: RaidFormationVideo, canClear: TierCheck): RaidFormationCardVideo {
  return {
    youtubeId: video.youtubeId,
    title: decodeYoutubeHtmlEntities(video.title),
    channelTitle: decodeYoutubeHtmlEntities(video.channelTitle),
    thumbnailUrl: video.thumbnailUrl,
    publishedAt: video.publishedAt,
    raidType: video.raidType,
    score: video.score,
    approximateScore: video.approximateScore,
    rank: video.rank,
    clearableWithTiers: canClear(videoTierSlots(video)),
  };
}

export function formationVideoFilters(filters: TacticVideosFilters): RaidVideoFormationFilterInput {
  return {
    boss: filters.bossUid,
    defenseType: filters.defenseType,
    terrain: filters.terrain,
    difficulty: filters.maxDifficulty,
    autoOnly: filters.autoOnly,
  };
}

/** The bosses of 총력전, 대결전, and 제약해제결전, for the boss filter and the cards' names. */
async function getTacticVideoBosses(env: Env, { ctx }: { ctx?: ExecutionContext } = {}) {
  const raids = await getKoreanRaidSchedules(env, { ctx });
  const raidBosses = raids.filter((raid) => ["total_assault", "elimination", "unlimit"].includes(raid.raidType));
  // Bosses by the uid formations group them by, so an older uid lists and names the same boss.
  const bossUids = new Set(raidBosses.map((raid) => raidFormationBoss(raid.raidBoss.uid)));
  const bossNameByUid = new Map(
    raids.flatMap((raid) =>
      raid.raidBoss.name ? [[raidFormationBoss(raid.raidBoss.uid), raid.raidBoss.name] as const] : [],
    ),
  );
  // The terrains each boss's seasons were held on, so the terrain filter offers only those once a boss is chosen.
  const terrainsByBoss = new Map<string, Set<string>>();
  for (const raid of raidBosses) {
    if (!raid.terrain) continue;
    const uid = raidFormationBoss(raid.raidBoss.uid);
    terrainsByBoss.set(uid, (terrainsByBoss.get(uid) ?? new Set()).add(raid.terrain));
  }
  // The boss filter lists bosses by name, so a boss BAQL has no name for in any language is not listed; a link that
  // names it still filters by it.
  const bosses = [...bossUids]
    .flatMap((uid) => {
      const name = bossNameByUid.get(uid);
      const terrains = WALKTHROUGH_TIMELINE_TERRAINS.filter((terrain) => terrainsByBoss.get(uid)?.has(terrain));
      return name ? [{ uid, name, terrains }] : [];
    })
    .sort((left, right) => left.name.localeCompare(right.name, "ko"));
  return { bossUids, bossNameByUid, bosses };
}

/**
 * One page of the 공략/택틱 영상 page: a card for each boss, terrain, defense type, and formation of the filtered guides and
 * videos, in the chosen order. `filters.bossUid` is the requested boss; a boss outside the raids is not filtered by.
 */
export async function getTacticVideosPage(
  env: Env,
  {
    ctx,
    sensei,
    filters: requestedFilters,
    sort,
    pageIndex,
  }: {
    ctx?: ExecutionContext;
    sensei: Sensei | null;
    filters: TacticVideosFilters;
    sort: RaidFormationSort;
    pageIndex: number;
  },
) {
  const { bossUids, bossNameByUid, bosses } = await getTacticVideoBosses(env, { ctx });
  const requestedBoss = requestedFilters.bossUid === null ? null : raidFormationBoss(requestedFilters.bossUid);
  const filters = {
    ...requestedFilters,
    bossUid: requestedBoss !== null && bossUids.has(requestedBoss) ? requestedBoss : null,
    // "내 공략" and "좋아요한 공략" need a signed-in Sensei.
    likedOnly: sensei !== null && requestedFilters.likedOnly,
    mineOnly: sensei !== null && requestedFilters.mineOnly,
    recruitedOnly: sensei !== null && requestedFilters.recruitedOnly,
  };
  const videoFilters = formationVideoFilters(filters);
  const [rawStudents, timelines, videoFormations, recruitedStudentTiers, studentForms] = await Promise.all([
    getAllStudentsMap(env, true),
    listPostgresVisibleWalkthroughTimelines(
      env,
      {
        bossUid: filters.bossUid,
        terrain: filters.terrain,
        defenseType: filters.defenseType,
        maxDifficulty: filters.maxDifficulty,
        isAuto: filters.autoOnly ? true : undefined,
        likedByUserId: filters.likedOnly && sensei ? sensei.id : null,
        authorUserId: filters.mineOnly && sensei ? sensei.id : null,
        viewerUserId: sensei?.id,
      },
      { ctx },
    ),
    getRaidVideoFormationRows(env, videoFilters, { ctx }),
    // The Sensei's students are read on their own and applied here, so the shared formation rows and guides stay free
    // of any one Sensei.
    sensei ? getRecruitedStudentTiers(env, sensei.id) : Promise.resolve({} as Record<string, number>),
    sensei ? getStudentForms(env) : Promise.resolve({} as Record<string, StudentForm>),
  ]);
  const isRecruited = (uid: string) => isRecruitedStudent(uid, recruitedStudentTiers, studentForms);
  const canClear = tierCheck(sensei, recruitedStudentTiers, studentForms);
  const authors = await getVisibleSenseisById(
    env,
    timelines.map((timeline) => timeline.userId),
    sensei?.id,
    { ctx },
  );
  const authorsById = new Map(authors.map((author) => [author.id, author.username]));
  const guides = timelines.filter((timeline) => authorsById.has(timeline.userId));

  // Every formation of the filtered videos and guides. "내 공략" and "좋아요한 공략" pick formations by their guides, so
  // then only the guides' formations are listed, with the videos that share them.
  const guidesByFormation = new Map<string, typeof guides>();
  const entries = new Map<string, RaidFormationEntry>();
  for (const guide of guides) {
    const entry = {
      boss: raidFormationBoss(guide.bossUid),
      terrain: guide.terrain,
      defenseType: guide.defenseType,
      key: raidFormationKey(guideParties(guide)),
    };
    const id = raidFormationId(entry);
    guidesByFormation.set(id, [...(guidesByFormation.get(id) ?? []), guide]);
    const updatedAt = new Date(guide.updatedAt).toISOString();
    const current = entries.get(id);
    entries.set(id, {
      ...entry,
      latestAt: current?.latestAt && current.latestAt > updatedAt ? current.latestAt : updatedAt,
      bestScore: null,
      scoreRange: null,
      videoCount: 0,
    });
  }
  const guideOnly = filters.mineOnly || filters.likedOnly;
  for (const row of videoFormations) {
    const id = raidFormationId(row);
    const guideEntry = entries.get(id);
    if (guideOnly && !guideEntry) continue;
    entries.set(id, {
      ...row,
      latestAt:
        guideEntry?.latestAt && (row.latestAt === null || guideEntry.latestAt > row.latestAt)
          ? guideEntry.latestAt
          : row.latestAt,
    });
  }
  const ordered = [...entries.values()]
    .filter((entry) => !filters.recruitedOnly || canFieldRaidFormation(entry.key, isRecruited))
    .sort(compareRaidFormations(sort));
  const pageEntries = ordered.slice(pageIndex * TACTIC_VIDEOS_PAGE_SIZE, (pageIndex + 1) * TACTIC_VIDEOS_PAGE_SIZE);

  const pageGuideUids = pageEntries.flatMap((entry) =>
    (guidesByFormation.get(raidFormationId(entry)) ?? []).map((g) => g.uid),
  );
  const [videosByFormation, engagementByUid, earlierPartiesPath] = await Promise.all([
    getRaidFormationVideos(
      env,
      videoFilters,
      {
        formations: pageEntries.filter((entry) => entry.videoCount > 0),
        sort,
        after: null,
        limit: TACTIC_VIDEOS_FIRST_VIDEOS,
      },
      { ctx },
    ),
    getPostgresWalkthroughTimelineLikeSummaries(env, pageGuideUids, sensei?.id, { ctx }),
    // The earlier parties page is only offered to someone who still has parties there.
    filters.mineOnly && sensei
      ? getUserParties(env, sensei.username, { includePrivate: true }).then((parties) =>
          parties.length > 0 ? `/timelines/parties/@${sensei.username}` : null,
        )
      : null,
  ]);

  const cards = pageEntries.map((entry): RaidFormationCard => {
    const id = raidFormationId(entry);
    const formationGuides = guidesByFormation.get(id) ?? [];
    const videoPage = videosByFormation.get(id);
    const videos = videoPage?.videos ?? [];
    return {
      id,
      boss: entry.boss,
      bossName: bossNameByUid.get(entry.boss) ?? null,
      terrain: entry.terrain,
      defenseType: entry.defenseType,
      key: entry.key,
      latestAt: entry.latestAt,
      bestScore: entry.bestScore,
      scoreRange: entry.scoreRange,
      videoCount: entry.videoCount,
      // The guide's own order of parties when a guide has the formation; otherwise the order of the latest video.
      parties: formationGuides[0] ? guideParties(formationGuides[0]) : (videos[0]?.parties ?? []),
      guides: formationGuides.map((guide) => ({
        uid: guide.uid,
        title: guide.title,
        author: authorsById.get(guide.userId) ?? null,
        updatedAt: new Date(guide.updatedAt).toISOString(),
        isAuto: guide.isAuto,
        visibility: guide.visibility,
        liked: engagementByUid[guide.uid]?.liked ?? false,
        likeCount: engagementByUid[guide.uid]?.likeCount ?? 0,
        // An author cannot like their own guide.
        canLike: guide.userId !== sensei?.id,
        clearableWithTiers: canClear(guideTierSlots(guide)),
      })),
      videos: videos.map((video) => cardVideo(video, canClear)),
      nextCursor: videoPage?.next ? raidFormationVideoCursor(videoPage.next) : null,
    };
  });

  const studentName = walkthroughStudentNameLookup(rawStudents);
  const shownStudentUids = new Set(cards.flatMap((card) => card.parties.flat()));
  return {
    filters,
    bosses,
    cards,
    total: ordered.length,
    pageCount: Math.ceil(ordered.length / TACTIC_VIDEOS_PAGE_SIZE),
    studentNames: Object.fromEntries([...shownStudentUids].map((uid) => [uid, studentName(uid) ?? null])),
    // The shown students the Sensei has, another form counting as its representative as the filter counts it.
    recruitedStudentUids: [...shownStudentUids].filter(isRecruited),
    earlierPartiesPath,
  };
}
