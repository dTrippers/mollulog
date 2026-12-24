import { describe, expect, it, jest } from "@jest/globals";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";

const mockLoaderData = jest.fn<() => unknown>();
jest.mock("react-router", () => ({
  ...jest.requireActual<typeof import("react-router")>("react-router"),
  useLoaderData: () => mockLoaderData(),
}));
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));

import StudentDetail from "~/routes/students.$id._index";
import { student } from "./student-basic-info-fixture";

// The first render without effects, which is all a crawler's document has.
function markup(crawlerStatistics: unknown[] | null) {
  mockLoaderData.mockReturnValue({
    student: { ...student, catalog: null, releaseAt: null },
    studentCatalog: null,
    recruitments: [],
    tagCounts: [],
    allGradings: [],
    currentUser: null,
    allRaids: [],
    myStudentState: null,
    myRelationshipLevels: {},
    relationshipStories: null,
    relationshipStoriesStatus: "available",
    initialWriteMode: "legacy",
    publishedSummary: null,
    knowledgeEntries: [],
    knowledgeLookupStatus: "available",
    crawlerStatistics,
  });
  return renderToStaticMarkup(
    <MemoryRouter>
      <StudentDetail />
    </MemoryRouter>,
  );
}

describe("역대 편성 통계 in the first render", () => {
  it("waits for the browser's read for a visitor", () => {
    expect(markup(null)).toContain("불러오는 중");
  });

  it("shows the statistics a crawler's document carries", () => {
    expect(markup([])).not.toContain("불러오는 중");
  });
});
