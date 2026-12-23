import {
  ArrowUpIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  ClipboardDocumentIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  QuestionMarkCircleIcon,
  UserCircleIcon,
  XCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Link, useNavigation } from "react-router";
import { AronaGradientMark } from "~/components/v2/features/ai/AronaMark";
import StudentPortrait from "~/components/v2/features/students/StudentPortrait";
import { useV2Page } from "~/components/v2/layout";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Button } from "~/components/v2/primitives/Button";
import { Dialog } from "~/components/v2/primitives/Dialog";
import { IconButton } from "~/components/v2/primitives/IconButton";
import { Switch } from "~/components/v2/primitives/Switch";
import { useDisplayTimeZone, useIsDisplayTimeZoneResolved } from "~/contexts/TimeZoneProvider";
import { useImageFailure } from "~/components/v2/primitives/use-image-failure";
import {
  type ChatErrorCode,
  type ChatMessage,
  type ChatProgressStep,
  chatAnswerCopyText,
  isChatMessageInterrupted,
} from "~/domain/chat-conversation";
import type { ChatAnswerFeedback } from "~/domain/chat-feedback";
import { type ChatQuota, chatQuotaState } from "~/domain/chat-quota";
import { getContentScrollContainer } from "~/lib/content-scroll-restoration";
import { formatInstant } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import type { QuestionRunEvent, QuestionRunResult } from "~/models/al1s-question-contract";
import { bossImageUrl } from "~/models/assets";
import { AnswerBlocks, revealProps } from "./AnswerBlocks";
import {
  AnswerFeedbackButtons,
  AnswerFeedbackDetail,
  type AnswerFeedbackBinding,
  answerActionClassName,
  type ChatFeedbackSender,
  useChatAnswerFeedback,
} from "./AnswerFeedback";
import { AnswerLinks } from "./AnswerLinks";
import { ChatQuotaLine } from "./ChatQuotaLine";
import {
  applyChatProgressEvent,
  canApplyChatResponse,
  type ChatScreenPhase,
  getChatScreenPhase,
  type LiveChatProgress,
  reconcileChatTurns,
  settledChatTurnState,
} from "./chat-ui-state";
import { scrollAnswerEndAboveComposer } from "./scroll-answer-end";

export type ChatAskHandlers = {
  onStarted: (started: { conversationUid: string; messageUid: string }) => void;
  onEvent: (event: QuestionRunEvent) => void;
};

export type QuestionChatActionResult =
  | { ok: true; result: QuestionRunResult; conversationUid: string; messageUid: string }
  | { ok: false; code: ChatErrorCode; conversationUid?: string; messageUid?: string };

export type QuestionTurn = {
  id: string;
  // The turn's React key. It stays the same when the stored message replaces a sent turn, so the element is not rebuilt.
  key: string;
  question: string;
  personalMode: boolean;
  // Set once the server has stored the turn, so that a retry asks the stored message again.
  messageUid?: string;
  result?: Pick<
    Extract<QuestionRunResult, { status: "answered" | "needs_clarification" | "insufficient_evidence" }>,
    "status" | "answer"
  >;
  // What the stored message says about the answer's rating. The screen keeps the rating itself apart from the turn.
  feedback?: ChatAnswerFeedback;
  failure?: ChatErrorCode;
  pending?: boolean;
  waitingLonger?: boolean;
  interrupted?: boolean;
  localInFlight?: boolean;
  // The question was sent in this session: it rises in once.
  fresh?: boolean;
  // The answer arrived live in this session while the turn was waiting: its parts appear one after another, once.
  reveal?: boolean;
  progress?: ChatProgressStep[];
  activeProgressIds?: string[];
};

export type ChatInput = {
  question: string;
  personalMode: boolean;
  conversationUid: string | null;
  retryMessageUid?: string;
};

type QuestionChatProps = {
  isSignedIn: boolean;
  initialConsent: boolean;
  consentUnavailable: boolean;
  onConsent: (consented: boolean) => Promise<boolean>;
  onAsk: (input: ChatInput, handlers: ChatAskHandlers) => Promise<QuestionChatActionResult>;
  // Stores the rating of an answer, or takes it back (null).
  onFeedback: ChatFeedbackSender;
  initialConversationUid: string | null;
  initialMessages: ChatMessage[];
  liveProgress?: LiveChatProgress & { messageUid: string; outcome?: QuestionChatActionResult };
  loadedAt: Date;
  onConversationUid: (uid: string) => void;
  // Reports the screen's phase to the page, whose background light follows it.
  onPhaseChange?: (phase: ChatScreenPhase) => void;
  quota: ChatQuota;
};

const PERSONAL_MODE_ID = "question-personal-mode";
const CONSENT_UNAVAILABLE_COPY = "설정을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";

type SuggestionPicture = "calendar" | "user" | { student: string } | { boss: string };

// Each suggestion has its own tint (--h) and picture.
const SUGGESTIONS: Array<{
  label: string;
  question: string;
  hue: string;
  picture: SuggestionPicture;
  personal?: boolean;
}> = [
  { label: "일정", question: "다음 픽업 학생과 기간 알려 줘", hue: "sky", picture: "calendar" },
  { label: "학생", question: "미카 EX 스킬 효과 정리해 줘", hue: "pink", picture: { student: "10059" } },
  { label: "총력전", question: "이번 총력전 상위권은 누구를 많이 써?", hue: "amber", picture: { boss: "binah" } },
  { label: "내 데이터", question: "내가 모집한 학생으로 신비 편성 추천해 줘", hue: "violet", picture: "user", personal: true },
];

