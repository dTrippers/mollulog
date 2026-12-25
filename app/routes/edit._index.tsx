import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { ArrowPathIcon, CheckCircleIcon } from "@heroicons/react/20/solid";
import { ArrowRightStartOnRectangleIcon, ClockIcon, KeyIcon, Squares2X2Icon } from "@heroicons/react/24/outline";
import { type ElementType, useEffect, useState } from "react";
import { FaDiscord, FaGithub } from "react-icons/fa6";
import { FcGoogle } from "react-icons/fc";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import {
  data,
  Form,
  Link,
  redirect,
  useActionData,
  useLoaderData,
  useLocation,
  useNavigation,
  useRevalidator,
} from "react-router";
import { getActiveSensei, getAuthenticator, sessionStorage } from "~/auth/authenticator.server";
import { getDiscordProfileFeedback } from "~/components/features/auth/discord-profile-feedback";
import { ProfileEditor } from "~/components/features/profile";
import { Button, Input, SectionCard, Title, Toggle } from "~/components/primitives";
import RecruitmentOpinionSetting from "~/components/features/account/RecruitmentOpinionSetting";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { nowUtcIso } from "~/lib/date-time";
import { sanitizeErrorForLogging } from "~/lib/privacy-scrub";
import { cn } from "~/lib/utils";
import { type AuthProvider, getAuthIdentityStatuses } from "~/models/auth-identity";
import { getDiscordNotificationState, unlinkDiscordConnection } from "~/models/discord-notifications.server";
import { getPasskeysBySensei } from "~/models/passkey";
import { getSenseiById, updateSensei } from "~/models/sensei";
import { getSenseiPrivacyByUserId, upsertSenseiPrivacy } from "~/models/sensei-privacy";
import { getAllStudents } from "~/models/student";
import DiscordNotificationConnection from "./edit._components/DiscordNotificationConnection";

export const meta: MetaFunction = (args) => [{ title: pageDocumentTitle("프로필 관리 | 몰루로그", args) }];

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const url = new URL(request.url);
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) {
    return redirect("/unauthorized");
  }

  const senseiData = await getSenseiById(env, sensei.id, { ctx });
  if (!senseiData) {
    return redirect("/unauthorized");
  }
  const senseiPrivacy = await getSenseiPrivacyByUserId(env, sensei.id, { ctx });
  return {
    sensei: {
      username: senseiData.username,
      bio: senseiData.bio,
      profileStudentId: senseiData.profileStudentId,
      friendCode: senseiData.friendCode,
      profileVisibility: senseiData.profileVisibility,
      growthVisibility: senseiData.growthVisibility === true,
      hideRecruitmentOpinions: senseiData.hideRecruitmentOpinions === true,
      memberCode: senseiPrivacy?.memberCode ?? null,
    },
    allStudents: (await getAllStudents(env, true))
      .map((student) => ({
        uid: student.uid,
        name: student.name,
        order: student.order,
      }))
      .sort((a, b) => a.order - b.order),
    passkeyCount: (await getPasskeysBySensei(env, sensei, { ctx })).length,
    authIdentities: await getAuthIdentityStatuses(env, sensei.id, { ctx }),
    discordState: await getDiscordNotificationState(env, sensei.id, { ctx }),
    authMessage: authMessageFromSearchParams(url.searchParams),
    discordMessage: getDiscordProfileFeedback(url.searchParams),
  };
};

function authMessageFromSearchParams(params: URLSearchParams): { tone: "success" | "error"; text: string } | null {
  if (params.get("auth") === "linked") {
    return { tone: "success", text: "로그인 계정이 연결됐어요." };
  }
  if (params.get("auth_error") === "identity_in_use") {
    return { tone: "error", text: "이미 다른 선생님 계정에 연결된 로그인 계정이에요." };
  }
  if (params.get("auth_error") === "signin_required") {
    return { tone: "error", text: "로그인 후 다시 시도해주세요." };
  }
  if (params.get("auth_error") === "failed") {
    return { tone: "error", text: "로그인 계정 연결에 실패했어요. 다시 시도해주세요." };
  }
  return null;
}

