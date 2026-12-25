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
import { StudentSelect } from "~/components/v2/features/students/StudentSelect";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { Button } from "~/components/v2/primitives/Button";
import { FormField } from "~/components/v2/primitives/FormField";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { TextArea } from "~/components/v2/primitives/TextArea";
import { TextInput } from "~/components/v2/primitives/TextInput";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { rememberPendingAuthEvent } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { DEFAULT_SITE_LANGUAGE, localizedPath, parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { createSenseiWithAuthIdentity, getSenseiByAuthIdentity } from "~/models/auth-identity";
import { deletePendingSenseiRegistration, getPendingSenseiRegistration } from "~/models/pending-sensei-registration";
import { getProfileStudents } from "~/models/profile-students";
import { getSenseiById, getSenseiByUsername } from "~/models/sensei";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

const messages = defineMessages({
  ko: {
    title: "선생님 등록",
    description: "프로필 정보는 다른 사람에게 표시돼요",
    username: "닉네임",
    usernameHint: "4~20글자의 영숫자 및 _ 기호",
    usernamePlaceholder: "닉네임 입력",
    profileStudent: "프로필 학생",
    profileStudentPlaceholder: "프로필 학생 선택",
    friendCode: "친구 코드",
    friendCodeHint: "8자리 영문자",
    friendCodePlaceholder: "[소셜] > [친구] > [ID 카드]에서 확인",
    bio: "자기소개",
    bioHint: "100글자까지",
    bioPlaceholder: "자기소개 입력",
    submit: "선생님 등록하기",
    submitting: "등록 중...",
    invalidUsername: "4~20글자의 영숫자 및 _ 기호만 사용할 수 있어요.",
    takenUsername: "이미 사용 중인 닉네임이에요.",
    longBio: "100글자 이하로 작성해주세요.",
    invalidFriendCode: "친구 코드는 알파벳 8글자예요.",
    failed: "선생님 등록에 실패했어요.",
    linkedAccount: "이미 다른 계정에 연결된 로그인 계정이에요.",
    unavailableDiscord: "이미 연결된 Discord 계정이 있거나 사용할 수 없는 Discord 계정이에요.",
  },
  en: {
    title: "Sensei Registration",
    description: "Other people can see your profile information.",
    username: "Username",
    usernameHint: "4–20 letters, numbers, or underscores",
    usernamePlaceholder: "Enter a username",
    profileStudent: "Profile Student",
    profileStudentPlaceholder: "Select a profile student",
    friendCode: "Friend Code",
    friendCodeHint: "8 letters",
    friendCodePlaceholder: "Find it on your in-game ID Card",
    bio: "Bio",
    bioHint: "Up to 100 characters",
    bioPlaceholder: "Tell others about yourself",
    submit: "Register",
    submitting: "Registering...",
    invalidUsername: "Use 4–20 letters, numbers, or underscores.",
    takenUsername: "That username is already taken.",
    longBio: "Keep your bio to 100 characters or fewer.",
    invalidFriendCode: "A friend code is 8 letters.",
    failed: "Couldn't complete your registration.",
    linkedAccount: "This sign-in account is already connected to another account.",
    unavailableDiscord: "This Discord account is already connected or can't be used.",
  },
});

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${messages[language].title} | ${SITE_NAMES[language]}` }];
};

function requestLanguage(request: Request): SiteLanguage {
  return parseSiteAddress(new URL(request.url).pathname).language;
}

/** The message of a failed registration in the language of the page. */
function registrationError(error: { form?: string; username?: string }, language: SiteLanguage) {
  if (language === DEFAULT_SITE_LANGUAGE) return error;
  const text = messages[language];
  if (error.username) return { username: text.takenUsername };
  if (error.form === messages.ko.linkedAccount) return { form: text.linkedAccount };
  if (error.form === messages.ko.unavailableDiscord) return { form: text.unavailableDiscord };
  return { form: text.failed };
}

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

// Registration of the signed-in account.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

// The router puts the prefix of the page's language in front of a relative target. A target in the other language is
// another router basename, which the browser reaches with a document load.
function redirectAfterSignIn(request: Request, address: string, init?: ResponseInit) {
  const pageLanguage = requestLanguage(request);
  const target = new URL(address, request.url);
  const { language, sitePath } = parseSiteAddress(target.pathname);
  if (language === pageLanguage) {
    const location = pageLanguage === DEFAULT_SITE_LANGUAGE ? address : `${sitePath}${target.search}${target.hash}`;
    return redirect(location, init);
  }
  return redirectDocument(pageLanguage === DEFAULT_SITE_LANGUAGE ? address : target.toString(), init);
}

/** Where a signed-in account goes: back to where the sign-in started, or else to its profile. */
function signedInTarget(request: Request, username: string): string {
  return redirectTo(request) ?? localizedPath(`/@${username}`, requestLanguage(request));
}

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (sensei) {
    const latestSensei = await getSenseiById(env, sensei.id, { ctx });
    return redirectAfterSignIn(request, signedInTarget(request, latestSensei?.username ?? sensei.username));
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
    ...(await getProfileStudents(env, requestLanguage(request), ctx)),
  };
};

export const action = async ({ request, context }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const authenticator = getAuthenticator(env, ctx);
  const sensei = await getActiveSensei(env, request, ctx);
  if (sensei) {
    const latestSensei = await getSenseiById(env, sensei.id, { ctx });
    return redirectAfterSignIn(request, signedInTarget(request, latestSensei?.username ?? sensei.username));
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

  const language = requestLanguage(request);
  const text = messages[language];
  if (!/^[a-zA-Z0-9_]{4,20}$/.test(username)) {
    return {
      error: { username: text.invalidUsername },
      values,
    } satisfies ActionData;
  }

  const existingSensei = await getSenseiByUsername(env, username, { ctx });
  if (existingSensei) {
    return { error: { username: text.takenUsername }, values } satisfies ActionData;
  }
  if (bio && bio.length > 100) {
    return { error: { bio: text.longBio }, values } satisfies ActionData;
  }
  if (friendCode && !/^[A-Z]{8}$/.test(friendCode)) {
    return {
      error: { friendCode: text.invalidFriendCode },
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
      return redirectAfterSignIn(request, signedInTarget(request, linkedSensei.username), {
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
    const error = createResult.error ? registrationError(createResult.error, language) : { form: text.failed };
    return { error, values } satisfies ActionData;
  }

  await deletePendingSenseiRegistration(env, pendingRegistration.uid, { ctx });

  const { getSession, commitSession } = sessionStorage(env);
  const session = await getSession(request.headers.get("cookie"));
  session.set(authenticator.sessionKey, createResult.sensei);
  session.unset(pendingSenseiRegistrationSessionKey);
  return redirectAfterSignIn(request, signedInTarget(request, createResult.sensei.username), {
    headers: {
      "Set-Cookie": await commitSession(session),
    },
  });
};

// The fields in screen order, so the first one with an error takes the focus.
const focusableErrorFields = ["username", "friendCode", "bio"] as const;

export default function Register() {
  const { allStudents, authEvent, authMethod, namesFailed } = useLoaderData<typeof loader>();
  const text = messages[useSiteLanguage()];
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
      <PageHeader title={text.title} description={text.description} />
      <PageMain>
        {namesFailed ? <NamesUnavailableNotice className="mb-v2-group-gap" /> : null}
        <Form ref={formRef} method="post" className="flex flex-col gap-v2-group-gap">
          <FormField label={text.username} required hint={text.usernameHint} error={error?.username}>
            {(control) => (
              <TextInput
                {...control}
                name="username"
                defaultValue={values?.username}
                placeholder={text.usernamePlaceholder}
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </FormField>
          <FormField label={text.profileStudent}>
            {(control) => (
              <StudentSelect
                {...control}
                name="profileStudentId"
                students={allStudents}
                defaultValue={values?.profileStudentId}
                placeholder={text.profileStudentPlaceholder}
              />
            )}
          </FormField>
          <FormField label={text.friendCode} hint={text.friendCodeHint} error={error?.friendCode}>
            {(control) => (
              <TextInput
                {...control}
                name="friendCode"
                defaultValue={values?.friendCode ?? undefined}
                placeholder={text.friendCodePlaceholder}
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </FormField>
          <FormField label={text.bio} hint={text.bioHint} error={error?.bio}>
            {(control) => (
              <TextArea
                {...control}
                name="bio"
                defaultValue={values?.bio ?? undefined}
                placeholder={text.bioPlaceholder}
              />
            )}
          </FormField>

          {error?.form ? <StatusNotice tone="danger">{error.form}</StatusNotice> : null}
          <div className="flex sm:justify-end">
            <Button type="submit" variant="primary" disabled={isSubmitting} className="w-full sm:w-auto">
              {isSubmitting ? text.submitting : text.submit}
            </Button>
          </div>
        </Form>
      </PageMain>
    </V2Page>
  );
}
