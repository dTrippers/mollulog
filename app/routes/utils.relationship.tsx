import { UserIcon } from "@heroicons/react/24/outline";
import { type Dispatch, type SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ActionFunctionArgs,
  BlockerFunction,
  ClientActionFunctionArgs,
  LoaderFunctionArgs,
  MetaFunction,
  ShouldRevalidateFunction,
} from "react-router";
import {
  data,
  isRouteErrorResponse,
  redirect,
  useBlocker,
  useFetcher,
  useLoaderData,
  useSearchParams,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { RelationshipStudentPicker } from "~/components/v2/features/relationship/RelationshipStudentPicker";
import {
  MobileActionBar,
  PageHeader,
  PageMain,
  PanelSheet,
  ScreenNavigationFocusScope,
  ScreenNavigationToolbar,
  V2Page,
  type V2PanelRequest,
} from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useSignIn } from "~/contexts/SignInProvider";
import {
  getSavedGiftPlanSnapshot,
  rebaseGiftPlanItems,
  type RelationshipGiftPlanPayload,
} from "~/domain/relationship-gift-plan";
import { getRelationshipGiftQuantityBreakdown } from "~/domain/relationship-gifts";
import {
  getRelationshipGiftPlanValidationError,
  getRelationshipLevelValidationError,
} from "~/domain/relationship-level";
import {
  isStaleStudentStateActionResult,
  isStaleStudentStateRequestError,
  STUDENT_STATE_STALE_CODE,
  staleStudentStateMessage,
} from "~/domain/student-state-errors";
import { ActionValidationError } from "~/lib/action-errors";
import { trackGoogleAnalyticsEvent, trackGoogleAnalyticsEventOncePerPage } from "~/lib/google-analytics-events.client";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import {
  getRelationshipLevels,
  getStudentStateWriteMode,
  type RelationshipLevel,
  removeRelationshipLevel,
  upsertRelationshipLevel,
} from "~/models/relationship-level";
import { COMMON_FAVORITE_ITEM_UIDS, getAllStudentsFavoriteItems } from "~/models/resource";
import { getAllStudents } from "~/models/student";
import { formatVisibleName } from "~/models/student-name";
import { getUserResourceInventoryMap } from "~/models/user-resource-inventory";
import { loadEnglishResourceNaming, loadEnglishStudentNaming } from "~/views/planner-names";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";
import {
  RELATIONSHIP_STUDENT_PATH,
  RelationshipAside,
  getRelationshipScreens,
  getResourcePlannerItem,
} from "./utils.relationship._components/RelationshipShell";
import {
  RELATIONSHIP_GIFT_PANEL_ID,
  RelationshipGiftScreen,
} from "./utils.relationship._components/RelationshipGiftScreen";
import { RelationshipStudentScreen } from "./utils.relationship._components/RelationshipStudentScreen";
import type {
  AllFavoriteItemsLoad,
  RelationshipGiftCalculationMode,
  RelationshipGiftSaveRequest,
  RelationshipSaveResult,
} from "./utils.relationship._components/relationship-types";

