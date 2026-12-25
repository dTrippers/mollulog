import {
  AdjustmentsHorizontalIcon,
  ArrowTrendingUpIcon,
  CalendarIcon,
  ChartBarIcon,
  Squares2X2Icon,
  WalletIcon,
} from "@heroicons/react/16/solid";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  useFetcher,
  useHref,
  useLoaderData,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { useGuestPlanner } from "~/components/features/futures/useGuestPlanner";
import { usePyroxeneScheduleItems } from "~/components/features/futures/usePyroxeneScheduleItems";
import { usePyroxeneTimeline } from "~/components/features/futures/usePyroxeneTimeline";
import type { PlannerEventData, PlannerEventDataPatch } from "~/components/v2/features/pyroxene/EventCard";
import { AddIncomeDialog, type AddTab, IncomePlanPanel } from "~/components/v2/features/pyroxene/IncomePlan";
import {
  formatInputAt,
  OwnedResourceList,
  OwnedResourcesDialog,
  OwnedResourcesHeaderAction,
  type OwnedResourceValues,
  type ReceivableReward,
} from "~/components/v2/features/pyroxene/OwnedResources";
import {
  CalculationMethodButton,
  CalculationMethodDialog,
  PickupBasisPanel,
} from "~/components/v2/features/pyroxene/PickupBasis";
import { PlannerSchedule } from "~/components/v2/features/pyroxene/PlannerSchedule";
import { AsideLinks } from "~/components/v2/layout/AsideLinks";
import { MobileActionBar } from "~/components/v2/layout/MobileActionBar";
import { PageAside } from "~/components/v2/layout/PageAside";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { PanelSheet } from "~/components/v2/layout/PanelSheet";
import { PLAN_SHEET_PANEL_ID, PlanSheet } from "~/components/v2/layout/PlanSheet";
import { V2Page } from "~/components/v2/layout/V2Page";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  guestPlannerHasImportableData,
  removeGuestPlannerApChargeException,
  updateGuestPlannerOptions,
} from "~/domain/guest-planner";
import {
  createGuestRecord,
  type GuestPyroxeneRecord,
  guestPyroxeneRecordToTimelineItems,
} from "~/domain/guest-pyroxene-planner";
import {
  PLANNER_STATE_REVISION_CONFLICT_MESSAGE,
  sortPlannerStateTimelineRecords,
  withPyroxeneEventDataPatch,
} from "~/domain/planner-state";
import { buildPyroxeneCalculationAssumptions } from "~/domain/pyroxene-assumptions";
import {
  defaultPyroxenePlannerOptions,
  type PyroxeneCalculationOptions,
  type PyroxenePlannerOptions,
} from "~/domain/pyroxene-planner";
import {
  buildPlannerTimelineRows,
  getActivePyroxenePackages,
  numberTargetEvents,
} from "~/domain/pyroxene-planner-view";
import { EMPTY_RECRUITMENT_STACKS, type RecruitmentStacks } from "~/domain/pyroxene-recruitment-goal";
import { buildPlannerEventDataMap } from "~/domain/pyroxene-recruitment-plan-check";
import { buildPyroxeneDisplayTimeline, getFavoritedPickupRecruitments } from "~/domain/pyroxene-schedule";
import {
  collectedSourceKeyForEventReward,
  createOptimisticApPackageTimelineItems,
  createOptimisticAttendanceTimelineItems,
  createOptimisticBuyTimelineItems,
  createOptimisticMonthlyPackageTimelineItems,
  createOptimisticOtherTimelineItems,
  extractPyroxeneTimelineBaseUid,
  getAttendanceStartDate,
  type PyroxeneMonthlyPackageType,
} from "~/domain/pyroxene-sources";
import { getPyroxenePlanEndDate, type PickupResources } from "~/domain/pyroxene-timeline";
import dayjs from "~/lib/dayjs";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { getUserFavoritedStudents } from "~/models/favorite-students";
import { isPlannerStateRevisionConflictError } from "~/models/planner-state";
import type { PyroxeneTimelineItem, PyroxeneTimelineRepeatType } from "~/models/pyroxene-planner";
import {
  createAttendance,
  createBuyPyroxene,
  createOtherPyroxeneGain,
  createPyroxeneApPackage,
  createPyroxeneMonthlyPackage,
  createPyroxeneOwnedResource,
  deleteCollectedSource,
  deletePyroxeneTimelineItem,
  updateCollectedSources,
  updatePyroxenePlannerOptions,
  upsertCollectedSources,
  upsertPyroxeneEventData,
} from "~/models/pyroxene-planner";
import {
  completeRecruitmentResultWithStudents,
  deleteRecruitmentResult,
  getRecruitmentResultsByRecruitmentGroupUids,
} from "~/models/recruitment-result.server";
import { loadPlannerNamer } from "~/views/planner-names";
import { getPyroxenePlannerContents } from "~/views/pyroxene";
import { loadPyroxenePlannerAccount } from "~/views/pyroxene-planner-account";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";
import { type ActionData, decodePyroxeneActionPayload } from "./utils.pyroxene._components/action-data";

// recharts is large, so the chart loads apart from the planner's first bundle.
const BalanceChart = lazy(() => import("~/components/v2/features/pyroxene/BalanceChart"));

export const PYROXENE_GUEST_IMPORT_HREF = "/planner/import?from=pyroxene";

