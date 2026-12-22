import { type ActionFunctionArgs, data } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { normalizeCardGamePlan } from "~/domain/planner-state";
import { cardGameLocale } from "~/locales/ko";
import { saveCardGamePlan } from "~/models/planner-state";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Saves the signed-in Sensei's card game plan for one shop state. The browser keeps the plan of a signed-out visitor.
export async function action({ context, request }: ActionFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const t = cardGameLocale.save;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) return data({ success: false, error: t.loginRequired }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return data({ success: false, error: t.unreadableInput }, { status: 400 });
  }
  if (!isRecord(body) || typeof body.shopStateUid !== "string" || !body.shopStateUid.trim()) {
    return data({ success: false, error: t.invalidInput }, { status: 400 });
  }
  const plan = normalizeCardGamePlan(body.plan);
  if (!plan || plan.editedAt === undefined) return data({ success: false, error: t.invalidInput }, { status: 400 });
  try {
    return data({ success: true, plan: await saveCardGamePlan(env, sensei.id, body.shopStateUid, plan, { ctx }) });
  } catch {
    return data({ success: false, error: t.failed }, { status: 500 });
  }
}
