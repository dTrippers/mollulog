import {
  CameraIcon,
  ChartBarIcon,
  HeartIcon,
  LockClosedIcon,
  PencilSquareIcon,
  TrophyIcon,
  UserCircleIcon,
  UserIcon,
} from "@heroicons/react/16/solid";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import type { LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { Link, Outlet, useLoaderData, useLocation, useRevalidator, useRouteError } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { SenseiAvatar } from "~/components/v2/features/comments/SenseiAvatar";
import { LoadFailureState } from "~/components/v2/features/students/LoadFailureState";
import {
  AsideLinks,
  MobileActionBar,
  type MobileActionBarProps,
  PageAside,
  PageHeader,
  PageMain,
  ScreenNavigation,
  ScreenNavigationFocusScope,
  ScreenNavigationToolbar,
  V2Page,
} from "~/components/v2/layout";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { isRecordedRecruitmentResult } from "~/domain/recruitment-result";
import { navigationMenuMessages } from "~/components/v2/layout/navigation/navigation-menu-messages";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { isServerRouteError, normalizeRouteError } from "~/lib/route-error";
import { isCommunityEngagementActionResult } from "~/models/community-engagement";
import { getFollowershipSummary } from "~/models/followership";
import { getRecruitedStudents } from "~/models/recruited-student";
import { countRaidRecords } from "~/models/raid-record";
import { getRecruitmentResults } from "~/models/recruitment-result.server";
import { getRouteSensei } from "./$username._components/route-sensei.server";
import { MovedMenusNotice, useMovedMenusNotice } from "./$username._components/MovedMenusNotice";
import { UserFollowButton } from "./$username._components/UserFollowButton";
import { UserHeaderDetails } from "./$username._components/UserHeaderDetails";
import { UserStateMessage } from "./$username._components/UserStateMessage";
import { buildUserScreenItems, type UserLayoutContext } from "./$username._components/user-layout";
import { userLayoutMessages } from "./$username._components/user-layout-messages";
import { hideOnPrivateProfile, type PageShareHandle } from "~/lib/page-share";

// This route also answers every unknown one-segment address, so its "not found" text exists in each language while the
// profile itself is Korean only.
const notFoundMessages = defineMessages({
  ko: {
    pageTitle: "프로필",
    title: "선생님을 찾을 수 없어요",
    description: "주소의 @아이디를 다시 확인해주세요.",
  },
  en: {
    pageTitle: "Profile",
    title: "Sensei not found",
    description: "Please check the @username in the address.",
  },
});

const SCANNER_PATH = "/scanner";

// A count is a secondary label, so a failed lookup drops the label (`null`) instead of showing a wrong number.
async function countOrNull(label: string, logger: ReturnType<typeof getLogger>, load: () => Promise<number>) {
  try {
    return await load();
  } catch (error) {
    logger.error(`User layout ${label} count failed`, error);
    return null;
  }
}

export const handle = { pageShare: hideOnPrivateProfile } satisfies PageShareHandle;

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request, ctx);
  const sensei = await getRouteSensei(env, params, currentUser?.id, { ctx });
  const logger = getLogger(env, ctx, { route: "$username" });
  const isOwner = currentUser?.id === sensei.id;

  // Only a signed-in visitor sees a follow button, so only that visit needs the relationship, and a failed lookup fails
  // the layout there. Everywhere else the counts are secondary and drop out on failure.
  const viewerId = currentUser && !isOwner ? currentUser.id : undefined;
  const [followership, recruitedStudentCount, pickupCount, raidRecordCount] = await Promise.all([
    getFollowershipSummary(env, sensei.id, viewerId, { ctx }).catch((error: unknown) => {
      if (viewerId !== undefined) {
        throw error;
      }
      logger.error("User layout followership counts failed", error);
      return null;
    }),
    countOrNull("recruited student", logger, async () => (await getRecruitedStudents(env, sensei.id)).length),
    countOrNull(
      "pickup record",
      logger,
      async () => (await getRecruitmentResults(env, sensei.id)).filter(isRecordedRecruitmentResult).length,
    ),
    countOrNull("raid record", logger, () => countRaidRecords(env, sensei.id, { ctx })),
  ]);

  return {
    username: sensei.username,
    labels: sensei.labels ?? [],
    profileStudentId: sensei.profileStudentId ?? null,
    profileVisibility: sensei.profileVisibility,
    growthVisibility: sensei.growthVisibility ?? false,
    isOwner,
    signedIn: currentUser !== null,
    following: followership?.following ?? false,
    bio: sensei.bio || null,
    friendCode: sensei.friendCode ?? null,
    followCounts: followership
      ? { following: followership.followingCount, followers: followership.followerCount }
      : null,
    recruitedStudentCount,
    pickupCount,
    raidRecordCount,
  };
};

