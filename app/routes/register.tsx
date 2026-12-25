import { useEffect, useRef } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { Form, redirect, redirectDocument, useActionData, useLoaderData, useNavigation } from "react-router";
import {
  getActiveSensei,
  getAuthenticator,
  getPendingSenseiRegistrationUid,
  pendingSenseiRegistrationSessionKey,
  redirectTo,
  sessionStorage,
} from "~/auth/authenticator.server";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { StudentSelect } from "~/components/v2/features/students/StudentSelect";
import { Button } from "~/components/v2/primitives/Button";
import { FormField } from "~/components/v2/primitives/FormField";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { TextArea } from "~/components/v2/primitives/TextArea";
import { TextInput } from "~/components/v2/primitives/TextInput";
import { createSenseiWithAuthIdentity, getSenseiByAuthIdentity } from "~/models/auth-identity";
import { deletePendingSenseiRegistration, getPendingSenseiRegistration } from "~/models/pending-sensei-registration";
import { getSenseiById, getSenseiByUsername } from "~/models/sensei";
import { getAllStudents } from "~/models/student";
import { rememberPendingAuthEvent } from "~/lib/google-analytics-events.client";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { DEFAULT_SITE_LANGUAGE, parseSiteAddress } from "~/lib/site-language";

export const meta: MetaFunction = () => [{ title: "선생님 등록 | 몰루로그" }];

type ActionData = {
  error?: {
    form?: string;
    username?: string;
    friendCode?: string;
    bio?: string;
  };
  values?: {
    username: string;
    profileStudentId: string | null;
    friendCode: string | null;
    bio: string | null;
  };
};

const takenUsernameMessage = "이미 사용 중인 닉네임이에요.";

// Registration of the signed-in account.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

// Registration runs under the Korean basename. A sign-in that started on another language's page returns there with a
// document load, because the router in the browser only knows its own basename.
function redirectAfterSignIn(address: string, init?: ResponseInit) {
  const { language } = parseSiteAddress(address);
  return language === DEFAULT_SITE_LANGUAGE ? redirect(address, init) : redirectDocument(address, init);
}

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (sensei) {
    const latestSensei = await getSenseiById(env, sensei.id, { ctx });
    return redirectAfterSignIn(redirectTo(request) ?? `/@${latestSensei?.username ?? sensei.username}`);
  }

  const pendingUid = await getPendingSenseiRegistrationUid(env, request);
  const pendingRegistration = pendingUid ? await getPendingSenseiRegistration(env, pendingUid, { ctx }) : null;
  if (!pendingRegistration) {
    return redirect("/unauthorized");
  }

  const linkedSensei =
    pendingRegistration.provider === "discord"
      ? null
      : await getSenseiByAuthIdentity(env, pendingRegistration.provider, pendingRegistration.providerUserId, { ctx });

  return {
    authEvent: linkedSensei ? ("login" as const) : ("sign_up" as const),
    authMethod: pendingRegistration.provider,
    allStudents: (await getAllStudents(env, true))
      .map((student) => ({
        uid: student.uid,
        name: student.name,
        altNames: student.altNames,
        order: student.order,
      }))
      .sort((a, b) => a.order - b.order),
  };
};