const ERROR_COPY: Record<ChatErrorCode | "question_too_long", string> = {
  rate_limited: "짧은 시간에 요청이 너무 많았어요.",
  weekly_quota_exceeded: "이번 주 질문 횟수를 모두 사용했어요. 월요일 오전 4시(한국 시간)부터 다시 질문할 수 있어요.",
  service_unavailable: "지금은 AI 챗봇을 사용할 수 없어요.",
  provider_failure: "지금은 AI 챗봇을 사용할 수 없어요.",
  timeout: "답변하는 데 시간이 너무 오래 걸렸어요. 질문을 더 구체적으로 바꿔서 다시 시도해 주세요.",
  internal_error: "요청을 처리하는 중에 오류가 발생했어요.",
  validation_failed: "요청을 처리하는 중에 오류가 발생했어요.",
  budget_exhausted: "한 번에 답하기 어려운 질문이에요. 여러 질문으로 나눠서 물어봐 주세요.",
  invalid_request: "이 질문은 처리할 수 없어요. 내용을 줄이거나 바꿔서 다시 보내 주세요.",
  member_data_unavailable:
    "내 데이터를 불러오지 못해 답하지 못했어요. 잠시 후 다시 시도하거나, ‘내 데이터 함께 보내기’를 끄고 질문해 주세요. 끄면 동의도 취소돼요.",
  snapshot_too_large:
    "내 데이터가 너무 많아 함께 보낼 수 없어요. ‘내 데이터 함께 보내기’를 끄고 질문해 주세요. 끄면 동의도 취소돼요.",
  session_expired: "로그인이 만료됐어요. 다시 로그인한 뒤 질문해 주세요.",
  consent_required: "‘내 데이터 함께 보내기’에 대한 동의가 취소된 상태예요. 다시 켜서 동의한 뒤 질문해 주세요.",
  conversation_not_found: "대화를 찾을 수 없어요. 새 대화에서 다시 질문해 주세요.",
  conversation_busy: "이전 질문에 대한 답변을 기다리고 있어요. 답변이 끝난 뒤 다시 보내 주세요.",
  network: "네트워크 연결에 문제가 있어요.",
  question_too_long: "질문이 너무 길어요. 줄여서 보내 주세요.",
};

const PROGRESS_TOOL_LABELS: Record<string, { working: string; complete: string }> = {
  get_schedule: { working: "일정 확인 중", complete: "일정 확인" },
  find_students: { working: "학생 찾는 중", complete: "학생 찾기" },
  get_student: { working: "학생 정보 확인 중", complete: "학생 정보 확인" },
  get_raid_stats: { working: "통계 확인 중", complete: "통계 확인" },
  search_knowledge: { working: "자료 찾는 중", complete: "자료 찾기" },
  get_knowledge: { working: "자료 확인 중", complete: "자료 확인" },
  get_my_data: { working: "내 데이터 확인 중", complete: "내 데이터 확인" },
  get_content: { working: "콘텐츠 정보 확인 중", complete: "콘텐츠 정보 확인" },
};

type StepSubject = NonNullable<ChatProgressStep["subject"]>;

// The picture of what a step looked at: a student's portrait or a raid boss.
function StepPicture({ subject, className }: { subject: StepSubject; className: string }) {
  const src = subject.type === "raid_boss" ? bossImageUrl(subject.boss) : null;
  const image = useImageFailure(src);
  if (subject.type === "student") return <StudentPortrait uid={subject.uid} className={className} />;
  if (!src || image.failed) return null;
  return <img ref={image.ref} src={src} onError={image.onError} onLoad={image.onLoad} alt="" className={className} />;
}

function stepKey(step: ChatProgressStep) {
  return `${step.round}:${step.callId}`;
}

// A step is a pill: the picture, what the tool did, what it looked at, and whether it is done.
function ProgressStepPill({ step, active, enter }: { step: ChatProgressStep; active: boolean; enter: boolean }) {
  const label = PROGRESS_TOOL_LABELS[step.toolName];
  if (!label) return null;
  const targetClassName = "min-w-0 truncate font-semibold text-v2-fg";
  return (
    <li
      data-active={active}
      className={cn(
        "v2-chat-step flex w-fit max-w-full items-center gap-2 rounded-full py-[0.3125rem] pr-3 text-[0.8125rem] leading-5 text-v2-fg-secondary",
        step.subject ? "pl-1.5" : "pl-3",
        enter && "v2-chat-enter",
      )}
    >
      {step.subject ? (
        <StepPicture subject={step.subject} className="size-6 shrink-0 rounded-full object-cover" />
      ) : null}
      <span className="shrink-0">{active ? label.working : label.complete}</span>
      {step.target ? (
        step.subject?.type === "student" ? (
          <Link
            to={`/students/${encodeURIComponent(step.subject.uid)}`}
            className={cn(targetClassName, "rounded-sm hover:underline", v2FocusRing)}
          >
            {step.target}
          </Link>
        ) : (
          <span className={targetClassName}>{step.target}</span>
        )
      ) : null}
      {active ? (
        <i className="v2-chat-spinner" aria-hidden="true" />
      ) : step.ok ? (
        <CheckIcon className="size-4 shrink-0 text-v2-success" aria-hidden="true" />
      ) : (
        <XMarkIcon className="size-4 shrink-0 text-v2-danger" aria-hidden="true" />
      )}
    </li>
  );
}

// The step pills. A pill that is already there when the list first renders just shows; only a step that arrives
// afterwards rises in, so a list that remounts with steps already done does not replay them.
function ProgressStepList({
  steps,
  activeProgressIds = [],
  className,
}: {
  steps: ChatProgressStep[];
  activeProgressIds?: string[];
  className?: string;
}) {
  const visible = steps.filter((step) => PROGRESS_TOOL_LABELS[step.toolName]);
  const initialKeys = useRef<Set<string> | null>(null);
  if (initialKeys.current === null) initialKeys.current = new Set(visible.map(stepKey));
  return (
    <ul className={cn("flex flex-col gap-1.5 empty:hidden", className)}>
      {visible.map((step) => (
        <ProgressStepPill
          key={stepKey(step)}
          step={step}
          active={activeProgressIds.includes(stepKey(step))}
          enter={!initialKeys.current?.has(stepKey(step))}
        />
      ))}
    </ul>
  );
}

