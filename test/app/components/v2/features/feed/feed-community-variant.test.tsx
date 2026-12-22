/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { FeedPost, FeedPostGroup, type FeedPostItem } from "~/components/v2/features/feed/FeedPost";
import { InfiniteFeed } from "~/components/v2/features/feed/InfiniteFeed";
import { stubCoarsePointer } from "../comments/pointer-media-stub";

class NoopIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
Object.defineProperty(globalThis, "IntersectionObserver", { value: NoopIntersectionObserver, configurable: true });

const NOW = "2026-12-20T12:00:00.000Z";

// jsdom has no Fetch API, and the layout polyfill's Request keeps no body. A json submission's body is what these tests
// read, so this Request keeps the body and answers json().
class BodyRequest {
  readonly url: string;
  readonly method: string;
  readonly signal: AbortSignal | undefined;
  private readonly rawBody: unknown;
  constructor(input: string, init?: { method?: string; signal?: AbortSignal; body?: unknown }) {
    this.url = input;
    this.method = init?.method ?? "GET";
    this.signal = init?.signal;
    this.rawBody = init?.body;
  }
  async json() {
    return JSON.parse(String(this.rawBody));
  }
}
Object.assign(globalThis, { Request: BodyRequest });

function comment(uid: string, username: string, body: string, createdAt: string) {
  return {
    uid,
    body,
    visibility: "public",
    createdAt,
    sensei: { me: false, username, profileStudentId: null },
    subcomments: [],
  };
}

function post(uid: string, overrides: Record<string, unknown> = {}): FeedPostItem {
  return {
    uid,
    postType: "event_opinion",
    origin: "user",
    title: null,
    visibility: "public",
    pinned: false,
    subjectStudentUid: null,
    subjectContentUid: null,
    subjectContentType: null,
    subjectRaidType: null,
    subjectSeasonIndex: null,
    blocks: [{ type: "markdown", text: `본문 ${uid}`, html: `<p>본문 ${uid}</p>` }],
    sourceName: null,
    sourceUrl: null,
    sourceMetadata: {},
    displayAt: "2026-12-20T03:00:00.000Z",
    createdAt: "2026-12-20T03:00:00.000Z",
    updatedAt: "2026-12-20T03:00:00.000Z",
    author: { id: 1, username: "arona", profileStudentId: null },
    liked: false,
    likeCount: 0,
    comments: [],
    subjectStudentName: null,
    subjectContentName: null,
    tags: [],
    pickupStudents: [],
    recruitmentStats: null,
    likeTarget: { uid, action: `/api/community/posts/${uid}/likes` },
    ...overrides,
  } as unknown as FeedPostItem;
}

function renderWithRoutes(element: React.ReactElement, routes: { path: string; action: () => unknown }[] = []) {
  const Stub = createRoutesStub([
    { path: "/", Component: () => element },
    ...routes.map((route) => ({ path: route.path, action: route.action as never })),
  ]);
  return render(<Stub initialEntries={["/"]} />);
}

