import { CalendarIcon, Cog6ToothIcon, CreditCardIcon, QuestionMarkCircleIcon } from "@heroicons/react/24/outline";
import { nanoid } from "nanoid/non-secure";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, useFetcher, useLoaderData, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { type EventImage, timelineContentEventImage } from "~/domain/event-image";
import { calculateShopApRequirement } from "~/domain/event-shop/calculations/calculate-shop-ap";
import { calculateResourceLedger } from "~/domain/event-shop/calculations/ledger";
import {
  convertClueSearchCostsToPoints,
  filterClueSearchShopResources,
  resolveClueSearchExchange,
} from "~/domain/event-shop/clue-search";
import { calculateBonusSummary } from "~/lib/event-shop/hooks/useBonusCalculation";
import type { ShopState } from "~/lib/event-shop/hooks/useShopState";
import { calculateMinigamePaymentCosts } from "~/domain/event-shop/utils";
import { DEFAULT_CARD_FLIP_STRATEGY } from "~/domain/event-shop";
import { type CardGamePlan, cardGameRemaining } from "~/domain/event-shop/card-game";
import { createDefaultJankenPlannerEntry, deriveJankenPlan, getJankenResourceRoles } from "~/domain/event-shop/janken";
import { resolveCardFlipMinigameInputs } from "~/domain/card-flip-strategy";
import { useGuestPlanner } from "~/components/features/futures";
import Page from "~/components/features/layout/Page";
import { Button, Callout, EmptyView } from "~/components/primitives";
import type {
  ApPlannerCalculation,
  ApPlannerEvent,
  ApPlannerEventPlan,
  ApPackagePurchaseRecord,
  ApPlannerPreviousEvent,
  ApPlannerState,
  ApRefillSuggestion,
} from "~/domain/ap-planner";
import {
  addApChargeException,
  apPackagePanelSummary,
  calculateApPlannerEvent,
  comfortMaximum,
  createEmptyApPlannerState,
  hasApShopTarget,
  normalizeApPlannerState,
} from "~/domain/ap-planner";
import {
  addGuestPlannerApChargeException,
  guestPlannerEventShopPlans,
  removeGuestPlannerApChargeException,
  setGuestPlannerApChargeCount,
} from "~/domain/guest-planner";
import type { PlannerStateDocumentV1 } from "~/domain/planner-state";
import type { JankenPlannerEntry } from "~/domain/planner-state";
import type { PyroxeneApChargeException } from "~/domain/pyroxene-planner";
import { defaultPyroxenePlannerOptions } from "~/domain/pyroxene-planner";
import dayjs from "~/lib/dayjs";
import { getEventMetadata } from "~/models/event-content";
import { isPlannerStateRevisionConflictError, updateApPlannerState } from "~/models/planner-state";
import { updatePyroxenePlannerOptions } from "~/models/pyroxene-planner";
import { getTimelineContent } from "~/models/timeline-dates.server";
import { trackGoogleAnalyticsEvent, trackGoogleAnalyticsEventOncePerPage } from "~/lib/google-analytics-events.client";
import { ApPlannerConditionsPanelContent } from "~/routes/utils.ap._components/ApPlannerConditionsPanel";
import ApCalculationMethodSheet from "~/routes/utils.ap._components/ApCalculationMethodSheet";
import ApPlannerConditionsSheet, {
  type ApPlannerConditionValues,
} from "~/routes/utils.ap._components/ApPlannerConditionsSheet";
import ApPlannerListSkeleton from "~/routes/utils.ap._components/ApPlannerListSkeleton";
import ApTimelineEvent from "~/routes/utils.ap._components/ApTimelineEvent";
import type { IntegratedPlannerShopEvent, IntegratedPlannerTimelineEvent } from "~/views/integrated-planner";
import { getIntegratedPlannerData } from "~/views/integrated-planner";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { AP_CHARGE_EXCEPTION_OVERLAP_MESSAGES } from "~/routes/utils.ap._components/ap-charge-overlap";
import { loadPlannerNamer } from "~/views/planner-namer";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