// A reaction on a feed post must not reload the header, the counts, and the relationship.
export const shouldRevalidate: ShouldRevalidateFunction = ({ actionResult, defaultShouldRevalidate }) => {
  if (isCommunityEngagementActionResult(actionResult)) {
    return false;
  }
  return defaultShouldRevalidate;
};

const noop = () => {};

export default function User() {
  const data = useLoaderData<typeof loader>();
  const { pathname } = useLocation();
  const [asideCollapsed, setAsideCollapsedState] = useState(false);
  const setAsideCollapsed = useCallback((collapsed: boolean) => setAsideCollapsedState(collapsed), []);
  const [asideContent, setAsideContent] = useState<ReactNode>(null);
  const [mobileActions, setMobileActions] = useState<MobileActionBarProps | null>(null);
  const movedMenusNotice = useMovedMenusNotice();
  const language = useSiteLanguage();
  const t = userLayoutMessages[language];
  const showMovedMenusNotice = data.isOwner && movedMenusNotice.visible;

  // A new location starts with the Aside open again. A screen releases its own Aside content and mobile actions when it
  // unmounts, so they are not reset here: a reset in this effect would run after the new screen's own effects and erase them.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new pathname is the trigger
  useEffect(() => {
    setAsideCollapsedState(false);
  }, [pathname]);

  const screens = buildUserScreenItems({
    language,
    username: data.username,
    pathname,
    recruitedStudentCount: data.recruitedStudentCount,
    pickupCount: data.pickupCount,
    raidRecordCount: data.raidRecordCount,
    icons: {
      profile: UserCircleIcon,
      students: UserIcon,
      pickups: ChartBarIcon,
      futures: HeartIcon,
      raids: TrophyIcon,
    },
  });

  const outletContext = useMemo<UserLayoutContext>(
    () => ({
      username: data.username,
      isOwner: data.isOwner,
      signedIn: data.signedIn,
      profileVisibility: data.profileVisibility,
      growthVisibility: data.growthVisibility,
      recruitedStudentCount: data.recruitedStudentCount,
      pickupCount: data.pickupCount,
      raidRecordCount: data.raidRecordCount,
      setAsideCollapsed,
      setAsideContent,
      setMobileActions,
      setPanels: noop,
      setLinks: noop,
    }),
    [
      data.username,
      data.isOwner,
      data.signedIn,
      data.profileVisibility,
      data.growthVisibility,
      data.recruitedStudentCount,
      data.pickupCount,
      data.raidRecordCount,
      setAsideCollapsed,
    ],
  );

  return (
    <V2Page width="wide">
      <PageHeader
        title={
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate">@{data.username}</span>
            {data.profileVisibility === "public" ? null : (
              <>
                <LockClosedIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
                <span className="sr-only">{t.privateProfile}</span>
              </>
            )}
          </span>
        }
        media={<SenseiAvatar profileStudentId={data.profileStudentId} labels={data.labels} size="header" />}
        details={
          data.bio || data.friendCode || data.followCounts ? (
            <UserHeaderDetails
              username={data.username}
              bio={data.bio}
              friendCode={data.friendCode}
              counts={data.followCounts}
            />
          ) : undefined
        }
        trailing={
          data.isOwner ? (
            <Link to="/edit" className={v2ButtonClassName({ variant: "primary" })}>
              <PencilSquareIcon className="size-4" aria-hidden="true" />
              {t.editProfile}
            </Link>
          ) : (
            <UserFollowButton username={data.username} following={data.following} signedIn={data.signedIn} />
          )
        }
        trailingInline
      />
      <ScreenNavigationFocusScope>
        <ScreenNavigationToolbar items={screens} />
        {asideCollapsed ? null : (
          <PageAside>
            <ScreenNavigation items={screens} />
            {showMovedMenusNotice ? <MovedMenusNotice onDismiss={movedMenusNotice.dismiss} /> : null}
            {asideContent ??
              (data.isOwner ? (
                <AsideLinks
                  items={[
                    {
                      key: "scanner",
                      Icon: CameraIcon,
                      title: navigationMenuMessages[language].menus.screenScanner.name,
                      description: t.scannerDescription,
                      to: SCANNER_PATH,
                      transition: "forward",
                    },
                  ]}
                />
              ) : null)}
          </PageAside>
        )}
      </ScreenNavigationFocusScope>
      <PageMain>
        {/* While the Aside is hidden, the notice stands above the screen instead. */}
        {showMovedMenusNotice ? (
          <MovedMenusNotice onDismiss={movedMenusNotice.dismiss} className="v2-stacked-only mb-v2-group-gap" />
        ) : null}
        <Outlet context={outletContext} />
      </PageMain>
      {mobileActions ? (
        <MobileActionBar {...mobileActions} />
      ) : data.isOwner ? (
        <MobileActionBar links={[{ key: "scanner", title: t.scannerShortTitle, Icon: CameraIcon, to: SCANNER_PATH }]} />
      ) : null}
    </V2Page>
  );
}

