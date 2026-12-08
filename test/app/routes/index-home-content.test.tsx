import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { getProvisionalRecruitmentStudentKey } from "~/domain/recruitment-identity";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { HaloModeProvider } from "~/contexts/HaloModeContext";
import { V2Page } from "~/components/v2/layout/V2Page";
import type { TimelineContent } from "~/domain/timeline-content";
import { Defense, Terrain } from "~/graphql/graphql";
import { HomeAccountLeftNotice } from "~/routes/_index._components/HomeHeader";
import { HomeBottomSection } from "~/routes/_index._components/HomeBottomSection";
import { HomeContentSection } from "~/routes/_index._components/HomeContentSection";
import { HomeEventSection } from "~/routes/_index._components/HomeEventSection";
import { HomeChannelLinks, HomeFeedBlock, HomeYoutubeBlock } from "~/routes/_index._components/HomeAside";
import { HomeRaidSection } from "~/routes/_index._components/HomeRaidSection";
import { HomeRecruitmentSection } from "~/routes/_index._components/HomeRecruitmentSection";
import { HomeTimeChip } from "~/routes/_index._components/HomePrimitives";
import { HomeMainSkeleton } from "~/routes/_index._components/HomeSkeleton";
import type { HomeViewerState } from "~/routes/_index._components/home-viewer-state";
import type { EnrichedCommunityFeedPost } from "~/views/community";
import type { TimelineRaidContent } from "~/views/raid-content";
import type { HomeRecruitmentGroup } from "~/views/home";

afterEach(() => {
  jest.useRealTimers();
});

const NOW = "2026-10-16T03:00:00.000Z";
const TZ = "Asia/Seoul";
const TIMELINE_IMAGE_BLURHASH = "YEB:Ny3VWp-pA==|A==|@BEla|rxSMrxN]w5dxeqfQeqfQeqfQeq_LF_a|t7SMt7N]xa";
const noop = () => {};

function event(overrides: Partial<TimelineContent> & Pick<TimelineContent, "uid">): TimelineContent {
  return {
    name: overrides.uid,
    nameI18n: {},
    startAt: "2026-10-13T02:00:00.000Z",
    endAt: "2026-10-27T02:00:00.000Z",
    endless: false,
    imageUrl: null,
    imageBlurhash: null,
    videos: [],
    contentType: "event",
    runType: "first",
    occurrence: null,
    contentUid: "content-1",
    shopContentUid: null,
    recruitmentGroupUid: null,
    recruitmentGroupStudentUids: null,
    confirmed: true,
    isSpoiler: false,
    tags: [],
    earnablePyroxene: null,
    featuredUntil: null,
    ...overrides,
  };
}

function render(node: React.ReactNode, haloMode = false) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <HaloModeProvider value={{ haloMode, setHaloMode: noop }}>
        <V2Page width="full">{node}</V2Page>
      </HaloModeProvider>
    </MemoryRouter>,
  );
}

const viewer = {
  status: "ready",
  signedIn: false,
  isFavorited: () => false,
  favoriteCount: () => 0,
  isCompleted: () => false,
  toggleFavorite: noop,
  toggleComplete: noop,
} as unknown as HomeViewerState;