const KST = "Asia/Seoul";
const EMPTY_JANKEN_STAGE_PLAYS: Record<string, number> = {};
// Thrown inside the options update and recognized again in the catch below; the response is in the request language.
const AP_CHARGE_EXCEPTION_OVERLAP_MESSAGE = AP_CHARGE_EXCEPTION_OVERLAP_MESSAGES.ko;
const messages = defineMessages({
  ko: {
    title: "AP 플래너",
    description: "이벤트 상점 목표에 필요한 AP와 AP 모으기 순서를 확인해보세요",
    checkRequest: "요청 내용을 확인해주세요.",
    signInRequired: "로그인이 필요해요.",
    checkSettings: "플레이 조건을 확인해주세요.",
    checkEnteredSettings: "입력한 플레이 조건을 확인해주세요.",
    cafeRankFirst: "카페 랭크를 먼저 입력해주세요.",
    conflict: "다른 탭이나 기기에서 플래너가 바뀌었어요. 최신 내용을 확인한 뒤 다시 시도해주세요.",
    bothSaveFailed: "AP 조건과 매일 AP 충전 설정을 저장하지 못했어요. 입력값은 유지돼요. 다시 시도해주세요.",
    apSaveFailed: "AP 조건을 저장하지 못했어요. 입력값은 유지돼요. 다시 시도해주세요.",
    refillSaveFailed: "매일 AP 충전 설정을 저장하지 못했어요. 입력값은 유지돼요. 다시 시도해주세요.",
    checkEvent: "이벤트를 확인해주세요.",
    shopUnavailable: "이벤트 상점 정보를 확인할 수 없어요.",
    tooManyPlans: "AP 모으기 계산이 너무 많아요.",
    checkAccessTime: "접속할 시각을 확인해주세요.",
    eventTimesUnavailable: "이벤트 시작·종료 시각을 확인할 수 없어요.",
    accessOutsideEvent: "이벤트 시작 이후 종료 전 시각을 입력해주세요.",
    planMissing: "먼저 AP 모으기 계산을 등록해주세요.",
    checkException: "AP 충전 예외를 확인해주세요.",
    settingsSaveFailed: "플레이 조건을 저장하지 못했어요. 다시 시도해주세요.",
    pyroxeneSaveFailed: "청휘석 플래너 설정을 저장하지 못했어요. 다시 시도해주세요.",
    planSaveFailed: "AP 모으기 계산을 저장하지 못했어요. 다시 시도해주세요.",
    accountUnavailable: "계정 AP 플래너 정보를 불러오지 못했어요.",
    shopLoadFailed: "이벤트 상점 정보를 불러오지 못했어요.",
    shopStateLoadFailed: "상점 계산 상태를 불러오지 못했어요.",
    guestCorrupt: "게스트 플래너 저장을 읽지 못했어요.",
    guestUnavailable: "게스트 플래너 저장소를 사용할 수 없어요.",
    treasureHunt: "보물찾기가 포함된 AP는 이벤트 상점 계산기에서 확인해주세요.",
    rewardPending: "해당 이벤트의 퀘스트/미니게임 보상 데이터를 준비중이에요. 조금만 기다려주세요.",
    endUnknown: "이벤트 종료 시각을 확인할 수 없어 AP를 계산하지 못했어요.",
    calculationFailed: "이 이벤트의 AP 계산을 완료하지 못했어요.",
    months: {
      1: "1월",
      2: "2월",
      3: "3월",
      4: "4월",
      5: "5월",
      6: "6월",
      7: "7월",
      8: "8월",
      9: "9월",
      10: "10월",
      11: "11월",
      12: "12월",
    },
    yearLabel: (year: string) => `${year}년`,
    monthEvents: (month: string) => `${month} 이벤트 AP`,
    guestApSaveKept: "게스트 AP 플래너를 저장하지 못했어요. 입력을 보존하고 다시 시도해주세요.",
    guestApSaveFailed: "게스트 AP 플래너를 저장하지 못했어요. 다시 시도해주세요.",
    conditionsSaveKept: "플레이 조건을 저장하지 못했어요. 입력값은 유지돼요. 다시 시도해주세요.",
    guestSaveKept: "게스트 플래너를 저장하지 못했어요. 입력값은 유지돼요. 다시 시도해주세요.",
    pyroxenePlanner: "청휘석 플래너",
    pyroxeneShort: "청휘석",
    pyroxeneLinkHelp: "AP 충전 설정도 함께 관리해요",
    fullPlanner: "통합 플래너",
    fullShort: "통합",
    fullLinkHelp: "이벤트 일정을 날짜별로 확인해보세요",
    settings: "플레이 조건",
    settingsHelp: "AP 계산에 필요한 조건을 설정해주세요",
    edit: "수정",
    dataLoadFailed: "일정이나 이벤트 상점 정보를 불러오지 못했어요.",
    guestConflict: "여러 탭의 게스트 계획을 안전하게 저장하지 못했어요.",
    guestLoadFailed: "게스트 플래너 저장을 불러오지 못했어요.",
    browserStorageUnavailable: "이 브라우저의 저장소를 사용할 수 없어요.",
    guestMemory: "게스트 AP 플래너를 브라우저에 저장하지 못했어요.",
    eventNotFound: "요청한 이벤트를 찾지 못했어요.",
    listHeading: "이벤트 별 AP 계획",
    method: "계산 방식",
    empty: "표시할 이벤트 상점이 없어요",
  },
  en: {
    title: "AP Planner",
    description: "See the AP your event shop targets need and the steps for stockpiling it",
    checkRequest: "Check your request.",
    signInRequired: "Please sign in.",
    checkSettings: "Check your play settings.",
    checkEnteredSettings: "Check the play settings you entered.",
    cafeRankFirst: "Enter your Cafe Rank first.",
    conflict: "The planner changed in another tab or on another device. Check the latest data and try again.",
    bothSaveFailed: "Couldn't save your AP settings and daily AP refills. What you entered is kept, so try again.",
    apSaveFailed: "Couldn't save your AP settings. What you entered is kept, so try again.",
    refillSaveFailed: "Couldn't save your daily AP refills. What you entered is kept, so try again.",
    checkEvent: "Check the event.",
    shopUnavailable: "Couldn't check the event shop.",
    tooManyPlans: "You have too many AP stockpile plans.",
    checkAccessTime: "Check the login time.",
    eventTimesUnavailable: "Couldn't check when the event starts and ends.",
    accessOutsideEvent: "Enter a time after the event starts and before it ends.",
    planMissing: "Add an AP stockpile plan first.",
    checkException: "Check the AP refill exception.",
    settingsSaveFailed: "Couldn't save your play settings. Please try again.",
    pyroxeneSaveFailed: "Couldn't save your Pyroxene Planner settings. Please try again.",
    planSaveFailed: "Couldn't save the AP stockpile plan. Please try again.",
    accountUnavailable: "Couldn't load your account's AP Planner data.",
    shopLoadFailed: "Couldn't load the event shop.",
    shopStateLoadFailed: "Couldn't load your shop plan.",
    guestCorrupt: "Couldn't read the saved signed-out planner.",
    guestUnavailable: "The signed-out planner storage is unavailable.",
    treasureHunt: "For AP that includes Treasure Hunt, use the event's Shop Calculator.",
    rewardPending: "Quest and minigame reward data for this event is not ready yet. Please wait a little.",
    endUnknown: "Couldn't calculate AP because the event's end time is unknown.",
    calculationFailed: "Couldn't finish the AP calculation for this event.",
    months: {
      1: "January",
      2: "February",
      3: "March",
      4: "April",
      5: "May",
      6: "June",
      7: "July",
      8: "August",
      9: "September",
      10: "October",
      11: "November",
      12: "December",
    },
    yearLabel: (year: string) => year,
    monthEvents: (month: string) => `Event AP, ${month}`,
    guestApSaveKept: "Couldn't save the signed-out AP planner. What you entered is kept, so try again.",
    guestApSaveFailed: "Couldn't save the signed-out AP planner. Please try again.",
    conditionsSaveKept: "Couldn't save your play settings. What you entered is kept, so try again.",
    guestSaveKept: "Couldn't save the signed-out planner. What you entered is kept, so try again.",
    pyroxenePlanner: "Pyroxene Planner",
    pyroxeneShort: "Pyroxenes",
    pyroxeneLinkHelp: "Also manages your AP refill settings",
    fullPlanner: "Full Planner",
    fullShort: "Planner",
    fullLinkHelp: "Check event schedules by date",
    settings: "Play Settings",
    settingsHelp: "Set what the AP calculation needs",
    edit: "Edit",
    dataLoadFailed: "Couldn't load the schedule or the event shops.",
    guestConflict: "Couldn't safely save guest plans edited in several tabs.",
    guestLoadFailed: "Couldn't load the saved signed-out planner.",
    browserStorageUnavailable: "Storage in this browser is unavailable.",
    guestMemory: "Couldn't save the signed-out AP planner in this browser.",
    eventNotFound: "Couldn't find the requested event.",
    listHeading: "AP Plans by Event",
    method: "How It's Calculated",
    empty: "There are no event shops to show",
  },
});

type ApActionResult = {
  success: boolean;
  intent?: string;
  eventUid?: string;
  requestId?: string;
  error?: string;
  revisionConflict?: boolean;
  failedDocuments?: Array<"ap" | "pyroxene">;
};

type ApConditionField = "accountLevel" | "cafeRank" | "comfort" | "tacticalApShopCount";

type ApDisplayEvent = Pick<ApPlannerEvent, "timelineUid" | "name" | "startAt" | "exchangeUntil"> & {
  runType?: IntegratedPlannerTimelineEvent["runType"] | null;
  endAt: string | null;
  eventImage: EventImage | null;
  shop: IntegratedPlannerShopEvent;
};

type CalculatedApEvent = {
  event: ApDisplayEvent;
  calculation: ApPlannerCalculation | null;
  calculationError: string | null;
  /** The event's quest or minigame reward data is not ready yet; an expected state, not a failure. */
  rewardDataPending: boolean;
  shopTargetExists: boolean;
  plan: ApPlannerEventPlan | null;
  actionError: string | null;
};

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const { title, description } = messages[language];
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const logger = getLogger(env, ctx, { route: "utils.ap.loader" });
  const [user, { namer, namesUnavailable }] = await Promise.all([
    getActiveSensei(env, request),
    loadPlannerNamer(env, language, (error) => logger.error("Failed to read planner names", error)),
  ]);
  const planner = await getIntegratedPlannerData(env, user?.id ?? null, ctx, namer);
  return { ...planner, namesUnavailable, signedIn: user !== null, now: new Date().toISOString() };
};

function actionResponse(
  success: boolean,
  intent: string,
  eventUid?: string,
  error?: string,
  status = 200,
  revisionConflict = false,
  requestId?: string,
  failedDocuments?: Array<"ap" | "pyroxene">,
) {
  return data<ApActionResult>(
    {
      success,
      intent,
      ...(eventUid ? { eventUid } : {}),
      ...(requestId ? { requestId } : {}),
      ...(error ? { error } : {}),
      ...(revisionConflict ? { revisionConflict: true } : {}),
      ...(failedDocuments ? { failedDocuments } : {}),
    },
    { status },
  );
}

function formString(formData: FormData, key: string, maxLength = 512): string | null {
  const value = formData.get(key);
  return typeof value === "string" && value.length > 0 && value.length <= maxLength ? value : null;
}

function formInteger(formData: FormData, key: string, minimum: number, maximum: number): number | null {
  const value = formData.get(key);
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : null;
}