describe("FeedPostGroup", () => {
  beforeEach(() => {
    stubCoarsePointer(false);
    // jsdom does not draw, so it has no scrollIntoView, which the composer calls when it takes focus.
    Element.prototype.scrollIntoView = () => undefined;
  });

  it("names the author once for a run of posts and reads the time as an age", async () => {
    renderWithRoutes(
      <FeedPostGroup posts={[post("p1"), post("p2")]} signedIn={false} studentsByUid={{}} now={NOW} />,
    );
    await screen.findByText("본문 p1");
    expect(screen.getAllByText("@arona").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("9시간 전")).toBeTruthy();
    expect(screen.getByText("본문 p2")).toBeTruthy();
  });

  it("shows zero as the comment and like count", async () => {
    renderWithRoutes(<FeedPostGroup posts={[post("p1")]} signedIn={false} studentsByUid={{}} now={NOW} />);
    expect((await screen.findByRole("button", { name: "댓글 0개" })).textContent).toBe("0");
    expect(screen.getByRole("button", { name: "좋아요 0개" }).textContent).toBe("0");
  });

  it("previews the latest two comments with a link to all of them", async () => {
    const comments = [
      comment("c1", "a", "첫째", "2026-12-20T04:00:00.000Z"),
      comment("c2", "b", "둘째", "2026-12-20T05:00:00.000Z"),
      comment("c3", "c", "셋째", "2026-12-20T06:00:00.000Z"),
    ];
    renderWithRoutes(
      <FeedPostGroup posts={[post("p1", { comments })]} signedIn={false} studentsByUid={{}} now={NOW} />,
    );
    await screen.findByText("본문 p1");
    expect(screen.queryByText("첫째")).toBeNull();
    expect(screen.getByText("둘째")).toBeTruthy();
    expect(screen.getByText("셋째")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "댓글 3개 모두 보기" }));
    expect(await screen.findByText("첫째")).toBeTruthy();
  });

  it("keeps the typed comment and says so when it could not be saved", async () => {
    renderWithRoutes(<FeedPostGroup posts={[post("p1")]} signedIn studentsByUid={{}} now={NOW} />, [
      {
        path: "/api/community/posts/p1/comments",
        action: () => ({ kind: "communityEngagementFailed", targetUid: "p1" }),
      },
    ]);
    fireEvent.click(await screen.findByRole("button", { name: "댓글 0개" }));
    const box = (await screen.findByRole("textbox", { name: "댓글 작성" })) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "남겨둘 말" } });
    fireEvent.click(screen.getByRole("button", { name: "댓글 등록" }));
    expect(await screen.findByText("댓글을 반영하지 못했어요.")).toBeTruthy();
    await waitFor(() => expect((screen.getByRole("textbox", { name: "댓글 작성" }) as HTMLTextAreaElement).value).toBe("남겨둘 말"));
  });

  it("says so when a like could not be saved", async () => {
    renderWithRoutes(<FeedPostGroup posts={[post("p1")]} signedIn studentsByUid={{}} now={NOW} />, [
      { path: "/api/community/posts/p1/likes", action: () => ({ kind: "communityEngagementFailed", targetUid: "p1" }) },
    ]);
    fireEvent.click(await screen.findByRole("button", { name: "좋아요 0개" }));
    expect(await screen.findByText("좋아요를 반영하지 못했어요.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "좋아요 0개" })).toBeTruthy();
  });
});