function parseBooleanField(formData: FormData, key: string): boolean | null | undefined {
  if (!formData.has(key)) return undefined;
  const value = formData.get(key);
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

type ActionData = {
  intent?: "profile" | "account" | "discord-unlink";
  success?: boolean;
  savedAt?: string;
  error?: {
    form?: string;
    username?: string;
    friendCode?: string;
    bio?: string;
    memberCode?: string;
  };
};

export const action = async ({ request, context }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const authenticator = getAuthenticator(env, ctx);
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) {
    return redirect("/unauthorized");
  }

  const formData = await request.formData();
  const getOptionalString = (key: string) => {
    if (!formData.has(key)) return undefined;
    const value = formData.get(key);
    if (value === null) return undefined;
    return (value as string).trim();
  };
  const toNullable = (value: string | undefined) => {
    if (value === undefined) return undefined;
    return value === "" ? null : value;
  };

  const intent = formData.get("intent");
  if (intent !== "profile" && intent !== "account" && intent !== "discord-unlink") {
    return data<ActionData>({ error: { form: "잘못된 요청이에요. 다시 시도해주세요." } }, { status: 400 });
  }

  if (intent === "discord-unlink") {
    try {
      await unlinkDiscordConnection(env, sensei.id, { ctx });
      return redirect("/edit?discord_notice=unlinked#discord-notifications");
    } catch (error) {
      console.error("[edit] failed to unlink Discord notification connection", sanitizeErrorForLogging(error));
      return data<ActionData>({ intent, error: { form: "Discord 알림 연결을 해제하지 못했어요." } }, { status: 500 });
    }
  }

  if (intent === "profile") {
    const username = getOptionalString("username");
    const bio = toNullable(getOptionalString("bio"));
    const profileStudentId = toNullable(getOptionalString("profileStudentId"));
    const friendCodeInput = toNullable(getOptionalString("friendCode"));
    const friendCode = typeof friendCodeInput === "string" ? friendCodeInput.toUpperCase() : friendCodeInput;
    const profilePublic = parseBooleanField(formData, "profilePublic");
    const growthVisibility = parseBooleanField(formData, "growthVisibility");
    if (profilePublic === null || growthVisibility === null) {
      return data<ActionData>({ intent, error: { form: "공개 설정이 올바르지 않아요." } }, { status: 400 });
    }
    const profileVisibility =
      profilePublic === undefined ? undefined : profilePublic ? ("public" as const) : ("private" as const);

    if (!username) {
      return data<ActionData>({ intent, error: { username: "닉네임을 입력해주세요." } }, { status: 400 });
    }
    if (!/^[a-zA-Z0-9_]{4,20}$/.test(username)) {
      return data<ActionData>(
        { intent, error: { username: "4~20글자의 영숫자 및 _ 기호만 사용할 수 있어요." } },
        { status: 400 },
      );
    }
    if (typeof bio === "string" && bio.length > 100) {
      return data<ActionData>({ intent, error: { bio: "100자 이하로 작성해주세요." } }, { status: 400 });
    }
    if (typeof friendCode === "string" && !/^[A-Z]{8}$/.test(friendCode)) {
      return data<ActionData>({ intent, error: { friendCode: "친구 코드는 알파벳 8글자에요." } }, { status: 400 });
    }

    const result = await updateSensei(
      env,
      sensei.id,
      {
        username,
        bio,
        profileStudentId,
        friendCode,
        profileVisibility,
        ...(growthVisibility === undefined ? {} : { growthVisibility }),
      },
      { ctx },
    );
    if (result.error) {
      return data<ActionData>({ intent, error: result.error }, { status: 400 });
    }

    const { getSession, commitSession } = sessionStorage(env);
    const session = await getSession(request.headers.get("cookie"));
    sensei.username = username;
    if (bio !== undefined) sensei.bio = bio;
    if (profileStudentId !== undefined) sensei.profileStudentId = profileStudentId;
    if (friendCode !== undefined) sensei.friendCode = friendCode;
    if (profileVisibility !== undefined) sensei.profileVisibility = profileVisibility;
    if (growthVisibility !== undefined) sensei.growthVisibility = growthVisibility;
    session.set(authenticator.sessionKey, sensei);

    return data<ActionData>(
      { intent, success: true, savedAt: nowUtcIso() },
      { headers: { "Set-Cookie": await commitSession(session) } },
    );
  }

  const memberCode = toNullable(getOptionalString("memberCode"));
  await upsertSenseiPrivacy(env, sensei.id, memberCode ?? null, { ctx });
  return data<ActionData>({ intent, success: true, savedAt: nowUtcIso() });
};

function SaveSubmitButton({
  idleLabel,
  isSubmitting,
  isSaved,
}: {
  idleLabel: string;
  isSubmitting: boolean;
  isSaved: boolean;
}) {
  return (
    <Button
      type="submit"
      variant="primary"
      size="sm"
      disabled={isSubmitting}
      className={cn(
        "min-w-32 self-start transition-colors",
        isSaved && "bg-emerald-600 text-white hover:bg-emerald-600 dark:bg-emerald-500 dark:text-emerald-950",
      )}
    >
      {isSubmitting ? <ArrowPathIcon className="size-4 animate-spin" /> : null}
      {isSaved && !isSubmitting ? <CheckCircleIcon className="size-4" /> : null}
      {isSubmitting ? "저장 중..." : isSaved ? "저장됨" : idleLabel}
    </Button>
  );
}

