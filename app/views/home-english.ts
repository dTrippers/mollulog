import { type ContentNameSegments, contentNameText, NAME_UNAVAILABLE } from "~/domain/english-content-name";
import type { HomeBirthday } from "~/domain/home-portal";
import { type GameText, gameTextLang, gameTextValue } from "~/lib/game-text";
import { getEnglishContentNamer } from "~/models/english-content-namer";
import { englishStudentName } from "~/models/english-recruitment-name";
import { getEnglishRaidBossNames } from "~/models/raid";
import { getEnglishStudentNamesByUid } from "~/models/student-directory";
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
// are put on after the cached snapshot is read, so the snapshot and its key are the same for both languages.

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

export async function toEnglishHomeContents(
  env: Env,
  contents: HomeIndexContents,
  ctx?: ExecutionContext,
): Promise<HomeIndexContents> {
  const groups = contents.recruitmentGroups.status === "success" ? contents.recruitmentGroups.data : [];
  const eventUids = [...groups, ...contents.upcomingRecruitmentGroups].flatMap(({ eventUid }) =>
    eventUid ? [eventUid] : [],
  );
  const [nameContent, students, bosses, eventRows] = await Promise.all([
    getEnglishContentNamer(env),
    getEnglishStudentNamesByUid(env),
    getEnglishRaidBossNames(env),
    eventUids.length > 0 ? getTimelineContentsByUids(env, [...new Set(eventUids)], { ctx }) : [],
  ]);
  const bossNames = new Map(bosses.map(({ uid, name }) => [uid, name]));
  const rowsByUid = new Map(eventRows.map((row) => [row.uid, row]));

  const toContent = (content: HomeTimelineContent): HomeTimelineContent => {
    const nameSegments = nameContent(content);
    return { ...content, name: contentNameText(nameSegments), nameSegments };
  };
  const toOptionalContent = (content: HomeTimelineContent | null) => (content ? toContent(content) : null);
  const toGroup = (group: HomeRecruitmentGroup): HomeRecruitmentGroup => {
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
  };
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

  const { events, recruitmentGroups, raids, overview } = contents;
  return {
    ...contents,
    events:
      events.status === "success"
        ? {
            status: "success",
            data: {
              ...events.data,
              main: toOptionalContent(events.data.main),
              together: events.data.together.map(toContent),
              upcoming: toOptionalContent(events.data.upcoming),
            },
          }
        : events,
    recruitmentGroups:
      recruitmentGroups.status === "success"
        ? { status: "success", data: recruitmentGroups.data.map(toGroup) }
        : recruitmentGroups,
    upcomingRecruitmentGroups: contents.upcomingRecruitmentGroups.map(toGroup),
    raids:
      raids.status === "success"
        ? { status: "success", data: { total: toSlot(raids.data.total), unlimit: toSlot(raids.data.unlimit) } }
        : raids,
    overview: {
      ...overview,
      mainStoryContent:
        overview.mainStoryContent.status === "success"
          ? { status: "success", data: toOptionalContent(overview.mainStoryContent.data) }
          : overview.mainStoryContent,
    },
  };
}

export async function toEnglishHomeBirthdays(
  env: Env,
  birthdays: HomeSourceResult<HomeBirthday[]>,
): Promise<HomeSourceResult<HomeBirthday[]>> {
  if (birthdays.status === "error") return birthdays;
  const students = await getEnglishStudentNamesByUid(env);
  return {
    status: "success",
    data: birthdays.data.map((birthday) => ({ ...birthday, ...named(students.get(birthday.uid)) })),
  };
}

export async function toEnglishHomeFeedPosts(
  env: Env,
  posts: EnrichedCommunityFeedPost[],
  ctx?: ExecutionContext,
): Promise<EnglishHomeFeedPost[]> {
  const contentUids = posts.flatMap(({ subjectContentUid }) => (subjectContentUid ? [subjectContentUid] : []));
  const [nameContent, students, contentRows] = await Promise.all([
    getEnglishContentNamer(env),
    getEnglishStudentNamesByUid(env),
    contentUids.length > 0 ? getTimelineContentsByUids(env, [...new Set(contentUids)], { ctx }) : [],
  ]);
  const rowsByUid = new Map(contentRows.map((row) => [row.uid, row]));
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