export const action = async ({ request, context }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const authenticator = getAuthenticator(env, ctx);
  const sensei = await getActiveSensei(env, request, ctx);
  if (sensei) {
    const latestSensei = await getSenseiById(env, sensei.id, { ctx });
    return redirectAfterSignIn(redirectTo(request) ?? `/@${latestSensei?.username ?? sensei.username}`);
  }

  const pendingUid = await getPendingSenseiRegistrationUid(env, request);
  const pendingRegistration = pendingUid ? await getPendingSenseiRegistration(env, pendingUid, { ctx }) : null;
  if (!pendingRegistration) {
    return redirect("/unauthorized");
  }

  const formData = await request.formData();
  // Spaces around a value come from copying it, so they are not part of it. An absent field stays null, and an empty
  // one stays an empty string, as it was saved before.
  const getTrimmedOrNull = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value.trim() : null;
  };
  const username = getTrimmedOrNull("username") ?? "";
  const bio = getTrimmedOrNull("bio");
  const profileStudentId = formData.get("profileStudentId") as string | null;
  const friendCode = getTrimmedOrNull("friendCode")?.toUpperCase() ?? null;
  const values = {
    username,
    profileStudentId,
    friendCode,
    bio,
  };

  if (!/^[a-zA-Z0-9_]{4,20}$/.test(username)) {
    return {
      error: { username: "4~20글자의 영숫자 및 _ 기호만 사용할 수 있어요." },
      values,
    } satisfies ActionData;
  }

  const existingSensei = await getSenseiByUsername(env, username, { ctx });
  if (existingSensei) {
    return { error: { username: takenUsernameMessage }, values } satisfies ActionData;
  }
  if (bio && bio.length > 100) {
    return { error: { bio: "100글자 이하로 작성해주세요." }, values } satisfies ActionData;
  }
  if (friendCode && !/^[A-Z]{8}$/.test(friendCode)) {
    return {
      error: { friendCode: "친구 코드는 알파벳 8글자예요." },
      values,
    } satisfies ActionData;
  }

  if (pendingRegistration.provider !== "discord") {
    const linkedSensei = await getSenseiByAuthIdentity(
      env,
      pendingRegistration.provider,
      pendingRegistration.providerUserId,
      { ctx },
    );
    if (linkedSensei) {
      await deletePendingSenseiRegistration(env, pendingRegistration.uid, { ctx });

      const { getSession, commitSession } = sessionStorage(env);
      const session = await getSession(request.headers.get("cookie"));
      session.set(authenticator.sessionKey, linkedSensei);
      session.unset(pendingSenseiRegistrationSessionKey);
      return redirectAfterSignIn(redirectTo(request) ?? `/@${linkedSensei.username}`, {
        headers: {
          "Set-Cookie": await commitSession(session),
        },
      });
    }
  }

  const createResult = await createSenseiWithAuthIdentity(
    env,
    values,
    pendingRegistration.provider,
    pendingRegistration.providerUserId,
    { ctx },
  );
  if (createResult.error || !createResult.sensei) {
    return { error: createResult.error ?? { form: "선생님 등록에 실패했어요." }, values } satisfies ActionData;
  }

  await deletePendingSenseiRegistration(env, pendingRegistration.uid, { ctx });

  const { getSession, commitSession } = sessionStorage(env);
  const session = await getSession(request.headers.get("cookie"));
  session.set(authenticator.sessionKey, createResult.sensei);
  session.unset(pendingSenseiRegistrationSessionKey);
  return redirectAfterSignIn(redirectTo(request) ?? `/@${createResult.sensei.username}`, {
    headers: {
      "Set-Cookie": await commitSession(session),
    },
  });
};

// The fields in screen order, so the first one with an error takes the focus.
const focusableErrorFields = ["username", "friendCode", "bio"] as const;

export default function Register() {
  const { allStudents, authEvent, authMethod } = useLoaderData<typeof loader>();
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const formRef = useRef<HTMLFormElement>(null);
  const error = actionData?.error;
  const values = actionData?.values;

  useEffect(() => {
    if (authMethod === "google" || authMethod === "github" || authMethod === "discord") {
      rememberPendingAuthEvent(authEvent, authMethod);
    }
  }, [authEvent, authMethod]);

  // Every result of the action is a new object, so a second failure with the same text moves the focus again.
  useEffect(() => {
    if (!actionData?.error) return;
    const field = focusableErrorFields.find((key) => actionData.error?.[key]);
    if (!field) {
      // A failure of the registration itself has no field to focus. Its notice sits above the button, so bring it into view.
      formRef.current?.querySelector('[role="alert"]')?.scrollIntoView?.({ block: "nearest" });
      return;
    }
    formRef.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
  }, [actionData]);

  return (
    <V2Page width="reading">
      <PageHeader title="선생님 등록" description="프로필 정보는 다른 사람에게 표시돼요" />
      <PageMain>
        <Form ref={formRef} method="post" className="flex flex-col gap-v2-group-gap">
          <FormField label="닉네임" required hint="4~20글자의 영숫자 및 _ 기호" error={error?.username}>
            {(control) => (
              <TextInput
                {...control}
                name="username"
                defaultValue={values?.username}
                placeholder="닉네임 입력"
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </FormField>
          <FormField label="프로필 학생">
            {(control) => (
              <StudentSelect
                {...control}
                name="profileStudentId"
                students={allStudents}
                defaultValue={values?.profileStudentId}
                placeholder="프로필 학생 선택"
              />
            )}
          </FormField>
          <FormField label="친구 코드" hint="8자리 영문자" error={error?.friendCode}>
            {(control) => (
              <TextInput
                {...control}
                name="friendCode"
                defaultValue={values?.friendCode ?? undefined}
                placeholder="[소셜] > [친구] > [ID 카드]에서 확인"
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </FormField>
          <FormField label="자기소개" hint="100글자까지" error={error?.bio}>
            {(control) => (
              <TextArea {...control} name="bio" defaultValue={values?.bio ?? undefined} placeholder="자기소개 입력" />
            )}
          </FormField>

          {error?.form ? <StatusNotice tone="danger">{error.form}</StatusNotice> : null}
          <div className="flex sm:justify-end">
            <Button type="submit" variant="primary" disabled={isSubmitting} className="w-full sm:w-auto">
              {isSubmitting ? "등록 중..." : "선생님 등록하기"}
            </Button>
          </div>
        </Form>
      </PageMain>
    </V2Page>
  );
}