describe("InfiniteFeed as the community feed", () => {
  const base = {
    page: 1,
    totalPages: 1,
    signedIn: false,
    studentsByUid: {},
    resetKey: "/community",
    getPageUrl: () => "/",
    variant: "feed" as const,
    now: NOW,
  };

  it("groups consecutive posts of one author into one group", async () => {
    renderWithRoutes(
      <InfiniteFeed
        {...base}
        posts={[post("p1"), post("p2"), post("p3", { author: { id: 2, username: "plana", profileStudentId: null } })]}
        failed={false}
        emptyText="비어 있음"
      />,
    );
    await screen.findByText("본문 p1");
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });

  it("shows its own failure with a retry, never the empty text, when the first page failed", async () => {
    renderWithRoutes(
      <InfiniteFeed {...base} posts={[]} failed emptyText="아직 표시할 피드 컨텐츠가 없어요" failedText="피드를 불러오지 못했어요." />,
    );
    expect(await screen.findByText("피드를 불러오지 못했어요.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeTruthy();
    expect(screen.queryByText("아직 표시할 피드 컨텐츠가 없어요")).toBeNull();
  });

  it("shows the empty text when there are no posts", async () => {
    renderWithRoutes(<InfiniteFeed {...base} posts={[]} failed={false} emptyText="표시할 피드 컨텐츠가 없어요" />);
    expect(await screen.findByText("표시할 피드 컨텐츠가 없어요")).toBeTruthy();
  });

  it("leaves the profile's posts ungrouped and its times as dates", async () => {
    renderWithRoutes(
      <InfiniteFeed
        {...base}
        variant="profile"
        now={undefined}
        posts={[post("p1"), post("p2")]}
        failed={false}
        emptyText="비어 있음"
      />,
    );
    await screen.findByText("본문 p1");
    expect(screen.queryByText("9시간 전")).toBeNull();
    expect(within(document.body).getAllByRole("article").length).toBe(2);
  });

  it("calls the entries of a feed post's comments 댓글, never 의견", async () => {
    const mine = { ...comment("c1", "arona", "내 댓글", "2026-12-20T05:00:00.000Z"), pinned: false };
    mine.sensei.me = true;
    renderWithRoutes(
      <FeedPostGroup posts={[post("p1", { comments: [mine] })]} signedIn studentsByUid={{}} now={NOW} />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "댓글 1개" }));
    await screen.findByRole("textbox", { name: "댓글 작성" });
    expect(screen.getAllByRole("button", { name: "댓글 수정" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "댓글 삭제" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "댓글 메뉴" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /의견/ })).toBeNull();
  });

  const publicComment = () => ({ ...privateComment(), visibility: "public" });
  const privateComment = () => {
    const mine = comment("c1", "arona", "나만 볼 댓글", "2026-12-20T05:00:00.000Z");
    mine.sensei.me = true;
    return { ...mine, visibility: "private", pinned: false };
  };

  it("keeps the visibility chosen for a failed edit when the editor opens again, on the profile", async () => {
    const calls: unknown[] = [];
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => (
          <FeedPost post={post("p1", { comments: [publicComment()] })} signedIn studentsByUid={{}} />
        ),
      },
      {
        path: "/api/community/posts/p1/comments",
        action: async ({ request }: { request: Request }) => {
          calls.push(await request.json());
          return { kind: "communityEngagementFailed", targetUid: "p1" };
        },
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    fireEvent.click(await screen.findByRole("button", { name: "댓글 1개" }));
    fireEvent.click((await screen.findAllByRole("button", { name: "댓글 수정" }))[0]);
    // The profile's editor keeps its visibility control, as before. A public comment is made private in the edit.
    fireEvent.click(screen.getByRole("button", { name: "공개 범위: 전체 공개" }));
    fireEvent.change(screen.getByRole("textbox", { name: "댓글 수정" }), { target: { value: "고친 댓글" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(await screen.findByText("댓글을 반영하지 못했어요.")).toBeTruthy();
    expect(calls).toEqual([expect.objectContaining({ action: "update", visibility: "private" })]);
    // The reopened editor still says private, and a second save sends private again.
    expect(screen.getByRole("button", { name: "공개 범위: 나만 보기" })).toBeTruthy();
    expect((screen.getByRole("textbox", { name: "댓글 수정" }) as HTMLTextAreaElement).value).toBe("고친 댓글");
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toEqual(expect.objectContaining({ action: "update", visibility: "private" }));
  });

  it("offers no visibility control on /community, for writing or editing, and keeps the comment's own", async () => {
    const calls: unknown[] = [];
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => (
          <FeedPostGroup posts={[post("p1", { comments: [privateComment()] })]} signedIn studentsByUid={{}} now={NOW} />
        ),
      },
      {
        path: "/api/community/posts/p1/comments",
        action: async ({ request }: { request: Request }) => {
          calls.push(await request.json());
          return { kind: "communityEngagementFailed", targetUid: "p1" };
        },
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    fireEvent.click(await screen.findByRole("button", { name: "댓글 1개" }));
    expect(screen.queryByRole("button", { name: /공개 범위/ })).toBeNull();
    fireEvent.click((await screen.findAllByRole("button", { name: "댓글 수정" }))[0]);
    expect(screen.queryByRole("button", { name: /공개 범위/ })).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "댓글 수정" }), { target: { value: "고친 댓글" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    // A private comment stays private when it is edited without the control.
    expect(calls[0]).toEqual(expect.objectContaining({ action: "update", visibility: "private" }));
  });
});
