import type { ActionFunctionArgs } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { parseSiteAddress } from "~/lib/site-language";
import { messages } from "~/messages/comments/opinion-errors";
import { updateSensei } from "~/models/sensei";

type RecruitmentOpinionSettingResponse = { ok: true; hideRecruitmentOpinions: boolean } | { ok: false; error: string };

export async function action({ request, context }: ActionFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const text = messages[parseSiteAddress(new URL(request.url).pathname).language];
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) {
    return Response.json({ ok: false, error: text.signinRequired } satisfies RecruitmentOpinionSettingResponse, {
      status: 401,
    });
  }

  let submitted: unknown;
  try {
    submitted = await request.json();
  } catch {
    return Response.json({ ok: false, error: text.badRequest } satisfies RecruitmentOpinionSettingResponse, {
      status: 400,
    });
  }

  const value =
    submitted && typeof submitted === "object" && "hideRecruitmentOpinions" in submitted
      ? (submitted as { hideRecruitmentOpinions?: unknown }).hideRecruitmentOpinions
      : undefined;
  if (typeof value !== "boolean") {
    return Response.json({ ok: false, error: text.invalidValue } satisfies RecruitmentOpinionSettingResponse, {
      status: 400,
    });
  }

  try {
    const result = await updateSensei(env, sensei.id, { hideRecruitmentOpinions: value }, { ctx });
    if (result.error) {
      return Response.json({ ok: false, error: text.saveFailed } satisfies RecruitmentOpinionSettingResponse, {
        status: 500,
      });
    }
    // Readers resolve the setting from PostgreSQL, so the session copy is left as is.
    return Response.json({ ok: true, hideRecruitmentOpinions: value } satisfies RecruitmentOpinionSettingResponse);
  } catch {
    return Response.json({ ok: false, error: text.saveFailed } satisfies RecruitmentOpinionSettingResponse, {
      status: 500,
    });
  }
}