const messages = defineMessages({
  ko: {
    title: "청휘석 플래너",
    metaDescription: "현재 보유 재화, 각종 수급 계획을 바탕으로 관심 학생 모집 시점의 재화 수량을 예상해보세요",
    description: "관심 학생을 모집하는 데 청휘석이 충분한지 미리 확인해요",
    unreadableRequest: "요청 payload를 읽을 수 없어요",
    invalidRequest: "요청 payload가 올바르지 않아요",
    revisionConflict: PLANNER_STATE_REVISION_CONFLICT_MESSAGE,
    resourcesSaveFailed: "보유 재화를 저장하지 못했어요",
    rewardsSaveFailed: "받은 보상을 저장하지 못했어요",
    calculationFailed: "청휘석 계산에 실패했어요. 페이지를 새로고침해 주세요.",
    legacyConflict:
      "이전 화면과 이 화면에서 같은 항목을 다르게 바꾼 계획이 있어요. 내용을 확인하고 사용할 값을 선택해주세요.",
    guestData: "로그인하기 전에 입력한 데이터가 있어요. 계정에 저장된 내용과 비교해 사용할 데이터를 선택해주세요.",
    memoryOnly: "이 브라우저에 저장하지 못했어요. 탭을 닫으면 입력한 내용이 사라져요.",
    resetData: "저장된 데이터 초기화",
    corrupt: "저장된 데이터를 불러오지 못했어요.",
    guestLegacyConflict:
      "이전 화면과 이 화면에서 같은 항목을 다르게 바꾼 계획이 있어요. 덮어쓰지 않았으니 로그인 후 확인해주세요.",
    otherTab: "다른 탭에서 로그인하지 않은 상태의 플래너가 바뀌었어요.",
    storageUnavailable: "브라우저 플래너 저장소를 사용할 수 없어요.",
    signIn: "로그인",
    browserOnly: "지금은 이 브라우저에만 저장돼요. 로그인하면 계정에 저장하고 다른 기기에서도 볼 수 있어요.",
    saving: "저장 중…",
    balanceChange: "청휘석 변화",
    expectedBalance: "예상 잔액",
    expectedRange: "예상 범위 (80%)",
    ownedResources: "보유 재화",
    basis: "계산 기준",
    incomePlan: "수급/소비 계획",
    futures: "미래시",
    fullPlanner: "통합 플래너",
    plan: "계획",
    save: "저장",
    review: "내용 확인",
  },
  en: {
    title: "Pyroxene Planner",
    metaDescription:
      "Estimate the resources you will have when your favorite students' recruitments open, based on what you own and your income plans",
    description: "See ahead whether you have enough Pyroxene to recruit your favorite students",
    unreadableRequest: "We couldn't read the request",
    invalidRequest: "The request wasn't valid",
    revisionConflict: "The planner changed in another tab or on another device",
    resourcesSaveFailed: "Couldn't save your owned resources",
    rewardsSaveFailed: "Couldn't save the received rewards",
    calculationFailed: "Couldn't calculate your Pyroxene. Please reload the page.",
    legacyConflict:
      "Some items in your plan were changed differently on the previous screen and on this one. Review them and choose which values to use.",
    guestData: "You entered data before signing in. Compare it with what your account has and choose what to use.",
    memoryOnly: "Couldn't save in this browser. What you entered will be lost when you close the tab.",
    resetData: "Reset saved data",
    corrupt: "Couldn't load the saved data.",
    guestLegacyConflict:
      "Some items in your plan were changed differently on the previous screen and on this one. Nothing was overwritten, so sign in and review them.",
    otherTab: "The signed-out planner was changed in another tab.",
    storageUnavailable: "The browser's planner storage is unavailable.",
    signIn: "Sign in",
    browserOnly: "This is saved only in this browser. Sign in to save it to your account and see it on other devices.",
    saving: "Saving…",
    balanceChange: "Pyroxene Over Time",
    expectedBalance: "Expected balance",
    expectedRange: "Likely range (80%)",
    ownedResources: "Owned Resources",
    basis: "Calculation Basis",
    incomePlan: "Income & Spending Plan",
    futures: "Content Forecast",
    fullPlanner: "Full Planner",
    plan: "Plan",
    save: "Save",
    review: "Review",
  },
});

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const url = new URL(request.url);
  const selectedEventUid = url.searchParams.get("eventUid");
  const { language } = parseSiteAddress(url.pathname);
  const logger = getLogger(env, ctx, { route: "utils.pyroxene.loader" });
  const namerPromise = loadPlannerNamer(env, language, (error) => logger.error("Failed to read planner names", error));

  // contents와 인증은 서로 무관하므로 병렬 실행
  const [contents, currentUser, { namesUnavailable }] = await Promise.all([
    namerPromise.then(({ namer }) => getPyroxenePlannerContents(env, false, ctx, namer)),
    getActiveSensei(env, request),
    namerPromise,
  ]);

  if (!currentUser) {
    return {
      signedIn: false,
      contents,
      selectedEventUid,
      favoritedStudents: [],
      latestResources: {
        pyroxene: 0,
        oneTimeTicket: 0,
        tenTimeTicket: 0,
        inputAt: null,
        recruitmentStacks: EMPTY_RECRUITMENT_STACKS,
      },
      timelineItems: [],
      calcOptions: defaultPyroxenePlannerOptions,
      eventData: [],
      recruitmentResultCompletions: [],
      recruitedStudentUids: [],
      recruitmentOwnedSnapshot: undefined,
      collectedSourceKeys: [],
      namesUnavailable,
    };
  }

  const account = await loadPyroxenePlannerAccount(env, currentUser.id, contents, ctx);
  return { signedIn: true, contents, selectedEventUid, namesUnavailable, ...account };
};

function preserveApChargeExceptions(
  submitted: PyroxenePlannerOptions,
  current: PyroxenePlannerOptions,
): PyroxenePlannerOptions {
  return {
    ...submitted,
    consumption: {
      ...submitted.consumption,
      apChargeExceptions: current.consumption.apChargeExceptions,
    },
  };
}

/**
 * The recruitment result a pickup completion writes: only the entry's pickups the account has as 관심 학생 count as
 * recruited, and with none the completion is saved without students.
 */
async function resolvePickupCompletion(env: Env, userId: number, eventUid: string, ctx: ExecutionContext) {
  const [contents, favoritedStudents] = await Promise.all([
    getPyroxenePlannerContents(env, false, ctx),
    getUserFavoritedStudents(env, userId, undefined, { ctx }),
  ]);
  const content = contents.find((content) => content.kind === "event" && content.uid === eventUid);
  if (content?.kind !== "event" || !content.recruitmentGroupUid) {
    throw new Error(`Cannot resolve recruitment group for pyroxene completion: eventUid=${eventUid}`);
  }

  const recruitedStudents = getFavoritedPickupRecruitments(
    content,
    favoritedStudents.map(({ contentId, studentId }) => ({ contentUid: contentId, studentUid: studentId })),
  ).flatMap((recruitment) =>
    recruitment.student
      ? [{ studentUid: recruitment.student.uid, tier: recruitment.student.initialTier || 3, pickup: true }]
      : [],
  );
  return { recruitmentGroupUid: content.recruitmentGroupUid, contentUid: eventUid, recruitedStudents };
}