// Private profile, unknown username, and failures all replace the whole layout: the menu and avatar of a profile the
// viewer cannot see stay hidden, and a failed load has no counts to show.
export function ErrorBoundary() {
  const error = useRouteError();
  const revalidator = useRevalidator();
  const language = useSiteLanguage();
  const t = notFoundMessages[language];
  const layout = userLayoutMessages[language];
  const normalized = normalizeRouteError(error, language);
  const details = normalized.details;
  const username =
    typeof details === "object" && details !== null && "username" in details && typeof details.username === "string"
      ? details.username
      : undefined;

  if (isServerRouteError(normalized)) {
    return (
      <V2Page width="wide">
        <PageHeader title={navigationMenuMessages[language].menus.profile.name} titleHidden />
        <PageMain>
          <LoadFailureState title={layout.loadFailed} onRetry={() => revalidator.revalidate()} />
        </PageMain>
      </V2Page>
    );
  }

  if (normalized.code === "sensei.profile_private") {
    return (
      <V2Page width="wide">
        <PageHeader
          title={
            username ? (
              <span className="block truncate">@{username}</span>
            ) : (
              navigationMenuMessages[language].menus.profile.name
            )
          }
          titleHidden={!username}
        />
        <PageMain>
          <UserStateMessage Icon={LockClosedIcon} title={layout.privateTitle} description={layout.privateDescription} />
        </PageMain>
      </V2Page>
    );
  }

  const notFound = normalized.code === "sensei.not_found";
  return (
    <V2Page width="wide">
      <PageHeader title={t.pageTitle} titleHidden />
      <PageMain>
        <UserStateMessage
          Icon={UserIcon}
          title={notFound ? t.title : normalized.title}
          description={notFound ? t.description : normalized.message}
        />
      </PageMain>
    </V2Page>
  );
}