function ProfileVisibilityField({ initialPublic, disabled }: { initialPublic: boolean; disabled: boolean }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">프로필 공개 범위</p>
      <p className="text-sm text-muted-foreground">프로필과 작성한 콘텐츠를 다른 사람에게 공개해요.</p>
      <div className="flex min-h-10 items-center">
        <Toggle
          name="profilePublic"
          label="프로필 공개"
          initialState={initialPublic}
          disabled={disabled}
          className="my-0"
        />
      </div>
    </div>
  );
}

function GrowthVisibilityField({ initialState, disabled }: { initialState: boolean; disabled: boolean }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">학생 성장도 공개</p>
      <p className="text-sm text-muted-foreground">모집한 학생의 성장도를 다른 사람에게 공개해요.</p>
      <div className="flex min-h-10 items-center">
        <Toggle
          name="growthVisibility"
          label="학생 성장도 공개"
          initialState={initialState}
          disabled={disabled}
          className="my-0"
        />
      </div>
    </div>
  );
}

function SettingsLink({
  to,
  title,
  description,
  Icon,
}: {
  to: string;
  title: string;
  description?: string;
  Icon: ElementType;
}) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-md bg-background px-4 py-3 text-foreground transition-colors hover:bg-muted/60"
    >
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

function AuthIdentityLinkForm({
  provider,
  label,
  Icon,
  linked,
}: {
  provider: AuthProvider;
  label: string;
  Icon: ElementType;
  linked: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-md bg-background px-4 py-3">
      <Icon className="size-5 shrink-0" color={provider === "discord" ? "#5865F2" : undefined} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{label}</p>
      </div>
      {linked ? (
        <span className="inline-flex w-fit items-center justify-center gap-2 whitespace-nowrap rounded-md bg-muted px-3 py-1.5 text-center text-sm font-medium text-muted-foreground">
          연결됨
        </span>
      ) : (
        <Form method="post" action={`/auth/${provider}/link`}>
          <Button type="submit" size="sm" variant="primary">
            연결하기
          </Button>
        </Form>
      )}
    </div>
  );
}