async function updateAccountApState<T>(
  env: Env,
  userId: number,
  update: (current: ApPlannerState) => { state: ApPlannerState; result: T },
  ctx?: ExecutionContext,
) {
  return updateApPlannerState(
    env,
    userId,
    async (_transaction, current) => {
      const result = update(current ?? createEmptyApPlannerState());
      return { state: result.state, result: result.result };
    },
    { ctx },
  );
}

async function canonicalShopEvent(env: Env, eventUid: string, ctx?: ExecutionContext) {
  const metadata = await getEventMetadata(env, eventUid, ctx);
  const content = await getTimelineContent(env, eventUid, { ctx });
  if (metadata?.contentType !== "event" || !metadata.shopAvailable || !content) return null;
  return content;
}

export const action = async ({ request, context }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const language = parseSiteAddress(new URL(request.url).pathname).language;
  const t = messages[language];
  const user = await getActiveSensei(env, request);
  const formData = await request.formData();
  const intent = formString(formData, "intent", 80);
  const eventUid = formString(formData, "eventUid", 200) ?? undefined;
  const requestId = formString(formData, "requestId", 80) ?? undefined;
  const respond = (
    success: boolean,
    responseIntent: string,
    responseEventUid?: string,
    error?: string,
    status = 200,
    revisionConflict = false,
    failedDocuments?: Array<"ap" | "pyroxene">,
  ) =>
    actionResponse(
      success,
      responseIntent,
      responseEventUid,
      error,
      status,
      revisionConflict,
      requestId,
      failedDocuments,
    );
  if (!intent) return respond(false, "unknown", eventUid, t.checkRequest, 400);
  if (!user) return respond(false, intent, eventUid, t.signInRequired, 401);

  try {
    if (intent === "save-conditions") {
      const accountLevelRaw = formData.get("accountLevel");
      const cafeRankRaw = formData.get("cafeRank");
      const comfortRaw = formData.get("comfort");
      const tacticalApShopCount = formInteger(formData, "tacticalApShopCount", 0, 4);
      const apChargeCount = formInteger(formData, "apChargeCount", 0, 20);
      const saveAp = formData.get("saveAp") === "true";
      const savePyroxene = formData.get("savePyroxene") === "true";
      if (
        typeof accountLevelRaw !== "string" ||
        typeof cafeRankRaw !== "string" ||
        typeof comfortRaw !== "string" ||
        tacticalApShopCount === null ||
        apChargeCount === null ||
        (!saveAp && !savePyroxene)
      ) {
        return respond(false, intent, undefined, t.checkSettings, 400);
      }
      const parseNullable = (raw: string, field: "accountLevel" | "cafeRank" | "comfort") => {
        if (raw === "") return null;
        const min = field === "comfort" ? 0 : 1;
        const max = field === "accountLevel" ? 90 : field === "cafeRank" ? 10 : 5_500;
        return formInteger(formData, field, min, max);
      };
      const accountLevel = parseNullable(accountLevelRaw, "accountLevel");
      const cafeRank = parseNullable(cafeRankRaw, "cafeRank");
      const comfort = parseNullable(comfortRaw, "comfort");
      if (
        (accountLevelRaw !== "" && accountLevel === null) ||
        (cafeRankRaw !== "" && cafeRank === null) ||
        (comfortRaw !== "" && comfort === null)
      ) {
        return respond(false, intent, undefined, t.checkEnteredSettings, 400);
      }
      if (cafeRank === null && comfortRaw !== "") {
        return respond(false, intent, undefined, t.cafeRankFirst, 400);
      }
      if (cafeRank !== null && comfort !== null && comfort > comfortMaximum(cafeRank)) {
        return respond(false, intent, undefined, t.checkEnteredSettings, 400);
      }

      const updates: Array<{ document: "ap" | "pyroxene"; run: () => Promise<void> }> = [];
      if (saveAp) {
        updates.push({
          document: "ap",
          run: async () => {
            await updateAccountApState(
              env,
              user.id,
              (current) => {
                let next = current;
                next = updateCondition(next, "accountLevel", accountLevel, language);
                next = updateCondition(next, "cafeRank", cafeRank, language);
                next = updateCondition(next, "comfort", comfort, language);
                next = updateCondition(next, "tacticalApShopCount", tacticalApShopCount, language);
                return { state: next, result: undefined };
              },
              ctx,
            );
          },
        });
      }
      if (savePyroxene) {
        updates.push({
          document: "pyroxene",
          run: async () => {
            await updatePyroxenePlannerOptions(
              env,
              user.id,
              (current) => ({
                options: { ...current, consumption: { ...current.consumption, apChargeCount } },
                result: undefined,
              }),
              { ctx },
            );
          },
        });
      }
      const results = await Promise.allSettled(updates.map(({ run }) => run()));
      const failedDocuments = results.flatMap((result, index) => {
        if (result.status !== "rejected") return [];
        const update = updates[index];
        if (!update) throw new Error("Missing AP planner update for settled request");
        return [update.document];
      });
      if (failedDocuments.length > 0) {
        const hasRevisionConflict = results.some(
          (result) => result.status === "rejected" && isPlannerStateRevisionConflictError(result.reason),
        );
        const error = hasRevisionConflict
          ? t.conflict
          : failedDocuments.length === 2
            ? t.bothSaveFailed
            : failedDocuments[0] === "ap"
              ? t.apSaveFailed
              : t.refillSaveFailed;
        return respond(
          false,
          intent,
          undefined,
          error,
          hasRevisionConflict ? 409 : 500,
          hasRevisionConflict,
          failedDocuments,
        );
      }
      return respond(true, intent);
    }

    if (intent === "add-plan" || intent === "remove-plan") {
      if (!eventUid) return respond(false, intent, undefined, t.checkEvent, 400);
      if (intent === "add-plan") {
        if (!(await canonicalShopEvent(env, eventUid, ctx)))
          return respond(false, intent, eventUid, t.shopUnavailable, 404);
      }
      await updateAccountApState(
        env,
        user.id,
        (current) => {
          const eventPlans = { ...current.eventPlans };
          if (intent === "add-plan") {
            if (!Object.hasOwn(eventPlans, eventUid) && Object.keys(eventPlans).length >= 500) {
              throw new Error(t.tooManyPlans);
            }
            eventPlans[eventUid] ??= { accessAt: null };
          } else {
            delete eventPlans[eventUid];
          }
          return { state: { ...current, eventPlans }, result: undefined };
        },
        ctx,
      );
      return respond(true, intent, eventUid);
    }

    if (intent === "add-plan-with-access") {
      const rawAccessAt = formString(formData, "accessAt", 40);
      if (!eventUid || !rawAccessAt || !Number.isFinite(Date.parse(rawAccessAt))) {
        return respond(false, intent, eventUid, t.checkAccessTime, 400);
      }
      const content = await canonicalShopEvent(env, eventUid, ctx);
      if (!content?.startAt || !content.endAt) {
        return respond(false, intent, eventUid, t.eventTimesUnavailable, 400);
      }
      if (
        Date.parse(rawAccessAt) < Date.parse(content.startAt) ||
        Date.parse(rawAccessAt) >= Date.parse(content.endAt)
      ) {
        return respond(false, intent, eventUid, t.accessOutsideEvent, 400);
      }
      await updateAccountApState(
        env,
        user.id,
        (current) => {
          const eventPlans = { ...current.eventPlans };
          if (!Object.hasOwn(eventPlans, eventUid) && Object.keys(eventPlans).length >= 500) {
            throw new Error(t.tooManyPlans);
          }
          eventPlans[eventUid] = {
            ...eventPlans[eventUid],
            accessAt: new Date(rawAccessAt).toISOString(),
          };
          return { state: { ...current, eventPlans }, result: undefined };
        },
        ctx,
      );
      return respond(true, intent, eventUid);
    }

    if (intent === "save-access-time") {
      const rawAccessAt = formString(formData, "accessAt", 40);
      if (!eventUid || !rawAccessAt || !Number.isFinite(Date.parse(rawAccessAt))) {
        return respond(false, intent, eventUid, t.checkAccessTime, 400);
      }
      const content = await canonicalShopEvent(env, eventUid, ctx);
      if (!content?.startAt || !content.endAt) {
        return respond(false, intent, eventUid, t.eventTimesUnavailable, 400);
      }
      if (
        Date.parse(rawAccessAt) < Date.parse(content.startAt) ||
        Date.parse(rawAccessAt) >= Date.parse(content.endAt)
      ) {
        return respond(false, intent, eventUid, t.accessOutsideEvent, 400);
      }
      await updateAccountApState(
        env,
        user.id,
        (current) => {
          const plan = current.eventPlans[eventUid];
          if (!plan) throw new Error(t.planMissing);
          return {
            state: {
              ...current,
              eventPlans: {
                ...current.eventPlans,
                [eventUid]: { ...plan, accessAt: new Date(rawAccessAt).toISOString() },
              },
            },
            result: undefined,
          };
        },
        ctx,
      );
      return respond(true, intent, eventUid);
    }

    if (intent === "apply-charge-exception") {
      const startDate = formString(formData, "startDate", 10);
      const endDate = formString(formData, "endDate", 10);
      const count = formInteger(formData, "count", 0, 20);
      const uid = formString(formData, "uid", 128);
      const exception: PyroxeneApChargeException | null =
        startDate && endDate && count !== null && uid ? { uid, startDate, endDate, count } : null;
      if (
        !exception ||
        !startDate ||
        !endDate ||
        startDate > endDate ||
        !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(endDate)
      ) {
        return respond(false, intent, eventUid, t.checkException, 400);
      }
      await updatePyroxenePlannerOptions(
        env,
        user.id,
        (current) => {
          const result = addApChargeException(current.consumption.apChargeExceptions, exception);
          if (result.overlap) throw new Error(AP_CHARGE_EXCEPTION_OVERLAP_MESSAGE);
          return {
            options: { ...current, consumption: { ...current.consumption, apChargeExceptions: result.exceptions } },
            result: undefined,
          };
        },
        { ctx },
      );
      return respond(true, intent, eventUid);
    }

    if (intent === "remove-charge-exception") {
      const uid = formString(formData, "uid", 128);
      if (!uid) return respond(false, intent, eventUid, t.checkException, 400);
      await updatePyroxenePlannerOptions(
        env,
        user.id,
        (current) => ({
          options: {
            ...current,
            consumption: {
              ...current.consumption,
              apChargeExceptions: current.consumption.apChargeExceptions.filter((exception) => exception.uid !== uid),
            },
          },
          result: undefined,
        }),
        { ctx },
      );
      return respond(true, intent, eventUid);
    }

    return respond(false, intent, eventUid, t.checkRequest, 400);
  } catch (error) {
    if (isPlannerStateRevisionConflictError(error)) {
      return respond(false, intent, eventUid, t.conflict, 409, true);
    }
    if (error instanceof Error && error.message === AP_CHARGE_EXCEPTION_OVERLAP_MESSAGE) {
      return respond(false, intent, eventUid, AP_CHARGE_EXCEPTION_OVERLAP_MESSAGES[language], 409);
    }
    if (
      intent === "apply-charge-exception" &&
      error instanceof Error &&
      error.message.includes("AP 충전 예외를 확인")
    ) {
      return respond(false, intent, eventUid, t.checkException, 400);
    }
    if (error instanceof Error && [t.cafeRankFirst, t.planMissing].includes(error.message)) {
      return respond(false, intent, eventUid, error.message, 400);
    }
    if (intent === "apply-charge-exception" && error instanceof Error && error.message.includes("겹쳐")) {
      return respond(false, intent, eventUid, AP_CHARGE_EXCEPTION_OVERLAP_MESSAGES[language], 409);
    }
    const message =
      intent === "save-conditions"
        ? t.settingsSaveFailed
        : intent === "apply-charge-exception" || intent === "remove-charge-exception"
          ? t.pyroxeneSaveFailed
          : t.planSaveFailed;
    return respond(false, intent, eventUid, message, 500);
  }
};