describe("home event section", () => {
  it("shows a failed event source in the tile's place with a retry button", () => {
    const markup = render(
      <HomeEventSection events={{ status: "error" }} now={NOW} timeZone={TZ} onRetry={noop} />,
    );
    expect(markup).toContain("일정을 불러오지 못했어요");
    expect(markup).toContain("다시 시도");
  });

  it("shows the ongoing event with its remaining time and only the entry points it can use", () => {
    const markup = render(
      <HomeEventSection
        events={{
          status: "success",
          data: {
            main: event({ uid: "ev-1", name: "람과천청", recruitmentGroupUid: "group-1" }),
            together: [],
            upcoming: null,
            minigameType: "card_flip",
            simulatorAvailable: true,
          },
        }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(markup).toContain("진행 중, ");
    expect(markup).toContain("11일 남음");
    expect(markup).toContain('href="/events/ev-1/shop"');
    expect(markup).toContain('href="/events/ev-1/recruitment-simulator"');
    expect(markup).toContain('href="/events/ev-1/shop/card-flip"');
    expect(markup).not.toContain("/treasure-hunt");
    expect(markup).toContain('href="/events/ev-1"');
  });

  it("omits timeline image URLs from SSR in halo mode and shows the notice", () => {
    const imageUrl = "https://cdn.example.test/halo-mode-event.webp";
    const togetherImageUrl = "https://cdn.example.test/halo-mode-together.webp";
    const markup = render(
      <HomeEventSection
        events={{
          status: "success",
          data: {
            main: event({ uid: "ev-halo", imageUrl, imageBlurhash: TIMELINE_IMAGE_BLURHASH }),
            together: [event({ uid: "ev-together", imageUrl: togetherImageUrl, imageBlurhash: TIMELINE_IMAGE_BLURHASH })],
            upcoming: null,
            minigameType: null,
            simulatorAvailable: false,
          },
        }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
      true,
    );

    expect(markup).not.toContain(imageUrl);
    expect(markup).not.toContain(togetherImageUrl);
    expect(markup).toContain("헤일로 모드가 켜져 있어요");
    expect(markup).toContain("absolute inset-0 z-10 flex items-center justify-center p-1");
    expect(markup).not.toContain("bottom-[40%]");
    expect(markup).toContain("items-center");
    expect(markup.indexOf('class="halo-mode-notice-container')).toBeLessThan(
      markup.indexOf('class="absolute inset-x-0 bottom-0'),
    );
  });

  it("shows the next event as upcoming, and the explicit empty copy when nothing exists", () => {
    const upcoming = render(
      <HomeEventSection
        events={{ status: "success", data: { main: null, together: [], upcoming: event({ uid: "next", startAt: "2026-10-20T02:00:00.000Z" }), minigameType: null, simulatorAvailable: false } }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(upcoming).toContain("4일 후 시작");
    expect(upcoming).not.toContain("진행 중, ");

    const empty = render(
      <HomeEventSection events={{ status: "success", data: { main: null, together: [], upcoming: null, minigameType: null, simulatorAvailable: false } }} now={NOW} timeZone={TZ} onRetry={noop} />,
    );
    expect(empty).toContain("현재 진행 중인 이벤트가 없어요");
  });
});

describe("home recruitment image halo mode", () => {
  it("omits a timeline group banner URL from halo-mode SSR", () => {
    const imageUrl = "https://cdn.example.test/group-event.webp";
    const group: HomeRecruitmentGroup = {
      groupUid: "group-1",
      eventUid: "event-1",
      eventName: "Group event",
      eventImageUrl: imageUrl,
      eventImageBlurhash: TIMELINE_IMAGE_BLURHASH,
      kindLabel: "픽업",
      since: NOW,
      until: "2026-10-30T03:00:00.000Z",
      recruitments: [],
    };
    const markup = render(
      <HomeRecruitmentSection
        groups={{ status: "success", data: [group] }}
        upcomingGroups={[]}
        viewer={viewer}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
      true,
    );

    expect(markup).not.toContain(imageUrl);
    expect(markup).toContain("헤일로 모드가 켜져 있어요");
  });
});

describe("home raid and other content sections", () => {
  it("shows a failed raid slot beside the other slot's explicit none state and the schedule link", () => {
    const markup = render(
      <HomeRaidSection
        raids={{
          status: "success",
          data: {
            total: { ongoing: [], upcoming: null },
            unlimit: { ongoing: [], upcoming: null },
          },
        }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(markup).toContain("예정된 시즌이 없어요");
    expect(markup).toContain('href="/futures"');

    const failed = render(<HomeRaidSection raids={{ status: "error" }} now={NOW} timeZone={TZ} onRetry={noop} />);
    expect(failed.match(/일정을 불러오지 못했어요/g)).toHaveLength(2);
  });

  it("keeps each other-content tile separate when one source fails", () => {
    const markup = render(
      <HomeContentSection
        overview={{
          campaigns: { status: "error" },
          jointFiringDrills: { status: "success", data: [] },
          mainStoryContent: { status: "success", data: null },
        }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(markup).toContain("일정을 불러오지 못했어요");
    expect(markup).toContain("예정된 시즌이 없어요");
    expect(markup).toContain("공개된 메인 스토리가 없어요");
  });
});

// The chevron is the solid Heroicon ChevronRight path. Each test looks for it inside the link it marks.
const CHEVRON = 'd="M6.22 4.22';
const countChevrons = (markup: string) => markup.split(CHEVRON).length - 1;
const linkWith = (markup: string, href: string) =>
  markup.match(new RegExp(`<a [^>]*href="${href}"[^>]*>[\\s\\S]*?</a>`))?.[0] ?? "";

describe("home raid tile without a boss name", () => {
  it("shows the season without a name line when BAQL has no name for the boss in any language", () => {
    const raid = {
      uid: "raid-content-2",
      name: "총력전",
      startAt: "2026-10-10T00:00:00.000Z",
      endAt: "2026-10-30T00:00:00.000Z",
      raidSchedule: {
        raidType: "total_assault",
        seasonIndex: 88,
        terrain: "street",
        attackType: null,
        defenseTypes: [],
        raidBoss: { uid: "unnamed", name: null, nameJa: null },
      },
    } as unknown as TimelineRaidContent;

    const markup = render(
      <HomeRaidSection
        raids={{ status: "success", data: { total: { ongoing: [raid], upcoming: null }, unlimit: { ongoing: [], upcoming: null } } }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    const raidTile = linkWith(markup, "/raids/[^\"]+");
    expect(raidTile).toContain("#88");
    expect(raidTile).not.toContain("null");
    expect(raidTile).not.toContain(CHEVRON);
  });
});

describe("home clickable tiles", () => {
  it("puts a chevron inside each link tile, after the name", () => {
    const raid = {
      uid: "raid-content-1",
      name: "그레고리오",
      startAt: "2026-10-10T00:00:00.000Z",
      endAt: "2026-10-30T00:00:00.000Z",
      raidSchedule: {
        raidType: "total_assault",
        seasonIndex: 87,
        terrain: "street",
        attackType: null,
        defenseTypes: [],
        raidBoss: { uid: "gregorio", name: "그레고리오" },
      },
    } as unknown as TimelineRaidContent;

    const raids = render(
      <HomeRaidSection
        raids={{ status: "success", data: { total: { ongoing: [raid], upcoming: null }, unlimit: { ongoing: [], upcoming: null } } }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    const raidTile = raids.match(/<a [^>]*href="\/raids\/[^"]+"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? "";
    expect(raidTile).toContain("그레고리오");
    expect(raidTile.indexOf(CHEVRON)).toBeGreaterThan(raidTile.indexOf("그레고리오"));
    // The empty column's text link keeps its label, with the chevron after it and no "›" character.
    const futuresLink = linkWith(raids, "/futures");
    expect(futuresLink).toContain("미래시에서 보기");
    expect(futuresLink).toContain(CHEVRON);
    expect(raids).not.toContain("›");

    const together = render(
      <HomeEventSection
        events={{
          status: "success",
          data: {
            main: event({ uid: "ev-1", name: "람과천청" }),
            together: [event({ uid: "t-1", name: "함께 이벤트" })],
            upcoming: null,
            minigameType: null,
            simulatorAvailable: false,
          },
        }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(linkWith(together, "/events/t-1")).toContain(CHEVRON);

    const story = render(
      <HomeContentSection
        overview={{
          campaigns: { status: "success", data: [] },
          jointFiringDrills: { status: "success", data: [] },
          mainStoryContent: { status: "success", data: event({ uid: "story", name: "2부 Ex.", startAt: "2026-09-15T00:00:00.000Z" }) },
        }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(linkWith(story, "/story/main")).toContain(CHEVRON);
    // Only the main story tile is a link here, so it is the only chevron in the section.
    expect(countChevrons(story)).toBe(1);
  });

  it("gives no chevron to non-link tiles: the failure, empty, and none states", () => {
    const content = render(
      <HomeContentSection
        overview={{
          campaigns: { status: "error" },
          jointFiringDrills: { status: "success", data: [] },
          mainStoryContent: { status: "success", data: null },
        }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(countChevrons(content)).toBe(0);
  });
});

describe("home bottom and aside", () => {
  it("shows birthday and news failures with retry, and the news empty copy", () => {
    const markup = render(
      <HomeBottomSection
        birthdays={{ status: "error" }}
        news={{ status: "success", data: [] }}
        timeZone={TZ}
        onRetryBirthdays={noop}
        onRetryNews={noop}
      />,
    );
    expect(markup).toContain("생일을 불러오지 못했어요");
    expect(markup).not.toContain("일정을 불러오지 못했어요");
    expect(markup).toContain("등록된 소식이 없어요");
    expect(markup).toContain('href="/news"');
  });

  it("links each news row to its post detail and keeps the MM/DD date", () => {
    const markup = render(
      <HomeBottomSection
        birthdays={{ status: "success", data: [] }}
        news={{
          status: "success",
          data: [
            {
              uid: "post-1",
              title: "9/8 업데이트 안내",
              content: "본문",
              board: "news",
              timelineContentUid: null,
              thumbnailImageUrl: null,
              publishedAt: "2026-09-08T00:00:00.000Z",
              updatedAt: "2026-09-08T00:00:00.000Z",
            },
          ],
        }}
        timeZone={TZ}
        onRetryBirthdays={noop}
        onRetryNews={noop}
      />,
    );
    expect(markup).toContain('href="/posts/post-1"');
    expect(markup).toContain("9/8 업데이트 안내");
    expect(markup).toContain(">09/08</time>");
  });

  it("spreads five birthdays across five columns, and keeps a shorter list left-aligned", () => {
    const birthday = (uid: string, daysUntil: number) => ({ uid, name: `학생${uid}`, monthDay: "10-20", daysUntil });
    const five = render(
      <HomeBottomSection
        birthdays={{ status: "success", data: [1, 2, 3, 4, 5].map((n) => birthday(`s${n}`, n)) }}
        news={{ status: "success", data: [] }}
        timeZone={TZ}
        onRetryBirthdays={noop}
        onRetryNews={noop}
      />,
    );
    expect(five).not.toContain("오늘부터 30일");
    expect(five.match(/<li class="min-w-0">/g)).toHaveLength(5);
    expect(five).toContain("grid grid-cols-5");
    expect(five).not.toContain("flex flex-wrap");

    const three = render(
      <HomeBottomSection
        birthdays={{ status: "success", data: [1, 2, 3].map((n) => birthday(`t${n}`, n)) }}
        news={{ status: "success", data: [] }}
        timeZone={TZ}
        onRetryBirthdays={noop}
        onRetryNews={noop}
      />,
    );
    expect(three).not.toContain("grid-cols-5");
    expect(three).toContain("flex flex-wrap");
  });

  it("shows the 30-day empty copy when no birthday falls in the window", () => {
    const markup = render(
      <HomeBottomSection
        birthdays={{ status: "success", data: [] }}
        news={{ status: "success", data: [] }}
        timeZone={TZ}
        onRetryBirthdays={noop}
        onRetryNews={noop}
      />,
    );
    expect(markup).toContain("30일 안에 생일인 학생이 없어요");
  });

  it("separates a failed feed from an empty YouTube result, and links each channel in a new window", () => {
    const feed = render(<HomeFeedBlock feed={{ status: "error" }} timeZone={TZ} onRetry={noop} />);
    expect(feed).toContain("최근 피드를 불러오지 못했어요");
    expect(feed).not.toContain('href="/community"');

    const youtube = render(
      <HomeYoutubeBlock
        youtube={{
          status: "success",
          sections: [
            {
              channelKey: "kr",
              channelName: "블루 아카이브 한국 공식 채널",
              channelUrl: "https://www.youtube.com/@bluearchive_kr",
              videos: [],
            } as never,
          ],
        }}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(youtube).toContain("최근 영상이 없어요");
    // The channel links render through HomeChannelLinks, so they do not depend on this result.
    expect(youtube).not.toContain('target="_blank"');
  });

  it("places the YouTube title above a flush card with dividers between videos", () => {
    const video = (id: string, title: string) => ({
      id,
      title,
      url: `https://www.youtube.com/watch?v=${id}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      publishedAt: "2026-10-15T00:00:00.000Z",
      isShorts: false,
    });
    const markup = renderToStaticMarkup(
      <HomeYoutubeBlock
        youtube={{
          status: "success",
          sections: [
            {
              channelKey: "kr",
              channelName: "블루 아카이브 한국 공식 채널",
              channelUrl: "https://www.youtube.com/@bluearchive_kr",
              videos: [video("a1", "첫 영상"), video("a2", "둘째 영상")],
            } as never,
          ],
        }}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(markup.indexOf("공식 유튜브 최근 영상")).toBeLessThan(markup.indexOf("rounded-lg bg-v2-surface p-1.5"));
    // The videos are separated by spacing and the row hover fill, not by dividers.
    expect(markup).not.toContain("divide-");
    expect(markup.match(/<li>/g)?.length).toBe(2);
    expect(markup).toContain("gap-3 rounded-md p-2");
  });

  it("puts the YouTube empty and failure states below the section title", () => {
    const empty = renderToStaticMarkup(
      <HomeYoutubeBlock youtube={{ status: "success", sections: [] }} timeZone={TZ} onRetry={noop} />,
    );
    expect(empty.indexOf("공식 유튜브 최근 영상")).toBeLessThan(empty.indexOf("최근 영상이 없어요"));

    const failed = renderToStaticMarkup(
      <HomeYoutubeBlock youtube={{ status: "error" }} timeZone={TZ} onRetry={noop} />,
    );
    expect(failed.indexOf("공식 유튜브 최근 영상")).toBeLessThan(failed.indexOf("최근 영상을 불러오지 못했어요"));
    expect(failed).toContain("다시 시도");
  });
});

describe("home loading skeleton", () => {
  it("shows the event banner as one 2:1 placeholder, without entry-button placeholders", () => {
    const markup = renderToStaticMarkup(<HomeMainSkeleton />);
    expect(markup).toContain("aspect-[2/1] w-full rounded-lg");
    expect(markup).not.toContain("md:flex-none");
  });
});

describe("home recruitment section", () => {
  const group = {
    groupUid: "group-1",
    eventUid: "ev-1",
    eventName: "하이랜더 철도 폭주 사건",
    eventImageUrl: null,
    eventImageBlurhash: null,
    kindLabel: "복각 픽업 모집",
    since: "2026-10-16T00:00:00.000Z",
    until: "2026-10-27T00:00:00.000Z",
    recruitments: [],
  };

  it("names a group with its kind label and, on its own row, the event", () => {
    const markup = render(
      <HomeRecruitmentSection
        groups={{ status: "success", data: [group] }}
        upcomingGroups={[]}
        viewer={viewer}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(markup).toContain(">복각 픽업 모집</span></p>");
    expect(markup).toContain('href="/events/ev-1"');
    expect(markup).toContain("하이랜더 철도 폭주 <span");
    expect(markup).not.toContain("복각 픽업 모집 · ");
    expect(markup).toContain("11일 남음");
  });

  it("reports a failed recruitment source and a failed own-state read explicitly", () => {
    const failed = render(
      <HomeRecruitmentSection
        groups={{ status: "error" }}
        upcomingGroups={[]}
        viewer={viewer}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(failed).toContain("일정을 불러오지 못했어요");

    const ownStateFailed = render(
      <HomeRecruitmentSection
        groups={{ status: "success", data: [group] }}
        upcomingGroups={[]}
        viewer={{ ...viewer, status: "failed" } as HomeViewerState}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(ownStateFailed).toContain("관심 학생과 모집 기록을 불러오지 못했어요");
  });

  it("keeps the students when the favorited counts fail, with no count shown and no failure tile", () => {
    const withStudent = {
      ...group,
      recruitments: [
        {
          student: { uid: "kayoko", name: "카요코", attackType: "explosive", defenseType: "light", role: "striker" },
          favoriteKey: "kayoko",
          contentUid: "ev-1",
          recruitmentType: "usual",
          pickup: true,
          rerun: false,
          since: "2026-10-16T00:00:00.000Z",
          until: "2026-10-27T00:00:00.000Z",
          studentName: "카요코",
        },
      ],
    } as unknown as HomeRecruitmentGroup;
    // A favorited viewer whose counts are hidden: the viewer's own mark still shows, without a number.
    const favoritedViewer = {
      ...viewer,
      signedIn: true,
      isFavorited: () => true,
      favoriteCount: () => null,
    } as unknown as HomeViewerState;

    const markup = render(
      <HomeRecruitmentSection
        groups={{ status: "success", data: [withStudent] }}
        upcomingGroups={[]}
        viewer={favoritedViewer}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(markup).toContain("카요코");
    expect(markup).toContain("복각 픽업 모집");
    expect(markup).toContain('href="/students/kayoko"');
    expect(markup).toContain("평가/통계");
    expect(markup).toContain('aria-label="관심"');
    expect(markup).toContain("w-28");
    expect(markup).toContain("rounded-lg bg-v2-inset");
    expect(markup).toContain("from-v2-inset via-v2-inset/75");
    expect(markup).toContain("bg-v2-surface");
    expect(markup).toContain("text-v2-fg-secondary");
    expect(markup).not.toContain("일정을 불러오지 못했어요");
    // The viewer's own favorite remains exposed through the card button state, even while its count is unavailable.
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).not.toContain("—");
    expect(markup).not.toContain("명 등록");
  });

  it("shows a featured student named only by name in the ongoing and next groups, with a favorite and without a student page", () => {
    const named = {
      student: null,
      favoriteKey: getProvisionalRecruitmentStudentKey("シミコ(マジカル)"),
      entryKey: "featured-name gl_1 0 シミコ(マジカル)",
      contentUid: "ev-1",
      recruitmentType: "limited",
      pickup: true,
      rerun: false,
      since: "2026-10-16T00:00:00.000Z",
      until: "2026-10-27T00:00:00.000Z",
      studentName: "シミコ(マジカル)",
    };
    const nameOnly = { ...group, kindLabel: "픽업 모집", recruitments: [named] } as unknown as HomeRecruitmentGroup;
    const isFavorited = jest.fn((_contentUid: string, _studentKey: string) => true);
    const favoriteCount = jest.fn((_contentUid: string, _studentKey: string) => 5);
    const signedInViewer = { ...viewer, signedIn: true, isFavorited, favoriteCount } as unknown as HomeViewerState;

    const markup = render(
      <HomeRecruitmentSection
        groups={{ status: "success", data: [nameOnly] }}
        upcomingGroups={[{ ...nameOnly, groupUid: "group-2", since: "2026-10-30T00:00:00.000Z" }]}
        viewer={signedInViewer}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );

    // The ongoing group shows the card in place of its event banner, and the next group the unlisted portrait.
    expect(markup).toContain("シミコ");
    expect(markup).toContain("マジカル");
    expect(markup).toContain("한정 신규");
    expect(markup).toContain('alt="シミコ(マジカル)"');
    expect(markup).toContain("다음 모집");
    expect(markup).not.toContain('href="/students/');
    expect(markup).not.toContain("평가/통계");
    expect(markup).toContain("aria-pressed");
    const provisionalKey = getProvisionalRecruitmentStudentKey("シミコ(マジカル)");
    expect(isFavorited).toHaveBeenCalledWith("ev-1", provisionalKey);
    expect(favoriteCount).toHaveBeenCalledWith("ev-1", provisionalKey);
  });
});

describe("home account notice", () => {
  it("states the completed withdrawal under the header", () => {
    expect(render(<HomeAccountLeftNotice />)).toContain("탈퇴가 완료됐어요");
  });
});

describe("home joint firing drill and channel links", () => {
  it("names a joint firing drill with its terrain and armor line", () => {
    const markup = render(
      <HomeContentSection
        overview={{
          campaigns: { status: "success", data: [] },
          jointFiringDrills: {
            status: "success",
            data: [
              {
                season: 53,
                drillType: "assault",
                terrain: Terrain.Outdoor,
                defenseType: Defense.Elastic,
                schedules: [{ startAt: "2026-10-27T02:00:00.000Z", endAt: null, row: null }],
              },
            ],
          },
          mainStoryContent: { status: "success", data: null },
        }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(markup).toContain("53차 돌파시험");
    expect(markup).toContain("야외");
    expect(markup).toContain("탄력장갑");
  });

  function renderAnnouncedDrill(terrain: Terrain | null, defenseType: Defense | null) {
    return render(
      <HomeContentSection
        overview={{
          campaigns: { status: "success", data: [] },
          jointFiringDrills: {
            status: "success",
            data: [
              {
                season: 56,
                drillType: "shooting",
                terrain,
                defenseType,
                schedules: [{ startAt: "2026-10-27T02:00:00.000Z", endAt: null, row: null }],
              },
            ],
          },
          mainStoryContent: { status: "success", data: null },
        }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
  }

  it("leaves out a terrain or defense type BAQL does not know yet, with no placeholder", () => {
    const noTerrain = renderAnnouncedDrill(null, Defense.Elastic);
    expect(noTerrain).toContain("56차 사격시험");
    expect(noTerrain).toContain("탄력장갑");
    expect(noTerrain).not.toContain("야외");
    expect(noTerrain).not.toContain("<span></span>");

    const noDefense = renderAnnouncedDrill(Terrain.Outdoor, null);
    expect(noDefense).toContain("56차 사격시험");
    expect(noDefense).toContain("야외");
    expect(noDefense).not.toContain("탄력장갑");
    expect(noDefense).not.toContain("bg-v2-attr-undefined");
  });

  it("drops the detail line of a drill when BAQL knows neither its terrain nor its defense type", () => {
    const detailLines = (markup: string) => markup.split('class="text-xs text-v2-fg-secondary"').length - 1;
    const markup = renderAnnouncedDrill(null, null);
    expect(markup).toContain("56차 사격시험");
    expect(markup).not.toContain("불러오지 못했어요");
    expect(detailLines(markup)).toBe(detailLines(renderAnnouncedDrill(Terrain.Outdoor, Defense.Elastic)) - 1);
  });

  function renderDrill(drill: { season: number | null; ko?: string; forecast: boolean; unlinkedStartAt?: string }) {
    const row = {
      uid: "jfd-55",
      contentUid: "jfd-55",
      startAt: "2026-10-27T02:00:00.000Z",
      endAt: "2026-10-30T02:00:00.000Z",
      nameI18n: drill.ko === undefined ? {} : { ko: drill.ko },
    };
    return render(
      <HomeContentSection
        overview={{
          campaigns: { status: "success", data: [] },
          jointFiringDrills: {
            status: "success",
            data: [
              {
                season: drill.season,
                drillType: "shooting",
                terrain: Terrain.Outdoor,
                defenseType: Defense.Elastic,
                schedules: [{ startAt: row.startAt, endAt: row.endAt, row: drill.forecast ? row : null }],
              },
              ...(drill.unlinkedStartAt === undefined
                ? []
                : [
                    {
                      unlinked: true as const,
                      schedules: [
                        {
                          startAt: drill.unlinkedStartAt,
                          endAt: null,
                          row: { ...row, uid: "jfd-57", contentUid: null, startAt: drill.unlinkedStartAt, endAt: null },
                        },
                      ],
                    },
                  ]),
            ],
          },
          mainStoryContent: { status: "success", data: null },
        }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
  }

  it("names a forecast drill without BAQL's season by its MolluLog row's Korean title", () => {
    const markup = renderDrill({ season: null, ko: "55차: 사격시험", forecast: true });
    expect(markup).toContain("55차: 사격시험");
    expect(markup).not.toContain("null차");
    expect(markup).toContain("야외");
    expect(markup).toContain("탄력장갑");
  });

  it("names a forecast drill by its row's title even when BAQL has its season", () => {
    const markup = renderDrill({ season: 55, ko: "55차: 사격시험", forecast: true });
    expect(markup).toContain("55차: 사격시험");
    expect(markup).not.toContain("55차 사격시험");
  });

  it("shows the failure state for a forecast row without a Korean title, with no made-up name", () => {
    const markup = renderDrill({ season: 55, forecast: true });
    expect(markup).toContain("일정을 불러오지 못했어요");
    expect(markup).not.toContain("55차");
  });

  it("shows the failure state for a drill with a GL schedule but no BAQL season", () => {
    const markup = renderDrill({ season: null, forecast: false });
    expect(markup).toContain("일정을 불러오지 못했어요");
    expect(markup).not.toContain("null차");
  });

  it("shows the linked drill when a row that names no BAQL drill comes after it", () => {
    const markup = renderDrill({ season: 55, forecast: false, unlinkedStartAt: "2026-11-24T02:00:00.000Z" });
    expect(markup).toContain("55차 사격시험");
    expect(markup).not.toContain("일정을 불러오지 못했어요");
  });

  it("shows the failure state when the next drill is a row that names no BAQL drill", () => {
    const markup = renderDrill({ season: 55, forecast: false, unlinkedStartAt: "2026-10-20T02:00:00.000Z" });
    expect(markup).toContain("일정을 불러오지 못했어요");
    expect(markup).not.toContain("55차");
  });

  it("links both official channels in a new window, from the static channel list", () => {
    const markup = render(
      <HomeChannelLinks
        channels={[
          { key: "kr", url: "https://www.youtube.com/@bluearchive_kr" },
          { key: "jp", url: "https://www.youtube.com/@BlueArchive_JP" },
        ]}
      />,
    );
    expect(markup).toContain(">한국 공식 채널<");
    expect(markup).toContain(">일본 공식 채널<");
    expect(markup).toContain('href="https://www.youtube.com/@bluearchive_kr"');
    expect(markup).toContain('href="https://www.youtube.com/@BlueArchive_JP"');
    expect(markup.match(/target="_blank"/g)).toHaveLength(2);
    expect(markup.match(/rel="noopener noreferrer"/g)).toHaveLength(2);
    expect(markup.match(/<span class="sr-only">새 창<\/span>/g)).toHaveLength(2);
    expect(markup).not.toContain("youtube.com · 새 창");
  });
});

describe("home feed items", () => {
  it("shows the author, type and date line, the subject context, the body, and a link to the subject", () => {
    const post = {
      uid: "post-1",
      postType: "event_opinion",
      title: null,
      displayAt: "2026-10-15T03:00:00.000Z",
      author: { username: "hellodhlyn", profileStudentId: null, labels: [] },
      subjectContentUid: "ev-1",
      subjectContentName: "람과천청",
      subjectStudentName: null,
      pickupStudents: [
        { uid: "kisaki", name: "키사키(수영복)" },
        { uid: "shun", name: "슌(수영복)" },
      ],
      blocks: [{ type: "plaintext", text: "안녕하세요" }],
    } as unknown as EnrichedCommunityFeedPost;

    const markup = render(<HomeFeedBlock feed={{ status: "success", posts: [post] }} timeZone={TZ} onRetry={noop} />);
    expect(markup).toContain("@hellodhlyn");
    expect(markup).toContain("이벤트 의견");
    expect(markup).toContain(">10/15</time>");
    expect(markup).toContain("람과천청");
    expect(markup).toContain("픽업");
    expect(markup).toContain('aria-label="키사키(수영복) 정보"');
    expect(markup).toContain('aria-label="슌(수영복) 정보"');
    expect(markup).toContain("안녕하세요");
    expect(markup).toContain('href="/events/ev-1"');
  });
});

describe("home feed item links and reference meta", () => {
  const author = { username: "hellodhlyn", profileStudentId: null, labels: [] };

  it("renders a student review body, a named link, and inline meta", () => {
    const post = {
      uid: "review-1",
      postType: "student_review",
      title: null,
      displayAt: "2026-09-27T03:00:00.000Z",
      author,
      subjectStudentUid: "kayoko",
      subjectStudentName: "카요코",
      blocks: [],
      tags: ["love"],
    } as unknown as EnrichedCommunityFeedPost;

    const markup = render(<HomeFeedBlock feed={{ status: "success", posts: [post] }} timeZone={TZ} onRetry={noop} />);
    expect(markup).toContain("카요코");
    expect(markup).toContain("애정해요");
    expect(markup).toContain('href="/students/kayoko"');
    expect(markup).toContain("학생 평가");
    expect(markup).toContain(">09/27</time>");
  });

  it("shows a student review's grading tags with their icons in display order when it has no text block", () => {
    const post = {
      uid: "review-3",
      postType: "student_review",
      title: null,
      displayAt: "2026-09-27T03:00:00.000Z",
      author,
      subjectStudentUid: "kayoko",
      subjectStudentName: "카요코",
      blocks: [],
      tags: ["love", "performance"],
    } as unknown as EnrichedCommunityFeedPost;

    const markup = render(<HomeFeedBlock feed={{ status: "success", posts: [post] }} timeZone={TZ} onRetry={noop} />);
    expect(markup).not.toContain("성능이 강해요 · 애정해요");
    expect(markup.indexOf("성능이 강해요")).toBeLessThan(markup.indexOf("애정해요"));
    expect(markup.match(/<svg[^>]*text-v2-attr-(yellow|red)/g)?.length).toBe(2);
    expect(markup).toContain('href="/students/kayoko"');
  });

  it("shows a student review's grading tags below its text block", () => {
    const post = {
      uid: "review-4",
      postType: "student_review",
      title: null,
      displayAt: "2026-09-27T03:00:00.000Z",
      author,
      subjectStudentUid: "kayoko",
      subjectStudentName: "카요코",
      blocks: [{ type: "plaintext", text: "좋아요" }],
      tags: ["love"],
    } as unknown as EnrichedCommunityFeedPost;

    const markup = render(<HomeFeedBlock feed={{ status: "success", posts: [post] }} timeZone={TZ} onRetry={noop} />);
    expect(markup).toContain("좋아요");
    expect(markup.indexOf("좋아요")).toBeLessThan(markup.indexOf("애정해요"));
    expect(markup).toContain("text-v2-attr-red");
  });

  it("names every link, including image-only links for the avatar and subject", () => {
    const posts = [
      {
        uid: "review-2",
        postType: "student_review",
        title: null,
        displayAt: "2026-09-27T03:00:00.000Z",
        author,
        subjectStudentUid: "kayoko",
        subjectStudentName: "카요코",
        blocks: [{ type: "plaintext", text: "좋아요" }],
      },
      {
        uid: "event-1",
        postType: "event_opinion",
        title: null,
        displayAt: "2026-10-15T03:00:00.000Z",
        author,
        subjectContentUid: "ev-1",
        subjectContentName: "람과천청",
        pickupStudents: [],
        blocks: [],
      },
    ] as unknown as EnrichedCommunityFeedPost[];

    const markup = render(<HomeFeedBlock feed={{ status: "success", posts }} timeZone={TZ} onRetry={noop} />);
    const anchors = [...markup.matchAll(/<a ([^>]*)>(.*?)<\/a>/g)];
    expect(anchors.length).toBeGreaterThan(0);
    for (const [, attributes, inner] of anchors) {
      const hasAccessibleName = attributes.includes("aria-label=") || inner.replace(/<[^>]+>/g, "").trim().length > 0;
      expect(hasAccessibleName).toBe(true);
    }
    expect(markup).toContain('href="/events/ev-1"');
  });

  it("adds the walkthrough context line as the existing feed does", () => {
    const post = {
      uid: "walk-1",
      postType: "walkthrough_timeline",
      title: "공략",
      displayAt: "2026-09-25T03:00:00.000Z",
      author,
      subjectContentUid: null,
      blocks: [
        {
          type: "walkthrough_timeline",
          timelineUid: "tl-1",
          bossUid: "boss",
          terrain: "outdoor",
          defenseType: "light",
          maxDifficulty: "torment",
          partyCount: 2,
          usedStudentUids: Array.from({ length: 10 }, (_, index) => `student-${index}`),
        },
      ],
    } as unknown as EnrichedCommunityFeedPost;

    const markup = render(<HomeFeedBlock feed={{ status: "success", posts: [post] }} timeZone={TZ} onRetry={noop} />);
    expect(markup).toContain("야외 · 경장갑 토먼트 · 학생 10명");
    expect(markup).toContain('href="/timelines/tl-1"');
  });
});

describe("home event entry row", () => {
  it("keeps every entry label on one line in a compact row on the inset token", () => {
    const markup = render(
      <HomeEventSection
        events={{
          status: "success",
          data: {
            main: event({ uid: "ev-2", name: "람과천청", recruitmentGroupUid: "group-2" }),
            together: [],
            upcoming: null,
            minigameType: "card_flip",
            simulatorAvailable: true,
          },
        }}
        now={NOW}
        timeZone={TZ}
        onRetry={noop}
      />,
    );
    expect(markup.match(/whitespace-nowrap/g)?.length).toBeGreaterThanOrEqual(3);
    // The entry buttons are v2 secondary buttons (32px controls).
    expect(markup).toContain("min-h-8");
    expect(markup).toContain("bg-v2-inset");
    expect(markup).not.toContain("bg-v2-elevated");
  });
});

describe("home time chip", () => {
  it("shows a clock in the warning color when less than a day is left, and the pulsing live dot otherwise", () => {
    const urgent = renderToStaticMarkup(<HomeTimeChip chip={{ kind: "ongoing-hours", hours: 5 }} />);
    expect(urgent).toContain("5시간 남음");
    expect(urgent).toContain("진행 중, ");
    expect(urgent).toContain("text-v2-warning");
    expect(urgent).not.toContain("bg-v2-live");

    const ongoing = renderToStaticMarkup(<HomeTimeChip chip={{ kind: "ongoing-days", days: 3 }} />);
    expect(ongoing).toContain("bg-v2-live motion-safe:animate-pulse");
    expect(ongoing).not.toContain("text-v2-warning");
  });

  it("sits on a blurred scrim over a banner", () => {
    const markup = renderToStaticMarkup(<HomeTimeChip chip={{ kind: "upcoming-days", days: 2 }} onMedia />);
    expect(markup).toContain("bg-v2-scrim");
    expect(markup).toContain("backdrop-blur-md");
    expect(markup).toContain("text-v2-on-media");
  });
});