export const action = async ({ request, context }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "utils.pyroxene.action" });
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) {
    return { success: false };
  }

  const t = messages[parseSiteAddress(new URL(request.url).pathname).language];
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return data({ success: false, error: t.unreadableRequest }, { status: 400 });
  }

  let actionData: ActionData;
  try {
    actionData = decodePyroxeneActionPayload(body, request.method);
  } catch (error) {
    // The decoder names the field that failed in Korean; an English screen gets the general message.
    const detail = t === messages.ko && error instanceof Error ? error.message : t.invalidRequest;
    return data({ success: false, error: detail }, { status: 400 });
  }

  try {
    switch (actionData.intent) {
      case "save-owned-resources": {
        const { resources, recruitmentStacks, eventUid, collectedSourceKeys, uncollectedSourceKeys } =
          actionData.payload;
        const savedAt = new Date().toISOString();
        try {
          // Resolve the completion before writing, so a failed lookup does not leave the new resources saved alone.
          const completion = eventUid ? await resolvePickupCompletion(env, currentUser.id, eventUid, ctx) : null;
          const collectedSources =
            collectedSourceKeys?.length || uncollectedSourceKeys?.length
              ? { add: collectedSourceKeys ?? [], remove: uncollectedSourceKeys ?? [] }
              : undefined;
          await createPyroxeneOwnedResource(
            env,
            currentUser.id,
            recruitmentStacks ? { ...resources, recruitmentStacks } : resources,
            collectedSources ? { inputAt: savedAt, collectedSources } : { inputAt: savedAt },
          );
          if (completion) {
            await completeRecruitmentResultWithStudents(env, currentUser.id, completion);
          }
        } catch (error) {
          logger.error("Failed to save pyroxene owned resources", error, {
            operation: "save-owned-resources",
            userId: currentUser.id,
          });
          const revisionConflict = isPlannerStateRevisionConflictError(error);
          return data(
            {
              success: false,
              error: revisionConflict ? t.revisionConflict : t.resourcesSaveFailed,
              ...(revisionConflict ? { revisionConflict: true } : {}),
            },
            { status: revisionConflict ? 409 : 500 },
          );
        }
        return { success: true, savedAt };
      }
      case "save-buy":
        await createBuyPyroxene(env, currentUser.id, actionData.payload.date, actionData.payload.quantity, {
          repeatType: actionData.payload.repeatType,
          monthlyCount: actionData.payload.monthlyCount,
        });
        break;
      case "save-monthly-package":
        await createPyroxeneMonthlyPackage(
          env,
          currentUser.id,
          actionData.payload.startDate,
          actionData.payload.packageType,
          actionData.payload.autoRepurchase,
        );
        if (actionData.payload.options) {
          await updatePyroxenePlannerOptions(
            env,
            currentUser.id,
            (current) => ({
              options: preserveApChargeExceptions(actionData.payload.options as PyroxenePlannerOptions, current),
              result: undefined,
            }),
            { ctx },
          );
        }
        break;
      case "save-ap-package":
        await createPyroxeneApPackage(
          env,
          currentUser.id,
          actionData.payload.startDate,
          actionData.payload.autoRepurchase,
        );
        if (actionData.payload.options) {
          await updatePyroxenePlannerOptions(
            env,
            currentUser.id,
            (current) => ({
              options: preserveApChargeExceptions(actionData.payload.options as PyroxenePlannerOptions, current),
              result: undefined,
            }),
            { ctx },
          );
        }
        break;
      case "save-attendance":
        await createAttendance(env, currentUser.id, actionData.payload.startDate);
        break;
      case "save-other":
        await createOtherPyroxeneGain(
          env,
          currentUser.id,
          actionData.payload.date,
          actionData.payload.resources.pyroxene,
          actionData.payload.resources.oneTimeTicket,
          actionData.payload.resources.tenTimeTicket,
          actionData.payload.description,
        );
        break;
      case "update-event-data":
        await upsertPyroxeneEventData(env, currentUser.id, actionData.payload.eventUid, {
          expectedTrials: actionData.payload.expectedTrials,
          pickupChance: actionData.payload.pickupChance,
          targetTiers: actionData.payload.targetTiers,
        });
        break;
      case "save-options":
        await updatePyroxenePlannerOptions(
          env,
          currentUser.id,
          (current) => ({
            options: preserveApChargeExceptions(actionData.payload.options, current),
            result: undefined,
          }),
          { ctx },
        );
        break;
      case "remove-ap-charge-exception":
        await updatePyroxenePlannerOptions(
          env,
          currentUser.id,
          (current) => ({
            options: {
              ...current,
              consumption: {
                ...current.consumption,
                apChargeExceptions: current.consumption.apChargeExceptions.filter(
                  (exception) => exception.uid !== actionData.payload.uid,
                ),
              },
            },
            result: undefined,
          }),
          { ctx },
        );
        break;
      case "collect-source":
        await upsertCollectedSources(env, currentUser.id, [actionData.payload.sourceKey]);
        break;
      case "uncollect-source":
        await deleteCollectedSource(env, currentUser.id, actionData.payload.sourceKey);
        break;
      case "save-collected-sources": {
        // Saved from the owned-resources dialog, so a failure shows there instead of replacing the page.
        try {
          await updateCollectedSources(env, currentUser.id, {
            add: actionData.payload.collectedSourceKeys,
            remove: actionData.payload.uncollectedSourceKeys,
          });
        } catch (error) {
          logger.error("Failed to save pyroxene received rewards", error, {
            operation: "save-collected-sources",
            userId: currentUser.id,
          });
          const revisionConflict = isPlannerStateRevisionConflictError(error);
          return data(
            {
              success: false,
              error: revisionConflict ? t.revisionConflict : t.rewardsSaveFailed,
              ...(revisionConflict ? { revisionConflict: true } : {}),
            },
            { status: revisionConflict ? 409 : 500 },
          );
        }
        return { success: true };
      }
      case "delete-pickup-completion": {
        let recruitmentGroupUid = actionData.payload.recruitmentGroupUid ?? null;
        if (!recruitmentGroupUid) {
          for (const content of await getPyroxenePlannerContents(env, false, ctx)) {
            if (content.kind === "event" && content.uid === actionData.payload.eventUid) {
              recruitmentGroupUid = content.recruitmentGroupUid;
              break;
            }
          }
        }
        if (recruitmentGroupUid) {
          const [recruitmentResult] = await getRecruitmentResultsByRecruitmentGroupUids(env, currentUser.id, [
            recruitmentGroupUid,
          ]);
          if (recruitmentResult) {
            await deleteRecruitmentResult(env, currentUser.id, recruitmentResult.uid);
          }
        }
        break;
      }
      case "delete-timeline-item":
        await deletePyroxeneTimelineItem(env, currentUser.id, actionData.payload.itemUid);
        break;
    }
  } catch (error) {
    if (isPlannerStateRevisionConflictError(error)) {
      return data({ success: false, error: t.revisionConflict, revisionConflict: true }, { status: 409 });
    }
    logger.error("Failed to update pyroxene planner", error, {
      operation: actionData.intent,
      userId: currentUser.id,
    });
    throw error;
  }

  const sectionByIntent = {
    "save-buy": "buy",
    "save-owned-resources": "owned_resources",
    "save-monthly-package": "monthly_package",
    "save-ap-package": "ap_package",
    "save-attendance": "attendance",
    "save-other": "other",
    "update-event-data": "event_data",
    "save-options": "options",
    "remove-ap-charge-exception": "delete",
    "collect-source": "source",
    "uncollect-source": "source",
    "delete-pickup-completion": "delete",
    "delete-timeline-item": "delete",
  } as const;
  return { success: true, analyticsSection: sectionByIntent[actionData.intent] };
};

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const { title, metaDescription: description } = messages[language];
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

type OwnedResourcesActionResult = {
  success: boolean;
  analyticsSection?: "owned_resources";
  error?: string;
  revisionConflict?: boolean;
  savedAt?: string | null;
};

function sameOwnedValues(left: OwnedResourceValues, right: OwnedResourceValues): boolean {
  return (
    left.resources.pyroxene === right.resources.pyroxene &&
    left.resources.tenTimeTicket === right.resources.tenTimeTicket &&
    left.resources.oneTimeTicket === right.resources.oneTimeTicket &&
    left.stacks.regular === right.stacks.regular &&
    left.stacks.limited === right.stacks.limited
  );
}

type PendingOwnedResourceSave = {
  eventUid: string | null;
  values: OwnedResourceValues;
  collectedSourceKeys: string[];
  uncollectedSourceKeys: string[];
  // Only the received rewards changed: the resources and their input time stay as they are.
  rewardsOnly?: boolean;
};

type LocalEventData = PlannerEventData & { eventUid: string };

function toPickupResources(resources: PickupResources): PickupResources {
  return {
    pyroxene: resources.pyroxene,
    oneTimeTicket: resources.oneTimeTicket,
    tenTimeTicket: resources.tenTimeTicket,
  };
}

function toLocalEventData(rows: (PlannerEventData & { eventUid: string })[]): LocalEventData[] {
  return rows.map(({ eventUid, completed, expectedTrials, pickupChance, targetTiers }) => ({
    eventUid,
    completed,
    expectedTrials,
    pickupChance: pickupChance ?? null,
    targetTiers,
  }));
}

const ZERO_RESOURCES: PickupResources = { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 };
const HIDE_UNTARGETED_STORAGE_KEY = "pyroxene-planner::hide-unfavorited-events";
const RESOURCES_DIALOG_PANEL = "resources";

type PyroxenePlanSavedSection =
  | "owned_resources"
  | "event_data"
  | "source"
  | "options"
  | "delete"
  | "buy"
  | "monthly_package"
  | "ap_package"
  | "attendance"
  | "other";

function isGuestSnapshotUsable(status: string | undefined): boolean {
  return status === "ready" || status === "memory";
}