function isUsableGuestSnapshot(snapshot: ReturnType<typeof useGuestPlanner>["snapshot"]) {
  return Boolean(snapshot && "envelope" in snapshot);
}

function calculateShopRequiredAp(
  shop: IntegratedPlannerShopEvent,
  state: PlannerStateDocumentV1["eventShops"][string],
  savedJankenEntry: JankenPlannerEntry | null,
  savedCardGamePlan: CardGamePlan | null,
): {
  requiredAp: number;
  breakdown: { firstClearAp: number; questSweepAp: number; extraSweepAp: number };
  hasUnobtainableTargets: boolean;
} | null {
  if (!shop.content || !state) throw new Error("상점 계산 상태를 확인할 수 없어요.");
  const { stages, shopResources, eventRewardBonus, minigameConfig } = shop.content;
  // Treasure hunt needs the shop screen's worker-backed estimate. Never present
  // the legacy helpers' empty result as a complete AP requirement.
  if (minigameConfig?.minigameType === "treasure_hunt" && state.minigamePlayCount > 0) return null;
  const clueExchange = resolveClueSearchExchange(minigameConfig, shopResources);
  const visibleShopResources = filterClueSearchShopResources(shopResources, clueExchange);
  let jankenStagePlays: Record<string, number> | undefined;
  let jankenClearedStageUids: readonly string[] | undefined;
  let jankenScore: { currentScore: number; averageScore: number | null } | undefined;
  if (minigameConfig?.minigameType === "janken") {
    if (!shop.jankenDefaultProgress || minigameConfig.janken?.status !== "available") {
      throw new Error("Janken progress is unavailable");
    }
    const jankenEntry = savedJankenEntry ?? createDefaultJankenPlannerEntry(shop.jankenDefaultProgress);
    const resourceRoles = getJankenResourceRoles(
      minigameConfig.janken,
      visibleShopResources.map(({ paymentResource }) => paymentResource.uid),
      shop.jankenStudentGrowthUid,
    );
    const linkedShopLedger = calculateResourceLedger({
      shopResources: visibleShopResources,
      itemQuantities: state.itemQuantities,
      itemPurchaseDays: state.itemPurchaseDays,
      existingPaymentItemQuantities: state.existingPaymentItemQuantities,
      stages,
      includeFirstClear: state.includeFirstClear,
      minigameStartRound: state.minigameStartRound,
      minigamePlayCount: 0,
      jankenStagePlays: EMPTY_JANKEN_STAGE_PLAYS,
      jankenClearedStageUids: jankenEntry.progress.clearedStageUids,
      jankenScore: {
        currentScore: jankenEntry.progress.cumulativeScore,
        averageScore: jankenEntry.goals.averageScore,
      },
      minigameConfig,
      overriddenRequiredQuantities: state.overriddenRequiredQuantities,
    });
    const plan = deriveJankenPlan(minigameConfig.janken, jankenEntry, shop.jankenDefaultProgress, {
      shopCurrencyRequired: resourceRoles.shopUid ? (linkedShopLedger.remainingToFarm[resourceRoles.shopUid] ?? 0) : 0,
      shopCurrencyResourceUid: resourceRoles.shopUid ?? undefined,
      studentGrowthResourceUid: shop.jankenStudentGrowthUid,
    });
    jankenStagePlays = plan.status === "available" ? plan.stagePlays : EMPTY_JANKEN_STAGE_PLAYS;
    jankenClearedStageUids = jankenEntry.progress.clearedStageUids;
    jankenScore = {
      currentScore: jankenEntry.progress.cumulativeScore,
      averageScore: jankenEntry.goals.averageScore,
    };
  }
  // The card game plans only the runs not marked settled, as the shop calculator does; without a saved plan it plans none.
  const cardGameConfig =
    minigameConfig?.minigameType === "card_game" && minigameConfig.cardGame?.status === "available"
      ? minigameConfig.cardGame.config
      : null;
  const cardGameRemainingRuns =
    cardGameConfig && savedCardGamePlan ? cardGameRemaining(cardGameConfig, savedCardGamePlan) : null;
  const bonusSummary = calculateBonusSummary({
    eventRewardBonus,
    selectedStudentUids: state.selectedBonusStudentUids,
    selectedStudentUidsByItem:
      state.bonusStudentSelectionMode === "perItem" ? state.selectedBonusStudentUidsByItem : undefined,
  });
  const appliedBonusRatio = Object.fromEntries(
    bonusSummary.map((bonus) => [bonus.uid, bonus.appliedStrikerRatio.plus(bonus.appliedSpecialRatio)]),
  );
  const cardFlipInputs =
    minigameConfig?.minigameType === "card_flip"
      ? resolveCardFlipMinigameInputs(
          minigameConfig,
          state.minigamePlayCount,
          state.cardFlipStrategy ?? DEFAULT_CARD_FLIP_STRATEGY,
        )
      : null;
  const costs = minigameConfig
    ? minigameConfig.minigameType === "card_flip"
      ? (cardFlipInputs?.costs ?? [])
      : minigameConfig.minigameType === "card_game"
        ? cardGameRemainingRuns && cardGameRemainingRuns.runs > 0
          ? [{ ...cardGameRemainingRuns.entry.resource, quantity: cardGameRemainingRuns.entry.quantity }]
          : []
        : calculateMinigamePaymentCosts(
            minigameConfig,
            state.minigamePlayCount,
            state.minigamePaymentQuantityMode,
            state.minigameStartRound,
          )
    : undefined;
  const minigamePaymentCosts =
    minigameConfig?.minigameType === "card_flip"
      ? costs
      : clueExchange?.supported && costs
        ? convertClueSearchCostsToPoints(costs, clueExchange)
        : costs;
  const minigameRewards =
    minigameConfig?.minigameType === "card_flip"
      ? (cardFlipInputs?.rewards ?? [])
      : minigameConfig?.minigameType === "card_game"
        ? (cardGameRemainingRuns?.rewards ?? [])
        : undefined;
  const calculation = calculateShopApRequirement({
    state: (cardGameRemainingRuns ? { ...state, minigamePlayCount: cardGameRemainingRuns.runs } : state) as ShopState,
    stages,
    shopResources: visibleShopResources,
    appliedBonusRatio,
    minigamePaymentCosts,
    minigameRewards,
    jankenStagePlays,
    jankenClearedStageUids,
    jankenScore,
    excludedShopResourceUids: clueExchange?.hiddenShopResourceUids,
    minigameConfig,
  });
  return {
    requiredAp: calculation.totalApWithExtras,
    breakdown: {
      firstClearAp: calculation.firstClearAp,
      questSweepAp: calculation.questSweepAp,
      extraSweepAp: calculation.extraSweepAp,
    },
    hasUnobtainableTargets: Object.keys(calculation.unobtainableTargets).length > 0,
  };
}

