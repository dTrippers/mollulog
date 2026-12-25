import { type ContentNameSegments, contentNameText, NAME_UNAVAILABLE } from "~/domain/english-content-name";
import type { HomeBirthday } from "~/domain/home-portal";
import { type GameText, gameTextLang, gameTextValue } from "~/lib/game-text";
import { getLogger } from "~/lib/observability.server";
import type { EnglishNameReader } from "~/models/english-content-namer";
import { englishStudentName } from "~/models/english-recruitment-name";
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

// The English site's home is the Korean server's home with the game data's names in English, else in Japanese. The names
// are put on after the cached snapshot is read, so the snapshot and its key are the same for both languages. One reader
// serves the request: the sections, the birthdays and the feed share each name source it reads.

/** A feed post of the English home. The post itself stays as written; only the names of game data change. */
export type EnglishHomeFeedPost = Omit<EnrichedCommunityFeedPost, "pickupStudents"> & {
  subjectContentNameSegments?: ContentNameSegments;
  subjectStudentNameLanguage?: "ko" | "en" | "ja";
  pickupStudents: { uid: string; name: string; nameLanguage?: "ko" | "en" | "ja" }[];
};

function named(name: GameText | null | undefined) {
  const text = name ?? NAME_UNAVAILABLE;
  const language = gameTextLang(text);
  return { name: gameTextValue(text), ...(language ? { nameLanguage: language } : {}) };
}

function isShown<T>(value: T | null): value is T {
  return value !== null;
}

// A section whose names cannot be read shows its own failure; the sections that do not use that source stay.
async function englishSection<Korean, English>(
  env: Env,
  ctx: ExecutionContext | undefined,
  section: string,
  result: HomeSourceResult<Korean>,
  toEnglish: (data: Korean) => Promise<English>,
): Promise<HomeSourceResult<English>> {
  if (result.status === "error") return result;
  try {
    return { status: "success", data: await toEnglish(result.data) };
  } catch (error) {
    getLogger(env, ctx, { view: "home_english" }).error("Failed to load English names", error, { section });
    return { status: "error" };
  }
}

/** The timeline rows a screen names by uid, and the namer of the sources those rows need. */
async function readNamedRows(env: Env, uids: string[], names: EnglishNameReader, ctx: ExecutionContext | undefined) {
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

async function toEnglishGroups(
  env: Env,
  groups: HomeRecruitmentGroup[],
  names: EnglishNameReader,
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
    const eventNameSegments = row ? nameContent(row) : group.eventName ? [NAME_UNAVAILABLE] : undefined;
    return {
      ...group,
      ...(eventNameSegments ? { eventName: contentNameText(eventNameSegments), eventNameSegments } : {}),
      recruitments: group.recruitments.map((recruitment) => {
        const studentUid = recruitment.student?.uid;
        const { studentName, studentNameLanguage } = englishStudentName(studentUid, recruitment.studentName, students);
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

async function toEnglishEvents(
  data: Extract<HomeIndexContents["events"], { status: "success" }>["data"],
  names: EnglishNameReader,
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

async function toEnglishRaids(
  data: Extract<HomeIndexContents["raids"], { status: "success" }>["data"],
  names: EnglishNameReader,
) {
  const shown = [data.total, data.unlimit].flatMap(({ ongoing, upcoming }) => [...ongoing, upcoming].filter(isShown));
  if (!shown.some((content) => content.raidSchedule)) return data;
  const bossNames = await names.raidBosses();
  const toRaid = (content: HomeRaidContent): HomeRaidContent => {
    const schedule = content.raidSchedule;
    if (!schedule) return content;
    const { name, nameLanguage } = named(bossNames.get(schedule.raidBoss.uid));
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

export async function toEnglishHomeContents(
  env: Env,
  contents: HomeIndexContents,
  names: EnglishNameReader,
  ctx?: ExecutionContext,
): Promise<HomeIndexContents> {
  const [events, recruitment, raids, mainStoryContent] = await Promise.all([
    englishSection(env, ctx, "events", contents.events, (data) => toEnglishEvents(data, names)),
    // The ongoing and the upcoming recruitments are one section.
    englishSection(env, ctx, "recruitment", contents.recruitmentGroups, async (groups) => {
      const all = await toEnglishGroups(env, [...groups, ...contents.upcomingRecruitmentGroups], names, ctx);
      return { ongoing: all.slice(0, groups.length), upcoming: all.slice(groups.length) };
    }),
    englishSection(env, ctx, "raids", contents.raids, (data) => toEnglishRaids(data, names)),
    englishSection(env, ctx, "main_story", contents.overview.mainStoryContent, async (content) =>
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

export async function toEnglishHomeBirthdays(
  birthdays: HomeSourceResult<HomeBirthday[]>,
  names: EnglishNameReader,
): Promise<HomeSourceResult<HomeBirthday[]>> {
  if (birthdays.status === "error" || birthdays.data.length === 0) return birthdays;
  const students = await names.students();
  return {
    status: "success",
    data: birthdays.data.map((birthday) => ({ ...birthday, ...named(students.get(birthday.uid)) })),
  };
}

export async function toEnglishHomeFeedPosts(
  env: Env,
  posts: EnrichedCommunityFeedPost[],
  names: EnglishNameReader,
  ctx?: ExecutionContext,
  // With it, names that cannot be read are left out of the posts. Without it, the failure is the caller's.
  onNameError?: (error: unknown) => void,
): Promise<EnglishHomeFeedPost[]> {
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
    read(readNamedRows(env, contentUids, names, ctx), { rowsByUid: new Map(), nameContent: () => [NAME_UNAVAILABLE] }),
    namesStudents ? read(names.students(), new Map()) : new Map<string, GameText | null>(),
  ]);
  return posts.map((post) => {
    const row = post.subjectContentUid ? rowsByUid.get(post.subjectContentUid) : undefined;
    const contentNameSegments = post.subjectContentName ? (row ? nameContent(row) : [NAME_UNAVAILABLE]) : undefined;
    const student = post.subjectStudentName
      ? englishStudentName(post.subjectStudentUid, post.subjectStudentName, students)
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
        const { studentName, studentNameLanguage } = englishStudentName(uid, name, students);
        return { uid, name: studentName, ...(studentNameLanguage ? { nameLanguage: studentNameLanguage } : {}) };
      }),
    };
  });
}