export default function PyroxenePlanner() {
  const loaderData = useLoaderData<typeof loader>();
  const { signedIn, contents } = loaderData;
  const { showSignIn } = useSignIn();
  const language = useSiteLanguage();
  const t = messages[language];
  const guestPlanner = useGuestPlanner();

  const [initialDate, setInitialDate] = useState<Date | null>(
    loaderData.latestResources.inputAt ? new Date(loaderData.latestResources.inputAt) : null,
  );
  const [initialResources, setInitialResources] = useState<PickupResources>(
    toPickupResources(loaderData.latestResources),
  );
  const [stacks, setStacks] = useState<RecruitmentStacks>(loaderData.latestResources.recruitmentStacks);
  const [localTimelineItems, setLocalTimelineItems] = useState<PyroxeneTimelineItem[]>(loaderData.timelineItems ?? []);
  const [localEventData, setLocalEventData] = useState<LocalEventData[]>(toLocalEventData(loaderData.eventData ?? []));
  const [localCompletions, setLocalCompletions] = useState(loaderData.recruitmentResultCompletions ?? []);
  const [localCollectedSourceKeys, setLocalCollectedSourceKeys] = useState<string[]>(
    loaderData.collectedSourceKeys ?? [],
  );
  const [localFavoritedStudents, setLocalFavoritedStudents] = useState(loaderData.favoritedStudents ?? []);
  const [options, setOptions] = useState<PyroxenePlannerOptions>(loaderData.calcOptions);
  const [hideUntargeted, setHideUntargeted] = useState(false);
  const [resourcesDialogOpen, setResourcesDialogOpen] = useState(false);
  const [methodDialogOpen, setMethodDialogOpen] = useState(false);
  const [incomeAddTab, setIncomeAddTab] = useState<AddTab | null>(null);
  const [selectedEventMissing, setSelectedEventMissing] = useState(false);
  const selectedEventRef = useRef<HTMLDivElement>(null);
  const fetcher = useFetcher<Awaited<ReturnType<typeof action>>>();
  const ownedResourcesFetcher = useFetcher<OwnedResourcesActionResult>();
  const favoriteFetcher = useFetcher();
  const timelineSaveInFlight = useRef(false);
  const pendingOwnedResourceSave = useRef<PendingOwnedResourceSave | null>(null);
  const processedAnalyticsResponse = useRef<Awaited<ReturnType<typeof action>> | null>(null);
  const optionsSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ownedResourceSaveError, setOwnedResourceSaveError] = useState<string | null>(null);

  useEffect(() => {
    try {
      setHideUntargeted(localStorage.getItem(HIDE_UNTARGETED_STORAGE_KEY) === "true");
    } catch {
      // Unavailable storage keeps the default.
    }
  }, []);

  const handleHideUntargetedChange = (value: boolean) => {
    setHideUntargeted(value);
    try {
      localStorage.setItem(HIDE_UNTARGETED_STORAGE_KEY, String(value));
    } catch {
      // Unavailable storage keeps the choice for this tab only.
    }
  };

  const confirmOwnedResourceSave = useCallback(
    (pendingSave: PendingOwnedResourceSave, savedAt?: string | null) => {
      if (!pendingSave.rewardsOnly) {
        setInitialResources(pendingSave.values.resources);
        setStacks(pendingSave.values.stacks);
        setInitialDate(savedAt ? new Date(savedAt) : new Date());
      }
      if (pendingSave.collectedSourceKeys.length > 0 || pendingSave.uncollectedSourceKeys.length > 0) {
        const removed = new Set(pendingSave.uncollectedSourceKeys);
        setLocalCollectedSourceKeys((prev) =>
          [...new Set([...prev, ...pendingSave.collectedSourceKeys])].filter((key) => !removed.has(key)),
        );
      }
      const eventUid = pendingSave.eventUid;
      if (eventUid && signedIn) {
        const content = contents.find((content) => content.kind === "event" && content.uid === eventUid);
        if (content?.kind === "event" && content.recruitmentGroupUid) {
          const recruitmentGroupUid = content.recruitmentGroupUid;
          setLocalCompletions((prev) =>
            prev.some((completion) => completion.eventUid === eventUid)
              ? prev
              : [...prev, { eventUid, recruitmentGroupUid, recruitmentResultUid: null }],
          );
        }
      }
    },
    [contents, signedIn],
  );

  // Server revalidation replaces the local copies.
  useEffect(() => {
    setInitialDate(loaderData.latestResources.inputAt ? new Date(loaderData.latestResources.inputAt) : null);
    setInitialResources(toPickupResources(loaderData.latestResources));
    setStacks(loaderData.latestResources.recruitmentStacks);
  }, [loaderData.latestResources]);
  useEffect(() => setLocalTimelineItems(loaderData.timelineItems ?? []), [loaderData.timelineItems]);
  useEffect(() => setLocalEventData(toLocalEventData(loaderData.eventData ?? [])), [loaderData.eventData]);
  useEffect(
    () => setLocalCompletions(loaderData.recruitmentResultCompletions ?? []),
    [loaderData.recruitmentResultCompletions],
  );
  useEffect(() => setLocalCollectedSourceKeys(loaderData.collectedSourceKeys ?? []), [loaderData.collectedSourceKeys]);
  useEffect(() => setLocalFavoritedStudents(loaderData.favoritedStudents ?? []), [loaderData.favoritedStudents]);
  useEffect(() => {
    if (signedIn) setOptions(loaderData.calcOptions);
  }, [loaderData.calcOptions, signedIn]);

  // Guests read everything from the browser planner.
  useEffect(() => {
    const snapshot = guestPlanner.snapshot;
    if (signedIn || !snapshot || !(isGuestSnapshotUsable(snapshot.status) || snapshot.status === "conflict")) return;
    if (!("envelope" in snapshot)) return;
    const { document, favorites } = snapshot.envelope;
    const pyroxene = document.pyroxene;
    setInitialDate(pyroxene.resources ? new Date(pyroxene.resources.inputAt) : null);
    setInitialResources(pyroxene.resources ? toPickupResources(pyroxene.resources) : ZERO_RESOURCES);
    setStacks(pyroxene.resources?.recruitmentStacks ?? EMPTY_RECRUITMENT_STACKS);
    setLocalTimelineItems(pyroxene.records.map((item) => ({ ...item, userId: 0 })));
    setLocalEventData(
      Object.entries(pyroxene.eventData).map(([eventUid, state]) => ({
        eventUid,
        completed: state.completed,
        expectedTrials: state.expectedTrials,
        pickupChance: state.pickupChance ?? null,
        targetTiers: state.targetTiers,
      })),
    );
    setLocalCollectedSourceKeys(pyroxene.collectedSourceKeys);
    setLocalFavoritedStudents(favorites);
    setOptions(pyroxene.options);
  }, [guestPlanner.snapshot, signedIn]);

  useEffect(() => {
    if (fetcher.state === "idle") timelineSaveInFlight.current = false;
  }, [fetcher.state]);

  useEffect(() => {
    const result = fetcher.data;
    if (
      fetcher.state !== "idle" ||
      !result ||
      !("success" in result) ||
      result.success !== true ||
      !("analyticsSection" in result) ||
      !result.analyticsSection ||
      result === processedAnalyticsResponse.current
    ) {
      return;
    }
    processedAnalyticsResponse.current = result;
    trackGoogleAnalyticsEvent("pyroxene_plan_saved", { section: result.analyticsSection });
  }, [fetcher.data, fetcher.state]);

  useEffect(() => {
    if (ownedResourcesFetcher.state !== "idle") return;
    const pendingSave = pendingOwnedResourceSave.current;
    if (!pendingSave) return;
    pendingOwnedResourceSave.current = null;
    if (!ownedResourcesFetcher.data?.success) {
      setOwnedResourceSaveError(
        ownedResourcesFetcher.data?.error ??
          (pendingSave.rewardsOnly ? t.rewardsSaveFailed : t.resourcesSaveFailed),
      );
      return;
    }
    setOwnedResourceSaveError(null);
    trackGoogleAnalyticsEvent("pyroxene_plan_saved", {
      section: pendingSave.rewardsOnly ? "source" : "owned_resources",
    });
    confirmOwnedResourceSave(pendingSave, ownedResourcesFetcher.data.savedAt);
  }, [confirmOwnedResourceSave, ownedResourcesFetcher.data, ownedResourcesFetcher.state, t]);

  const trackGuestSave = (section: PyroxenePlanSavedSection) => (snapshot: { status: string }) => {
    if (isGuestSnapshotUsable(snapshot.status)) trackGoogleAnalyticsEvent("pyroxene_plan_saved", { section });
  };

  const handleSaveOwnedResources = (
    eventUid: string | null,
    values: OwnedResourceValues,
    collectedSourceKeys: string[] = [],
    uncollectedSourceKeys: string[] = [],
  ) => {
    const ownedResources = toPickupResources(values.resources);
    const inputAt = new Date().toISOString();
    const removed = new Set(uncollectedSourceKeys);
    if (!signedIn) {
      confirmOwnedResourceSave({ eventUid, values, collectedSourceKeys, uncollectedSourceKeys }, inputAt);
      void guestPlanner
        .update((envelope) => ({
          ...envelope,
          document: {
            ...envelope.document,
            pyroxene: {
              ...envelope.document.pyroxene,
              resources: { ...ownedResources, inputAt, recruitmentStacks: values.stacks },
              collectedSourceKeys: [
                ...new Set([...envelope.document.pyroxene.collectedSourceKeys, ...collectedSourceKeys]),
              ]
                .filter((key) => !removed.has(key))
                .sort(),
            },
          },
        }))
        .then(trackGuestSave("owned_resources"));
      return;
    }
    setOwnedResourceSaveError(null);
    pendingOwnedResourceSave.current = { eventUid, values, collectedSourceKeys, uncollectedSourceKeys };
    ownedResourcesFetcher.submit(
      {
        intent: "save-owned-resources",
        payload: {
          resources: ownedResources,
          recruitmentStacks: values.stacks,
          eventUid,
          collectedSourceKeys,
          uncollectedSourceKeys,
        },
      },
      { method: "POST", encType: "application/json" },
    );
  };

  // Received-reward changes alone keep the owned resources and their input time as they are. They share the
  // owned-resources save, so a failure shows beside the resources and other plan saves cannot cancel them.
  const handleSaveCollectedSources = (collectedSourceKeys: string[], uncollectedSourceKeys: string[]) => {
    const pendingSave: PendingOwnedResourceSave = {
      eventUid: null,
      values: ownedValues,
      collectedSourceKeys,
      uncollectedSourceKeys,
      rewardsOnly: true,
    };
    if (!signedIn) {
      confirmOwnedResourceSave(pendingSave);
      const removed = new Set(uncollectedSourceKeys);
      void guestPlanner
        .update((envelope) => ({
          ...envelope,
          document: {
            ...envelope.document,
            pyroxene: {
              ...envelope.document.pyroxene,
              collectedSourceKeys: [
                ...new Set([...envelope.document.pyroxene.collectedSourceKeys, ...collectedSourceKeys]),
              ]
                .filter((key) => !removed.has(key))
                .sort(),
            },
          },
        }))
        .then(trackGuestSave("source"));
      return;
    }
    setOwnedResourceSaveError(null);
    pendingOwnedResourceSave.current = pendingSave;
    ownedResourcesFetcher.submit(
      { intent: "save-collected-sources", payload: { collectedSourceKeys, uncollectedSourceKeys } },
      { method: "POST", encType: "application/json" },
    );
  };

  const handleUpdateEventData = (eventUid: string, patch: PlannerEventDataPatch) => {
    setLocalEventData((prev) => {
      const current = prev.find((entry) => entry.eventUid === eventUid) ?? {
        eventUid,
        completed: false,
        expectedTrials: null,
        pickupChance: null,
      };
      const next: LocalEventData = {
        ...current,
        ...(patch.expectedTrials !== undefined ? { expectedTrials: patch.expectedTrials } : {}),
        ...(patch.pickupChance !== undefined ? { pickupChance: patch.pickupChance } : {}),
        ...(patch.targetTiers !== undefined ? { targetTiers: patch.targetTiers } : {}),
      };
      return [...prev.filter((entry) => entry.eventUid !== eventUid), next];
    });
    if (!signedIn) {
      void guestPlanner
        .update((envelope) => ({
          ...envelope,
          document: {
            ...envelope.document,
            pyroxene: {
              ...envelope.document.pyroxene,
              eventData: withPyroxeneEventDataPatch(envelope.document.pyroxene.eventData, eventUid, patch),
            },
          },
        }))
        .then(trackGuestSave("event_data"));
      return;
    }
    fetcher.submit(
      { intent: "update-event-data", payload: { eventUid, ...patch } },
      { method: "POST", encType: "application/json" },
    );
  };

  const handleDeleteCompletion = (eventUid: string) => {
    if (!signedIn) return;
    const completion = localCompletions.find((entry) => entry.eventUid === eventUid);
    if (!completion) return;
    setLocalCompletions((prev) => prev.filter((entry) => entry.eventUid !== eventUid));
    fetcher.submit(
      {
        intent: "delete-pickup-completion",
        payload: { eventUid, recruitmentGroupUid: completion.recruitmentGroupUid },
      },
      { method: "DELETE", encType: "application/json" },
    );
  };

  const handleDeleteItem = (itemUid: string) => {
    const baseUid = extractPyroxeneTimelineBaseUid(itemUid);
    if (!localTimelineItems.some((item) => item.uid.startsWith(baseUid))) return;
    setLocalTimelineItems((prev) => prev.filter((item) => !item.uid.startsWith(baseUid)));
    if (!signedIn) {
      void guestPlanner
        .update((envelope) => ({
          ...envelope,
          document: {
            ...envelope.document,
            pyroxene: {
              ...envelope.document.pyroxene,
              records: envelope.document.pyroxene.records.filter(
                (record) => extractPyroxeneTimelineBaseUid(record.uid) !== baseUid,
              ),
            },
          },
        }))
        .then(trackGuestSave("delete"));
      return;
    }
    fetcher.submit(
      { intent: "delete-timeline-item", payload: { itemUid } },
      { method: "DELETE", encType: "application/json" },
    );
  };

  const handleFavoriteChange = (contentUid: string, studentUid: string, favorited: boolean) => {
    const without = <T extends { contentUid: string; studentUid: string }>(list: T[]) =>
      list.filter((favorite) => !(favorite.contentUid === contentUid && favorite.studentUid === studentUid));
    setLocalFavoritedStudents((current) =>
      favorited ? [...without(current), { contentUid, studentUid }] : without(current),
    );
    if (!signedIn) {
      void guestPlanner.update((envelope) => ({
        ...envelope,
        favorites: favorited
          ? [...without(envelope.favorites), { contentUid, studentUid }]
          : without(envelope.favorites),
      }));
      return;
    }
    favoriteFetcher.submit(
      { favorite: { contentUid, studentUid, favorited } },
      { action: "/api/contents", method: "POST", encType: "application/json" },
    );
  };

  const saveGuestRecord = (record: GuestPyroxeneRecord, replaceAttendance = false) => {
    setLocalTimelineItems((prev) => [
      ...(replaceAttendance ? prev.filter((item) => item.source !== "attendance") : prev),
      ...guestPyroxeneRecordToTimelineItems(record),
    ]);
    const section =
      record.kind === "buy"
        ? "buy"
        : record.kind === "monthlyPackage"
          ? "monthly_package"
          : record.kind === "apPackage"
            ? "ap_package"
            : record.kind === "attendance"
              ? "attendance"
              : "other";
    void guestPlanner
      .update((envelope) => {
        const retained = replaceAttendance
          ? envelope.document.pyroxene.records.filter((item) => item.source !== "attendance")
          : envelope.document.pyroxene.records;
        return {
          ...envelope,
          document: {
            ...envelope.document,
            pyroxene: {
              ...envelope.document.pyroxene,
              records: sortPlannerStateTimelineRecords([...retained, ...guestPyroxeneRecordToTimelineItems(record)]),
            },
          },
        };
      })
      .then(trackGuestSave(section));
  };

  const ensureTimelineSourcesVisible = (sourceTypes: PyroxenePlannerOptions["timeline"]["display"]) => {
    const display = new Set(options.timeline.display);
    const missing = sourceTypes.filter((type) => !display.has(type));
    if (missing.length === 0) return options;
    if (optionsSaveTimer.current) clearTimeout(optionsSaveTimer.current);
    const nextOptions = { ...options, timeline: { ...options.timeline, display: [...display, ...missing] } };
    setOptions(nextOptions);
    if (!signedIn) void guestPlanner.update((envelope) => updateGuestPlannerOptions(envelope, nextOptions));
    return nextOptions;
  };

  // Returns false when another timeline save is still running.
  const beginTimelineSave = () => {
    if (fetcher.state !== "idle" || timelineSaveInFlight.current) return false;
    timelineSaveInFlight.current = true;
    return true;
  };

  const handleSaveBuy = (
    quantity: number,
    date: Date,
    buyOptions?: { repeatType?: PyroxeneTimelineRepeatType; monthlyCount?: number },
  ) => {
    if (!beginTimelineSave()) return;
    if (!signedIn) {
      saveGuestRecord(
        createGuestRecord({ kind: "buy", quantity, date: date.toISOString(), ...buyOptions }) as GuestPyroxeneRecord,
      );
      timelineSaveInFlight.current = false;
      return;
    }
    setLocalTimelineItems((prev) => [...prev, ...createOptimisticBuyTimelineItems(quantity, date, buyOptions)]);
    fetcher.submit(
      { intent: "save-buy", payload: { quantity, date: date.toISOString(), ...buyOptions } },
      { method: "POST", encType: "application/json" },
    );
  };

  const handleSaveMonthlyPackage = (
    startDate: Date,
    packageType: PyroxeneMonthlyPackageType,
    autoRepurchase: boolean,
  ) => {
    if (!beginTimelineSave()) return;
    if (!signedIn) {
      saveGuestRecord(
        createGuestRecord({
          kind: "monthlyPackage",
          startDate: startDate.toISOString(),
          packageType,
          autoRepurchase,
        }) as GuestPyroxeneRecord,
      );
      ensureTimelineSourcesVisible(["package_onetime"]);
      timelineSaveInFlight.current = false;
      return;
    }
    setLocalTimelineItems((prev) => [
      ...prev,
      ...createOptimisticMonthlyPackageTimelineItems(startDate, packageType, autoRepurchase),
    ]);
    const nextOptions = ensureTimelineSourcesVisible(["package_onetime"]);
    fetcher.submit(
      {
        intent: "save-monthly-package",
        payload: { startDate: startDate.toISOString(), packageType, autoRepurchase, options: nextOptions },
      },
      { method: "POST", encType: "application/json" },
    );
  };

  const handleSaveApPackage = (startDate: Date, autoRepurchase: boolean) => {
    if (!beginTimelineSave()) return;
    if (!signedIn) {
      saveGuestRecord(
        createGuestRecord({
          kind: "apPackage",
          startDate: startDate.toISOString(),
          autoRepurchase,
        }) as GuestPyroxeneRecord,
      );
      ensureTimelineSourcesVisible(["package_ap"]);
      timelineSaveInFlight.current = false;
      return;
    }
    setLocalTimelineItems((prev) => [...prev, ...createOptimisticApPackageTimelineItems(startDate, autoRepurchase)]);
    const nextOptions = ensureTimelineSourcesVisible(["package_ap"]);
    fetcher.submit(
      {
        intent: "save-ap-package",
        payload: { startDate: startDate.toISOString(), autoRepurchase, options: nextOptions },
      },
      { method: "POST", encType: "application/json" },
    );
  };

  const handleSaveAttendance = (startDate: Date) => {
    if (!beginTimelineSave()) return;
    if (!signedIn) {
      saveGuestRecord(
        createGuestRecord({ kind: "attendance", startDate: startDate.toISOString() }) as GuestPyroxeneRecord,
        true,
      );
      timelineSaveInFlight.current = false;
      return;
    }
    setLocalTimelineItems((prev) => [
      ...prev.filter((item) => item.source !== "attendance"),
      ...createOptimisticAttendanceTimelineItems(startDate),
    ]);
    fetcher.submit(
      { intent: "save-attendance", payload: { startDate: startDate.toISOString() } },
      { method: "POST", encType: "application/json" },
    );
  };

  const handleSaveOther = (resources: PickupResources, description: string, date: Date) => {
    if (!beginTimelineSave()) return;
    if (!signedIn) {
      saveGuestRecord(
        createGuestRecord({ kind: "other", resources, description, date: date.toISOString() }) as GuestPyroxeneRecord,
      );
      timelineSaveInFlight.current = false;
      return;
    }
    setLocalTimelineItems((prev) => [...prev, ...createOptimisticOtherTimelineItems(resources, description, date)]);
    fetcher.submit(
      { intent: "save-other", payload: { resources, description, date: date.toISOString() } },
      { method: "POST", encType: "application/json" },
    );
  };

  const handleOptionsChange = (newOptions: PyroxenePlannerOptions) => {
    if (JSON.stringify(newOptions) === JSON.stringify(options)) return;
    setOptions(newOptions);
    if (optionsSaveTimer.current) clearTimeout(optionsSaveTimer.current);
    optionsSaveTimer.current = setTimeout(() => {
      if (!signedIn) {
        void guestPlanner
          .update((envelope) => updateGuestPlannerOptions(envelope, newOptions))
          .then(trackGuestSave("options"));
        return;
      }
      fetcher.submit(
        { intent: "save-options", payload: { options: newOptions } },
        { method: "POST", encType: "application/json" },
      );
    }, 500);
  };

  const handleRemoveApChargeException = (uid: string) => {
    if (!options.consumption.apChargeExceptions.some((exception) => exception.uid === uid)) return;
    setOptions((current) => ({
      ...current,
      consumption: {
        ...current.consumption,
        apChargeExceptions: current.consumption.apChargeExceptions.filter((exception) => exception.uid !== uid),
      },
    }));
    if (!signedIn) {
      void guestPlanner
        .update((envelope) => removeGuestPlannerApChargeException(envelope, uid))
        .then(trackGuestSave("delete"));
      return;
    }
    fetcher.submit(
      { intent: "remove-ap-charge-exception", payload: { uid } },
      { method: "DELETE", encType: "application/json" },
    );
  };

  const eventDataMap = useMemo(
    () => buildPlannerEventDataMap(localEventData, localCompletions),
    [localEventData, localCompletions],
  );
  // A completion saved in this visit has no record uid until the loader runs again, so it opens the editor on its event,
  // which finds the saved record.
  const recordEditLinks = useMemo(
    () =>
      new Map(
        localCompletions.map((completion) => {
          const path = completion.recruitmentResultUid
            ? `pickups/edit/${completion.recruitmentResultUid}`
            : `pickups/edit/new?eventId=${completion.recruitmentGroupUid}`;
          const separator = path.includes("?") ? "&" : "?";
          return [
            completion.eventUid,
            `/my?path=${encodeURIComponent(`${path}${separator}returnTo=/utils/pyroxene`)}`,
          ] as const;
        }),
      ),
    [localCompletions],
  );

  const scheduleItems = usePyroxeneScheduleItems(contents, localFavoritedStudents, localTimelineItems);

  // The display filter does not change the calculation, so it stays out of the calculation input.
  const calcOptions = useMemo<PyroxeneCalculationOptions>(
    () => ({ event: options.event, raid: options.raid, tactical: options.tactical, consumption: options.consumption }),
    [options.event, options.raid, options.tactical, options.consumption],
  );
  const planEndDate = useMemo(
    () => getPyroxenePlanEndDate(scheduleItems, initialDate ?? new Date()),
    [scheduleItems, initialDate],
  );
  const {
    timeline,
    pending: timelinePending,
    error: timelineError,
  } = usePyroxeneTimeline({
    initialDate,
    initialResources,
    eventDataMap,
    scheduleItems,
    options: calcOptions,
    collectedSourceKeys: localCollectedSourceKeys,
    endDate: planEndDate,
    recruitmentStacks: stacks,
    ownedSnapshot: loaderData.recruitmentOwnedSnapshot,
  });
  const displayTimeline = useMemo(
    () => buildPyroxeneDisplayTimeline(timeline, scheduleItems, initialDate ?? new Date(), initialResources),
    [initialDate, initialResources, scheduleItems, timeline],
  );
  const markers = useMemo(() => numberTargetEvents(timeline), [timeline]);

  const sourceSets = useMemo(() => {
    const now = dayjs();
    const collectable = new Set<string>();
    const rewards = new Map<string, PickupResources>();
    for (const item of scheduleItems) {
      if (!item.event?.earnablePyroxene) continue;
      const key = collectedSourceKeyForEventReward(item.event.uid);
      rewards.set(key, { pyroxene: item.event.earnablePyroxene, oneTimeTicket: 0, tenTimeTicket: 0 });
      if (!dayjs(item.event.since).isAfter(now)) collectable.add(key);
    }
    return { collectable, rewards };
  }, [scheduleItems]);
  const completedEventUids = useMemo(
    () => new Set([...eventDataMap].flatMap(([uid, value]) => (value.completed ? [uid] : []))),
    [eventDataMap],
  );
  const rows = useMemo(
    () =>
      buildPlannerTimelineRows(displayTimeline, {
        display: options.timeline.display,
        hideUntargeted,
        selectedEventUid: loaderData.selectedEventUid,
        completedEventUids,
        collectedSourceKeys: new Set(localCollectedSourceKeys),
        collectableSourceKeys: sourceSets.collectable,
        collectedSourceResources: sourceSets.rewards,
        markers,
        language,
      }),
    [
      displayTimeline,
      options.timeline.display,
      hideUntargeted,
      loaderData.selectedEventUid,
      completedEventUids,
      localCollectedSourceKeys,
      sourceSets,
      markers,
      language,
    ],
  );
  const recruitedStudentUids = useMemo(
    () => new Set(loaderData.recruitedStudentUids),
    [loaderData.recruitedStudentUids],
  );
  const activePackages = useMemo(
    () => getActivePyroxenePackages(scheduleItems, initialDate ?? new Date(), language),
    [scheduleItems, initialDate, language],
  );
  const attendanceStart = useMemo(() => {
    const rewardDates = localTimelineItems
      .filter((item) => item.source === "attendance")
      .map((item) => new Date(item.eventAt));
    return getAttendanceStartDate(rewardDates);
  }, [localTimelineItems]);
  const assumptions = useMemo(
    () => buildPyroxeneCalculationAssumptions(scheduleItems, options.event.pickupChance, initialDate ?? new Date()),
    [scheduleItems, options.event.pickupChance, initialDate],
  );

  const selectedEventUid = loaderData.selectedEventUid;
  const selectedEventVisible =
    selectedEventUid !== null &&
    rows.some((row) => row.kind === "event" && row.entry.source.event?.uid === selectedEventUid);
  useEffect(() => {
    setSelectedEventMissing(false);
    if (!selectedEventUid || timelinePending) return;
    const target = selectedEventRef.current;
    if (!selectedEventVisible || !target) {
      setSelectedEventMissing(true);
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    requestAnimationFrame(() => target.focus({ preventScroll: true }));
  }, [timelinePending, selectedEventVisible, selectedEventUid]);

  const receivableRewards = useMemo<ReceivableReward[]>(
    () =>
      timeline.flatMap(({ source, date }) => {
        const key = source.collectedSourceKey;
        if (source.type !== "event_reward" || !key || !sourceSets.collectable.has(key)) return [];
        const reward = sourceSets.rewards.get(key);
        return reward
          ? [{ sourceKey: key, label: source.description ?? "", pyroxene: reward.pyroxene, date: date.toDate() }]
          : [];
      }),
    [timeline, sourceSets],
  );
  const ownedValues = useMemo<OwnedResourceValues>(
    () => ({ resources: initialResources, stacks }),
    [initialResources, stacks],
  );
  const saving = Boolean(signedIn) && (fetcher.state !== "idle" || ownedResourcesFetcher.state !== "idle");
  const guestStatus = guestPlanner.snapshot?.status;
  const hasGuestLegacyConflicts =
    guestPlanner.snapshot && "envelope" in guestPlanner.snapshot
      ? guestPlanner.snapshot.envelope.legacyConflicts.length > 0
      : false;
  const hasGuestData =
    guestPlanner.snapshot &&
    (isGuestSnapshotUsable(guestStatus) || guestStatus === "conflict") &&
    "envelope" in guestPlanner.snapshot
      ? guestPlanner.snapshot.legacySources.pyroxeneCorrupt ||
        guestPlanner.snapshot.legacySources.eventShopsCorrupt ||
        guestPlannerHasImportableData(guestPlanner.snapshot.envelope, new Set(localCollectedSourceKeys))
      : false;
  const revisionConflictError =
    fetcher.data &&
    "revisionConflict" in fetcher.data &&
    fetcher.data.revisionConflict === true &&
    "error" in fetcher.data
      ? String(fetcher.data.error)
      : null;

  const notice = timelineError ? (
    <StatusNotice tone="danger">{t.calculationFailed}</StatusNotice>
  ) : revisionConflictError ? (
    <StatusNotice tone="danger">{revisionConflictError}</StatusNotice>
  ) : ownedResourceSaveError ? (
    <StatusNotice tone="danger">{ownedResourceSaveError}</StatusNotice>
  ) : signedIn && hasGuestLegacyConflicts ? (
    <StatusNotice tone="warning" action={<ImportLink />}>
      {t.legacyConflict}
    </StatusNotice>
  ) : signedIn && hasGuestData ? (
    <StatusNotice tone="neutral" action={<ImportLink />}>
      {t.guestData}
    </StatusNotice>
  ) : !signedIn && guestStatus === "memory" ? (
    <StatusNotice tone="warning">{t.memoryOnly}</StatusNotice>
  ) : !signedIn && guestStatus === "corrupt" ? (
    <StatusNotice
      tone="danger"
      action={
        <Button size="sm" variant="danger-subtle" onClick={guestPlanner.reset}>
          {t.resetData}
        </Button>
      }
    >
      {t.corrupt}
    </StatusNotice>
  ) : !signedIn && hasGuestLegacyConflicts ? (
    <StatusNotice tone="warning">
      {t.guestLegacyConflict}
    </StatusNotice>
  ) : !signedIn && guestStatus === "conflict" ? (
    <StatusNotice tone="warning">{t.otherTab}</StatusNotice>
  ) : !signedIn && guestStatus === "unavailable" ? (
    <StatusNotice tone="danger">{t.storageUnavailable}</StatusNotice>
  ) : !signedIn ? (
    <StatusNotice
      tone="neutral"
      action={
        <Button size="sm" variant="primary" onClick={showSignIn}>
          {t.signIn}
        </Button>
      }
    >
      {t.browserOnly}
    </StatusNotice>
  ) : null;

  const incomeHandlers = {
    onOptionsChange: handleOptionsChange,
    onRemoveApChargeException: handleRemoveApChargeException,
    onDeleteItem: handleDeleteItem,
    onSaveBuy: handleSaveBuy,
    onSaveMonthlyPackage: handleSaveMonthlyPackage,
    onSaveApPackage: handleSaveApPackage,
    onSaveAttendance: handleSaveAttendance,
    onSaveOther: handleSaveOther,
  };

  const basisPanel = (
    <PickupBasisPanel
      value={options.event.pickupChance}
      initialValue={loaderData.calcOptions.event.pickupChance}
      onChange={(pickupChance) => handleOptionsChange({ ...options, event: { pickupChance } })}
    />
  );
  const methodButton = <CalculationMethodButton onClick={() => setMethodDialogOpen(true)} />;
  const incomePanel = (
    <IncomePlanPanel
      options={options}
      activePackages={activePackages}
      attendanceStart={attendanceStart}
      saving={saving}
      handlers={incomeHandlers}
      onAdd={setIncomeAddTab}
    />
  );

  return (
    <V2Page width="wide">
      <PageHeader
        title={t.title}
        description={t.description}
        trailing={
          signedIn ? (
            <span role="status" className="text-xs text-v2-fg-tertiary">
              {saving ? t.saving : null}
            </span>
          ) : null
        }
      />
      <PageMain>
        <div className="@container flex flex-col gap-v2-block-gap">
          {loaderData.namesUnavailable ? <NamesUnavailableNotice /> : null}
          {notice}
          <section aria-label={t.balanceChange} className="rounded-lg bg-v2-surface p-3">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <h2 className="text-sm font-semibold text-v2-fg">{t.balanceChange}</h2>
              <p className="flex items-center gap-3 text-xs text-v2-fg-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-v2-accent" />
                  {t.expectedBalance}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2.5 w-3 rounded-sm bg-v2-accent/15" />
                  {t.expectedRange}
                </span>
              </p>
            </div>
            <Suspense fallback={<div className="h-56" />}>
              <BalanceChart timeline={timeline} markers={markers} />
            </Suspense>
          </section>
          <PlannerSchedule
            rows={rows}
            pending={timelinePending}
            hideUntargeted={hideUntargeted}
            onHideUntargetedChange={handleHideUntargetedChange}
            selectedEventUid={selectedEventUid}
            selectedEventRef={selectedEventRef}
            selectedEventMissing={selectedEventMissing}
            eventDataMap={eventDataMap}
            defaultBasis={options.event.pickupChance}
            recruitedStudentUids={recruitedStudentUids}
            ownedSnapshot={loaderData.recruitmentOwnedSnapshot}
            canRecordCompletion={Boolean(signedIn)}
            favoritesSaving={favoriteFetcher.state !== "idle"}
            recordEditLinks={recordEditLinks}
            eventHandlers={{
              onFavoriteChange: handleFavoriteChange,
              onUpdateEventData: handleUpdateEventData,
              onComplete: (eventUid, values) => handleSaveOwnedResources(eventUid, values),
              onDeleteCompletion: handleDeleteCompletion,
            }}
            incomeHandlers={{ onDeleteItem: handleDeleteItem }}
          />
        </div>
      </PageMain>
      <PageAside>
        <PanelSheet
          panelId={RESOURCES_DIALOG_PANEL}
          title={t.ownedResources}
          description={formatInputAt(initialDate, language)}
          Icon={WalletIcon}
          headerAction={<OwnedResourcesHeaderAction onEdit={() => setResourcesDialogOpen(true)} />}
        >
          <OwnedResourceList values={ownedValues} />
        </PanelSheet>
        <PanelSheet panelId="basis" title={t.basis} Icon={ChartBarIcon} headerAction={methodButton}>
          {basisPanel}
        </PanelSheet>
        <PanelSheet panelId="income" title={t.incomePlan} Icon={ArrowTrendingUpIcon}>
          {incomePanel}
        </PanelSheet>
        <AsideLinks
          items={[
            { key: "futures", title: t.futures, Icon: CalendarIcon, to: "/futures" },
            { key: "planner", title: t.fullPlanner, Icon: Squares2X2Icon, to: "/planner" },
          ]}
        />
      </PageAside>
      <MobileActionBar
        panels={[
          { panelId: RESOURCES_DIALOG_PANEL, title: t.ownedResources, Icon: WalletIcon },
          { panelId: PLAN_SHEET_PANEL_ID, title: t.plan, Icon: AdjustmentsHorizontalIcon },
        ]}
      />
      <PlanSheet
        title={t.plan}
        Icon={AdjustmentsHorizontalIcon}
        sections={[
          { key: "basis", title: t.basis, Icon: ChartBarIcon, headerAction: methodButton, content: basisPanel },
          {
            key: "income",
            title: t.incomePlan,
            Icon: ArrowTrendingUpIcon,
            content: incomePanel,
          },
        ]}
      />
      <OwnedResourcesDialog
        open={resourcesDialogOpen}
        title={t.ownedResources}
        submitLabel={t.save}
        initialValues={ownedValues}
        rewards={receivableRewards}
        initialReceived={localCollectedSourceKeys}
        saving={ownedResourcesFetcher.state !== "idle"}
        onClose={() => setResourcesDialogOpen(false)}
        onSubmit={(values, received) => {
          const before = new Set(localCollectedSourceKeys);
          const keys = receivableRewards.map(({ sourceKey }) => sourceKey);
          const collected = keys.filter((key) => received.has(key) && !before.has(key));
          const uncollected = keys.filter((key) => !received.has(key) && before.has(key));
          // Saving the resources dates them now. When only the received rewards changed, keep that date, so
          // income planned since the last input still counts.
          if (sameOwnedValues(values, ownedValues) && (collected.length > 0 || uncollected.length > 0)) {
            handleSaveCollectedSources(collected, uncollected);
          } else {
            handleSaveOwnedResources(null, values, collected, uncollected);
          }
          setResourcesDialogOpen(false);
        }}
      />
      <AddIncomeDialog
        key={incomeAddTab ?? "closed"}
        tab={incomeAddTab}
        onClose={() => setIncomeAddTab(null)}
        saving={saving}
        handlers={incomeHandlers}
      />
      <CalculationMethodDialog
        open={methodDialogOpen}
        onClose={() => setMethodDialogOpen(false)}
        assumptions={assumptions}
      />
    </V2Page>
  );
}

function ImportLink() {
  const t = messages[useSiteLanguage()];
  return (
    <a
      href={useHref(PYROXENE_GUEST_IMPORT_HREF)}
      className="text-sm font-medium text-v2-link underline-offset-2 hover:underline"
    >
      {t.review}
    </a>
  );
}