function getGuestShopState(plans: ReturnType<typeof guestPlannerEventShopPlans>, shop: IntegratedPlannerShopEvent) {
  if (!shop.shopStateUid) return null;
  return (
    plans.find((plan) => plan.shopStateUid === shop.shopStateUid && plan.timelineUid === shop.timelineUid)?.state ??
    null
  );
}

function getJankenEntry(
  shop: IntegratedPlannerShopEvent,
  progress: PlannerStateDocumentV1["jankenProgress"] | undefined,
): JankenPlannerEntry | null {
  return shop.shopStateUid ? (progress?.[shop.shopStateUid] ?? null) : null;
}

function getCardGamePlan(
  shop: IntegratedPlannerShopEvent,
  progress: PlannerStateDocumentV1["cardGameProgress"] | undefined,
): CardGamePlan | null {
  return shop.shopStateUid ? (progress?.[shop.shopStateUid] ?? null) : null;
}

function updateCondition(
  state: ApPlannerState,
  field: ApConditionField,
  value: number | null,
  language: SiteLanguage,
): ApPlannerState {
  const next = { ...state };
  if (field === "accountLevel") next.accountLevel = value;
  else if (field === "cafeRank") {
    next.cafeRank = value;
    next.comfort =
      value === null
        ? null
        : state.comfort === null
          ? comfortMaximum(value)
          : Math.min(state.comfort, comfortMaximum(value));
  } else if (field === "comfort") {
    if (state.cafeRank === null) {
      if (value !== null) throw new Error(messages[language].cafeRankFirst);
      next.comfort = null;
    } else {
      next.comfort = value === null ? comfortMaximum(state.cafeRank) : value;
    }
  } else if (field === "tacticalApShopCount") {
    next.tacticalApShopCount = value ?? 0;
  }
  const normalized = normalizeApPlannerState(next);
  if (!normalized) throw new Error(messages[language].checkEnteredSettings);
  return normalized;
}

function isAccessAtWithinEvent(event: ApDisplayEvent, accessAt: string) {
  const timestamp = Date.parse(accessAt);
  if (!event.endAt) return false;
  return Number.isFinite(timestamp) && timestamp >= Date.parse(event.startAt) && timestamp < Date.parse(event.endAt);
}

type MonthNumber = keyof typeof messages.ko.months;

function ApMonthDivider({ month }: { month: string }) {
  const t = messages[useSiteLanguage()];
  const [year, number] = month.split("-");
  return (
    <div className="pb-2 pt-3">
      <span className="text-sm font-semibold tabular-nums text-muted-foreground">
        {t.months[Number(number) as MonthNumber]}
      </span>
      <span className="sr-only">{t.yearLabel(year ?? "")}</span>
    </div>
  );
}