const messages = defineMessages({
  ko: {
    title: "인연 랭크 계산기",
    metaDescription: "블루 아카이브 학생들의 인연 랭크를 계산하고 관리해보세요",
    description: "학생들의 목표 인연 랭크까지 필요한 선물 개수를 계산할 수 있어요.",
    invalidRequest: "요청 형식이 올바르지 않아요",
    invalidStateFormat: "저장 형식이 올바르지 않아요",
    studentRequired: "학생 정보가 필요해요",
    saveFailed: "저장하지 못했어요",
    // The English screen's stand-in for a model's Korean validation text; the Korean screen shows that text.
    rejectedInput: "입력한 값을 저장할 수 없어요",
    resetConfirm: "선택한 학생의 저장된 인연 랭크 정보를 초기화할까요?",
    findStudent: "학생 찾기",
    startBySearching: "저장된 학생을 고르거나 이름으로 검색하면 계산을 시작할 수 있어요.",
    chooseStudent: "학생을 선택해 주세요",
    startFromFinder: "학생 찾기에서 저장된 학생을 고르거나 이름으로 검색하면 계산을 시작할 수 있어요.",
    resourcePlannerShort: "재화 플래너",
    studentShort: "학생",
  },
  en: {
    title: "Relationship Rank Calculator",
    metaDescription: "Work out and keep track of the Relationship Rank of your Blue Archive students.",
    description: "Work out how many gifts your students need to reach their target Relationship Rank.",
    invalidRequest: "This request isn't valid.",
    invalidStateFormat: "That save format isn't valid.",
    studentRequired: "Choose a student.",
    saveFailed: "Couldn't save.",
    rejectedInput: "Some values can't be saved. Check them and try again.",
    resetConfirm: "Reset the saved Relationship Rank data of this student?",
    findStudent: "Find a Student",
    startBySearching: "Choose a saved student or search by name to start calculating.",
    chooseStudent: "Choose a student",
    startFromFinder: "Choose a saved student or search by name under Find a Student to start calculating.",
    resourcePlannerShort: "Resources",
    studentShort: "Student",
  },
});

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const t = messages[language];
  const title = `${t.title} | ${SITE_NAMES[language]}`;
  return [
    { title },
    { name: "description", content: t.metaDescription },
    // The Korean card has always carried the site name in its title.
    ...socialMeta({
      title: language === "ko" ? title : t.title,
      description: t.metaDescription,
      pathname: location.pathname,
      language,
    }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

export const shouldRevalidate: ShouldRevalidateFunction = ({
  actionResult,
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}) => {
  if (currentUrl.pathname !== nextUrl.pathname) return true;

  if (actionResult && typeof actionResult === "object" && "kind" in actionResult) {
    if (actionResult.kind === "relationshipUpdate" || actionResult.kind === "relationshipDelete") {
      return false;
    }
  }

  return defaultShouldRevalidate;
};

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const env = context.cloudflare.env;
  const logger = getLogger(env, context.cloudflare.ctx, { route: "utils.relationship.loader" });
  const [allStudents, currentUser] = await Promise.all([getAllStudents(env, true), getActiveSensei(env, request)]);
  const writeMode = currentUser ? await getStudentStateWriteMode(env) : "legacy";

  // The English page's student and gift names. A Korean page reads its names with the data itself.
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  let namesUnavailable = false;
  const onNameError = (error: unknown) => {
    namesUnavailable = true;
    logger.error("Failed to load English relationship names", error);
  };
  const [studentNaming, resourceNaming] =
    language === "en"
      ? await Promise.all([loadEnglishStudentNaming(env, onNameError), loadEnglishResourceNaming(env, onNameError)])
      : [null, null];

  let savedRelationships: Record<string, RelationshipLevel> = {};
  let ownedQuantities: Record<string, number> | null = null;
  if (currentUser) {
    const [relationLevels, resourceInventoryMap] = await Promise.all([
      getRelationshipLevels(env, currentUser.id),
      getUserResourceInventoryMap(env, currentUser.id),
    ]);
    ownedQuantities = resourceInventoryMap;
    savedRelationships = relationLevels.reduce(
      (acc, rel) => {
        acc[rel.studentId] = rel;
        return acc;
      },
      {} as Record<string, RelationshipLevel>,
    );
  }

  // Merge students with their relationship levels (only for authenticated users)
  const studentsWithRelationships = allStudents.map((student) => {
    const savedLevel = savedRelationships[student.uid];
    const koreanName = formatVisibleName(student.name);
    return {
      uid: student.uid,
      ...(studentNaming ? studentNaming(student.uid, [koreanName]) : { name: koreanName }),
      order: student.order,
      currentLevel: savedLevel?.currentLevel ?? null,
      currentExp: savedLevel?.currentExp ?? null,
      targetLevel: savedLevel?.targetLevel ?? null,
      items: savedLevel?.items ?? {},
      hasSavedState: hasSavedRelationshipState({
        currentLevel: savedLevel?.currentLevel ?? null,
        targetLevel: savedLevel?.targetLevel ?? null,
        items: savedLevel?.items ?? {},
      }),
    };
  });

  // A failed gift list is a state of the screen with its own retry, not a thrown error, so the rest of the page stays.
  const allStudentsFavoriteItems: Promise<AllFavoriteItemsLoad> = getAllStudentsFavoriteItems(env).then(
    (items) => ({
      status: "ready" as const,
      items: items.map((item) => {
        const gift = resourceNaming?.({ uid: item.itemUid, type: "item", name: item.itemName });
        return {
          ...item,
          ...(gift ? { itemName: gift.name } : {}),
          ...(gift?.nameLanguage ? { itemNameLanguage: gift.nameLanguage } : {}),
          favoriteLevels: Object.fromEntries(
            Object.entries(item.favoriteLevels).map(([level, favoriteLevel]) => [
              level,
              {
                ...favoriteLevel,
                students: favoriteLevel.students.map((student) => {
                  const koreanName = formatVisibleName(student.name);
                  return {
                    ...student,
                    ...(studentNaming ? studentNaming(student.uid, [koreanName]) : { name: koreanName }),
                  };
                }),
              },
            ]),
          ),
        };
      }),
    }),
    (error: unknown) => {
      logger.error("Failed to load relationship favorite items", error, { operation: "all_students_favorite_items" });
      return { status: "error" as const };
    },
  );

  return {
    students: studentsWithRelationships.sort((a, b) => {
      const aLevel = a.currentLevel ?? 0;
      const bLevel = b.currentLevel ?? 0;
      if (aLevel === bLevel) {
        return a.order - b.order;
      }
      return bLevel - aLevel;
    }),
    allStudentsFavoriteItems,
    writeMode,
    isAuthenticated: !!currentUser,
    ownedQuantities,
    ...(namesUnavailable ? { namesUnavailable: true } : {}),
  };
};

export type ActionData = {
  studentId: string;
  currentLevel?: number | null;
  currentExp?: number | null;
  targetLevel?: number | null;
  items?: Record<string, number>;
  stateFormat?: "legacy" | "nullable";
};

type Relationship = {
  currentLevel: number | null;
  currentExp: number | null;
  targetLevel: number | null;
  items: Record<string, number>;
};

type RelationshipStudentState = {
  uid: string;
  name: string;
  nameLanguage?: GameTextLanguage;
  searchNames?: string[];
  order: number;
  hasSavedState: boolean;
  currentLevel: number | null;
  currentExp: number | null;
  targetLevel: number | null;
  items: Record<string, number>;
};

type RelationshipStateValues = Pick<RelationshipStudentState, "currentLevel" | "currentExp" | "targetLevel" | "items">;

export function hasSavedRelationshipState({
  currentLevel,
  targetLevel,
  items,
}: Pick<RelationshipStudentState, "currentLevel" | "targetLevel" | "items">): boolean {
  return currentLevel != null || targetLevel != null || Object.values(items).some((quantity) => quantity > 0);
}

export function updateRelationshipStudentState(
  student: RelationshipStudentState,
  updates: Partial<RelationshipStateValues>,
): RelationshipStudentState {
  const updated = { ...student, ...updates };
  return { ...updated, hasSavedState: hasSavedRelationshipState(updated) };
}

export function buildRelationshipSavePayload(
  writeMode: "legacy" | "nullable",
  studentId: string,
  relationship: Relationship,
  saved: Relationship,
): ActionData {
  if (writeMode === "legacy") {
    return {
      studentId,
      currentLevel: relationship.currentLevel,
      currentExp: relationship.currentExp,
      targetLevel: relationship.targetLevel,
      items: relationship.items,
    };
  }

  const patch: ActionData = { studentId, stateFormat: "nullable" };
  if (relationship.currentLevel !== saved.currentLevel) patch.currentLevel = relationship.currentLevel;
  if (relationship.currentExp !== saved.currentExp) patch.currentExp = relationship.currentExp;
  if (relationship.targetLevel !== saved.targetLevel) patch.targetLevel = relationship.targetLevel;
  if (JSON.stringify(relationship.items) !== JSON.stringify(saved.items)) patch.items = relationship.items;
  return patch;
}

type RelationshipRetryOperation =
  | { kind: "update"; studentUid: string; relationship: Relationship }
  | { kind: "delete"; studentUid: string };

// One relationship save of the screen. The screen sends one at a time, whichever tab it comes from; the others wait in a
// queue and build what they send when their turn comes.
type RelationshipSaveJob =
  | { kind: "update"; studentUid: string; relationship: Relationship }
  | { kind: "delete"; studentUid: string }
  | { kind: "gift"; request: RelationshipGiftSaveRequest };

type ActiveRelationshipSave = { job: RelationshipSaveJob; sent: RelationshipGiftPlanPayload[] };

// A waiting save that is dropped without being sent tells the tab it came from, which shows nothing for it.
function dropRelationshipSave(job: RelationshipSaveJob) {
  if (job.kind === "gift") job.request.onResult(null, []);
}

function savedRelationshipOf(student: RelationshipStudentState | undefined, empty: Relationship): Relationship {
  if (!student) return empty;
  return {
    currentLevel: student.currentLevel ?? empty.currentLevel,
    currentExp: student.currentExp,
    targetLevel: student.targetLevel ?? empty.targetLevel,
    items: student.items,
  };
}

export const action = async ({ request, context }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "utils.relationship.action" });
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) {
    return redirect("/unauthorized");
  }
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const t = messages[language];

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return data({ success: false, code: "INVALID_INPUT", error: t.invalidRequest, retryable: false }, { status: 400 });
  }

  try {
    if (request.method === "DELETE") {
      const actionData = body as { studentId: string };
      await removeRelationshipLevel(env, currentUser.id, actionData.studentId);
      return { success: true, kind: "relationshipDelete", studentId: actionData.studentId };
    } else if (request.method === "POST") {
      const actionDataArray = (Array.isArray(body) ? body : [body]) as ActionData[];
      for (const actionData of actionDataArray) {
        if (
          actionData.stateFormat != null &&
          actionData.stateFormat !== "legacy" &&
          actionData.stateFormat !== "nullable"
        ) {
          return data(
            { success: false, code: "INVALID_INPUT", error: t.invalidStateFormat, retryable: false },
            { status: 400 },
          );
        }
        if (typeof actionData.studentId !== "string" || actionData.studentId.trim() === "") {
          return data(
            { success: false, code: "INVALID_INPUT", error: t.studentRequired, retryable: false },
            { status: 400 },
          );
        }
        const validationError =
          getRelationshipLevelValidationError(
            { currentLevel: actionData.currentLevel ?? null, targetLevel: actionData.targetLevel ?? null },
            actionData.stateFormat === "nullable",
            language,
          ) ?? (actionData.items == null ? null : getRelationshipGiftPlanValidationError(actionData.items, language));
        if (validationError) {
          return data(
            { success: false, code: "INVALID_INPUT", error: validationError, retryable: false },
            { status: 400 },
          );
        }
      }
      for (const actionData of actionDataArray) {
        await upsertRelationshipLevel(
          env,
          currentUser.id,
          actionData.studentId,
          actionData.currentLevel,
          actionData.currentExp,
          actionData.targetLevel,
          actionData.items,
          actionData.stateFormat ?? "legacy",
        );
      }
      if (!Array.isArray(body) && actionDataArray[0]?.studentId) {
        return { success: true, kind: "relationshipUpdate", relationship: actionDataArray[0] };
      }
    }
  } catch (error) {
    if (isStaleStudentStateRequestError(error)) {
      return data({ success: false, code: STUDENT_STATE_STALE_CODE }, { status: 409 });
    }
    if (error instanceof ActionValidationError) {
      const message = language === "ko" ? error.message : t.rejectedInput;
      return data({ success: false, code: "INVALID_INPUT", error: message, retryable: false }, { status: 400 });
    }
    logger.error("Relationship level save failed", error, { userId: currentUser.id });
    return data({ success: false, code: "SAVE_FAILED", error: t.saveFailed, retryable: true }, { status: 500 });
  }

  return { success: true };
};