// "확인한 자료 n건" with a few overlapping pictures of what the steps looked at; it opens the step pills.
function SourcesDisclosure({ steps, className }: { steps: ChatProgressStep[]; className?: string }) {
  const [expanded, setExpanded] = useState(false);
  const visible = steps.filter((step) => PROGRESS_TOOL_LABELS[step.toolName]);
  if (visible.length === 0) return null;
  const subjects = new Map<string, StepSubject>();
  for (const step of visible) {
    if (!step.subject) continue;
    subjects.set(step.subject.type === "student" ? `student:${step.subject.uid}` : `boss:${step.subject.boss}`, step.subject);
  }
  const pictures = [...subjects.entries()].slice(0, 3);
  return (
    <div className={className}>
      <Button
        variant="text"
        size="sm"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="min-h-8 gap-2 px-0 py-0 text-[0.8125rem] font-normal text-v2-fg-secondary hover:text-v2-fg"
      >
        {pictures.length ? (
          <span className="flex" aria-hidden="true">
            {pictures.map(([key, subject], index) => (
              <StepPicture
                key={key}
                subject={subject}
                className={cn("size-6 rounded-full object-cover ring-2 ring-v2-canvas", index > 0 && "-ml-2")}
              />
            ))}
          </span>
        ) : null}
        확인한 자료 {visible.length}건
        <ChevronDownIcon
          className={cn("size-4 transition-transform duration-v2-fast", expanded && "rotate-180")}
          aria-hidden="true"
        />
      </Button>
      {expanded ? <ProgressStepList steps={steps} className="mt-1.5" /> : null}
    </div>
  );
}

function codePointLength(value: string): number {
  return [...value].length;
}

