import { DocumentArrowDownIcon } from "@heroicons/react/16/solid";
import { useState } from "react";
import {
  type ActionFunctionArgs,
  Link,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  data as routeData,
  useFetcher,
  useLoaderData,
  useParams,
  useRevalidator,
  useSearchParams,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { Checkbox } from "~/components/v2/primitives/Checkbox";
import { Dialog } from "~/components/v2/primitives/Dialog";
import { foreignTextLang } from "~/components/v2/primitives/ForeignText";
import { NumberInput } from "~/components/v2/primitives/NumberInput";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { ContentNameSegments } from "~/domain/english-content-name";
import { timelineContentEventImage } from "~/domain/event-image";
import { CALL_CHARGE_ANCHOR_TIMELINE_UID, getRecruitmentRuleSet } from "~/domain/recruitment-cost";
import {
  createRecruitmentResultStudentsFromPickupHistory,
  getRecruitmentResultTier3CountFromPickupHistory,
  getRecruitmentResultTrialFromPickupHistory,
  isRecordedRecruitmentResult,
  isValidOffPickupSelection,
  mergeEditableRecruitmentResultStudents,
  resolveRecruitmentResultStudents,
} from "~/domain/recruitment-result";
import { compareInstantAsc, compareInstantDesc, isInstantBefore, nowUtcIso, toUtcIso } from "~/lib/date-time";
import { routeError } from "~/lib/http-errors";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { NUMBER_LOCALES, parseSiteAddress } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { showRecruitmentGroups } from "~/models/non-pickup-students.server";
import type { PickupHistory } from "~/models/pickup-history";
import { getPickupHistory } from "~/models/pickup-history.server";
import { getAllHistoricalRecruitmentGroups, getRecruitmentGroupByUid } from "~/models/recruitment";
import {
  getRecruitmentResult,
  getRecruitmentResultComment,
  getRecruitmentResults,
  upsertRecruitmentResult,
} from "~/models/recruitment-result.server";
import { getAllStudents } from "~/models/student";
import { getDatedRecruitmentGroupTimelineContents, getTimelineContent } from "~/models/timeline-dates.server";
import { loadPickupRecordNaming } from "~/views/pickup-record-names";
import PickupEventPicker, { type PickupEventOption } from "./$username.pickups._components/PickupEventPicker";
import PickupHistoryImporter from "./$username.pickups._components/PickupHistoryImporter";
import PickupStudentPicker, { FieldError } from "./$username.pickups._components/PickupStudentPicker";
import { DELETE_FAILED, SAVE_FAILED, textareaClassName } from "./$username.pickups._components/pickup-record";
import {
  getPickupRecordIssues,
  type PickupRecordField,
} from "./$username.pickups._components/pickup-record-validation";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

const messages = defineMessages({
  ko: {
    editTitle: "모집 기록 편집",
    addTitle: "모집 기록 추가",
    historyTitle: "모집 기록",
    loadFailed: "이 모집 기록을 불러오지 못했어요",
    retry: "다시 시도",
    recordLoadFailed: "모집 기록 정보를 불러오지 못했어요",
    groupMissing: "모집 이벤트를 찾을 수 없어요",
    exchangeUnavailable: "이 모집에서는 모집 포인트로 학생을 교환할 수 없어요",
    exchangeStudentInvalid: "모집 포인트 교환 학생을 확인할 수 없어요",
    exchangeCountInvalid: "모집 포인트 교환 학생 수가 모집 횟수와 맞지 않아요",
    offPickupInvalid: "픽업 외로 고른 학생을 확인할 수 없어요",
    event: "모집 이벤트",
    eventUnavailable: "모집 이벤트 정보를 불러오지 못했어요.",
    loadExisting: "기존 기록 불러오기",
    existing: "이 모집에는 이미 모집 기록이 있어요.",
    overwrite: "저장하면 기존 기록을 덮어써요.",
    result: "모집 결과",
    import: "외부 데이터 가져오기",
    totalCount: "총 모집 횟수",
    tier3Count: "모집한 ★3 횟수",
    tier3Students: "모집한 ★3 학생",
    offPickupHelp:
      "픽업 대상 학생을 그 학생의 픽업 모집이 아닌 곳에서 얻었다면 사진 아래 ‘픽업’을 눌러 ‘픽업 외’로 바꿔주세요. ‘픽업 외’로 바꾼 학생은 픽업 수에서만 빠져요.",
    countsFirst: "총 모집 횟수와 ★3 횟수를 먼저 입력해주세요.",
    selectedCount: (count: number) => `${count}명 선택됨`,
    pickupCountLabel: "픽업 ",
    offPickupCountLabel: "픽업 외 ",
    people: (count: number) => `${count}명`,
    skip: "선택하지 않기",
    exchangedStudents: "모집 포인트 교환 학생",
    exchangeLimit: (total: string, limit: number) => `${total}회 모집 기준 최대 ${limit}명까지 선택할 수 있어요.`,
    totalFirst: "총 모집 횟수를 입력하면 선택할 수 있어요.",
    eventFirst: "모집 이벤트를 먼저 선택해주세요.",
    comment: "모집 결과 의견",
    commentOptional: "입력하지 않아도 저장할 수 있어요.",
    commentPublic: "남긴 의견은 다른 사람에게 공개돼요.",
    saveFailed: "모집 기록을 저장하지 못했어요.",
    deleteFailed: "모집 기록을 삭제하지 못했어요. 다시 시도해주세요.",
    saving: "저장하는 중이에요…",
    issueCount: (count: number) => `확인할 입력값이 ${count}개 있어요.`,
    savingAddsBoth: "저장하면 ★3 학생과 교환 학생이 모집한 학생에 추가돼요.",
    savingAdds: "저장하면 ★3 학생이 모집한 학생에 추가돼요.",
    delete: "삭제",
    savingButton: "저장 중…",
    save: "모집 결과 저장",
    deleteTitle: "정말로 이 모집 기록을 삭제할까요?",
    deleteDescription: "남긴 의견도 함께 삭제돼요. 모집한 학생에 추가된 학생은 그대로 남아요.",
    cancel: "취소",
    countUnit: "회",
  },
  en: {
    editTitle: "Edit Record",
    addTitle: "Add Record",
    historyTitle: "Recruitment History",
    loadFailed: "Couldn't load this recruitment record.",
    retry: "Try again",
    recordLoadFailed: "Couldn't load the recruitment record.",
    groupMissing: "Couldn't find the recruitment event.",
    exchangeUnavailable: "This recruitment has no Recruitment Point exchange.",
    exchangeStudentInvalid: "Couldn't find the student chosen for the Recruitment Point exchange.",
    exchangeCountInvalid: "The number of exchanged students doesn't match the number of pulls.",
    offPickupInvalid: "Couldn't find the student marked Off-banner.",
    event: "Recruitment Event",
    eventUnavailable: "Couldn't load the recruitment event.",
    loadExisting: "Open record",
    existing: "This recruitment already has a record.",
    overwrite: "Saving replaces the existing record.",
    result: "Recruitment Result",
    import: "Import external data",
    totalCount: "Total Pulls",
    tier3Count: "★3 Pulls",
    tier3Students: "Recruited ★3 Students",
    offPickupHelp:
      "If you got a Pick-Up student somewhere other than their own Pick-Up Recruitment, press “Pick-Up” below the portrait to change it to “Off-banner”. An Off-banner student is left out of the Pick-Up count only.",
    countsFirst: "Enter the total pulls and the ★3 pulls first.",
    selectedCount: (count: number) => `Selected: ${count}`,
    pickupCountLabel: "Pick-Up: ",
    offPickupCountLabel: "Off-banner: ",
    people: (count: number) => `${count}`,
    skip: "Don't choose students",
    exchangedStudents: "Recruitment Point Exchange",
    exchangeLimit: (total: string, limit: number) => `With ${total} pulls you can choose up to ${limit}.`,
    totalFirst: "Enter the total pulls to choose students.",
    eventFirst: "Choose a recruitment event first.",
    comment: "Recruitment Comment",
    commentOptional: "Optional.",
    commentPublic: "Others can see your comment.",
    saveFailed: "Couldn't save the recruitment record.",
    deleteFailed: "Couldn't delete the recruitment record. Please try again.",
    saving: "Saving…",
    issueCount: (count: number) => `Fields to check: ${count}`,
    savingAddsBoth: "Saving adds the ★3 and exchanged students to Recruited Students.",
    savingAdds: "Saving adds the ★3 students to Recruited Students.",
    delete: "Delete",
    savingButton: "Saving…",
    save: "Save result",
    deleteTitle: "Delete this recruitment record?",
    deleteDescription: "Your comment will be deleted with it. Students added to Recruited Students will stay there.",
    cancel: "Cancel",
    // The field labels already say that these count pulls.
    countUnit: "",
  },
});

export const meta: MetaFunction<typeof loader> = ({ data, matches }) => {
  const language = metaSiteLanguage(matches);
  const text = messages[language];
  return [{ title: `${data?.currentPickupHistory ? text.editTitle : text.addTitle} | ${SITE_NAMES[language]}` }];
};

function isPickupRecruitmentStudent<
  T extends {
    pickup: boolean;
    recruitmentType?: string | null;
    student: { uid: string } | null;
  },
>(recruitment: T): recruitment is T & { student: NonNullable<T["student"]> } {
  return recruitment.pickup && recruitment.recruitmentType !== "given" && recruitment.student !== null;
}

function canExchangeRecruitmentStudent<
  T extends {
    pickup: boolean;
    recruitmentType?: string | null;
    student: { uid: string } | null;
  },
>(recruitment: T): recruitment is T & { student: NonNullable<T["student"]> } {
  return isPickupRecruitmentStudent(recruitment);
}

type EditablePickupHistory = Omit<PickupHistory, "result"> & {
  result: {
    trial: number | null;
    tier3Count: number;
    tier3StudentIds: string[];
    tier3StudentOffPickup?: boolean[];
  }[];
  comment?: string | null;
  exchangedStudentIds?: string[];
};

function getRouteUsername(params: { username?: string }) {
  const usernameParam = params.username;
  if (!usernameParam?.startsWith("@")) {
    throw new Response("Not Found", { status: 404 });
  }

  return usernameParam.replace("@", "");
}

function redirectToCanonicalEditor(params: { id?: string }) {
  return redirect(`/my?path=pickups/edit/${params.id ?? "new"}`);
}

export function getVisibleTier3StudentUids(studentUids: string[], tier3Count?: number) {
  if (tier3Count === undefined) {
    return studentUids;
  }

  return studentUids.slice(0, Math.max(0, tier3Count));
}

export function shouldSkipTier3StudentListInitially(tier3Count?: number, tier3StudentUids: string[] = []) {
  return (tier3Count ?? 0) > 0 && tier3StudentUids.length === 0;
}

// An editor of the signed-in person's own records; anyone else is sent elsewhere.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const publicReadEnv = env;
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) {
    return redirect("/unauthorized");
  }
  if (getRouteUsername(params) !== sensei.username) {
    return redirectToCanonicalEditor(params);
  }

  let currentPickupHistory: EditablePickupHistory | null = null;
  let currentRecruitmentResult: Awaited<ReturnType<typeof getRecruitmentResult>> = null;
  let currentRecruitmentResultComment: string | null = null;
  if (params.id && params.id !== "new") {
    currentRecruitmentResult = await getRecruitmentResult(env, sensei.id, params.id);
    currentRecruitmentResultComment = currentRecruitmentResult
      ? await getRecruitmentResultComment(env, sensei.id, currentRecruitmentResult.commentPostUid)
      : null;
  }

  const now = nowUtcIso();

  const [allGroups, allStudentsList, allRecruitmentResults, callChargeAnchor] = await Promise.all([
    getAllHistoricalRecruitmentGroups(env),
    getAllStudents(env),
    getRecruitmentResults(env, sensei.id),
    getTimelineContent(publicReadEnv, CALL_CHARGE_ANCHOR_TIMELINE_UID, { ctx }),
  ]);
  if (!callChargeAnchor) {
    throw new Error(`call-charge anchor timeline is missing: ${CALL_CHARGE_ANCHOR_TIMELINE_UID}`);
  }
  // Saving a record for a recruitment that already has one overwrites it, so the form warns about those.
  const existingRecordUids: Record<string, string> = {};
  for (const result of allRecruitmentResults) {
    if (isRecordedRecruitmentResult(result) && result.uid !== params.id) {
      existingRecordUids[result.recruitmentGroupUid] = result.uid;
    }
  }
  const pickupGroups = allGroups.filter(
    (g) => g.recruitments.some((r) => r.pickup && r.student) && isInstantBefore(g.startAt, now),
  );
  // A group's pages: the contents that name it, its link rows, and the forecast periods GL banners confirm for it.
  const timelineContentsByGroupUid = await getDatedRecruitmentGroupTimelineContents(
    publicReadEnv,
    pickupGroups.map((group) => group.uid),
    { ctx },
  );
  const allStudentsMap = Object.fromEntries(allStudentsList.map((student) => [student.uid, student] as const));

  const missingTimelineGroupUids = pickupGroups
    .filter((group) => !timelineContentsByGroupUid.has(group.uid))
    .map((group) => group.uid);
  if (missingTimelineGroupUids.length > 0) {
    throw routeError(500, "pickup_history.timeline_content_missing", messages[language].recordLoadFailed, {
      recruitmentGroupUids: missingTimelineGroupUids,
    });
  }

  const logger = getLogger(env, ctx, { route: "$username.pickups.edit" });
  const naming = await loadPickupRecordNaming(env, language, [...timelineContentsByGroupUid.values()].flat(), (error) =>
    logger.error("Failed to load English recruitment record names", error),
  );
  const events = pickupGroups.map((group) => {
    // A group can be shared by more than one event (e.g. a rerun and its permanent
    // counterpart); this screen treats the whole group as one option, labeled with every
    // event's name joined by "/".
    const groupTimelineContents = [...(timelineContentsByGroupUid.get(group.uid) ?? [])].sort((a, b) =>
      compareInstantAsc(a.startAt, b.startAt),
    );
    if (groupTimelineContents.length === 0) {
      throw new Error(`timeline content is missing for recruitment group: ${group.uid}`);
    }

    const names = groupTimelineContents.map((content) => naming.content(content));
    // Only the English site marks the language of each run and matches the Japanese and Korean names too.
    const nameSegments: ContentNameSegments | undefined =
      language === "ko"
        ? undefined
        : names.flatMap(({ nameSegments = [] }, index) => (index > 0 ? [" / ", ...nameSegments] : nameSegments));
    const students = group.recruitments.map(({ student }) =>
      student ? naming.student(student.uid, student.name ?? "") : null,
    );

    return {
      uid: group.uid,
      eventImage: timelineContentEventImage(groupTimelineContents[0], now, language),
      type: group.recruitmentType ?? "pickup",
      name: names.map(({ name }) => name).join(" / "),
      ...(nameSegments
        ? {
            nameSegments,
            searchText: [
              ...groupTimelineContents.map((content) => content.name),
              ...names.flatMap(({ japaneseName }) => japaneseName ?? []),
              ...students.flatMap((student) => student?.altNames ?? []),
            ].join(" "),
          }
        : {}),
      since: toUtcIso(group.startAt),
      until: group.endAt ? toUtcIso(group.endAt) : null,
      isSpoiler: groupTimelineContents.some((content) => content.isSpoiler),
      // The call-charge recruitment system replaced recruitment point exchange with stacks.
      exchangeable: getRecruitmentRuleSet(group.startAt, callChargeAnchor.startAt) === "legacy_points",
      recruitments: group.recruitments
        .filter((r) => r.pickup && r.student)
        .map((r) => ({
          student: r.student ? { uid: r.student.uid, ...naming.student(r.student.uid, r.student.name ?? "") } : null,
          pickup: r.pickup,
          recruitmentType: r.recruitmentType,
        })),
    };
  });

  events.sort((a, b) => compareInstantDesc(a.since, b.since));

  if (params.id && params.id !== "new") {
    if (currentRecruitmentResult) {
      const baqlRecruitmentGroup = allGroups.find(
        (group) => group.uid === currentRecruitmentResult.recruitmentGroupUid,
      );
      // A stored student's pickup reads the group's "픽업 외 모집 가능" students from MolluLog's lists.
      const recruitmentGroup = baqlRecruitmentGroup
        ? (await showRecruitmentGroups(env, [baqlRecruitmentGroup], { ctx }))[0]
        : undefined;
      const storedStudents = currentRecruitmentResult.recruitedStudents.filter(({ studentUid }) => studentUid);
      // Resolution keeps the order and length of the stored entries, so each resolved student pairs with its entry.
      const tier3Students = resolveRecruitmentResultStudents(storedStudents, {
        allStudentsMap,
        group: recruitmentGroup,
      }).flatMap((student, index) =>
        student.tier === 3 ? [{ uid: student.uid, offPickup: storedStudents[index]?.offPickup === true }] : [],
      );
      const tier3StudentIds = tier3Students.map((student) => student.uid);
      currentPickupHistory = {
        uid: currentRecruitmentResult.uid,
        userId: currentRecruitmentResult.userId,
        eventId: currentRecruitmentResult.recruitmentGroupUid,
        result: [
          {
            trial: currentRecruitmentResult.trial,
            tier3Count: currentRecruitmentResult.tier3Count ?? tier3StudentIds.length,
            tier3StudentIds,
            tier3StudentOffPickup: tier3Students.map((student) => student.offPickup),
          },
        ],
        rawResult: currentRecruitmentResult.rawResult,
        comment: currentRecruitmentResultComment,
        exchangedStudentIds: currentRecruitmentResult.exchangedStudents.map((student) => student.studentUid),
      };
    } else {
      currentPickupHistory = await getPickupHistory(env, sensei.id, params.id, true);
    }
  }

  return {
    username: sensei.username,
    namesUnavailable: naming.unavailable,
    events,
    existingRecordUids,
    tier3Students: allStudentsList
      .filter((student) => student.initialTier === 3)
      .sort((a, b) => b.order - a.order)
      .map((student) => ({
        uid: student.uid,
        ...naming.student(student.uid, student.name),
        // Imported text names students in Korean.
        ...(language === "ko" ? {} : { koreanName: student.name }),
      })),
    currentPickupHistory,
  };
};

