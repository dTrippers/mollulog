import { type ContentNameSegments, contentNameText, NAME_UNAVAILABLE } from "~/domain/content-name";
import type { HomeBirthday } from "~/domain/home-portal";
import { type GameText, gameTextLang, gameTextValue } from "~/lib/game-text";
import { getLogger } from "~/lib/observability.server";
import type { NameReader } from "~/models/content-namer";
import { translatedStudentName } from "~/models/recruitment-name";
import { getTimelineContentsByUids } from "~/models/timeline-content.server";
import type { EnrichedCommunityFeedPost } from "~/views/community";
import type {
  HomeIndexContents,
  HomeRaidContent,
  HomeRaidSlot,
  HomeRecruitmentGroup,
  HomeSourceResult,
  HomeTimelineContent,
} from "~/views/home";
import type { TranslatedLanguage } from "~/lib/site-language";

// A translated site's home is the Korean one with the game data's names in its language, else in Japanese. The names
// are put on after the cached snapshot is read, so the snapshot and its key are the same for every language. One reader
// serves the request: the sections, the birthdays and the feed share each name source it reads.

/** A feed post of a translated home. The post itself stays as written; only the names of game data change. */
export type TranslatedHomeFeedPost = Omit<EnrichedCommunityFeedPost, "pickupStudents"> & {
  subjectContentNameSegments?: ContentNameSegments;
  subjectStudentNameLanguage?: "ko" | "en" | "ja";
  pickupStudents: { uid: string; name: string; nameLanguage?: "ko" | "en" | "ja" }[];
};

function named(name: GameText | null | undefined, language: TranslatedLanguage) {
  const text = name ?? NAME_UNAVAILABLE[language];
  const nameLanguage = gameTextLang(text);
  return { name: gameTextValue(text), ...(nameLanguage ? { nameLanguage } : {}) };
}

function isShown<T>(value: T | null): value is T {
  return value !== null;
}

// A section whose names cannot be read shows its own failure; the sections that do not use that source stay.
async function translatedSection<Korean, Translated>(
  env: Env,
  ctx: ExecutionContext | undefined,
  section: string,
  result: HomeSourceResult<Korean>,
  translate: (data: Korean) => Promise<Translated>,
): Promise<HomeSourceResult<Translated>> {
  if (result.status === "error") return result;
  try {
    return { status: "success", data: await translate(result.data) };
  } catch (error) {
    getLogger(env, ctx, { view: "home_translated" }).error("Failed to load translated names", error, { section });
    return { status: "error" };
  }
}

/** The timeline rows a screen names by uid, and the namer of the sources those rows need. */
async function readNamedRows(env: Env, uids: string[], names: NameReader, ctx: ExecutionContext | undefined) {
  const rows = uids.length > 0 ? await getTimelineContentsByUids(env, [...new Set(uids)], { ctx }) : [];
  return { rowsByUid: new Map(rows.map((row) => [row.uid, row])), nameContent: await names.namer(rows) };
}

function withContentName(
  content: HomeTimelineContent,
  nameContent: (row: HomeTimelineContent) => ContentNameSegments,
): HomeTimelineContent {
  const nameSegments = nameContent(content);
  return { ...content, name: contentNameText(nameSegments), nameSegments };
}

async function toTranslatedGroups(
  env: Env,
  language: TranslatedLanguage,
  groups: HomeRecruitmentGroup[],
  names: NameReader,
  ctx: ExecutionContext | undefined,
): Promise<HomeRecruitmentGroup[]> {
  if (groups.length === 0) return groups;
  const eventUids = groups.flatMap(({ eventUid }) => (eventUid ? [eventUid] : []));
  const [{ rowsByUid, nameContent }, students] = await Promise.all([
    readNamedRows(env, eventUids, names, ctx),
    names.students(),
  ]);
  return groups.map((group) => {
    const row = group.eventUid ? rowsByUid.get(group.eventUid) : undefined;
    const eventNameSegments = row ? nameContent(row) : group.eventName ? [NAME_UNAVAILABLE[language]] : undefined;
    return {
      ...group,
      ...(eventNameSegments ? { eventName: contentNameText(eventNameSegments), eventNameSegments } : {}),
      recruitments: group.recruitments.map((recruitment) => {
        const studentUid = recruitment.student?.uid;
        const { studentName, studentNameLanguage } = translatedStudentName(studentUid, recruitment.studentName, students, language);
        return {
          ...recruitment,
          studentName,
          ...(studentNameLanguage ? { studentNameLanguage } : {}),
          student: recruitment.student ? { ...recruitment.student, name: studentName } : null,
        };
      }),
    };
  });
}

async function toTranslatedEvents(
  data: Extract<HomeIndexContents["events"], { status: "success" }>["data"],
  names: NameReader,
) {
  const rows = [data.main, ...data.together, data.upcoming].filter(isShown);
  if (rows.length === 0) return data;
  const nameContent = await names.namer(rows);
  return {
    ...data,
    main: data.main && withContentName(data.main, nameContent),
    together: data.together.map((content) => withContentName(content, nameContent)),
    upcoming: data.upcoming && withContentName(data.upcoming, nameContent),
  };
}

