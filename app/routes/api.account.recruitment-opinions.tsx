import type { ActionFunctionArgs } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { defineMessages } from "~/lib/messages";
import { parseSiteAddress } from "~/lib/site-language";
import { updateSensei } from "~/models/sensei";

type RecruitmentOpinionSettingResponse = { ok: true; hideRecruitmentOpinions: boolean } | { ok: false; error: string };

// The setting is saved from the page of either language, and the failure is shown on it.
const messages = defineMessages({
  ko: {
    signinRequired: "로그인이 필요해요.",
    badRequest: "잘못된 요청이에요.",
    invalidValue: "설정 값이 올바르지 않아요.",
    saveFailed: "설정을 저장하지 못했어요.",
  },
  en: {
    signinRequired: "Please sign in.",
    badRequest: "That request wasn't valid.",
    invalidValue: "The setting value isn't valid.",
    saveFailed: "Couldn't save the setting.",
  },
});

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
