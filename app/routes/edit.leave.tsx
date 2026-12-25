import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, Form, redirect, useActionData, useNavigation } from "react-router";
import {
  getActiveSensei,
  getAuthenticator,
  sessionCookieScope,
  sessionStorage,
  sessionValidationStorage,
} from "~/auth/authenticator.server";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { createAnalyticsEventsCookie } from "~/lib/analytics-redirect.server";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { leaveAccount } from "~/models/account-security";
import { getSenseiById } from "~/models/sensei";
import AccountLeaveNotice from "./edit.leave._components/AccountLeaveNotice";

const messages = defineMessages({
  ko: {
    title: "회원 탈퇴",
    back: "프로필 관리",
    failed: "탈퇴 처리에 실패했어요. 잠시 후 다시 시도해주세요.",
    submit: "회원 탈퇴",
    submitting: "탈퇴 처리 중...",
  },
  en: {
    title: "Delete Account",
    back: "Edit Profile",
    failed: "Couldn't delete your account. Please try again in a moment.",
    submit: "Delete account",
    submitting: "Deleting account...",
  },
});

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${messages[language].title} | ${SITE_NAMES[language]}` }];
};

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) return redirect("/unauthorized");

  const latestSensei = await getSenseiById(env, sensei.id, { ctx });
  if (!latestSensei?.active) return redirect("/unauthorized");

  return null;
};

type ActionData = {
  error?: {
    form?: string;
  };
};

export const action = async ({ context, request }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) return redirect("/unauthorized");

  const logger = getLogger(env, ctx, { route: "edit.leave.action" });
  let result: Awaited<ReturnType<typeof leaveAccount>>;
  try {
    result = await leaveAccount(env, { userId: sensei.id }, { ctx });
  } catch (error) {
    logger.error("Account leave failed", error, { userId: sensei.id });
    const { failed } = messages[parseSiteAddress(new URL(request.url).pathname).language];
    return data<ActionData>({ error: { form: failed } }, { status: 500 });
  }

  if (result.status === "inactive" || result.status === "not_found") {
    return redirect("/unauthorized");
  }

  try {
    const leaseStorage = sessionValidationStorage(env);
    const leaseSession = await leaseStorage.getSession(request.headers.get("Cookie"));
    const headers = new Headers();
    headers.append("Set-Cookie", await leaseStorage.destroySession(leaseSession));
    headers.append("Set-Cookie", createAnalyticsEventsCookie(request.url, [{ eventName: "account_deleted" }]));
    return await getAuthenticator(env, ctx).logout(request, {
      redirectTo: "/?account=left",
      headers,
    });
  } catch (error) {
    if (error instanceof Response) return error;
    logger.error("Account leave logout failed", error, { userId: sensei.id });
    try {
      const authStorage = sessionStorage(env);
      const leaseStorage = sessionValidationStorage(env);
      const cookie = request.headers.get("Cookie");
      const [session, leaseSession] = await Promise.all([
        authStorage.getSession(cookie),
        leaseStorage.getSession(cookie),
      ]);
      const headers = new Headers();
      headers.append("Set-Cookie", await authStorage.destroySession(session));
      headers.append("Set-Cookie", await leaseStorage.destroySession(leaseSession));
      headers.append("Set-Cookie", createAnalyticsEventsCookie(request.url, [{ eventName: "account_deleted" }]));
      return redirect("/?account=left", { headers });
    } catch (cleanupError) {
      logger.error("Account leave session cleanup failed", cleanupError, { userId: sensei.id });
      const headers = new Headers({
        "Cache-Control": "no-store",
        Location: "/?account=left",
      });
      const { sessionName, validationName, domain } = sessionCookieScope(env);
      const attributes = `Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax${domain ? `; Domain=${domain}` : ""}`;
      headers.append("Set-Cookie", `${sessionName}=; ${attributes}`);
      headers.append("Set-Cookie", `${validationName}=; ${attributes}`);
      headers.append("Set-Cookie", createAnalyticsEventsCookie(request.url, [{ eventName: "account_deleted" }]));
      return new Response(null, {
        status: 302,
        headers,
      });
    }
  }
};

export default function LeaveAccount() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const text = messages[useSiteLanguage()];

  return (
    <V2Page width="reading">
      <PageHeader title={text.title} back={{ title: text.back, to: "/edit" }} />
      <PageMain>
        <section className="space-y-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p">
          <AccountLeaveNotice />
          <Form method="post" className="space-y-v2-group-gap">
            {actionData?.error?.form ? <StatusNotice tone="danger">{actionData.error.form}</StatusNotice> : null}
            <div className="flex justify-end">
              <Button type="submit" variant="danger" disabled={isSubmitting}>
                {isSubmitting ? text.submitting : text.submit}
              </Button>
            </div>
          </Form>
        </section>
      </PageMain>
    </V2Page>
  );
}