// A request that gets no answer at all (no connection) is answered as the same failure data the server gives when it
// cannot save. Otherwise the exception of the fetch replaces the page with the error screen, and the saves still waiting
// behind the failed one and the retry of it would go with it. The answer carries an error status like the server's own
// failure answers do: React Router then reads no loader again, and without a connection that read would fail and replace
// the page with the error screen. A real answer that is an error response or a redirect is not a lost connection and goes
// on as it was.
export const clientAction = async ({ request, serverAction }: ClientActionFunctionArgs) => {
  try {
    return await serverAction();
  } catch (error) {
    if (error instanceof Response || isRouteErrorResponse(error)) throw error;
    const { language } = parseSiteAddress(new URL(request.url).pathname);
    return data(
      { success: false as const, code: "SAVE_FAILED", error: messages[language].saveFailed, retryable: true },
      { status: 503 },
    );
  }
};

const STUDENT_PANEL_ID = "relationship-students";
// How long a move away from the screen waits for the saves that are still on their way.
const HOLD_MOVE_MS = 5000;

export default function RelationshipUtil() {
  const {
    students,
    allStudentsFavoriteItems,
    isAuthenticated,
    ownedQuantities,
    writeMode: loadedWriteMode,
    namesUnavailable,
  } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const t = messages[language];
  const [writeMode] = useState(loadedWriteMode);
  const [emptyRelationship] = useState<Relationship>(() =>
    writeMode === "nullable"
      ? { currentLevel: null, currentExp: null, targetLevel: null, items: {} }
      : { currentLevel: 1, currentExp: null, targetLevel: 50, items: {} },
  );
  const [searchParams] = useSearchParams();
  const queryStudentUid = searchParams.get("studentUid");
  const isItemScreen = searchParams.get("mode") === "item";
  const { showSignIn } = useSignIn();

  const saveFetcher = useFetcher<typeof action>();
  const [managedStudents, setManagedStudents] = useState<RelationshipStudentState[]>(students);
  // The students as the server last accepted them. A save that waited builds what it sends from this, which a state
  // value cannot give: the response that unblocks the save is handled in the same pass that sends it.
  const managedStudentsRef = useRef<RelationshipStudentState[]>(students);
  const updateManagedStudents = useCallback(
    (update: (previous: RelationshipStudentState[]) => RelationshipStudentState[]) => {
      const next = update(managedStudentsRef.current);
      managedStudentsRef.current = next;
      setManagedStudents(next);
    },
    [],
  );
  const studentListKey = students
    .map(
      (student) =>
        `${student.uid}:${student.name}:${student.currentLevel ?? ""}:${student.currentExp ?? ""}:${student.targetLevel ?? ""}:${JSON.stringify(student.items)}`,
    )
    .join("|");
  const syncedStudentListKeyRef = useRef(studentListKey);

  useEffect(() => {
    if (syncedStudentListKeyRef.current === studentListKey) return;
    syncedStudentListKeyRef.current = studentListKey;
    syncedSelectedStudentUidRef.current = null;
    updateManagedStudents(() => students);
  }, [students, studentListKey, updateManagedStudents]);

  const initialSelectedStudentUid =
    queryStudentUid && students.some((student) => student.uid === queryStudentUid) ? queryStudentUid : null;
  const [selectedStudentUid, setSelectedStudentUid] = useState<string | null>(initialSelectedStudentUid);
  const selectedStudentUidRef = useRef(selectedStudentUid);
  selectedStudentUidRef.current = selectedStudentUid;
  const [giftCalculationMode, setGiftCalculationMode] = useState<RelationshipGiftCalculationMode>("manual");
  const syncedQueryStudentUidRef = useRef<string | null>(initialSelectedStudentUid);
  const selectedStudent = useMemo(
    () => managedStudents.find((student) => student.uid === selectedStudentUid) ?? null,
    [selectedStudentUid, managedStudents],
  );
  const itemQuantityState = useMemo(() => {
    if (!isAuthenticated) {
      return null;
    }

    return getRelationshipGiftQuantityBreakdown(managedStudents);
  }, [isAuthenticated, managedStudents]);
  const [selectedItemExp, setSelectedItemExp] = useState<number>(0);

  const handleGiftCalculationModeChange = (mode: RelationshipGiftCalculationMode) => {
    setSelectedItemExp(0);
    setGiftCalculationMode(mode);
  };

  const handleSelectStudentUid = (studentUid: string) => {
    setSaveSuccess(false);
    setSelectedItemExp(0);
    setSelectedStudentUid(studentUid);
  };

  const [currentRelationship, setCurrentRelationship] = useState<Relationship>(emptyRelationship);
  const [savedRelationship, setSavedRelationship] = useState<Relationship>(emptyRelationship);
  const syncedSelectedStudentUidRef = useRef<string | null>(null);
  const relationshipDraftsRef = useRef(new Map<string, Relationship>());
  useEffect(() => {
    if (syncedSelectedStudentUidRef.current === selectedStudentUid) return;
    syncedSelectedStudentUidRef.current = selectedStudentUid;

    if (!selectedStudentUid) {
      setCurrentRelationship(emptyRelationship);
      setSavedRelationship(emptyRelationship);
      return;
    }

    const student = managedStudents.find((s) => s.uid === selectedStudentUid);
    if (!student) {
      setCurrentRelationship(emptyRelationship);
      setSavedRelationship(emptyRelationship);
      return;
    }

    const relationship = {
      currentLevel: student.currentLevel ?? emptyRelationship.currentLevel,
      currentExp: student.currentExp,
      targetLevel: student.targetLevel ?? emptyRelationship.targetLevel,
      items: student.items ?? emptyRelationship.items,
    };
    setCurrentRelationship(relationshipDraftsRef.current.get(selectedStudentUid) ?? relationship);
    setSavedRelationship(relationship);
  }, [selectedStudentUid, managedStudents, emptyRelationship]);

  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [savePending, setSavePending] = useState(false);
  const [staleWriteBlocked, setStaleWriteBlocked] = useState(false);
  const [retryAvailable, setRetryAvailable] = useState(false);
  const staleWriteBlockedRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submittedRelationshipRef = useRef<{ studentUid: string; relationship: Relationship } | null>(null);
  const submittedDeleteRef = useRef<string | null>(null);
  const retryOperationRef = useRef<RelationshipRetryOperation | null>(null);
  const processedActionDataRef = useRef<typeof saveFetcher.data | null>(null);
  const pendingSaveRef = useRef<{ studentUid: string; relationship: Relationship } | null>(null);
  const saveQueueRef = useRef<RelationshipSaveJob[]>([]);
  const activeSaveRef = useRef<ActiveRelationshipSave | null>(null);
  // Set when a save failed, so that a move held for the saves ends by staying on the screen.
  const saveFailedRef = useRef(false);

  useEffect(() => {
    if (!queryStudentUid || syncedQueryStudentUidRef.current === queryStudentUid) {
      return;
    }
    if (!managedStudents.some((student) => student.uid === queryStudentUid)) {
      return;
    }

    syncedQueryStudentUidRef.current = queryStudentUid;
    setSaveSuccess(false);
    setSelectedItemExp(0);
    setSelectedStudentUid(queryStudentUid);
  }, [queryStudentUid, managedStudents]);

  const validateRelationship = useCallback(
    (relationship: Relationship): string | null => {
      return getRelationshipLevelValidationError(
        {
          currentLevel: relationship.currentLevel,
          targetLevel: relationship.targetLevel,
        },
        writeMode === "nullable",
        language,
      );
    },
    [writeMode, language],
  );

  const handleSavedGiftPlans = useCallback(
    (savedPlans: Array<{ studentUid: string; items: Record<string, number> }>) => {
      const itemsByStudentUid = new Map(savedPlans.map(({ studentUid, items }) => [studentUid, items]));
      // The unsaved drafts of the student tab still hold the amounts from before this save, and the next autosave of a
      // draft would write them back. Every amount the draft did not change itself takes the saved one.
      for (const [studentUid, items] of itemsByStudentUid) {
        const before = managedStudentsRef.current.find((student) => student.uid === studentUid)?.items ?? {};
        const rebase = (relationship: Relationship): Relationship => ({
          ...relationship,
          items: rebaseGiftPlanItems(relationship.items, before, items),
        });
        const draft = relationshipDraftsRef.current.get(studentUid);
        if (draft) relationshipDraftsRef.current.set(studentUid, rebase(draft));
        // The same goes for an edit that waits for its debounce or for its turn in the queue.
        if (pendingSaveRef.current?.studentUid === studentUid) {
          pendingSaveRef.current = { studentUid, relationship: rebase(pendingSaveRef.current.relationship) };
        }
        saveQueueRef.current = saveQueueRef.current.map((job) =>
          job.kind === "update" && job.studentUid === studentUid
            ? { ...job, relationship: rebase(job.relationship) }
            : job,
        );
        if (selectedStudentUidRef.current === studentUid) {
          setCurrentRelationship((previous) => ({
            ...previous,
            items: rebaseGiftPlanItems(previous.items, before, items),
          }));
          setSavedRelationship((previous) => ({ ...previous, items }));
        }
      }
      updateManagedStudents((previous) =>
        sortRelationshipStudents(
          previous.map((student) => {
            if (!itemsByStudentUid.has(student.uid)) return student;
            return updateRelationshipStudentState(student, { items: itemsByStudentUid.get(student.uid) ?? {} });
          }),
        ),
      );
    },
    [updateManagedStudents],
  );

  // Every request of the screen names this route's action, so one that goes out while the user is leaving still reaches
  // it instead of the page the user is going to.
  const sendSave = (body: Parameters<typeof saveFetcher.submit>[0], method: "POST" | "DELETE") => {
    void saveFetcher.submit(body, { method, encType: "application/json", action: RELATIONSHIP_STUDENT_PATH });
  };

  // Sends a job now. False when there is nothing to send, in which case nothing is in flight.
  const startSave = (job: RelationshipSaveJob): boolean => {
    if (job.kind === "update") {
      // What the user has entered by now, not what was entered when the save was asked for.
      const relationship = relationshipDraftsRef.current.get(job.studentUid) ?? job.relationship;
      const saved = savedRelationshipOf(
        managedStudentsRef.current.find((student) => student.uid === job.studentUid),
        emptyRelationship,
      );
      if (relationshipEquals(saved, relationship)) return false;
      const validationError = validateRelationship(relationship);
      if (validationError) {
        setSaveError(validationError);
        return false;
      }
      setSaveSuccess(false);
      setSaveError(null);
      setRetryAvailable(false);
      retryOperationRef.current = null;
      submittedDeleteRef.current = null;
      submittedRelationshipRef.current = { studentUid: job.studentUid, relationship };
      activeSaveRef.current = { job, sent: [] };
      sendSave(buildRelationshipSavePayload(writeMode, job.studentUid, relationship, saved), "POST");
      return true;
    }
    if (job.kind === "delete") {
      submittedRelationshipRef.current = null;
      submittedDeleteRef.current = job.studentUid;
      activeSaveRef.current = { job, sent: [] };
      sendSave({ studentId: job.studentUid }, "DELETE");
      return true;
    }
    const sent = job.request.build(managedStudentsRef.current);
    if (!sent || sent.length === 0) {
      job.request.onResult(null, []);
      return false;
    }
    activeSaveRef.current = { job, sent };
    sendSave(sent, "POST");
    return true;
  };

  const pumpSaves = () => {
    if (activeSaveRef.current) return;
    while (saveQueueRef.current.length > 0) {
      const job = saveQueueRef.current.shift();
      if (!job) return;
      if (staleWriteBlockedRef.current) {
        dropRelationshipSave(job);
        continue;
      }
      if (startSave(job)) return;
    }
  };
  const pumpSavesRef = useRef(pumpSaves);
  pumpSavesRef.current = pumpSaves;

  const enqueueSave = (job: RelationshipSaveJob) => {
    saveQueueRef.current.push(job);
    pumpSaves();
  };

  const requestStudentSave = (studentUid: string | null, relationship: Relationship) => {
    setSaveSuccess(false);
    if (!studentUid || staleWriteBlockedRef.current) return;
    if (!isAuthenticated) {
      showSignIn();
      return;
    }
    enqueueSave({ kind: "update", studentUid, relationship });
  };
  const requestStudentSaveRef = useRef(requestStudentSave);
  requestStudentSaveRef.current = requestStudentSave;

  // A reset of the student is running or waiting. The editor still shows the old values until the reset is answered, and
  // that edit must not be sent after the reset.
  const isResetting = useCallback(
    (studentUid: string) =>
      (activeSaveRef.current?.job.kind === "delete" && activeSaveRef.current.job.studentUid === studentUid) ||
      saveQueueRef.current.some((job) => job.kind === "delete" && job.studentUid === studentUid),
    [],
  );

  // Puts the edit that is still waiting for its debounce into the queue, for the student the user is leaving or the tab the
  // user is leaving.
  const flushPendingSave = (leavingStudentUid: string | null) => {
    const pending = pendingSaveRef.current;
    if (staleWriteBlockedRef.current) return;
    if (!pending || pending.studentUid !== leavingStudentUid) return;
    pendingSaveRef.current = null;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (isResetting(pending.studentUid)) return;
    // The save of this very edit is already running, or a queued save of the student will take the latest edit when its
    // turn comes. Queuing it once more would only send it twice.
    const running = submittedRelationshipRef.current;
    if (running?.studentUid === pending.studentUid && relationshipEquals(running.relationship, pending.relationship))
      return;
    if (saveQueueRef.current.some((job) => job.kind === "update" && job.studentUid === pending.studentUid)) return;
    requestStudentSave(pending.studentUid, pending.relationship);
  };
  const flushPendingSaveRef = useRef(flushPendingSave);
  flushPendingSaveRef.current = flushPendingSave;

  useEffect(() => {
    if (saveFetcher.state !== "idle") return;
    const result = saveFetcher.data;
    if (!result) return;
    if (processedActionDataRef.current === result) return;
    processedActionDataRef.current = result;

    const active = activeSaveRef.current;
    activeSaveRef.current = null;

    if (isStaleStudentStateActionResult(result)) {
      staleWriteBlockedRef.current = true;
      setStaleWriteBlocked(true);
      setSaveError(staleStudentStateMessage(language));
      setSaveSuccess(false);
      setRetryAvailable(false);
      setSavePending(false);
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (submittedRelationshipRef.current) {
        pendingSaveRef.current = submittedRelationshipRef.current;
        submittedRelationshipRef.current = null;
      }
      submittedDeleteRef.current = null;
      retryOperationRef.current = null;
      for (const waiting of saveQueueRef.current) dropRelationshipSave(waiting);
      saveQueueRef.current = [];
      if (active?.job.kind === "gift") active.job.request.onResult(result, active.sent);
      return;
    }

    if (!result.success) saveFailedRef.current = true;

    if (active?.job.kind === "gift") {
      if (result.success) handleSavedGiftPlans(getSavedGiftPlanSnapshot(active.sent));
      active.job.request.onResult(result, active.sent);
      pumpSavesRef.current();
      return;
    }

    if (!result.success) {
      const failedUpdate = submittedRelationshipRef.current;
      const failedDelete = submittedDeleteRef.current;
      submittedRelationshipRef.current = null;
      submittedDeleteRef.current = null;
      pendingSaveRef.current = null;
      retryOperationRef.current = failedUpdate
        ? { kind: "update", ...failedUpdate }
        : failedDelete
          ? { kind: "delete", studentUid: failedDelete }
          : null;
      setSaveError("error" in result && typeof result.error === "string" ? result.error : t.saveFailed);
      setSaveSuccess(false);
      setRetryAvailable(retryOperationRef.current !== null && "retryable" in result && result.retryable === true);
      setSavePending(false);
      pumpSavesRef.current();
      return;
    }

    if (
      "kind" in result &&
      result.kind === "relationshipDelete" &&
      "studentId" in result &&
      typeof result.studentId === "string"
    ) {
      const deletedStudentId = result.studentId;
      if (submittedDeleteRef.current) {
        trackGoogleAnalyticsEvent("relationship_saved", { action: "delete" });
      }
      submittedDeleteRef.current = null;
      retryOperationRef.current = null;
      updateManagedStudents((previous) =>
        sortRelationshipStudents(
          previous.map((student) =>
            student.uid === deletedStudentId
              ? updateRelationshipStudentState(student, {
                  currentLevel: null,
                  currentExp: null,
                  targetLevel: null,
                  items: {},
                })
              : student,
          ),
        ),
      );
      relationshipDraftsRef.current.delete(deletedStudentId);
      submittedRelationshipRef.current = null;
      setRetryAvailable(false);
      // The user may have moved on to another student while the reset was running; that editor stays as it is.
      if (selectedStudentUidRef.current === deletedStudentId) {
        setCurrentRelationship(emptyRelationship);
        setSavedRelationship(emptyRelationship);
        setSaveError(null);
        setSaveSuccess(false);
      }
      pumpSavesRef.current();
      return;
    }

    const submitted = submittedRelationshipRef.current;
    if (!submitted) {
      pumpSavesRef.current();
      return;
    }
    submittedRelationshipRef.current = null;

    if ("kind" in result && result.kind === "relationshipUpdate") {
      trackGoogleAnalyticsEvent("relationship_saved", { action: "save" });
      setRetryAvailable(false);
      retryOperationRef.current = null;
      const draft = relationshipDraftsRef.current.get(submitted.studentUid);
      if (draft && relationshipEquals(draft, submitted.relationship)) {
        relationshipDraftsRef.current.delete(submitted.studentUid);
      }
      if (submitted.studentUid === selectedStudentUidRef.current) {
        setSavedRelationship(submitted.relationship);
        setSaveSuccess(true);
      }
      setSavePending(false);
      updateManagedStudents((previous) =>
        sortRelationshipStudents(
          previous.map((student) =>
            student.uid === submitted.studentUid
              ? updateRelationshipStudentState(student, {
                  currentLevel: submitted.relationship.currentLevel,
                  currentExp: submitted.relationship.currentExp,
                  targetLevel: submitted.relationship.targetLevel,
                  items: submitted.relationship.items,
                })
              : student,
          ),
        ),
      );
    }
    pumpSavesRef.current();
  }, [
    saveFetcher.state,
    saveFetcher.data,
    emptyRelationship,
    handleSavedGiftPlans,
    updateManagedStudents,
    language,
    t,
  ]);

  const updateCurrentRelationship: Dispatch<SetStateAction<Relationship>> = useCallback(
    (nextValue) => {
      setCurrentRelationship((previous) => {
        const next = typeof nextValue === "function" ? nextValue(previous) : nextValue;
        if (selectedStudentUid) relationshipDraftsRef.current.set(selectedStudentUid, next);
        return next;
      });
    },
    [selectedStudentUid],
  );

  useEffect(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setSavePending(false);

    if (staleWriteBlockedRef.current) return;

    if (!selectedStudentUid) return;
    if (relationshipEquals(currentRelationship, savedRelationship)) {
      pendingSaveRef.current = null;
      return;
    }

    // Keep a failed save on screen until the user edits again or retries explicitly.
    const failed = retryOperationRef.current;
    if (
      failed?.kind === "update" &&
      failed.studentUid === selectedStudentUid &&
      relationshipEquals(failed.relationship, currentRelationship)
    ) {
      return;
    }

    setSaveSuccess(false);

    if (!isAuthenticated) {
      return;
    }

    if (isResetting(selectedStudentUid)) return;

    // Remember the latest unsaved change so it can be flushed if the user
    // switches students or navigates away before the debounce timer fires.
    pendingSaveRef.current = { studentUid: selectedStudentUid, relationship: currentRelationship };

    if (saveFetcher.state !== "idle" || activeSaveRef.current) {
      setSavePending(true);
      return;
    }

    const validationError = validateRelationship(currentRelationship);
    if (validationError) {
      setSaveError(validationError);
      return;
    }

    setSaveError(null);
    setSavePending(true);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      pendingSaveRef.current = null;
      setSavePending(false);
      requestStudentSaveRef.current(selectedStudentUid, currentRelationship);
    }, 500);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [
    currentRelationship,
    savedRelationship,
    isAuthenticated,
    saveFetcher.state,
    selectedStudentUid,
    validateRelationship,
    isResetting,
  ]);

  // Queue any unsaved, still-debounced change when the user leaves the student or the student tab, instead of waiting for
  // the timer. Leaving the screen is held until the queue is empty (below).
  // biome-ignore lint/correctness/useExhaustiveDependencies: The cleanup has to run when the student or the tab changes.
  useEffect(() => {
    return () => flushPendingSaveRef.current(selectedStudentUid);
  }, [selectedStudentUid, isItemScreen]);

  // Whether something is still on its way: a running or waiting save, or an edit that is not queued yet and can be sent. A
  // signed-out visitor, a screen that was refused as stale, and an edit that fails the validation have nothing to send,
  // so they never hold a move.
  const hasUnsentWork = () => {
    if (!isAuthenticated || staleWriteBlockedRef.current) return false;
    if (activeSaveRef.current || saveQueueRef.current.length > 0) return true;
    const pending = pendingSaveRef.current;
    if (!pending) return false;
    const saved = savedRelationshipOf(
      managedStudentsRef.current.find((student) => student.uid === pending.studentUid),
      emptyRelationship,
    );
    return !relationshipEquals(saved, pending.relationship) && validateRelationship(pending.relationship) === null;
  };
  const hasUnsentWorkRef = useRef(hasUnsentWork);
  hasUnsentWorkRef.current = hasUnsentWork;

  // A request that is running when the screen goes away is cancelled by React Router, and a save waiting behind it would
  // never be sent. So a move to another page waits until the queue is empty, which keeps the requests in order and ends
  // with what the user entered last. A change of the tab or of the search of the address is not a move away. If a save
  // failed meanwhile, the user stays, with the failure and its retry shown. A save that never answers holds the move for
  // `HOLD_MOVE_MS` at most.
  const blocker = useBlocker(
    useCallback<BlockerFunction>(
      ({ currentLocation, nextLocation }) =>
        currentLocation.pathname !== nextLocation.pathname && hasUnsentWorkRef.current(),
      [],
    ),
  );
  const blockerRef = useRef(blocker);
  blockerRef.current = blocker;
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endHold = useCallback(() => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Every answer of the save fetcher is a reason to look at the held move again.
  useEffect(() => {
    if (blocker.state !== "blocked") {
      endHold();
      return;
    }
    if (!holdTimerRef.current) {
      saveFailedRef.current = false;
      holdTimerRef.current = setTimeout(() => {
        holdTimerRef.current = null;
        if (blockerRef.current.state === "blocked") blockerRef.current.proceed();
      }, HOLD_MOVE_MS);
    }
    flushPendingSaveRef.current(pendingSaveRef.current?.studentUid ?? null);
    if (activeSaveRef.current || saveQueueRef.current.length > 0) return;
    endHold();
    if (saveFailedRef.current) blocker.reset();
    else blocker.proceed();
  }, [blocker, saveFetcher.state, saveFetcher.data, endHold]);
  useEffect(() => endHold, [endHold]);

  // Closing the tab or reloading cannot be held, so the browser asks first while something is still on its way.
  const savesInFlight = savePending || saveFetcher.state !== "idle";
  useEffect(() => {
    if (!savesInFlight) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [savesInFlight]);

  const handleDelete = () => {
    setSaveSuccess(false);

    if (staleWriteBlockedRef.current) return;
    if (!selectedStudentUid) return;
    if (!isAuthenticated) {
      showSignIn();
      return;
    }
    if (!window.confirm(t.resetConfirm)) {
      return;
    }
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setSavePending(false);
    retryOperationRef.current = null;
    pendingSaveRef.current = null;
    setRetryAvailable(false);
    // The reset replaces whatever of this student is still waiting to be saved.
    saveQueueRef.current = saveQueueRef.current.filter(
      (job) => !(job.kind === "update" && job.studentUid === selectedStudentUid),
    );
    enqueueSave({ kind: "delete", studentUid: selectedStudentUid });
  };

  const handleRetry = () => {
    const failed = retryOperationRef.current;
    if (!failed || !retryAvailable || staleWriteBlockedRef.current) return;
    setRetryAvailable(false);
    if (failed.kind === "update") {
      requestStudentSave(failed.studentUid, failed.relationship);
    } else {
      enqueueSave({ kind: "delete", studentUid: failed.studentUid });
    }
  };

  useEffect(() => {
    if (isItemScreen && selectedItemExp > 0) {
      trackGoogleAnalyticsEventOncePerPage("calculator_used", { tool: "relationship_item" });
    }
  }, [isItemScreen, selectedItemExp]);
  const [stacked, setStacked] = useState(true);
  const [panelRequest, setPanelRequest] = useState<V2PanelRequest | null>(null);
  const [panelCloseRequest, setPanelCloseRequest] = useState<number | null>(null);
  const panelRequestCounterRef = useRef(0);
  const requestPanel = useCallback((panelId: string) => {
    panelRequestCounterRef.current += 1;
    setPanelRequest({ panelId, requestId: panelRequestCounterRef.current });
  }, []);
  const requestPanelClose = useCallback(() => {
    panelRequestCounterRef.current += 1;
    setPanelCloseRequest(panelRequestCounterRef.current);
  }, []);
  const screens = getRelationshipScreens(isItemScreen, language);
  const canReset =
    selectedStudent !== null &&
    (selectedStudent.hasSavedState || !relationshipEquals(currentRelationship, savedRelationship));

  return (
    <V2Page
      width="wide"
      panelRequest={panelRequest}
      panelCloseRequest={panelCloseRequest}
      onPanelCloseRequestHandled={() => setPanelCloseRequest(null)}
      onStackedChange={setStacked}
    >
      <PageHeader title={t.title} description={t.description} />
      {namesUnavailable ? <NamesUnavailableNotice className="mb-4" /> : null}
      <ScreenNavigationFocusScope>
        <ScreenNavigationToolbar items={screens} />
        {isItemScreen ? (
          <RelationshipGiftScreen
            items={allStudentsFavoriteItems}
            students={managedStudents}
            screens={screens}
            isAuthenticated={isAuthenticated}
            ownedQuantities={ownedQuantities}
            writeMode={writeMode}
            staleWriteBlocked={staleWriteBlocked}
            commonItemUids={COMMON_FAVORITE_ITEM_UIDS}
            onSaveGiftPlans={(request) => enqueueSave({ kind: "gift", request })}
            stacked={stacked}
            onChooseAnotherGift={() => requestPanel(RELATIONSHIP_GIFT_PANEL_ID)}
            onClosePanel={requestPanelClose}
          />
        ) : (
          <>
            <RelationshipAside screens={screens}>
              <PanelSheet panelId={STUDENT_PANEL_ID} title={t.findStudent} Icon={UserIcon} defaultExpanded>
                <RelationshipStudentPicker
                  students={managedStudents}
                  selectedStudentUid={selectedStudentUid}
                  nullableSemantics={writeMode === "nullable"}
                  onSelectStudentUid={(studentUid) => {
                    handleSelectStudentUid(studentUid);
                    requestPanelClose();
                  }}
                />
              </PanelSheet>
            </RelationshipAside>
            <PageMain>
              {selectedStudentUid && selectedStudent ? (
                <RelationshipStudentScreen
                  student={selectedStudent}
                  isAuthenticated={isAuthenticated}
                  nullableSemantics={writeMode === "nullable"}
                  relationship={currentRelationship}
                  giftCalculationMode={giftCalculationMode}
                  onGiftCalculationModeChange={handleGiftCalculationModeChange}
                  saveState={savePending ? "pending" : saveFetcher.state}
                  saveError={saveError}
                  saveSuccess={saveSuccess}
                  staleWriteBlocked={staleWriteBlocked}
                  onRetry={retryAvailable ? handleRetry : null}
                  canReset={canReset}
                  requiredQuantities={itemQuantityState?.requiredQuantities ?? {}}
                  quantityBreakdowns={itemQuantityState?.breakdowns ?? {}}
                  ownedQuantities={ownedQuantities}
                  onRelationshipChange={updateCurrentRelationship}
                  onGiftExpChange={setSelectedItemExp}
                  onDelete={handleDelete}
                  onSignIn={showSignIn}
                  onChooseAnotherStudent={() => requestPanel(STUDENT_PANEL_ID)}
                />
              ) : stacked ? (
                <div className="rounded-lg bg-v2-surface p-v2-block-p">
                  <p className="mb-3 text-sm text-v2-fg-secondary">{t.startBySearching}</p>
                  <RelationshipStudentPicker
                    students={managedStudents}
                    selectedStudentUid={selectedStudentUid}
                    nullableSemantics={writeMode === "nullable"}
                    showAllWhenNoneSaved
                    onSelectStudentUid={handleSelectStudentUid}
                  />
                </div>
              ) : (
                <div className="py-8">
                  <p className="text-sm font-semibold text-v2-fg">{t.chooseStudent}</p>
                  <p className="mt-1 text-sm text-v2-fg-secondary">{t.startFromFinder}</p>
                </div>
              )}
            </PageMain>
            <MobileActionBar
              links={[{ ...getResourcePlannerItem(language), shortTitle: t.resourcePlannerShort }]}
              panels={[{ panelId: STUDENT_PANEL_ID, title: t.findStudent, shortTitle: t.studentShort, Icon: UserIcon }]}
            />
          </>
        )}
      </ScreenNavigationFocusScope>
    </V2Page>
  );
}

function relationshipEquals(a: Relationship, b: Relationship): boolean {
  return (
    a.currentLevel === b.currentLevel &&
    a.currentExp === b.currentExp &&
    a.targetLevel === b.targetLevel &&
    JSON.stringify(a.items) === JSON.stringify(b.items)
  );
}

function sortRelationshipStudents<T extends { currentLevel: number | null; order: number }>(students: T[]): T[] {
  return [...students].sort((a, b) => {
    const aLevel = a.currentLevel ?? 0;
    const bLevel = b.currentLevel ?? 0;
    if (aLevel === bLevel) {
      return a.order - b.order;
    }
    return bLevel - aLevel;
  });
}
