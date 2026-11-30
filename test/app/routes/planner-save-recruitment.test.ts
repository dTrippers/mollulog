import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { saveIntegratedPlannerRecruitmentPlan } from "~/models/integrated-planner";
import { action } from "~/routes/planner";
import { getPyroxenePlannerContents } from "~/views/pyroxene";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/models/integrated-planner", () => ({ saveIntegratedPlannerRecruitmentPlan: jest.fn() }));
jest.mock("~/views/integrated-planner", () => ({ getIntegratedPlannerData: jest.fn() }));
jest.mock("~/views/pyroxene", () => ({ getPyroxenePlannerContents: jest.fn() }));

const env = {} as Env;
const ctx = {} as ExecutionContext;

function event(uid: string, recruitmentGroupUid: string | null, studentUids: string[]) {
  return {
    kind: "event",
    uid,
    recruitmentGroupUid,
    recruitments: studentUids.map((studentUid) => ({ student: { uid: studentUid } })),
  };
}

async function save(eventUid: string, studentUids: string[]) {
  const body = new FormData();
  body.set("intent", "save-recruitment");
  body.set("eventUid", eventUid);
  for (const studentUid of studentUids) body.append("studentUid", studentUid);
  const result = (await action({
    request: new Request("https://mollulog.test/planner", { method: "POST", body }),
    context: { cloudflare: { env, ctx } },
  } as never)) as { data: { success: boolean; error?: string }; init: { status?: number } | null };
  return { status: result.init?.status ?? 200, ...result.data };
}

describe("planner save-recruitment", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getActiveSensei).mockResolvedValue({ id: 1 } as never);
  });

  it("saves a plan for a forecast period's featured student on a page without a BAQL group", async () => {
    jest.mocked(getPyroxenePlannerContents).mockResolvedValue([event("art-on-strings", null, ["10146"])] as never);

    await expect(save("art-on-strings", ["10146"])).resolves.toMatchObject({ status: 200, success: true });
    expect(saveIntegratedPlannerRecruitmentPlan).toHaveBeenCalledWith(env, 1, "art-on-strings", ["10146"], ctx);
  });

  it("rejects a page with neither a BAQL group nor a recruitment", async () => {
    jest.mocked(getPyroxenePlannerContents).mockResolvedValue([event("plain-event", null, [])] as never);

    await expect(save("plain-event", [])).resolves.toMatchObject({ status: 404, success: false });
    expect(saveIntegratedPlannerRecruitmentPlan).not.toHaveBeenCalled();
  });

  it("keeps a page whose shared BAQL group is surfaced on the merged entry", async () => {
    jest.mocked(getPyroxenePlannerContents).mockResolvedValue([event("event-a", "group-1", [])] as never);

    await expect(save("event-a", [])).resolves.toMatchObject({ status: 200, success: true });
  });
});