function AnswerDetails({
  result,
  reveal,
  n,
  feedback,
  onFeedbackFocusChange,
  onFeedbackOpen,
}: {
  result: Pick<
    Extract<QuestionRunResult, { status: "answered" | "needs_clarification" | "insufficient_evidence" }>,
    "status" | "answer"
  >;
  reveal: boolean;
  n: number;
  // Absent where the answer cannot be rated.
  feedback?: AnswerFeedbackBinding;
  onFeedbackFocusChange: (focused: boolean) => void;
  onFeedbackOpen: (panel: HTMLElement) => void;
}) {
  const limitations = revealProps(reveal, n);
  const copy = revealProps(reveal, n + 1);
  return (
    <div className="mt-4 flex flex-col gap-3">
      {result.answer.limitations.length ? (
        <div style={limitations.style} className={limitations.className}>
          <p className="text-sm text-v2-fg-secondary">확인하지 못한 내용</p>
          <ul className="mt-1 list-inside list-disc space-y-1 text-sm leading-6 text-v2-fg-secondary">
            {result.answer.limitations.map((limitation) => (
              <li key={limitation}>{limitation}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div style={copy.style} className={copy.className}>
        <div className="flex items-center gap-0.5">
          <IconButton
            icon={ClipboardDocumentIcon}
            label="답변 복사"
            onClick={() => {
              void navigator.clipboard?.writeText(chatAnswerCopyText(result.answer)).catch(() => undefined);
            }}
            className={answerActionClassName}
          />
          {feedback ? <AnswerFeedbackButtons feedback={feedback} /> : null}
        </div>
        {feedback ? (
          <AnswerFeedbackDetail feedback={feedback} onFocusChange={onFeedbackFocusChange} onOpen={onFeedbackOpen} />
        ) : null}
      </div>
    </div>
  );
}

// The answer sits beside the Arona mark, with no card. Under 35rem the mark moves into the first row's left corner.
const indentClassName = "pl-[2.375rem] @min-[35rem]/page-available:pl-0";
const statusRowClassName = `flex min-h-8 items-center gap-1.5 text-sm font-semibold ${indentClassName}`;

function AnswerRow({ working = false, children }: { working?: boolean; children: ReactNode }) {
  return (
    <div className="v2-chat-answer relative mt-6 @min-[35rem]/page-available:grid @min-[35rem]/page-available:grid-cols-[2rem_minmax(0,1fr)] @min-[35rem]/page-available:gap-3">
      <AronaGradientMark
        size="lg"
        animated={working}
        className="absolute top-0.5 left-0 size-7 @min-[35rem]/page-available:static @min-[35rem]/page-available:size-8"
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function AssistantTurn({
  turn,
  onRetry,
  feedback,
  onFeedbackFocusChange,
  onFeedbackOpen,
}: {
  turn: QuestionTurn;
  onRetry: () => void;
  feedback?: AnswerFeedbackBinding;
  onFeedbackFocusChange: (focused: boolean) => void;
  onFeedbackOpen: (panel: HTMLElement) => void;
}) {
  if (turn.pending) {
    return (
      <AnswerRow working>
        <div className={cn(statusRowClassName, "text-base")}>
          <span className="v2-chat-pulse bg-v2-ai-text bg-clip-text text-transparent">답변을 준비하고 있어요</span>
        </div>
        {turn.waitingLonger ? (
          <p className={cn("text-xs text-v2-fg-tertiary", indentClassName)}>
            자료를 확인하고 있어요. 1분 가까이 걸릴 수 있어요.
          </p>
        ) : null}
        <ProgressStepList steps={turn.progress ?? []} activeProgressIds={turn.activeProgressIds} className="mt-1.5" />
      </AnswerRow>
    );
  }

  if (turn.interrupted) {
    return (
      <AnswerRow>
        <div className={cn(statusRowClassName, "text-v2-danger")}>
          <XCircleIcon className="size-4" aria-hidden="true" />
          <span>답변이 중단됐어요</span>
        </div>
        <p className="mt-3 whitespace-pre-wrap break-keep text-sm leading-6 text-v2-fg">
          답변을 받는 중에 연결이 끊겼어요.
        </p>
        <Button type="button" onClick={onRetry} className="mt-3">
          다시 시도
        </Button>
      </AnswerRow>
    );
  }

  if (turn.failure) {
    return (
      <AnswerRow>
        <div className={cn(statusRowClassName, "text-v2-danger")}>
          <XCircleIcon className="size-4" aria-hidden="true" />
          <span>답변하지 못했어요</span>
        </div>
        {turn.progress?.length ? <SourcesDisclosure steps={turn.progress} /> : null}
        <p className="mt-3 whitespace-pre-wrap break-keep text-sm leading-6 text-v2-fg">{ERROR_COPY[turn.failure]}</p>
        {turn.failure !== "budget_exhausted" &&
        turn.failure !== "weekly_quota_exceeded" &&
        turn.failure !== "invalid_request" &&
        turn.failure !== "snapshot_too_large" &&
        turn.failure !== "session_expired" &&
        turn.failure !== "consent_required" &&
        turn.failure !== "conversation_not_found" ? (
          <Button type="button" onClick={onRetry} className="mt-3">
            다시 시도
          </Button>
        ) : null}
      </AnswerRow>
    );
  }

  const result = turn.result;
  if (!result) return null;
  const status = {
    answered: { label: "AI 답변", Icon: null, className: "text-v2-fg-secondary" },
    needs_clarification: { label: "추가 정보가 필요해요", Icon: QuestionMarkCircleIcon, className: "text-v2-info" },
    insufficient_evidence: { label: "자료가 부족해요", Icon: ExclamationTriangleIcon, className: "text-v2-warning" },
  }[result.status];
  const StatusIcon = status.Icon;
  const reveal = turn.reveal === true;
  const hasSources = turn.progress?.some((step) => PROGRESS_TOOL_LABELS[step.toolName]) ?? false;
  return (
    <AnswerRow>
      {StatusIcon ? (
        <div className={cn(statusRowClassName, status.className)}>
          <StatusIcon className="size-4" aria-hidden="true" />
          <span>{status.label}</span>
        </div>
      ) : (
        <span className="sr-only">{status.label}</span>
      )}
      {turn.progress && hasSources ? (
        <SourcesDisclosure
          steps={turn.progress}
          className={StatusIcon ? undefined : indentClassName}
        />
      ) : null}
      {/* Under 35rem the mark lies over the first row, so an answer without a first row leaves one free for it. */}
      {StatusIcon || hasSources ? null : <div className="h-8 @min-[35rem]/page-available:hidden" />}
      <div className="mt-3">
        <AnswerBlocks blocks={result.answer.blocks} reveal={reveal} />
      </div>
      {result.answer.links ? (
        <AnswerLinks links={result.answer.links} reveal={reveal} n={result.answer.blocks.length} />
      ) : null}
      <AnswerDetails
        result={result}
        reveal={reveal}
        n={result.answer.blocks.length + (result.answer.links ? 1 : 0)}
        feedback={feedback}
        onFeedbackFocusChange={onFeedbackFocusChange}
        onFeedbackOpen={onFeedbackOpen}
      />
    </AnswerRow>
  );
}

// `replaced` is the sent turn this stored message replaces: it keeps its React key and what the screen played for it.
function toQuestionTurn(message: ChatMessage, loadedAt: Date, replaced?: QuestionTurn): QuestionTurn {
  const turn: QuestionTurn = {
    id: message.uid,
    key: replaced?.key ?? message.uid,
    ...(replaced?.fresh ? { fresh: true } : {}),
    ...(replaced?.reveal ? { reveal: true } : {}),
    messageUid: message.uid,
    question: message.question,
    personalMode: message.personalMode,
    progress: message.progress ?? undefined,
  };
  if (message.status === "pending") {
    return isChatMessageInterrupted(message, loadedAt) ? { ...turn, interrupted: true } : { ...turn, pending: true };
  }
  if (message.status === "failed") {
    if (message.failureCode === null) throw new Error("Stored failed chat message is missing its failure code.");
    return { ...turn, failure: message.failureCode };
  }
  if (message.answer) {
    return {
      ...turn,
      result: { status: message.status, answer: message.answer },
      ...(message.feedback ? { feedback: message.feedback } : {}),
    };
  }
  return turn;
}

function SuggestionPictureView({ picture }: { picture: SuggestionPicture }) {
  const frame =
    "v2-chat-suggestion-pic grid size-10 shrink-0 place-items-center overflow-hidden rounded-[0.75rem] text-v2-fg @max-[35rem]/page-available:size-[2.125rem]";
  if (picture === "calendar" || picture === "user") {
    const Icon = picture === "calendar" ? CalendarDaysIcon : UserCircleIcon;
    return (
      <span className={frame}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
    );
  }
  if ("student" in picture) {
    return (
      <span className={frame}>
        <StudentPortrait uid={picture.student} className="size-full object-cover" />
      </span>
    );
  }
  return (
    <span className={frame}>
      <StepPicture subject={{ type: "raid_boss", boss: picture.boss }} className="size-full object-cover object-[17%_50%]" />
    </span>
  );
}

export function QuestionChat({
  isSignedIn,
  initialConsent,
  consentUnavailable,
  onConsent,
  onAsk,
  onFeedback,
  initialConversationUid,
  initialMessages,
  liveProgress,
  loadedAt,
  onConversationUid,
  onPhaseChange,
  quota,
}: QuestionChatProps) {
  const { stacked } = useV2Page();
  const timeZone = useDisplayTimeZone();
  const timeZoneResolved = useIsDisplayTimeZoneResolved();
  const navigation = useNavigation();
  const navigationRef = useRef(navigation);
  navigationRef.current = navigation;
  const mountedRef = useRef(false);
  const [turns, setTurns] = useState<QuestionTurn[]>(() =>
    initialMessages.map((message) => toQuestionTurn(message, loadedAt)),
  );
  const [conversationUid, setConversationUid] = useState<string | null>(initialConversationUid);
  const activeConversationUidRef = useRef(initialConversationUid);
  const [draft, setDraft] = useState("");
  const [personalMode, setPersonalMode] = useState(initialConsent);
  const [consentDialogOpen, setConsentDialogOpen] = useState(false);
  const [savingConsent, setSavingConsent] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [pending, setPending] = useState(false);
  // The answer whose rating panel has the focus. On a phone the composer steps aside while it does.
  const [feedbackFocusUid, setFeedbackFocusUid] = useState<string | null>(null);
  const [waitingLonger, setWaitingLonger] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  // Where the composer stood when the first question was sent, so that it glides from there to its place at the bottom.
  const glideFromTop = useRef<number | null>(null);
  const scrollQuestionId = useRef<string | null>(null);
  const scrollConversationEnd = useRef(false);
  const stopAnswerScroll = useRef<(() => void) | null>(null);
  const isComposing = useRef(false);
  const focusDraftAfterConsent = useRef(false);
  const [composerHeight, setComposerHeight] = useState(0);
  // On phones the composer is small until it has the focus. A question being answered disables the input, for which
  // browsers do not all send a blur event.
  const [composerFocused, setComposerFocused] = useState(false);
  if (pending && composerFocused) setComposerFocused(false);
  const latestTurnRef = useRef<HTMLElement>(null);
  const [composerCovers, setComposerCovers] = useState(false);
  const [keyboardBottomInset, setKeyboardBottomInset] = useState<number | null>(null);
  const isResponseActive = () => {
    const currentNavigation = navigationRef.current;
    const pendingLocation = currentNavigation.state === "idle" ? undefined : currentNavigation.location;
    return canApplyChatResponse(mountedRef.current, activeConversationUidRef.current, pendingLocation);
  };
  const personalModeDescription = !isSignedIn
    ? "로그인하면 쓸 수 있어요"
    : consentUnavailable
      ? CONSENT_UNAVAILABLE_COPY
      : "모집한 학생, 관심 학생, 편성, 재화와 모집 계획을 함께 보내요";
  const answerFeedback = useChatAnswerFeedback({
    send: onFeedback,
    announce: setAnnouncement,
    sessionExpiredCopy: ERROR_COPY.session_expired,
  });
  const isStart = turns.length === 0;
  const phase = getChatScreenPhase(turns);

  useLayoutEffect(() => {
    onPhaseChange?.(phase);
  }, [phase, onPhaseChange]);

  // The first question moves the composer from the middle of the start screen to the bottom. It glides there: a CSS
  // animation (v2-chat-glide) from the old place, except under reduced motion.
  useLayoutEffect(() => {
    const from = glideFromTop.current;
    glideFromTop.current = null;
    const composer = composerRef.current;
    const frame = frameRef.current;
    if (isStart || from === null || !composer || !frame) return;
    const distance = from - frame.getBoundingClientRect().top;
    if (Math.abs(distance) < 1 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const settle = (event: AnimationEvent) => {
      if (event.target !== composer || event.animationName !== "v2-chat-glide") return;
      composer.classList.remove("v2-chat-glide");
      composer.removeEventListener("animationend", settle);
    };
    composer.style.setProperty("--v2-chat-glide", `${distance}px`);
    composer.classList.add("v2-chat-glide");
    composer.addEventListener("animationend", settle);
  }, [isStart]);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    const minHeight = Number.parseFloat(window.getComputedStyle(textarea).minHeight);
    textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, minHeight), 120)}px`;
    // The small input shows the first line of a longer draft.
    if (stacked && !composerFocused) textarea.scrollTop = 0;
  });

  useLayoutEffect(() => {
    const composer = composerRef.current;
    if (!composer) return;
    const measure = () => setComposerHeight(Math.ceil(composer.getBoundingClientRect().height));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(composer);
    return () => observer.disconnect();
  }, []);

  // The veil behind the composer shows only while the conversation runs under it. Over the bare page light it would be a
  // dark box.
  const latestTurnKey = turns.at(-1)?.key;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new latest turn brings a new answer element, and the composer's height and keyboard inset move its top edge.
  useEffect(() => {
    const answer = latestTurnRef.current?.lastElementChild;
    const composer = composerRef.current;
    if (!answer || !composer) {
      setComposerCovers(false);
      return;
    }
    let frame = 0;
    const measure = () => {
      frame = 0;
      setComposerCovers(answer.getBoundingClientRect().bottom > composer.getBoundingClientRect().top);
    };
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(measure);
    };
    schedule();
    // The page scrolls inside the site shell, not the window, and scroll events do not bubble.
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    observer?.observe(answer);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
    };
  }, [latestTurnKey, composerHeight, keyboardBottomInset]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAnswerScroll.current?.();
    };
  }, []);

  useEffect(() => {
    // Until the page data of a conversation this screen just started is in, `initialMessages` is still the new chat's
    // empty list. It says nothing about the sent question.
    if (initialConversationUid !== activeConversationUidRef.current) return;
    setTurns((current) =>
      reconcileChatTurns(current, initialMessages, (message, replaced) => toQuestionTurn(message, loadedAt, replaced)),
    );
  }, [initialConversationUid, initialMessages, loadedAt]);

  useEffect(() => {
    if (!liveProgress) {
      setPending(false);
      return;
    }
    if (liveProgress.outcome) {
      const outcome = liveProgress.outcome;
      setPending(false);
      setAnnouncement(
        !outcome.ok
          ? ERROR_COPY[outcome.code]
          : outcome.result.status === "failed"
            ? ERROR_COPY[outcome.result.error.code]
            : "답변이 도착했어요",
      );
      scrollConversationEnd.current = true;
      return;
    }
    setPending(true);
  }, [liveProgress]);

  // What the stream said goes over the stored messages each time page data comes in: the stored row can still be pending
  // after the connection was lost, and the turn must keep its failure and its retry button.
  // biome-ignore lint/correctness/useExhaustiveDependencies: new page data replaces the turns this state belongs to.
  useEffect(() => {
    if (!liveProgress) return;
    const { outcome } = liveProgress;
    setTurns((current) =>
      current.map((turn) => {
        if (turn.messageUid !== liveProgress.messageUid) return turn;
        if (!outcome) {
          return { ...turn, pending: true, result: undefined, failure: undefined, localInFlight: true, ...liveProgress };
        }
        // An answer that settles a turn that was waiting arrived live: it plays its entrance once.
        const arrivedLive = turn.pending === true || turn.localInFlight === true;
        return { ...turn, ...settledChatTurnState(outcome), ...(arrivedLive ? { reveal: true } : {}) };
      }),
    );
  }, [liveProgress, initialMessages, loadedAt]);

  useEffect(() => {
    const updateKeyboardInset = () => {
      if (!stacked || !window.visualViewport) {
        setKeyboardBottomInset(null);
        return;
      }
      const inset = Math.max(0, window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop);
      setKeyboardBottomInset(inset > 100 ? inset : null);
    };
    updateKeyboardInset();
    window.addEventListener("resize", updateKeyboardInset);
    window.visualViewport?.addEventListener("resize", updateKeyboardInset);
    window.visualViewport?.addEventListener("scroll", updateKeyboardInset);
    return () => {
      window.removeEventListener("resize", updateKeyboardInset);
      window.visualViewport?.removeEventListener("resize", updateKeyboardInset);
      window.visualViewport?.removeEventListener("scroll", updateKeyboardInset);
    };
  }, [stacked]);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => {
      setWaitingLonger(true);
      setAnnouncement("자료를 확인하고 있어요. 1분 가까이 걸릴 수 있어요.");
    }, 10_000);
    return () => window.clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    const id = scrollQuestionId.current;
    if (id) {
      document.getElementById(`question-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      scrollQuestionId.current = null;
    }
    // Once the answer is on the screen, bring its end above the composer. One that already ends there stays put, with its
    // question in view.
    if (scrollConversationEnd.current && !turns.at(-1)?.pending) {
      scrollConversationEnd.current = false;
      const answer = latestTurnRef.current?.lastElementChild;
      const composer = composerRef.current;
      stopAnswerScroll.current?.();
      if (answer && composer) stopAnswerScroll.current = scrollAnswerEndAboveComposer(answer, composer);
    }
  });

  const updatePersonalMode = async (next: boolean) => {
    if (!isSignedIn || consentUnavailable || savingConsent) return;
    setConsentError(null);
    if (next) {
      // The dialog gives focus back to what had it, so that is the switch even where a click does not focus a button.
      document.getElementById(PERSONAL_MODE_ID)?.focus();
      setConsentDialogOpen(true);
      return;
    }
    setPersonalMode(false);
    setSavingConsent(true);
    try {
      const saved = await onConsent(false);
      if (!saved) {
        setPersonalMode(true);
        setConsentError("설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
        setAnnouncement("설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    } catch {
      setPersonalMode(true);
      setConsentError("설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
      setAnnouncement("설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSavingConsent(false);
    }
  };

  const agreeToPersonalMode = async () => {
    setConsentError(null);
    setSavingConsent(true);
    try {
      const saved = await onConsent(true);
      if (saved) {
        setPersonalMode(true);
        setConsentDialogOpen(false);
        setAnnouncement("내 데이터 함께 보내기를 켰어요");
        focusDraftAfterConsent.current = false;
        window.requestAnimationFrame(() => textareaRef.current?.focus());
      } else {
        setConsentError("설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
        setAnnouncement("설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    } catch {
      setConsentError("설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
      setAnnouncement("설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSavingConsent(false);
    }
  };

  const submitQuestion = async (rawQuestion: string, existingTurn?: Pick<QuestionTurn, "id" | "messageUid">) => {
    if (pending) return;
    const question = rawQuestion.trim();
    if (!question) return;
    if (codePointLength(question) > 8192) {
      setComposerError(ERROR_COPY.question_too_long);
      setAnnouncement(ERROR_COPY.question_too_long);
      return;
    }

    stopAnswerScroll.current?.();
    setComposerError(null);
    // A retry asks the stored question again and keeps what is typed for the next one.
    if (!existingTurn) setDraft("");
    setPending(true);
    setWaitingLonger(false);
    setAnnouncement("답변을 준비하고 있어요");
    const activePersonalMode = personalMode;
    const id = existingTurn?.id ?? crypto.randomUUID();
    if (existingTurn) {
      setTurns((current) =>
        current.map((turn) =>
          turn.id === existingTurn.id
            ? {
                ...turn,
                question,
                personalMode: activePersonalMode,
                failure: undefined,
                result: undefined,
                progress: [],
                activeProgressIds: [],
                interrupted: false,
                pending: true,
                localInFlight: true,
              }
            : turn,
        ),
      );
    } else {
      if (turns.length === 0) {
        glideFromTop.current = frameRef.current?.getBoundingClientRect().top ?? null;
        // The first question stands at the top of the page, where root also puts the page when the address changes.
        getContentScrollContainer()?.scrollTo({ top: 0 });
      } else {
        scrollQuestionId.current = id;
      }
      setTurns((current) => [
        ...current,
        { id, key: id, question, personalMode: activePersonalMode, pending: true, localInFlight: true, fresh: true },
      ]);
    }

    try {
      const response = await onAsk(
        {
          question,
          personalMode: activePersonalMode,
          conversationUid,
          ...(existingTurn?.messageUid ? { retryMessageUid: existingTurn.messageUid } : {}),
        },
        {
          onStarted: (started) => {
            if (!isResponseActive()) return;
            const previousUid = activeConversationUidRef.current;
            activeConversationUidRef.current = started.conversationUid;
            setConversationUid(started.conversationUid);
            setTurns((current) =>
              current.map((turn) =>
                turn.id === id
                  ? { ...turn, messageUid: started.messageUid, progress: [], activeProgressIds: [] }
                  : turn,
              ),
            );
            if (previousUid !== started.conversationUid) onConversationUid(started.conversationUid);
          },
          onEvent: (event) => {
            setTurns((current) =>
              current.map((turn) => {
                if (turn.id !== id) return turn;
                const next = applyChatProgressEvent(
                  { progress: turn.progress ?? [], activeProgressIds: turn.activeProgressIds ?? [] },
                  event,
                );
                return { ...turn, ...next };
              }),
            );
          },
        },
      );
      if (!isResponseActive()) return;
      if (response.conversationUid) {
        const previousUid = activeConversationUidRef.current;
        activeConversationUidRef.current = response.conversationUid;
        setConversationUid(response.conversationUid);
        if (previousUid !== response.conversationUid) onConversationUid(response.conversationUid);
      }
      const messageUid = response.messageUid ?? existingTurn?.messageUid;
      if (!response.ok) {
        const failure = response.code;
        scrollConversationEnd.current = true;
        setTurns((current) =>
          current.map((turn) =>
            turn.id === id
              ? { ...turn, messageUid, pending: false, localInFlight: false, failure, activeProgressIds: [] }
              : turn,
          ),
        );
        if (failure === "consent_required") setPersonalMode(false);
        if (failure === "conversation_not_found") setConversationUid(null);
        setAnnouncement(ERROR_COPY[failure]);
      } else if (response.result.status === "failed") {
        const failure = response.result.error.code;
        scrollConversationEnd.current = true;
        setTurns((current) =>
          current.map((turn) =>
            turn.id === id
              ? { ...turn, messageUid, pending: false, localInFlight: false, failure, activeProgressIds: [] }
              : turn,
          ),
        );
        setAnnouncement(ERROR_COPY[failure]);
      } else {
        const result = response.result;
        scrollConversationEnd.current = true;
        setTurns((current) =>
          current.map((turn) =>
            turn.id === id
              ? { ...turn, messageUid, pending: false, localInFlight: false, activeProgressIds: [], result, reveal: true }
              : turn,
          ),
        );
        setAnnouncement(
          {
            answered: "답변이 도착했어요",
            needs_clarification: "AI가 추가 정보를 요청했어요",
            insufficient_evidence: "자료가 부족해 답하지 못했어요",
          }[result.status],
        );
      }
    } catch {
      if (!isResponseActive()) return;
      scrollConversationEnd.current = true;
      setTurns((current) =>
        current.map((turn) =>
          turn.id === id ? { ...turn, pending: false, localInFlight: false, failure: "network" } : turn,
        ),
      );
      setAnnouncement(ERROR_COPY.network);
    } finally {
      if (isResponseActive()) {
        setPending(false);
        setWaitingLonger(false);
      }
    }
  };

  const exhausted = quota.limit !== null && chatQuotaState(quota.limit, quota.used).kind === "exhausted";
  // While the last question is answered the composer waits as usual, and locks after it.
  const locked = exhausted && !pending;
  const resetsAt = formatInstant(quota.resetsAt, { timeZone, format: "MM/DD(dd) HH:mm" });

  const submitDraft = () => {
    if (pending || exhausted || !draft.trim()) return;
    void submitQuestion(draft);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !isComposing.current && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submitDraft();
    }
  };

  const chooseSuggestion = (suggestion: (typeof SUGGESTIONS)[number]) => {
    setDraft(suggestion.question);
    textareaRef.current?.focus();
    if (suggestion.personal && !personalMode && isSignedIn && !consentUnavailable && !savingConsent) {
      focusDraftAfterConsent.current = true;
      void updatePersonalMode(true);
    }
  };

  const suggestions = (
    <div className="grid grid-cols-2 gap-2.5">
      {SUGGESTIONS.map((suggestion) => (
        <button
          key={suggestion.label}
          type="button"
          disabled={exhausted}
          onClick={() => chooseSuggestion(suggestion)}
          style={{ "--h": `var(--v2-ai-hue-${suggestion.hue})` } as CSSProperties}
          className={cn(
            "v2-chat-suggestion flex cursor-pointer items-center gap-3 px-3.5 py-3 text-left text-sm leading-5 break-keep text-v2-fg disabled:cursor-not-allowed disabled:opacity-60",
            "@max-[35rem]/page-available:flex-col @max-[35rem]/page-available:items-start @max-[35rem]/page-available:gap-2 @max-[35rem]/page-available:p-3 @max-[35rem]/page-available:text-[0.8125rem] @max-[35rem]/page-available:leading-[1.125rem]",
            v2FocusRing,
          )}
        >
          <SuggestionPictureView picture={suggestion.picture} />
          <span>
            <span className="v2-chat-suggestion-label block text-xs leading-4 font-semibold">{suggestion.label}</span>
            {suggestion.question}
          </span>
        </button>
      ))}
    </div>
  );

  const greeting = (
    <div className="flex flex-col items-center gap-3 text-center">
      <AronaGradientMark size="lg" animated className="size-[4.75rem]" />
      <p className="bg-v2-ai-text bg-clip-text text-2xl leading-[1.3] font-bold tracking-[-0.02em] text-balance break-keep text-transparent @min-[35rem]/page-available:text-[1.75rem]">
        블루 아카이브에 대해 궁금한 점을 물어보세요
      </p>
    </div>
  );

  const footnote = (
    <p className="py-2 text-center text-xs leading-4 text-v2-fg-tertiary">
      AI 답변은 틀릴 수 있어요. 질문과 답변은 대화 기록에 저장돼요.
      <br />
      답변을 평가하면 운영자가 대화 내용을 볼 수 있어요.
    </p>
  );

  return (
    <div
      className="v2-chat-root flex flex-col"
      data-start={isStart}
      style={{ "--question-composer-height": `${composerHeight}px` } as CSSProperties}
    >
      {isStart ? (
        <div key="start" className="mb-[1.625rem]">
          {greeting}
        </div>
      ) : (
        <div key="turns" className="v2-chat-turn-list flex-1 space-y-8">
          {turns.map((turn, index) => {
            const entrance = revealProps(turn.fresh === true, 0);
            return (
              <article
                key={turn.key}
                ref={index === turns.length - 1 ? latestTurnRef : undefined}
                id={`question-${turn.id}`}
                // Stacked, the site header and the toolbar stay at the top, so a question scrolls to just below them.
                className={cn(
                  stacked ? "scroll-mt-[calc(var(--mobile-header-height)+3.5rem)]" : "scroll-mt-4",
                  index === turns.length - 1 && "v2-chat-latest-turn",
                )}
              >
                <div
                  style={entrance.style}
                  className={cn(
                    "ml-auto w-fit max-w-[88%] rounded-[1.25rem_1.25rem_0.375rem_1.25rem] bg-v2-ai-user px-4 py-2.5 text-base leading-6 text-v2-on-media @min-[35rem]/page-available:max-w-[82%]",
                    entrance.className,
                  )}
                >
                  <p className="whitespace-pre-wrap break-keep">{turn.question}</p>
                </div>
                {turn.personalMode ? (
                  <p className="mt-1 flex items-center justify-end gap-1 text-xs text-v2-fg-tertiary">
                    <UserCircleIcon className="size-3.5" aria-hidden="true" />내 데이터 포함
                  </p>
                ) : null}
                <AssistantTurn
                  turn={{ ...turn, waitingLonger }}
                  onRetry={() => void submitQuestion(turn.question, turn)}
                  feedback={
                    turn.result && turn.messageUid
                      ? answerFeedback.bind(turn.messageUid, turn.feedback ?? null)
                      : undefined
                  }
                  onFeedbackFocusChange={(focused) => {
                    const uid = turn.messageUid ?? turn.id;
                    setFeedbackFocusUid((current) => (focused ? uid : current === uid ? null : current));
                  }}
                  onFeedbackOpen={(panel) => {
                    if (!composerRef.current) return;
                    stopAnswerScroll.current?.();
                    stopAnswerScroll.current = scrollAnswerEndAboveComposer(panel, composerRef.current);
                  }}
                />
              </article>
            );
          })}
        </div>
      )}

      <div
        ref={composerRef}
        style={keyboardBottomInset === null ? undefined : { bottom: `${keyboardBottomInset}px` }}
        className="v2-chat-composer z-10"
        data-covers={composerCovers}
        data-feedback-focus={feedbackFocusUid !== null}
      >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: the handlers only watch the focus of the controls inside. */}
        <div
          ref={frameRef}
          className="v2-chat-frame"
          data-answering={pending}
          data-focused={composerFocused}
          onFocus={() => setComposerFocused(true)}
          onBlur={(event) => {
            // The consent dialog gives the focus back to the switch, which has to be on the screen for that.
            if (consentDialogOpen || event.currentTarget.contains(event.relatedTarget)) return;
            setComposerFocused(false);
          }}
        >
          <div className="v2-chat-glow" aria-hidden="true" />
          <div className="v2-chat-ring-frame">
            <div className="v2-chat-ring" aria-hidden="true" />
            <div className="v2-chat-composer-inner">
              <label className="sr-only" htmlFor="question-input">
                질문
              </label>
              <textarea
                ref={textareaRef}
                id="question-input"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onKeyDown}
                onCompositionStart={() => {
                  isComposing.current = true;
                }}
                onCompositionEnd={() => {
                  isComposing.current = false;
                }}
                placeholder="궁금한 점을 입력해 주세요"
                rows={2}
                disabled={pending || exhausted}
                aria-describedby="question-shortcut-help"
                className={cn(
                  "max-h-[120px] min-h-12 w-full resize-none bg-transparent py-1 text-base leading-6 text-v2-fg outline-none placeholder:text-v2-fg-tertiary disabled:opacity-60 max-lg:min-h-16 max-lg:py-3",
                  locked ? "hidden" : "block",
                )}
              />
              {/* In place of the input, so that the time does not read as typed text. */}
              {locked ? (
                <div className="flex min-h-10 min-w-0 flex-1 items-center gap-1.5 text-sm tabular-nums text-v2-fg-tertiary">
                  <LockClosedIcon className="size-4 shrink-0" aria-hidden="true" />
                  {timeZoneResolved ? `${resetsAt}부터 가능` : null}
                </div>
              ) : null}
              <span id="question-shortcut-help" className="sr-only">
                Enter로 질문 보내기, Shift+Enter로 줄바꿈
              </span>
              {/* A press here leaves the focus where it is, so the composer keeps its size until the click lands. */}
              {/* biome-ignore lint/a11y/noStaticElementInteractions: the handler only keeps the focus; the controls inside take the clicks. */}
              <div
                className="flex min-h-9 items-center justify-between gap-3"
                onMouseDown={(event) => event.preventDefault()}
              >
                <div className="v2-chat-personal-mode">
                  <Switch
                    id={PERSONAL_MODE_ID}
                    layout="inline"
                    tone="ai"
                    checked={personalMode}
                    onCheckedChange={(checked) => void updatePersonalMode(checked)}
                    label="내 데이터 함께 보내기"
                    description={personalModeDescription}
                    disabled={!isSignedIn || consentUnavailable || savingConsent || pending}
                  />
                </div>
                <button
                  type="button"
                  aria-label="질문 보내기"
                  title="질문 보내기"
                  onClick={submitDraft}
                  disabled={pending || exhausted || !draft.trim()}
                  className={cn(
                    "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-v2-ai-user text-v2-on-media v2-interaction-transition hover:opacity-90",
                    "disabled:cursor-not-allowed disabled:bg-v2-inset disabled:bg-none disabled:text-v2-fg-disabled disabled:hover:opacity-100",
                    v2FocusRing,
                  )}
                >
                  <ArrowUpIcon className="size-5" strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              {consentUnavailable ? (
                <p className="v2-chat-personal-mode mt-1 text-xs text-v2-fg-tertiary">{CONSENT_UNAVAILABLE_COPY}</p>
              ) : null}
              {consentError ? <p className="mt-1 text-xs text-v2-danger">{consentError}</p> : null}
              {composerError ? <p className="mt-1 text-xs text-v2-danger">{composerError}</p> : null}
            </div>
          </div>
        </div>
        <ChatQuotaLine quota={quota} />
        {isStart ? null : footnote}
      </div>

      {isStart ? <div className="mt-3.5">{suggestions}</div> : null}
      {isStart ? footnote : null}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      <Dialog
        open={consentDialogOpen}
        onClose={() => {
          if (!savingConsent) {
            setConsentDialogOpen(false);
            if (focusDraftAfterConsent.current) {
              focusDraftAfterConsent.current = false;
              window.requestAnimationFrame(() => textareaRef.current?.focus());
            }
          }
        }}
        title="질문과 함께 내 데이터를 보낼까요?"
        size="sm"
      >
        <div className="space-y-3 text-sm leading-6 text-v2-fg-secondary">
          <p>
            스위치를 켜 두면 질문할 때마다 몰루로그에 저장된 아래 정보를 질문과 함께 외부 AI 모델 제공사에 전달해요.
          </p>
          <ul className="border-l-2 border-v2-divider pl-3">
            <li>· 모집한 학생과 엘레프</li>
            <li>· 관심 학생</li>
            <li>· 편성</li>
            <li>· 청휘석, 모집 티켓, 모집 스택</li>
            <li>· 청휘석 플래너의 모집 계획</li>
            <li>· 계정 레벨</li>
          </ul>
          <p>
            전달한 정보는 질문, 답변과 함께 기록으로 저장돼요. 답변을 평가하면 운영자가 함께 보낸 내 데이터도 볼 수 있어요.
          </p>
          <p>동의는 계정에 저장되어 스위치를 끌 때까지 유지돼요. 스위치를 끄면 동의가 취소돼요.</p>
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="text"
              onClick={() => {
                setConsentDialogOpen(false);
                if (focusDraftAfterConsent.current) {
                  focusDraftAfterConsent.current = false;
                  window.requestAnimationFrame(() => textareaRef.current?.focus());
                }
              }}
              disabled={savingConsent}
            >
              취소
            </Button>
            <Button type="button" variant="primary" onClick={() => void agreeToPersonalMode()} disabled={savingConsent}>
              동의하고 켜기
            </Button>
          </div>
          {consentError ? <p className="text-xs text-v2-danger">{consentError}</p> : null}
        </div>
      </Dialog>
    </div>
  );
}