// A page that opened the editor, such as the pyroxene planner, gets the user back after saving. Only a path on this site
// is accepted, so the parameter cannot send the user elsewhere.
function editorReturnPath(value: string | null | undefined): string | null {
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  return value;
}

type ActionData = {
  eventUid: string;
  returnTo?: string | null;
  result: PickupHistory["result"];
  exchangedStudentIds?: string[];
  rawResult?: string;
  comment?: string | null;
};

export const action = async ({ context, request, params }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const publicReadEnv = env;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) {
    return redirect("/unauthorized");
  }
  if (getRouteUsername(params) !== sensei.username) {
    return redirectToCanonicalEditor(params);
  }

  const text = messages[parseSiteAddress(new URL(request.url).pathname).language];
  const data = await request.json<ActionData>();
  const recruitmentGroup = await getRecruitmentGroupByUid(env, data.eventUid);
  if (!recruitmentGroup) {
    throw routeError(400, "pickup_history.recruitment_group_missing", text.groupMissing, {
      recruitmentGroupUid: data.eventUid,
    });
  }
  // When the group is shared by multiple events, default to the earliest one as the
  // representative content (e.g. for community post linking). See TODO in project notes:
  // this policy isn't user-facing yet.
  const groupTimelineContents =
    (await getDatedRecruitmentGroupTimelineContents(publicReadEnv, [data.eventUid], { ctx })).get(data.eventUid) ?? [];
  const timelineContent = groupTimelineContents[0];
  const callChargeAnchor = await getTimelineContent(publicReadEnv, CALL_CHARGE_ANCHOR_TIMELINE_UID, { ctx });
  if (!callChargeAnchor) {
    throw new Error(`call-charge anchor timeline is missing: ${CALL_CHARGE_ANCHOR_TIMELINE_UID}`);
  }
  const exchangeable = getRecruitmentRuleSet(recruitmentGroup.startAt, callChargeAnchor.startAt) === "legacy_points";
  if (!exchangeable && (data.exchangedStudentIds?.length ?? 0) > 0) {
    throw routeError(400, "pickup_history.exchange_unavailable", text.exchangeUnavailable, {
      recruitmentGroupUid: data.eventUid,
    });
  }
  const exchangeableStudentMap = new Map(
    recruitmentGroup.recruitments.flatMap((recruitment) => {
      if (!canExchangeRecruitmentStudent(recruitment)) {
        return [];
      }
      return [[recruitment.student.uid, recruitment.student] as const];
    }),
  );
  const exchangedStudents = (data.exchangedStudentIds ?? []).map((studentUid) => {
    const student = exchangeableStudentMap.get(studentUid);
    if (!student) {
      throw routeError(400, "pickup_history.exchange_student_invalid", text.exchangeStudentInvalid, {
        recruitmentGroupUid: data.eventUid,
        studentUid,
      });
    }

    return {
      studentUid,
      tier: student.initialTier,
      pickup: true,
    };
  });
  const trial = getRecruitmentResultTrialFromPickupHistory({ result: data.result });
  const exchangeCountLimit = Math.floor((trial ?? 0) / 200);
  if (exchangedStudents.length > exchangeCountLimit) {
    throw routeError(400, "pickup_history.exchange_student_count_invalid", text.exchangeCountInvalid, {
      trial,
      exchangedStudentCount: exchangedStudents.length,
      exchangeCountLimit,
    });
  }

  const pickupStudentUids = new Set(
    recruitmentGroup.recruitments.flatMap((recruitment) =>
      isPickupRecruitmentStudent(recruitment) ? [recruitment.student.uid] : [],
    ),
  );
  if (!data.result.every((trial) => isValidOffPickupSelection(trial, pickupStudentUids))) {
    throw routeError(400, "pickup_history.off_pickup_student_invalid", text.offPickupInvalid, {
      recruitmentGroupUid: data.eventUid,
    });
  }
  const groupStudentInitialTiers = Object.fromEntries(
    recruitmentGroup.recruitments.flatMap((recruitment) =>
      recruitment.student ? [[recruitment.student.uid, recruitment.student.initialTier] as const] : [],
    ),
  );
  const existingRecruitmentResult =
    params.id && params.id !== "new" ? await getRecruitmentResult(env, sensei.id, params.id) : null;
  const recruitedStudents = existingRecruitmentResult
    ? mergeEditableRecruitmentResultStudents({
        existingStudents: existingRecruitmentResult.recruitedStudents,
        history: { result: data.result },
        lookup: { group: recruitmentGroup },
        pickupStudentUids,
        studentInitialTiers: groupStudentInitialTiers,
      })
    : createRecruitmentResultStudentsFromPickupHistory(
        { result: data.result },
        pickupStudentUids,
        groupStudentInitialTiers,
      );
  const tier3Count = getRecruitmentResultTier3CountFromPickupHistory({ result: data.result });

  try {
    await upsertRecruitmentResult(env, sensei.id, {
      uid: params.id && params.id !== "new" ? params.id : undefined,
      recruitmentGroupUid: data.eventUid,
      contentUid: timelineContent?.uid ?? null,
      completedAt: nowUtcIso(),
      recruitedStudents,
      exchangedStudents,
      tier3Count,
      trial,
      rawResult: data.rawResult ?? null,
      comment: data.comment ?? null,
    });
  } catch (error) {
    // The save bar names the failure and keeps the typed values, so the action answers with data instead of the 500 page.
    getLogger(env, ctx, { route: "$username.pickups.edit" }).error("Recruitment result save failed", error, {
      recruitmentGroupUid: data.eventUid,
    });
    return routeData({ error: SAVE_FAILED }, { status: 500 });
  }
  return redirect(editorReturnPath(data.returnTo) ?? "/my?path=pickups");
};

