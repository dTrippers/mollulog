import { type ActionFunctionArgs, data } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { normalizeEventLocationPlan } from "~/domain/planner-state";
import { eventLocationLocale } from "~/locales/ko";
import { saveEventLocationPlan } from "~/models/planner-state";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Saves the signed-in Sensei's event location plan for one shop state. The browser keeps the plan of a signed-out visitor.
export async function action({ context, request }: ActionFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const t = eventLocationLocale.save;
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
  const plan = normalizeEventLocationPlan(body.plan);
  if (!plan || plan.editedAt === undefined) return data({ success: false, error: t.invalidInput }, { status: 400 });
  try {
    return data({ success: true, plan: await saveEventLocationPlan(env, sensei.id, body.shopStateUid, plan, { ctx }) });
  } catch {
    return data({ success: false, error: t.failed }, { status: 500 });
  }
}