export default function ApPlannerRoute() {
  const loaderData = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const t = messages[language];
  const fetcher = useFetcher<typeof action>();
  const guestPlanner = useGuestPlanner();
  const [searchParams] = useSearchParams();
  const [guestErrors, setGuestErrors] = useState<Record<string, string>>({});
  const [conditionsOpen, setConditionsOpen] = useState(false);
  const [calculationMethodOpen, setCalculationMethodOpen] = useState(false);
  const [conditionSaveError, setConditionSaveError] = useState<string | null>(null);
  const [panelCloseRequest, setPanelCloseRequest] = useState<number | null>(null);
  const pendingPanelConditionsOpen = useRef(false);
  const processedAnalyticsResult = useRef<ApActionResult | null>(null);
  const actionResolvers = useRef(new Map<string, (result: ApActionResult) => void>());
  const eventUidFromQuery = searchParams.get("eventUid");
  const guestEnvelope =
    isUsableGuestSnapshot(guestPlanner.snapshot) && guestPlanner.snapshot && "envelope" in guestPlanner.snapshot
      ? guestPlanner.snapshot.envelope
      : null;
  const guestPlans = useMemo(() => (guestEnvelope ? guestPlannerEventShopPlans(guestEnvelope) : []), [guestEnvelope]);
  const jankenProgress = loaderData.signedIn
    ? loaderData.accountState?.jankenProgress
    : guestEnvelope?.document.jankenProgress;
  const cardGameProgress = loaderData.signedIn
    ? loaderData.accountState?.cardGameProgress
    : guestEnvelope?.document.cardGameProgress;
  const guestApState = guestEnvelope?.document.ap ?? null;
  const apState = loaderData.signedIn ? (loaderData.accountState?.apPlanner ?? null) : guestApState;
  const effectiveApState = apState ?? createEmptyApPlannerState();
  const pyroxeneOptions = loaderData.signedIn
    ? (loaderData.accountState?.options ?? defaultPyroxenePlannerOptions)
    : (guestEnvelope?.document.pyroxene.options ?? defaultPyroxenePlannerOptions);
  const apPackageRecords = useMemo<ApPackagePurchaseRecord[]>(() => {
    const records = loaderData.signedIn
      ? (loaderData.accountState?.timelineItems ?? [])
      : (guestEnvelope?.document.pyroxene.records ?? []);
    return records
      .filter((record) => record.source === "package_ap")
      .map(({ eventAt, autoRepurchase }) => ({ eventAt, autoRepurchase }));
  }, [guestEnvelope, loaderData.accountState, loaderData.signedIn]);
  const apPackageSummary = apPackagePanelSummary(apPackageRecords, loaderData.now, language);
  const conditionsReady = loaderData.signedIn ? loaderData.accountStateStatus === "available" : Boolean(guestEnvelope);
  const isSaving = fetcher.state !== "idle";
  const actionEventUid = fetcher.data?.eventUid;
  const actionError = fetcher.data && !fetcher.data.success ? (fetcher.data.error ?? null) : null;

  useEffect(() => {
    const result = fetcher.data;
    if (fetcher.state !== "idle" || !result?.requestId) return;
    const resolve = actionResolvers.current.get(result.requestId);
    if (!resolve) return;
    actionResolvers.current.delete(result.requestId);
    resolve(result);
  }, [fetcher.data, fetcher.state]);

  useEffect(() => {
    const result = fetcher.data;
    if (fetcher.state !== "idle" || !result?.success || result === processedAnalyticsResult.current) return;
    processedAnalyticsResult.current = result;
    switch (result.intent) {
      case "save-conditions":
      case "add-plan":
      case "remove-plan":
      case "add-plan-with-access":
      case "save-access-time":
      case "apply-charge-exception":
      case "remove-charge-exception":
        trackGoogleAnalyticsEvent("ap_plan_saved", { action: result.intent });
        break;
    }
  }, [fetcher.data, fetcher.state]);

  // Ended events are hidden but still own the AP of their period, so overlap checks use the full list.
  const allEvents = useMemo<ApDisplayEvent[]>(() => {
    const timelineByUid = new Map(loaderData.timelineEvents.map((event) => [event.uid, event]));
    return loaderData.shopEvents
      .flatMap((shop) => {
        const timeline = timelineByUid.get(shop.timelineUid);
        if (timeline?.contentType !== "event" || !timeline.startAt) return [];
        return [
          {
            timelineUid: shop.timelineUid,
            name: timeline.name ?? shop.name,
            startAt: timeline.startAt,
            endAt: timeline.endAt,
            runType: timeline.runType,
            exchangeUntil: shop.endAt,
            // The loader's clock, so the server render and the hydration read the same image files.
            eventImage: timelineContentEventImage(timeline, loaderData.now),
            shop,
          },
        ];
      })
      .sort((left, right) => Date.parse(left.startAt) - Date.parse(right.startAt));
  }, [loaderData.now, loaderData.shopEvents, loaderData.timelineEvents]);
  const events = useMemo(
    () => allEvents.filter((entry) => !entry.endAt || Date.parse(entry.endAt) > Date.parse(loaderData.now)),
    [allEvents, loaderData.now],
  );

  const calculatedEvents = useMemo<CalculatedApEvent[]>(() => {
    const invalidPlannedEventUids = new Set(
      allEvents.flatMap((entry) => {
        if (!effectiveApState.eventPlans[entry.timelineUid] || entry.shop.status !== "available") return [];
        const shopState = loaderData.signedIn ? entry.shop.accountState : getGuestShopState(guestPlans, entry.shop);
        if (!shopState) return [];
        try {
          const required = calculateShopRequiredAp(
            entry.shop,
            shopState,
            getJankenEntry(entry.shop, jankenProgress),
            getCardGamePlan(entry.shop, cardGameProgress),
          );
          return !required || required.hasUnobtainableTargets ? [entry.timelineUid] : [];
        } catch {
          return [];
        }
      }),
    );
    const previousPlannedEvents: ApPlannerPreviousEvent[] = allEvents.flatMap((entry) => {
      if (
        !effectiveApState.eventPlans[entry.timelineUid] ||
        !entry.endAt ||
        invalidPlannedEventUids.has(entry.timelineUid)
      )
        return [];
      return [{ timelineUid: entry.timelineUid, name: entry.name, startAt: entry.startAt, endAt: entry.endAt }];
    });
    return events.map((entry) => {
      const plan = effectiveApState.eventPlans[entry.timelineUid] ?? null;
      const shopError =
        loaderData.signedIn && loaderData.accountStateStatus !== "available"
          ? t.accountUnavailable
          : entry.shop.status !== "available"
            ? t.shopLoadFailed
            : entry.shop.accountStateStatus !== "available" && loaderData.signedIn
              ? t.shopStateLoadFailed
              : null;
      const guestStorageError =
        !loaderData.signedIn && guestPlanner.snapshot?.status === "corrupt"
          ? t.guestCorrupt
          : !loaderData.signedIn && guestPlanner.snapshot?.status === "unavailable"
            ? t.guestUnavailable
            : null;
      const shopState = loaderData.signedIn ? entry.shop.accountState : getGuestShopState(guestPlans, entry.shop);
      let shopTargetExists = false;
      let rewardDataPending = false;
      let calculation: ApPlannerCalculation | null = null;
      let calculationError = shopError ?? guestStorageError;
      if (!calculationError && shopState) {
        try {
          const required = calculateShopRequiredAp(
            entry.shop,
            shopState,
            getJankenEntry(entry.shop, jankenProgress),
            getCardGamePlan(entry.shop, cardGameProgress),
          );
          shopTargetExists = !required || required.hasUnobtainableTargets || hasApShopTarget(required.requiredAp);
          if (!required) {
            calculationError = t.treasureHunt;
          } else if (shopTargetExists) {
            if (required.hasUnobtainableTargets) {
              rewardDataPending = true;
              calculationError = t.rewardPending;
            } else if (!entry.endAt) {
              calculationError = t.endUnknown;
            } else {
              const event: ApPlannerEvent = {
                timelineUid: entry.timelineUid,
                name: entry.name,
                startAt: entry.startAt,
                endAt: entry.endAt,
                exchangeUntil: entry.exchangeUntil,
                requiredAp: required.requiredAp,
                requiredBreakdown: required.breakdown,
              };
              calculation = calculateApPlannerEvent({
                event,
                conditions: effectiveApState,
                plan,
                currentAt: loaderData.now,
                options: pyroxeneOptions,
                packageRecords: apPackageRecords,
                previousPlannedEvents,
                language,
              });
            }
          }
        } catch {
          calculationError = t.calculationFailed;
        }
      }
      return {
        event: entry,
        calculation,
        calculationError,
        rewardDataPending,
        shopTargetExists,
        plan,
        actionError: actionEventUid === entry.timelineUid ? actionError : (guestErrors[entry.timelineUid] ?? null),
      };
    });
  }, [
    actionError,
    actionEventUid,
    allEvents,
    cardGameProgress,
    effectiveApState,
    events,
    guestErrors,
    guestPlanner.snapshot,
    guestPlans,
    jankenProgress,
    loaderData.accountStateStatus,
    loaderData.now,
    loaderData.signedIn,
    pyroxeneOptions,
    apPackageRecords,
    language,
    t,
  ]);

  useEffect(() => {
    if (calculatedEvents.some((entry) => entry.calculation !== null)) {
      trackGoogleAnalyticsEventOncePerPage("calculator_used", { tool: "ap" });
    }
  }, [calculatedEvents]);

  const groupedEvents = new Map<string, CalculatedApEvent[]>();
  for (const entry of calculatedEvents) {
    const month = dayjs(entry.event.startAt).tz(KST).format("YYYY-MM");
    groupedEvents.set(month, [...(groupedEvents.get(month) ?? []), entry]);
  }
  const loadingGroups = new Map<string, Array<{ key: string; kind: "compact" | "full" }>>();
  events.forEach((event, index) => {
    const month = dayjs(event.startAt).tz(KST).format("YYYY-MM");
    const skeletonEvents = loadingGroups.get(month) ?? [];
    skeletonEvents.push({ key: event.timelineUid, kind: index % 2 === 0 ? "compact" : "full" });
    loadingGroups.set(month, skeletonEvents);
  });
  const listSkeletonGroups = [...loadingGroups.entries()].map(([month, monthEvents]) => {
    const [, number] = month.split("-");
    return { month: t.months[Number(number) as MonthNumber], events: monthEvents };
  });
  const deepLinkResolved = eventUidFromQuery ? events.some((event) => event.timelineUid === eventUidFromQuery) : true;
  const canEdit = loaderData.signedIn
    ? loaderData.accountStateStatus === "available"
    : Boolean(
        guestEnvelope && (guestPlanner.snapshot?.status === "ready" || guestPlanner.snapshot?.status === "memory"),
      );

  const submitAction = (values: Record<string, string>) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(values)) body.set(key, value);
    fetcher.submit(body, { method: "post" });
  };

  const submitActionForResult = (values: Record<string, string>) =>
    new Promise<ApActionResult>((resolve) => {
      const requestId = nanoid(12);
      actionResolvers.current.set(requestId, resolve);
      submitAction({ ...values, requestId });
    });

  const updateGuestAp = async (
    update: (current: ApPlannerState) => ApPlannerState,
    eventUid: string | undefined,
    analyticsAction: "add-plan" | "remove-plan" | "add-plan-with-access" | "save-access-time",
  ) => {
    const errorKey = eventUid ?? "global";
    try {
      const result = await guestPlanner.update((current) => {
        const currentAp = current.document.ap ?? createEmptyApPlannerState();
        const nextAp = normalizeApPlannerState(update(currentAp));
        if (!nextAp) throw new Error("Invalid AP planner state");
        return { ...current, document: { ...current.document, ap: nextAp } };
      });
      if (!("envelope" in result) || result.status === "conflict") {
        setGuestErrors((current) => ({
          ...current,
          [errorKey]: t.guestApSaveKept,
        }));
        return false;
      } else {
        trackGoogleAnalyticsEvent("ap_plan_saved", { action: analyticsAction });
        setGuestErrors((current) => {
          const next = { ...current };
          delete next[errorKey];
          return next;
        });
        return true;
      }
    } catch {
      setGuestErrors((current) => ({
        ...current,
        [errorKey]: t.guestApSaveFailed,
      }));
      return false;
    }
  };

  const saveConditions = async (values: ApPlannerConditionValues): Promise<boolean> => {
    let nextAp = updateCondition(effectiveApState, "accountLevel", values.accountLevel, language);
    nextAp = updateCondition(nextAp, "cafeRank", values.cafeRank, language);
    nextAp = updateCondition(nextAp, "comfort", values.comfort, language);
    nextAp = updateCondition(nextAp, "tacticalApShopCount", values.tacticalApShopCount, language);
    const saveAp =
      nextAp.accountLevel !== effectiveApState.accountLevel ||
      nextAp.cafeRank !== effectiveApState.cafeRank ||
      nextAp.comfort !== effectiveApState.comfort ||
      nextAp.tacticalApShopCount !== (effectiveApState.tacticalApShopCount ?? 0);
    const savePyroxene = values.apChargeCount !== pyroxeneOptions.consumption.apChargeCount;
    if (!saveAp && !savePyroxene) return true;
    setConditionSaveError(null);

    if (loaderData.signedIn) {
      const result = await submitActionForResult({
        intent: "save-conditions",
        accountLevel: values.accountLevel === null ? "" : String(values.accountLevel),
        cafeRank: values.cafeRank === null ? "" : String(values.cafeRank),
        comfort: values.comfort === null ? "" : String(values.comfort),
        tacticalApShopCount: String(values.tacticalApShopCount),
        apChargeCount: String(values.apChargeCount),
        saveAp: String(saveAp),
        savePyroxene: String(savePyroxene),
      });
      if (!result.success) {
        setConditionSaveError(result.error ?? t.conditionsSaveKept);
        return false;
      }
      return true;
    }

    const errorKey = "global";
    try {
      const result = await guestPlanner.update((current) => {
        let next = current;
        if (saveAp) {
          const currentAp = next.document.ap ?? createEmptyApPlannerState();
          let updatedAp = updateCondition(currentAp, "accountLevel", values.accountLevel, language);
          updatedAp = updateCondition(updatedAp, "cafeRank", values.cafeRank, language);
          updatedAp = updateCondition(updatedAp, "comfort", values.comfort, language);
          updatedAp = updateCondition(updatedAp, "tacticalApShopCount", values.tacticalApShopCount, language);
          const normalized = normalizeApPlannerState(updatedAp);
          if (!normalized) throw new Error("Invalid AP planner state");
          next = { ...next, document: { ...next.document, ap: normalized } };
        }
        if (savePyroxene) next = setGuestPlannerApChargeCount(next, values.apChargeCount);
        return next;
      });
      if (!("envelope" in result) || result.status === "conflict") {
        setConditionSaveError(t.guestSaveKept);
        return false;
      }
      setGuestErrors((current) => {
        const next = { ...current };
        delete next[errorKey];
        return next;
      });
      trackGoogleAnalyticsEvent("ap_plan_saved", { action: "save-conditions" });
      return true;
    } catch {
      setConditionSaveError(t.guestSaveKept);
      return false;
    }
  };

  const savePlan = (eventUid: string, operation: "add-plan" | "remove-plan") => {
    if (loaderData.signedIn) {
      submitAction({ intent: operation, eventUid });
      return;
    }
    void updateGuestAp(
      (current) => {
        const eventPlans = { ...current.eventPlans };
        if (operation === "add-plan") eventPlans[eventUid] ??= { accessAt: null };
        else delete eventPlans[eventUid];
        return { ...current, eventPlans };
      },
      eventUid,
      operation,
    );
  };

  const saveAccessAt = async (event: ApDisplayEvent, accessAt: string): Promise<boolean> => {
    if (!isAccessAtWithinEvent(event, accessAt)) return false;
    if (loaderData.signedIn) {
      const result = await submitActionForResult({ intent: "save-access-time", eventUid: event.timelineUid, accessAt });
      return result.success;
    }
    return updateGuestAp(
      (current) => {
        const plan = current.eventPlans[event.timelineUid];
        if (!plan) throw new Error(t.planMissing);
        return {
          ...current,
          eventPlans: {
            ...current.eventPlans,
            [event.timelineUid]: { ...plan, accessAt: new Date(accessAt).toISOString() },
          },
        };
      },
      event.timelineUid,
      "save-access-time",
    );
  };

  const addPlanWithAccessAt = async (event: ApDisplayEvent, accessAt: string): Promise<boolean> => {
    if (!isAccessAtWithinEvent(event, accessAt)) return false;
    if (loaderData.signedIn) {
      const result = await submitActionForResult({
        intent: "add-plan-with-access",
        eventUid: event.timelineUid,
        accessAt,
      });
      return result.success;
    }
    return updateGuestAp(
      (current) => {
        const eventPlans = { ...current.eventPlans };
        if (!Object.hasOwn(eventPlans, event.timelineUid) && Object.keys(eventPlans).length >= 500) {
          throw new Error(t.tooManyPlans);
        }
        eventPlans[event.timelineUid] = {
          ...eventPlans[event.timelineUid],
          accessAt: new Date(accessAt).toISOString(),
        };
        return { ...current, eventPlans };
      },
      event.timelineUid,
      "add-plan-with-access",
    );
  };

  const applyException = (eventUid: string, suggestion: ApRefillSuggestion) => {
    const exception: PyroxeneApChargeException = {
      uid: nanoid(12),
      startDate: suggestion.startDate,
      endDate: suggestion.endDate,
      count: suggestion.toCount,
    };
    if (loaderData.signedIn) {
      submitAction({ intent: "apply-charge-exception", eventUid, ...exception, count: String(exception.count) });
      return;
    }
    let overlapsLatestException = false;
    void guestPlanner
      .update((current) => {
        const result = addGuestPlannerApChargeException(current, exception);
        overlapsLatestException = result.overlap;
        return result.envelope;
      })
      .then((snapshot) => {
        if (overlapsLatestException) {
          setGuestErrors((current) => ({ ...current, [eventUid]: AP_CHARGE_EXCEPTION_OVERLAP_MESSAGES[language] }));
          return;
        }
        if (!("envelope" in snapshot) || snapshot.status === "conflict") {
          setGuestErrors((current) => ({
            ...current,
            [eventUid]: t.pyroxeneSaveFailed,
          }));
        } else {
          trackGoogleAnalyticsEvent("ap_plan_saved", { action: "apply-charge-exception" });
          setGuestErrors((current) => {
            const next = { ...current };
            delete next[eventUid];
            return next;
          });
        }
      })
      .catch(() =>
        setGuestErrors((current) => ({
          ...current,
          [eventUid]: t.pyroxeneSaveFailed,
        })),
      );
  };

  const removeException = (eventUid: string, uid: string) => {
    if (loaderData.signedIn) {
      submitAction({ intent: "remove-charge-exception", eventUid, uid });
      return;
    }
    void guestPlanner
      .update((current) => removeGuestPlannerApChargeException(current, uid))
      .then((snapshot) => {
        if (!("envelope" in snapshot) || snapshot.status === "conflict") {
          setGuestErrors((current) => ({
            ...current,
            [eventUid]: t.pyroxeneSaveFailed,
          }));
        } else {
          trackGoogleAnalyticsEvent("ap_plan_saved", { action: "remove-charge-exception" });
          setGuestErrors((current) => {
            const next = { ...current };
            delete next[eventUid];
            return next;
          });
        }
      })
      .catch(() =>
        setGuestErrors((current) => ({
          ...current,
          [eventUid]: t.pyroxeneSaveFailed,
        })),
      );
  };

  const hasAnyDataError =
    loaderData.timelineEventsStatus === "unavailable" || loaderData.shopEventsStatus === "unavailable";
  const globalActionError =
    actionEventUid === undefined && fetcher.data?.intent !== "save-conditions"
      ? actionError
      : (guestErrors.global ?? null);
  const guestStatus = guestPlanner.snapshot?.status ?? "loading";
  const hasGuestDataError = !loaderData.signedIn && ["corrupt", "unavailable", "conflict"].includes(guestStatus);

  const openConditions = () => {
    setConditionSaveError(null);
    setConditionsOpen(true);
  };
  const closeConditions = () => {
    setConditionSaveError(null);
    setConditionsOpen(false);
  };
  const openConditionsFromPanel = () => {
    pendingPanelConditionsOpen.current = true;
    setPanelCloseRequest((current) => (current ?? 0) + 1);
  };
  const onPanelCloseRequestHandled = () => {
    setPanelCloseRequest(null);
    if (!pendingPanelConditionsOpen.current) return;
    pendingPanelConditionsOpen.current = false;
    openConditions();
  };

  return (
    <>
      <Page
        title={t.title}
        description={t.description}
        links={[
          {
            Icon: CreditCardIcon,
            title: t.pyroxenePlanner,
            shortTitle: t.pyroxeneShort,
            description: t.pyroxeneLinkHelp,
            to: "/utils/pyroxene",
          },
          {
            Icon: CalendarIcon,
            title: t.fullPlanner,
            shortTitle: t.fullShort,
            description: t.fullLinkHelp,
            to: "/planner",
          },
        ]}
        panels={[
          {
            title: t.settings,
            description: t.settingsHelp,
            Icon: Cog6ToothIcon,
            headerAction: (
              <Button
                text={t.edit}
                size="xs"
                variant="default"
                disabled={!canEdit || isSaving}
                onClick={openConditionsFromPanel}
              />
            ),
            children: (
              <ApPlannerConditionsPanelContent
                ready={conditionsReady}
                loading={!loaderData.signedIn && guestStatus === "loading"}
                state={effectiveApState}
                options={pyroxeneOptions}
                apPackageSummary={apPackageSummary}
              />
            ),
          },
        ]}
        panelCloseRequest={panelCloseRequest}
        onPanelCloseRequestHandled={onPanelCloseRequestHandled}
      >
        <div className="space-y-3">
          {loaderData.namesUnavailable ? <NamesUnavailableNotice /> : null}
          {hasAnyDataError ? <Callout tone="destructive" title={t.dataLoadFailed} /> : null}
          {loaderData.signedIn && loaderData.accountStateStatus !== "available" ? (
            <Callout tone="destructive" title={t.accountUnavailable} />
          ) : null}
          {hasGuestDataError ? (
            <Callout
              tone={guestStatus === "conflict" ? "warning" : "destructive"}
              title={guestStatus === "conflict" ? t.guestConflict : t.guestLoadFailed}
              description={guestStatus === "unavailable" ? t.browserStorageUnavailable : undefined}
            />
          ) : null}
          {!loaderData.signedIn && guestStatus === "memory" ? <Callout tone="warning" title={t.guestMemory} /> : null}
          {globalActionError ? <Callout tone="destructive" title={globalActionError} /> : null}
          {eventUidFromQuery &&
          !deepLinkResolved &&
          loaderData.timelineEventsStatus === "available" &&
          loaderData.shopEventsStatus === "available" ? (
            <div role="status" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              {t.eventNotFound}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto whitespace-nowrap text-lg font-semibold">{t.listHeading}</h2>
            <Button
              text={t.method}
              icon={QuestionMarkCircleIcon}
              size="xs"
              variant="default"
              onClick={() => setCalculationMethodOpen(true)}
            />
          </div>
          {!loaderData.signedIn && guestStatus === "loading" ? (
            <ApPlannerListSkeleton groups={listSkeletonGroups} />
          ) : groupedEvents.size === 0 ? (
            <EmptyView text={t.empty} />
          ) : (
            [...groupedEvents.entries()].map(([month, monthEvents]) => (
              <section key={month} aria-label={t.monthEvents(month)}>
                <ApMonthDivider month={month} />
                <div className="space-y-3">
                  {monthEvents.map((entry) => (
                    <ApTimelineEvent
                      key={entry.event.timelineUid}
                      event={entry.event}
                      calculation={entry.calculation}
                      calculationError={entry.calculationError}
                      rewardDataPending={entry.rewardDataPending}
                      shopTargetExists={entry.shopTargetExists}
                      plan={entry.plan}
                      options={pyroxeneOptions}
                      actionError={entry.actionError}
                      disabled={!canEdit || isSaving}
                      deepLink={eventUidFromQuery === entry.event.timelineUid}
                      onOpenConditions={openConditions}
                      onAddPlanWithAccessAt={(accessAt) => addPlanWithAccessAt(entry.event, accessAt)}
                      onRemovePlan={() => savePlan(entry.event.timelineUid, "remove-plan")}
                      onSaveAccessAt={(accessAt) => saveAccessAt(entry.event, accessAt)}
                      onApplyException={(suggestion) => applyException(entry.event.timelineUid, suggestion)}
                      onRemoveException={(uid) => removeException(entry.event.timelineUid, uid)}
                    />
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </Page>
      <ApPlannerConditionsSheet
        open={conditionsOpen}
        state={effectiveApState}
        options={pyroxeneOptions}
        disabled={!canEdit}
        saving={isSaving}
        error={conditionSaveError}
        onClose={closeConditions}
        onSave={saveConditions}
      />
      <ApCalculationMethodSheet open={calculationMethodOpen} onClose={() => setCalculationMethodOpen(false)} />
    </>
  );
}