export function ErrorBoundary() {
  const params = useParams();
  const revalidator = useRevalidator();
  const text = messages[useSiteLanguage()];
  return (
    <V2Page width="reading">
      <PageHeader
        back={{ title: text.historyTitle, to: `/${params.username ?? ""}/pickups` }}
        title={text.historyTitle}
        titleHidden
      />
      <PageMain>
        <div role="alert" className="rounded-lg bg-v2-surface px-v2-block-p py-10 text-center">
          <p className="text-base font-semibold text-v2-fg">{text.loadFailed}</p>
          <Button className="mt-3" onClick={() => revalidator.revalidate()} disabled={revalidator.state !== "idle"}>
            {text.retry}
          </Button>
        </div>
      </PageMain>
    </V2Page>
  );
}

export default function EditPickup() {
  const { username, currentPickupHistory, namesUnavailable } = useLoaderData<typeof loader>();
  const text = messages[useSiteLanguage()];
  const isEditing = currentPickupHistory !== null;

  return (
    <V2Page width="reading">
      <PageHeader
        back={{ title: text.historyTitle, to: `/@${username}/pickups` }}
        title={isEditing ? text.editTitle : text.addTitle}
      />
      <PageMain>
        {namesUnavailable ? <NamesUnavailableNotice /> : null}
        <EditPickupForm />
      </PageMain>
    </V2Page>
  );
}

function SectionHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div className="min-w-0">
      <h2 className="text-base leading-[1.4] font-semibold text-v2-fg">{title}</h2>
      {description ? <p className="mt-0.5 text-xs text-v2-fg-tertiary">{description}</p> : null}
    </div>
  );
}

function EditPickupForm() {
  const { username, events, tier3Students, currentPickupHistory, existingRecordUids } = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const language = useSiteLanguage();
  const text = messages[language];
  const isEditing = currentPickupHistory !== null;

  let initialEventUid: string | null = null;
  if (currentPickupHistory) {
    initialEventUid = currentPickupHistory.eventId;
  } else {
    initialEventUid = searchParams.get("eventId");
  }

  let initialTotalCount: number | undefined;
  let initialTier3Count: number | undefined;
  let initialTier3StudentUids: string[] | undefined;
  const initialOffPickupFlags: boolean[] = [];
  if (currentPickupHistory?.result) {
    const recordedTrials = currentPickupHistory.result
      .map((trial) => trial.trial)
      .filter((trial): trial is number => trial !== null);
    initialTotalCount = recordedTrials.length > 0 ? Math.max(...recordedTrials) : undefined;
    for (const trial of currentPickupHistory.result) {
      initialTier3Count = (initialTier3Count ?? 0) + trial.tier3Count;
      initialTier3StudentUids = (initialTier3StudentUids ?? ([] as string[])).concat(trial.tier3StudentIds);
      const offPickup = "tier3StudentOffPickup" in trial ? trial.tier3StudentOffPickup : undefined;
      initialOffPickupFlags.push(...trial.tier3StudentIds.map((_, index) => offPickup?.[index] === true));
    }
  }

  const initialEvent = initialEventUid ? events.find((event) => event.uid === initialEventUid) : null;
  const [eventUid, setEventUid] = useState<string | null>(isEditing ? initialEventUid : (initialEvent?.uid ?? null));
  const selectedEvent = eventUid ? events.find((event) => event.uid === eventUid) : null;
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [tier3Count, setTier3Count] = useState(initialTier3Count);
  const [tier3StudentUids, setTier3StudentUids] = useState(initialTier3StudentUids ?? []);
  // Parallel to tier3StudentUids: true where the user chose 픽업 외 for that draw.
  const [offPickupFlags, setOffPickupFlags] = useState(initialOffPickupFlags);
  const [skipTier3StudentList, setSkipTier3StudentList] = useState(
    shouldSkipTier3StudentListInitially(initialTier3Count, initialTier3StudentUids),
  );
  const [exchangedStudentUids, setExchangedStudentUids] = useState(currentPickupHistory?.exchangedStudentIds ?? []);
  const [touched, setTouched] = useState<Partial<Record<PickupRecordField, boolean>>>({});
  const [showImporter, setShowImporter] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [comment, setComment] = useState(currentPickupHistory?.comment ?? "");

  const saveFetcher = useFetcher<{ error?: string }>();
  const deleteFetcher = useFetcher<{ error?: string }>();
  const saving = saveFetcher.state !== "idle";
  const deleting = deleteFetcher.state !== "idle";
  const saveFailed = !saving && saveFetcher.data?.error === SAVE_FAILED;
  const deleteFailed = !deleting && deleteFetcher.data?.error === DELETE_FAILED;

  const visibleTier3StudentUids = getVisibleTier3StudentUids(tier3StudentUids, tier3Count);
  const submittedTier3StudentUids = skipTier3StudentList ? [] : visibleTier3StudentUids;
  const updateTier3StudentUids = (uids: string[], removedIndex?: number) => {
    setOffPickupFlags((prev) => reconcileOffPickupFlags(visibleTier3StudentUids, prev, uids, removedIndex));
    setTier3StudentUids(uids);
  };
  const issues = getPickupRecordIssues({
    eventUid,
    totalCount,
    tier3Count,
    tier3StudentCount: submittedTier3StudentUids.length,
    skipTier3StudentList,
    exchangedStudentCount: selectedEvent?.exchangeable === false ? 0 : exchangedStudentUids.length,
    language,
  });

  // An issue shows under its field once the user has worked on that field, or as soon as it contradicts what was
  // entered. A field that is only still empty is left to the save bar, so an untouched form does not start red.
  const isEmptyRequirement = (issue: { field: PickupRecordField; message: string }) =>
    issue.field === "event" ||
    (issue.field === "totalCount" && totalCount === undefined) ||
    (issue.field === "totalCount" && totalCount !== undefined && totalCount <= 0 && !touched.totalCount) ||
    (issue.field === "tier3Count" && tier3Count === undefined) ||
    (issue.field === "tier3Students" && submittedTier3StudentUids.length === 0);
  const inlineIssues = issues.filter((issue) =>
    isEmptyRequirement(issue) ? touched[issue.field] === true && issue.field !== "event" : true,
  );
  const inlineMessage = (field: PickupRecordField) => inlineIssues.find((issue) => issue.field === field)?.message;

  const existingRecordUid = !isEditing && eventUid ? existingRecordUids[eventUid] : undefined;
  // Before an event is chosen the exchange field stays, blocked, as it did before the call-charge system.
  const exchangeable = selectedEvent?.exchangeable ?? true;
  const exchangeCountLimit = Math.floor((totalCount ?? 0) / 200);
  const exchangeableStudents =
    selectedEvent?.recruitments.flatMap((recruitment) =>
      canExchangeRecruitmentStudent(recruitment) && recruitment.student ? [recruitment.student] : [],
    ) ?? [];
  const pickupUids = new Set(
    selectedEvent?.recruitments.flatMap((recruitment) =>
      isPickupRecruitmentStudent(recruitment) ? [recruitment.student.uid] : [],
    ) ?? [],
  );
  // A choice counts only on a pickup student of the chosen recruitment.
  const visibleOffPickupFlags = visibleTier3StudentUids.map(
    (uid, index) => pickupUids.has(uid) && offPickupFlags[index] === true,
  );
  const submittedOffPickupFlags = skipTier3StudentList ? [] : visibleOffPickupFlags;
  const pickupDrawCount = visibleTier3StudentUids.filter(
    (uid, index) => pickupUids.has(uid) && !visibleOffPickupFlags[index],
  ).length;
  const offPickupDrawCount = visibleOffPickupFlags.filter(Boolean).length;
  const hasPickupDraw = visibleTier3StudentUids.some((uid) => pickupUids.has(uid));
  const toggleOffPickup = (index: number) => {
    setOffPickupFlags((prev) => {
      const next = tier3StudentUids.map((_, at) => prev[at] === true);
      next[index] = !next[index];
      return next;
    });
  };

  const handleTotalCountChange = (value?: number) => {
    setTotalCount(value);
    const limit = Math.floor((value ?? 0) / 200);
    if (exchangedStudentUids.length > limit) {
      setExchangedStudentUids((prev) => prev.slice(0, limit));
    }
  };

  const handleSave = () => {
    if (issues.length > 0 || !eventUid || totalCount === undefined || tier3Count === undefined) {
      return;
    }
    const payload: ActionData = {
      eventUid,
      result: [
        {
          trial: totalCount,
          tier3Count,
          tier3StudentIds: submittedTier3StudentUids,
          tier3StudentOffPickup: submittedOffPickupFlags,
        },
      ],
      exchangedStudentIds: exchangeable ? exchangedStudentUids : [],
      comment: comment.trim() || null,
      returnTo: editorReturnPath(searchParams.get("returnTo")),
    };
    saveFetcher.submit(payload, { method: "post", encType: "application/json" });
  };

  const handleDelete = () => {
    if (!currentPickupHistory) return;
    setDeleteOpen(false);
    deleteFetcher.submit(
      { uid: currentPickupHistory.uid },
      { method: "delete", action: `/@${username}/pickups?index` },
    );
  };

  let barMessage: string;
  let barTone: "danger" | "neutral" = "neutral";
  if (saveFailed) {
    barMessage = text.saveFailed;
    barTone = "danger";
  } else if (deleteFailed) {
    barMessage = text.deleteFailed;
    barTone = "danger";
  } else if (saving) {
    barMessage = text.saving;
  } else if (inlineIssues.length > 0) {
    barMessage = text.issueCount(inlineIssues.length);
    barTone = "danger";
  } else if (issues.length > 0) {
    barMessage = issues[0].message;
  } else {
    barMessage = exchangeable ? text.savingAddsBoth : text.savingAdds;
  }

  return (
    <div className="flex flex-col gap-v2-block-gap">
      <div className="flex flex-col rounded-lg bg-v2-surface">
        <section className="flex flex-col gap-3 p-v2-block-p">
          <SectionHeading title={text.event} />
          {isEditing && !initialEvent ? (
            <StatusNotice tone="danger">{text.eventUnavailable}</StatusNotice>
          ) : (
            <PickupEventPicker
              events={events as PickupEventOption[]}
              value={eventUid}
              locked={isEditing}
              onSelect={(uid) => {
                setEventUid(uid);
                setExchangedStudentUids([]);
                // A choice made for the previous recruitment's pickup students does not carry over.
                setOffPickupFlags([]);
              }}
            />
          )}
          {existingRecordUid ? (
            <StatusNotice
              tone="warning"
              boxed
              action={
                <Link
                  to={`/@${username}/pickups/edit/${existingRecordUid}`}
                  className={v2ButtonClassName({ variant: "secondary", size: "sm" })}
                >
                  {text.loadExisting}
                </Link>
              }
            >
              <p className="font-semibold">{text.existing}</p>
              <p className="text-v2-fg-secondary">{text.overwrite}</p>
            </StatusNotice>
          ) : null}
        </section>

        <section className="flex flex-col gap-v2-group-gap p-v2-block-p">
          <div className="flex items-start justify-between gap-3">
            <SectionHeading title={text.result} />
            <Button
              size="sm"
              className="shrink-0"
              onClick={() => setShowImporter((prev) => !prev)}
              aria-expanded={showImporter}
            >
              <DocumentArrowDownIcon className="size-4" aria-hidden="true" />
              {text.import}
            </Button>
          </div>
          {showImporter ? (
            <PickupHistoryImporter
              tier3Students={tier3Students}
              onClose={() => setShowImporter(false)}
              onImport={({ totalCount: importedTotal, tier3Count: importedTier3, tier3StudentIds }) => {
                handleTotalCountChange(importedTotal);
                setTier3Count(importedTier3);
                setTier3StudentUids(tier3StudentIds);
                setOffPickupFlags([]);
                setSkipTier3StudentList(false);
                setTouched((prev) => ({ ...prev, totalCount: true, tier3Count: true }));
              }}
            />
          ) : null}

          <div className="max-w-sm">
            <div className="grid grid-cols-2">
              <label htmlFor="pickup-total-count" className="text-sm font-semibold text-v2-fg">
                {text.totalCount}
              </label>
              <label htmlFor="pickup-tier3-count" className="pl-3 text-sm font-semibold text-v2-fg">
                {text.tier3Count}
              </label>
            </div>
            <div className="mt-1.5 grid grid-cols-2 divide-x divide-v2-control-border overflow-hidden rounded-md border border-v2-control-border bg-v2-surface focus-within:border-v2-control-border-strong">
              <CountField
                id="pickup-total-count"
                value={totalCount}
                unit={text.countUnit}
                invalid={Boolean(inlineMessage("totalCount"))}
                onChange={handleTotalCountChange}
                onBlur={() => setTouched((prev) => ({ ...prev, totalCount: true }))}
              />
              <CountField
                id="pickup-tier3-count"
                value={tier3Count}
                unit={text.countUnit}
                invalid={Boolean(inlineMessage("tier3Count"))}
                onChange={setTier3Count}
                onBlur={() => setTouched((prev) => ({ ...prev, tier3Count: true }))}
              />
            </div>
            {inlineMessage("totalCount") ? <FieldError>{inlineMessage("totalCount")}</FieldError> : null}
            {inlineMessage("tier3Count") ? <FieldError>{inlineMessage("tier3Count")}</FieldError> : null}
          </div>

          <PickupStudentPicker
            label={text.tier3Students}
            description={hasPickupDraw && !skipTier3StudentList ? text.offPickupHelp : undefined}
            options={tier3Students}
            pickupUids={pickupUids}
            selectedUids={visibleTier3StudentUids}
            pickupChoice={{ offPickupFlags: visibleOffPickupFlags, onToggle: toggleOffPickup }}
            maxCount={tier3Count}
            onChange={(uids, removedIndex) => {
              updateTier3StudentUids(uids, removedIndex);
              setTouched((prev) => ({ ...prev, tier3Students: true }));
            }}
            blockedReason={tier3Count === undefined ? text.countsFirst : undefined}
            hideSelection={skipTier3StudentList}
            error={inlineMessage("tier3Students")}
            footer={
              tier3Count !== undefined && tier3Count > 0 ? (
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-v2-fg-tertiary">
                  {skipTier3StudentList ? null : (
                    <span className="tabular-nums">
                      {text.selectedCount(submittedTier3StudentUids.length)}
                      {selectedEvent ? (
                        <>
                          {` · ${text.pickupCountLabel}`}
                          <span className="font-semibold text-v2-fg-secondary">{text.people(pickupDrawCount)}</span>
                          {offPickupDrawCount > 0 ? (
                            <>
                              {` · ${text.offPickupCountLabel}`}
                              <span className="font-semibold text-v2-fg-secondary">
                                {text.people(offPickupDrawCount)}
                              </span>
                            </>
                          ) : null}
                        </>
                      ) : null}
                    </span>
                  )}
                  <Checkbox
                    id="pickup-skip-tier3"
                    checked={skipTier3StudentList}
                    onCheckedChange={setSkipTier3StudentList}
                  >
                    {text.skip}
                  </Checkbox>
                </div>
              ) : null
            }
          />

          {exchangeable && (exchangeCountLimit > 0 || totalCount === undefined || totalCount <= 0) ? (
            <PickupStudentPicker
              label={text.exchangedStudents}
              description={
                exchangeCountLimit > 0 && selectedEvent && totalCount !== undefined
                  ? text.exchangeLimit(totalCount.toLocaleString(NUMBER_LOCALES[language]), exchangeCountLimit)
                  : undefined
              }
              options={exchangeableStudents}
              selectedUids={exchangedStudentUids}
              maxCount={exchangeCountLimit}
              onChange={setExchangedStudentUids}
              blockedReason={
                totalCount === undefined || totalCount <= 0
                  ? text.totalFirst
                  : selectedEvent
                    ? undefined
                    : text.eventFirst
              }
              error={inlineMessage("exchangedStudents")}
            />
          ) : null}
        </section>

        <section className="flex flex-col gap-2 p-v2-block-p">
          <SectionHeading title={text.comment} description={text.commentOptional} />
          <textarea
            aria-label={text.comment}
            lang={foreignTextLang(comment, language)}
            value={comment}
            rows={4}
            placeholder={text.commentPublic}
            onChange={(event) => setComment(event.currentTarget.value)}
            className={textareaClassName}
          />
        </section>
      </div>

      {/* The save row closes the form in the page flow, with no bar of its own. */}
      <div className="flex flex-wrap items-center justify-between gap-v2-block-gap">
        <span
          role={barTone === "danger" ? "alert" : "status"}
          className={cn("min-w-0 text-xs", barTone === "danger" ? "text-v2-danger" : "text-v2-fg-secondary")}
        >
          {barMessage}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {isEditing ? (
            <Button variant="danger-subtle" disabled={deleting || saving} onClick={() => setDeleteOpen(true)}>
              {text.delete}
            </Button>
          ) : null}
          <Button
            variant="primary"
            disabled={(issues.length > 0 && !saveFailed) || saving || deleting}
            onClick={handleSave}
          >
            {saving ? text.savingButton : saveFailed ? text.retry : text.save}
          </Button>
        </div>
      </div>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)} title={text.deleteTitle} size="sm">
        <p className="text-sm text-v2-fg-secondary">{text.deleteDescription}</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setDeleteOpen(false)}>{text.cancel}</Button>
          <Button variant="danger" onClick={handleDelete}>
            {text.delete}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

