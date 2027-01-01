import { type LoaderFunctionArgs, type MetaFunction, redirect, type ShouldRevalidateFunction } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { calculateShopPurchaseDays } from "~/domain/event-shop/calculations";
import type { CardGamePlan } from "~/domain/event-shop/card-game";
import { withTranslatedStudentNames } from "~/domain/event-shop/game-name";
import { getJankenStudentGrowthUid } from "~/domain/event-shop/janken";
import { buildEventShopStateIdentity, type SavedShopStateSource } from "~/domain/event-shop-state-key";
import type { EventLocationPlan } from "~/domain/event-shop/event-location";
import type { JankenPlannerEntry } from "~/domain/planner-state";
import { captureServerError, getLogger } from "~/lib/observability.server";
import {
  isCardGamePlanSaveSubmission,
  isEventLocationPlanSaveSubmission,
  isEventShopPlanSaveSubmission,
} from "~/lib/revalidation";
import { isTranslatedLanguage, parseSiteAddress } from "~/lib/site-language";
import { getEventContentSchedule, getEventMetadata, getEventShopContentForMetadata } from "~/models/event-content";
import { type EventShopState, getEventShopState } from "~/models/event-shop-state";
import { getPlannerState } from "~/models/planner-state";
import { getRecruitedStudents } from "~/models/recruited-student";
import { getAllStudents } from "~/models/student";
import { getTranslatedStudentNamesByUid } from "~/models/student-directory";
import { getTimelineContentDatesByContentUid } from "~/models/timeline-dates.server";
import { getUserResourceInventoryMapByItemUids } from "~/models/user-resource-inventory";
import { getEventShopOwnedQuantities } from "~/views/event-shop-owned-quantities";
import EventShopController from "./events.$uid._components/EventShopController";
import { eventScreenMeta } from "./events.$uid._components/event-screen-meta";
import { getEventShopAvailability } from "./events.$uid._components/event-shop-availability";

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const eventUid = params.uid;
  if (!eventUid) throw new Response("Not Found", { status: 404 });
  const { env, ctx } = context.cloudflare;
  let metadata: Awaited<ReturnType<typeof getEventMetadata>>;
  try {
    metadata = await getEventMetadata(env, eventUid, ctx);
  } catch {
    return { status: "unavailable" as const, eventName: "이벤트" };
  }
  if (!metadata) throw new Response("Not Found", { status: 404 });
  if (metadata.contentType === "live")
    return redirect(`/lives/${eventUid}${new URL(request.url).search}`, { status: 301 });
  const logger = getLogger(env, ctx, { route: "events.$uid.shop.loader", contentUid: eventUid });

  const availability = await getEventShopAvailability(env, metadata);
  if (availability !== "ready") {
    return { status: availability, eventName: metadata.name };
  }

  const { language } = parseSiteAddress(new URL(request.url).pathname);
  let namesUnavailable = false;
  try {
    const [readContent, shopSchedule, canonicalShopDates, currentUser, studentNames] = await Promise.all([
      getEventShopContentForMetadata(env, metadata, false, language),
      metadata.shopContentUid
        ? getEventContentSchedule(env, metadata.shopContentUid, metadata.runType, metadata.uid, { ctx })
        : null,
      metadata.shopContentUid ? getTimelineContentDatesByContentUid(env, metadata.shopContentUid, { ctx }) : null,
      getActiveSensei(env, request),
      // Without them the shop still names its students by the game data's names.
      isTranslatedLanguage(language)
        ? getTranslatedStudentNamesByUid(env, language).catch((error: unknown) => {
            logger.error("Failed to load translated student names", error, { operation: "shop-student-names" });
            namesUnavailable = true;
            return null;
          })
        : null,
    ]);
    const shopContent =
      readContent && studentNames
        ? withTranslatedStudentNames(readContent, studentNames)
        : readContent;
    if (!shopContent || shopContent.shopResources.length === 0) {
      return { status: "no-data" as const, eventName: metadata.name };
    }

    const janken = shopContent.minigameConfig?.minigameType === "janken" ? shopContent.minigameConfig.janken : null;
    const allStudents =
      shopContent.minigameConfig?.minigameType === "janken" && janken?.status === "available"
        ? await getAllStudents(env, true)
        : [];
    const jankenStudentGrowthUid =
      janken?.status === "available"
        ? getJankenStudentGrowthUid(
            janken,
            allStudents.map(({ uid }) => uid),
          )
        : null;
    const jankenStudent = allStudents.find(({ uid }) => uid === jankenStudentGrowthUid);

    const shopSince = shopSchedule?.startAt ?? canonicalShopDates?.startAt ?? metadata.since;
    const shopUntil = shopSchedule?.endAt ?? canonicalShopDates?.endAt ?? metadata.until;
    const stateIdentity = buildEventShopStateIdentity({
      timelineUid: eventUid,
      shopContentUid: metadata.shopContentUid,
    });
    let recruitedStudentUids: string[] = [];
    let ownedQuantities: Record<string, number> | null = null;
    let savedShopState: EventShopState | null = null;
    let savedShopStateSource: SavedShopStateSource = "none";
    let savedJankenEntry: JankenPlannerEntry | null = null;
    let savedCardGamePlan: CardGamePlan | null = null;
    let savedEventLocationPlan: EventLocationPlan | null = null;
    let jankenDefaultProgress = { currentTier: jankenStudent?.initialTier ?? 1, heldEleph: 0 };
    if (currentUser) {
      const plannerStatePromise =
        shopContent.minigameConfig?.minigameType === "janken" ||
        shopContent.minigameConfig?.minigameType === "card_game" ||
        shopContent.minigameConfig?.minigameType === "event_location"
          ? getPlannerState(env, currentUser.id, { ctx })
          : Promise.resolve(null);
      const [recruitedStudents, userOwnedQuantities, primaryShopState, plannerState, jankenInventory] =
        await Promise.all([
          getRecruitedStudents(env, currentUser.id),
          getEventShopOwnedQuantities(env, currentUser.id, shopContent.shopResources),
          getEventShopState(env, currentUser.id, stateIdentity.shopStateUid),
          plannerStatePromise,
          jankenStudentGrowthUid
            ? getUserResourceInventoryMapByItemUids(env, currentUser.id, [jankenStudentGrowthUid])
            : Promise.resolve({} as Record<string, number>),
        ]);
      recruitedStudentUids = recruitedStudents.map((student) => student.studentUid);
      const recruitedJankenStudent = recruitedStudents.find(({ studentUid }) => studentUid === jankenStudentGrowthUid);
      jankenDefaultProgress = {
        currentTier: recruitedJankenStudent?.tier ?? jankenStudent?.initialTier ?? 1,
        heldEleph: jankenStudentGrowthUid ? (jankenInventory[jankenStudentGrowthUid] ?? 0) : 0,
      };
      ownedQuantities = userOwnedQuantities;
      savedShopState = primaryShopState;
      savedJankenEntry = plannerState?.jankenProgress[stateIdentity.shopStateUid] ?? null;
      savedCardGamePlan = plannerState?.cardGameProgress?.[stateIdentity.shopStateUid] ?? null;
      savedEventLocationPlan = plannerState?.eventLocationProgress?.[stateIdentity.shopStateUid] ?? null;
      if (savedShopState) savedShopStateSource = "primary";
      else if (stateIdentity.fallbackStateUid) {
        savedShopState = await getEventShopState(env, currentUser.id, stateIdentity.fallbackStateUid);
        savedShopStateSource = savedShopState ? "fallback" : "none";
      }
    }
    return {
      status: "ready" as const,
      ...(namesUnavailable ? { namesUnavailable } : {}),
      eventName: metadata.name,
      stages: shopContent.stages,
      shopResources: shopContent.shopResources,
      ownedQuantities,
      eventRewardBonus: shopContent.eventRewardBonus,
      minigameConfig: shopContent.minigameConfig ?? null,
      jankenStudentGrowthUid,
      recruitedStudentUids,
      savedShopState,
      savedJankenEntry,
      savedCardGamePlan,
      savedEventLocationPlan,
      jankenDefaultProgress,
      savedShopStateSource,
      availablePurchaseDays: calculateShopPurchaseDays(shopSince, shopUntil),
      eventUid,
      shopStateUid: stateIdentity.shopStateUid,
      signedIn: currentUser !== null,
    };
  } catch (error) {
    logger.error("Failed to load event shop plan", error, { operation: "shop-plan" });
    captureServerError(error, { route: "events.$uid.shop.loader", operation: "shop-plan", contentUid: eventUid });
    return { status: "unavailable" as const, eventName: metadata.name };
  }
};

// The plan autosave only stores the state already on screen and reads its result from the fetcher, so reloading the
// shop data after every save is unnecessary. Owned quantity updates still reload it.
export const shouldRevalidate: ShouldRevalidateFunction = (args) =>
  !isEventShopPlanSaveSubmission(args) &&
  !isCardGamePlanSaveSubmission(args) &&
  !isEventLocationPlanSaveSubmission(args) &&
  args.defaultShouldRevalidate;

export const meta: MetaFunction<typeof loader> = ({ data, location, matches }) =>
  eventScreenMeta({
    matches,
    pathname: location.pathname,
    koreanEventName: data?.eventName,
    titles: { ko: "상점 계산기", en: "Shop Calculator", ja: "イベントショップ計算機" },
  });

export default function EventShop() {
  return <EventShopController />;
}