async function toTranslatedRaids(
  language: TranslatedLanguage,
  data: Extract<HomeIndexContents["raids"], { status: "success" }>["data"],
  names: NameReader,
) {
  const shown = [data.total, data.unlimit].flatMap(({ ongoing, upcoming }) => [...ongoing, upcoming].filter(isShown));
  if (!shown.some((content) => content.raidSchedule)) return data;
  const bossNames = await names.raidBosses();
  const toRaid = (content: HomeRaidContent): HomeRaidContent => {
    const schedule = content.raidSchedule;
    if (!schedule) return content;
    const { name, nameLanguage } = named(bossNames.get(schedule.raidBoss.uid), language);
    return {
      ...content,
      ...(nameLanguage ? { bossNameLanguage: nameLanguage } : {}),
      raidSchedule: { ...schedule, raidBoss: { ...schedule.raidBoss, name } },
    };
  };
  const toSlot = (slot: HomeRaidSlot): HomeRaidSlot => ({
    ongoing: slot.ongoing.map(toRaid),
    upcoming: slot.upcoming ? toRaid(slot.upcoming) : null,
  });
  return { total: toSlot(data.total), unlimit: toSlot(data.unlimit) };
}

export async function toTranslatedHomeContents(
  env: Env, language: TranslatedLanguage,
  contents: HomeIndexContents,
  names: NameReader,
  ctx?: ExecutionContext,
): Promise<HomeIndexContents> {
  const [events, recruitment, raids, mainStoryContent] = await Promise.all([
    translatedSection(env, ctx, "events", contents.events, (data) => toTranslatedEvents(data, names)),
    // The ongoing and the upcoming recruitments are one section.
    translatedSection(env, ctx, "recruitment", contents.recruitmentGroups, async (groups) => {
      const all = await toTranslatedGroups(env, language, [...groups, ...contents.upcomingRecruitmentGroups], names, ctx);
      return { ongoing: all.slice(0, groups.length), upcoming: all.slice(groups.length) };
    }),
    translatedSection(env, ctx, "raids", contents.raids, (data) => toTranslatedRaids(language, data, names)),
    translatedSection(env, ctx, "main_story", contents.overview.mainStoryContent, async (content) =>
      content ? withContentName(content, await names.namer([content])) : null,
    ),
  ]);
  return {
    ...contents,
    events,
    recruitmentGroups:
      recruitment.status === "success" ? { status: "success", data: recruitment.data.ongoing } : recruitment,
    upcomingRecruitmentGroups: recruitment.status === "success" ? recruitment.data.upcoming : [],
    raids,
    overview: { ...contents.overview, mainStoryContent },
  };
}

export async function toTranslatedHomeBirthdays(
  language: TranslatedLanguage,
  birthdays: HomeSourceResult<HomeBirthday[]>,
  names: NameReader,
): Promise<HomeSourceResult<HomeBirthday[]>> {
  if (birthdays.status === "error" || birthdays.data.length === 0) return birthdays;
  const students = await names.students();
  return {
    status: "success",
    data: birthdays.data.map((birthday) => ({ ...birthday, ...named(students.get(birthday.uid), language) })),
  };
}

export async function toTranslatedHomeFeedPosts(
  env: Env, language: TranslatedLanguage,
  posts: EnrichedCommunityFeedPost[],
  names: NameReader,
  ctx?: ExecutionContext,
  // With it, names that cannot be read are left out of the posts. Without it, the failure is the caller's.
  onNameError?: (error: unknown) => void,
): Promise<TranslatedHomeFeedPost[]> {
  const read = <T>(names: Promise<T>, missing: T): Promise<T> =>
    onNameError
      ? names.catch((error) => {
          onNameError(error);
          return missing;
        })
      : names;
  const contentUids = posts.flatMap(({ subjectContentUid }) => (subjectContentUid ? [subjectContentUid] : []));
  const namesStudents = posts.some((post) => post.subjectStudentName || post.pickupStudents.length > 0);
  const [{ rowsByUid, nameContent }, students] = await Promise.all([
    read(readNamedRows(env, contentUids, names, ctx), { rowsByUid: new Map(), nameContent: () => [NAME_UNAVAILABLE[language]] }),
    namesStudents ? read(names.students(), new Map()) : new Map<string, GameText | null>(),
  ]);
  return posts.map((post) => {
    const row = post.subjectContentUid ? rowsByUid.get(post.subjectContentUid) : undefined;
    const contentNameSegments = post.subjectContentName ? (row ? nameContent(row) : [NAME_UNAVAILABLE[language]]) : undefined;
    const student = post.subjectStudentName
      ? translatedStudentName(post.subjectStudentUid, post.subjectStudentName, students, language)
      : null;
    return {
      ...post,
      ...(contentNameSegments
        ? { subjectContentName: contentNameText(contentNameSegments), subjectContentNameSegments: contentNameSegments }
        : {}),
      ...(student
        ? { subjectStudentName: student.studentName, subjectStudentNameLanguage: student.studentNameLanguage }
        : {}),
      pickupStudents: post.pickupStudents.map(({ uid, name }) => {
        const { studentName, studentNameLanguage } = translatedStudentName(uid, name, students, language);
        return { uid, name: studentName, ...(studentNameLanguage ? { nameLanguage: studentNameLanguage } : {}) };
      }),
    };
  });
}