export default function EditProfile() {
  const { sensei, allStudents, passkeyCount, authIdentities, discordState, authMessage, discordMessage } =
    useLoaderData<typeof loader>();
  const actionData = useActionData<ActionData>();
  const location = useLocation();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const submittingIntent = navigation.formData?.get("intent");
  const isProfileSubmitting = navigation.state === "submitting" && submittingIntent === "profile";
  const isAccountSubmitting = navigation.state === "submitting" && submittingIntent === "account";
  const isDiscordSubmitting =
    navigation.state === "submitting" &&
    (submittingIntent === "notification-connect" || submittingIntent === "discord-unlink");
  const profileActionData = actionData?.intent === "profile" ? actionData : undefined;
  const accountActionData = actionData?.intent === "account" ? actionData : undefined;
  const discordActionData = actionData?.intent === "discord-unlink" ? actionData : undefined;
  const [isProfileDirty, setIsProfileDirty] = useState(false);
  const [isAccountDirty, setIsAccountDirty] = useState(false);
  const [isProfileSaved, setIsProfileSaved] = useState(false);
  const [isAccountSaved, setIsAccountSaved] = useState(false);

  useEffect(() => {
    if (location.hash !== "#discord-notifications") return;
    const frameId = window.requestAnimationFrame(() => {
      document.getElementById("discord-notifications")?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [location.hash]);

  useEffect(() => {
    if (!profileActionData?.success) {
      return;
    }

    setIsProfileDirty(false);
    setIsProfileSaved(true);
    const timeoutId = window.setTimeout(() => setIsProfileSaved(false), 1800);
    return () => window.clearTimeout(timeoutId);
  }, [profileActionData]);

  useEffect(() => {
    if (!accountActionData?.success) {
      return;
    }

    setIsAccountDirty(false);
    setIsAccountSaved(true);
    const timeoutId = window.setTimeout(() => setIsAccountSaved(false), 1800);
    return () => window.clearTimeout(timeoutId);
  }, [accountActionData]);

  useEffect(() => {
    if (discordState.connection?.status !== "pending") return;
    const intervalId = window.setInterval(() => {
      if (revalidator.state === "idle") revalidator.revalidate();
    }, 3000);
    return () => window.clearInterval(intervalId);
  }, [discordState.connection?.status, revalidator]);

  return (
    <div className="space-y-8">
      <Title text="프로필 관리" />

      <SectionCard title="프로필 정보" description="프로필 정보와 공개 범위를 관리할 수 있어요">
        <Form
          method="put"
          className="space-y-6"
          onChange={() => {
            setIsProfileDirty(true);
            setIsProfileSaved(false);
          }}
        >
          <input type="hidden" name="intent" value="profile" />
          <ProfileEditor
            students={allStudents}
            initialData={sensei}
            profileVisibilityField={
              <ProfileVisibilityField
                initialPublic={sensei.profileVisibility === "public"}
                disabled={isProfileSubmitting}
              />
            }
            growthVisibilityField={
              <GrowthVisibilityField initialState={sensei.growthVisibility === true} disabled={isProfileSubmitting} />
            }
            error={profileActionData?.error}
          />
          <div className="flex justify-end">
            <SaveSubmitButton
              idleLabel="프로필 저장"
              isSubmitting={isProfileSubmitting}
              isSaved={isProfileSaved && !isProfileDirty}
            />
          </div>
        </Form>
      </SectionCard>

      <SectionCard title="의견 표시 설정">
        <RecruitmentOpinionSetting initialState={sensei.hideRecruitmentOpinions === true} signedIn />
      </SectionCard>

      <SectionCard title="블루 아카이브 계정 정보" description="계정 정보는 다른 사람이 확인할 수 없어요">
        <Form
          method="put"
          className="space-y-6"
          onChange={() => {
            setIsAccountDirty(true);
            setIsAccountSaved(false);
          }}
        >
          <input type="hidden" name="intent" value="account" />
          <Input
            label="회원 코드"
            type="text"
            name="memberCode"
            description="게임 쿠폰 등록에 사용할 수 있어요"
            defaultValue={sensei.memberCode ?? undefined}
            placeholder="[메뉴] > [계정] > [고객센터]에서 확인"
            error={accountActionData?.error?.memberCode}
            className="max-w-none md:max-w-md"
            containerClassName="mt-0 mb-0"
          />
          <div className="flex justify-end">
            <SaveSubmitButton
              idleLabel="계정 정보 저장"
              isSubmitting={isAccountSubmitting}
              isSaved={isAccountSaved && !isAccountDirty}
            />
          </div>
        </Form>
      </SectionCard>

      <div id="connected-services" className="scroll-mt-4">
        <SectionCard title="연결된 서비스" description="로그인 수단으로 사용할 수 있어요">
          <div className="space-y-3">
            {authMessage ? (
              <p
                className={cn(
                  "rounded-md px-3 py-2 text-sm",
                  authMessage.tone === "success"
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "bg-red-500/10 text-red-700 dark:text-red-300",
                )}
              >
                {authMessage.text}
              </p>
            ) : null}
            {discordMessage?.area === "identity" ? (
              <p
                className={cn(
                  "rounded-md px-3 py-2 text-sm",
                  discordMessage.tone === "success"
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "bg-red-500/10 text-red-700 dark:text-red-300",
                )}
              >
                {discordMessage.text}
              </p>
            ) : null}
            <AuthIdentityLinkForm provider="google" label="Google" Icon={FcGoogle} linked={authIdentities.google} />
            <AuthIdentityLinkForm provider="github" label="GitHub" Icon={FaGithub} linked={authIdentities.github} />
            <AuthIdentityLinkForm provider="discord" label="Discord" Icon={FaDiscord} linked={authIdentities.discord} />
          </div>
        </SectionCard>
      </div>

      <DiscordNotificationConnection
        connection={discordState.connection}
        notice={discordMessage}
        error={discordActionData?.error?.form}
        isSubmitting={isDiscordSubmitting}
      />

      <SectionCard title="인증 및 보안">
        <div className="space-y-3">
          <SettingsLink
            to="/edit/passkey"
            title="Passkey 관리"
            description={`${passkeyCount}개 등록됨`}
            Icon={KeyIcon}
          />
          <SettingsLink to="/edit/connected-apps" title="연결된 애플리케이션" Icon={Squares2X2Icon} />
          <SettingsLink to="/data-history" title="데이터 변경 이력" Icon={ClockIcon} />
          <SettingsLink to="/signout" title="로그아웃" Icon={ArrowRightStartOnRectangleIcon} />
        </div>
      </SectionCard>

      <Link to="/edit/leave" className="block w-fit text-sm text-muted-foreground hover:text-foreground">
        회원 탈퇴
      </Link>
    </div>
  );
}