// Keeps each draw's choice with its draw when the picker removes one draw or appends one. Any other change, such as an
// import, starts every draw as 픽업.
export function reconcileOffPickupFlags(
  prevUids: string[],
  prevFlags: boolean[],
  nextUids: string[],
  removedIndex?: number,
): boolean[] {
  const flagAt = (index: number) => prevFlags[index] === true;
  if (removedIndex !== undefined && nextUids.length === prevUids.length - 1) {
    return prevUids.flatMap((_, index) => (index === removedIndex ? [] : [flagAt(index)]));
  }
  if (nextUids.length === prevUids.length + 1 && prevUids.every((uid, index) => nextUids[index] === uid)) {
    return [...prevUids.map((_, index) => flagAt(index)), false];
  }
  return nextUids.map(() => false);
}

function CountField({
  id,
  value,
  unit,
  invalid,
  onChange,
  onBlur,
}: {
  id: string;
  value: number | undefined;
  unit: string;
  invalid: boolean;
  onChange: (value?: number) => void;
  onBlur: () => void;
}) {
  return (
    <div className="flex min-w-0 items-center pr-3">
      <NumberInput
        id={id}
        min={0}
        value={value?.toString() ?? ""}
        aria-invalid={invalid || undefined}
        placeholder="0"
        onChange={(event) => {
          const next = Number.parseInt(event.currentTarget.value, 10);
          onChange(Number.isNaN(next) ? undefined : next);
        }}
        onBlur={onBlur}
        className={cn("min-h-9 rounded-none border-0 bg-transparent text-right", invalid && "bg-v2-danger-subtle")}
      />
      {unit ? <span className="shrink-0 pl-1 text-xs text-v2-fg-tertiary">{unit}</span> : null}
    </div>
  );
}
