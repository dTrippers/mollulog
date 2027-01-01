import { useEffect, useMemo, useRef, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData, useNavigate, useRevalidator } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { RouteErrorBoundary } from "~/components/features/layout";
import { PageAside, PageMain, V2Page } from "~/components/v2/layout";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { ChatAurora } from "~/components/v2/features/ai/ChatAurora";
import { Button } from "~/components/v2/primitives/Button";
import {
  CHAT_CONVERSATION_LIST_DAYS,
  type ChatConversation,
  type ChatConversationSummary,
  type ChatErrorCode,
  type ChatProgressStep,
  chatConversationTitle,
  isChatMessageInProgress,
} from "~/domain/chat-conversation";
import type { ChatAccess } from "~/domain/chat-access";
import type { ChatAnswerFeedback } from "~/domain/chat-feedback";
import type { ChatQuota } from "~/domain/chat-quota";
import { getLogger } from "~/lib/observability.server";
import type { QuestionRunEvent, QuestionRunResult } from "~/models/al1s-question-contract";
import { listChatConversations, readChatConversation, readChatQuota } from "~/models/chat-conversation";
import { getQuestionMemberDataConsentAt, getSenseiChatAccess } from "~/models/sensei";
import { renderQuestionAnswer } from "~/models/al1s-question.server";
import { ChatHeader, ChatHistoryPanel } from "./chat._components/ChatHistoryPanel";
import { type ChatFeedbackOutcome, useChatAnswerFeedback } from "./chat._components/AnswerFeedback";
import { mapChatActionErrorCode, postChatAction, waitForStoredChatAnswer } from "./chat._components/chat-client";
import {
  addInFlightChatSends,
  applyChatProgressEvent,
  type ChatScreen,
  type ChatScreenPhase,
  findChatSendOutcome,
  getStoredChatPhase,
  type InFlightChatSend,
  moveChatScreen,
  shouldKeepInFlightChatSend,
} from "./chat._components/chat-ui-state";
import {
  type ChatAskHandlers,
  type ChatInput,
  QuestionChat,
  type QuestionChatActionResult,
  SESSION_EXPIRED_COPY,
} from "./chat._components/QuestionChat";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";

type ChatSensei = { id: number } & ChatAccess;
type ChatPageData = {
  isSignedIn: boolean;
  initialConsent: boolean;
  consentUnavailable: boolean;
  conversations: ChatConversationSummary[];
  selectedUid: string | null;
  selectedConversation: ChatConversation | null;
  quota: ChatQuota;
  loadedAt: Date;
};

type RouteInFlightChatSend = InFlightChatSend & {
  baseLoadedAt: number;
  awaitingRefresh: boolean;
  messageUid?: string;
  progress: ChatProgressStep[];
  activeProgressIds: string[];
  outcome?: QuestionChatActionResult;
};

// The chat answers 404 signed out and lists only the signed-in person's own conversations.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const meta: MetaFunction = (args) => [{ title: pageDocumentTitle("AI 챗봇 | 몰루로그", args) }];
export const ErrorBoundary = RouteErrorBoundary;

export async function loadChatPageData(
  resolveSensei: () => Promise<ChatSensei | null>,
  readConsent: (senseiId: number) => Promise<Date | null>,
  readChatData: (
    sensei: ChatSensei,
    conversationUid: string | null,
    loadedAt: Date,
  ) => Promise<Pick<ChatPageData, "conversations" | "selectedConversation" | "quota">>,
  conversationUid: string | null,
  reportConsentReadError: (error: unknown) => void = () => undefined,
): Promise<ChatPageData> {
  const sensei = await resolveSensei();
  if (!sensei) throw new Response("Not Found", { status: 404 });
  let initialConsent = false;
  let consentUnavailable = false;
  try {
    const consentedAt = await readConsent(sensei.id);
    initialConsent = consentedAt !== null;
  } catch (error) {
    consentUnavailable = true;
    reportConsentReadError(error);
  }
  const loadedAt = new Date();
  const { conversations, selectedConversation, quota } = await readChatData(sensei, conversationUid, loadedAt);
  return {
    isSignedIn: true,
    initialConsent,
    consentUnavailable,
    conversations,
    selectedUid: conversationUid,
    selectedConversation,
    quota,
    loadedAt,
  };
}

function renderConversationAnswers(conversation: ChatConversation): ChatConversation {
  return {
    ...conversation,
    messages: conversation.messages.map((message) =>
      message.answer ? { ...message, answer: renderQuestionAnswer(message.answer) } : message,
    ),
  };
}

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "chat.loader" });
  const conversationUid = new URL(request.url).searchParams.get("c");
  return loadChatPageData(
    async () => {
      const sensei = await getActiveSensei(env, request, ctx);
      const access = sensei && (await getSenseiChatAccess(env, sensei.id, { ctx }));
      return access && { id: sensei.id, ...access };
    },
    (senseiId) => getQuestionMemberDataConsentAt(env, senseiId, { ctx }),
    async ({ id: senseiId, weeklyQuestionLimit }, uid, now) => {
      const [conversations, selectedConversation, quota] = await Promise.all([
        listChatConversations(env, { senseiId, now, listDays: CHAT_CONVERSATION_LIST_DAYS }, { ctx }),
        uid !== null ? readChatConversation(env, { senseiId, conversationUid: uid }, { ctx }) : Promise.resolve(null),
        readChatQuota(env, { senseiId, weeklyQuestionLimit, now }, { ctx }),
      ]);
      return {
        conversations,
        selectedConversation: selectedConversation && renderConversationAnswers(selectedConversation),
        quota,
      };
    },
    conversationUid,
    (error) => logger.error("Failed to read AI question consent", error),
  );
};

const USED_UP_QUOTA_REFRESH_MS = 60 * 1000;

export default function ChatRoute() {
  const pageData = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  // When the address changes to the conversation that a new chat started with its first question, that screen is not
  // rebuilt, so the composer's glide and the question's entrance are not replayed.
  const [storedScreen, setScreen] = useState<ChatScreen>({ conversationUid: pageData.selectedUid, id: 0 });
  const screen = moveChatScreen(storedScreen, pageData.selectedUid);
  if (screen !== storedScreen) setScreen(screen);
  const [activeSends, setActiveSends] = useState<RouteInFlightChatSend[]>([]);
  // The page light follows the chat. It starts from the stored conversation, so a page that opens on one does not
  // first show the start screen's light.
  const [phase, setPhase] = useState<ChatScreenPhase>(() =>
    getStoredChatPhase(pageData.selectedConversation?.messages ?? [], pageData.loadedAt),
  );
  const selectedConversation = pageData.selectedConversation;
  const onNewConversation = () => {
    setScreen((current) => (current.conversationUid === null ? { conversationUid: null, id: current.id + 1 } : current));
    navigate("/chat");
  };

  useEffect(() => {
    setActiveSends((current) => {
      const next = current.filter((send) => {
        if (!send.awaitingRefresh || !send.conversationUid || pageData.loadedAt.getTime() <= send.baseLoadedAt) {
          return true;
        }
        const conversation = pageData.conversations.find((item) => item.uid === send.conversationUid);
        const messages = selectedConversation?.uid === send.conversationUid ? selectedConversation.messages : [];
        return shouldKeepInFlightChatSend(send, messages, conversation?.latestMessage.status);
      });
      return next.length === current.length ? current : next;
    });
  }, [pageData.conversations, pageData.loadedAt, selectedConversation]);
  // Ends the waits for stored answers when the page is left.
  const leaveRef = useRef(new AbortController());
  useEffect(() => {
    if (leaveRef.current.signal.aborted) leaveRef.current = new AbortController();
    return () => leaveRef.current.abort();
  }, []);
  // A page opened while an answer is on its way (a phone reloads a page it put away) has no stream for it, so it waits
  // for the stored answer.
  const unattendedMessage = selectedConversation?.messages.find(
    (message) =>
      isChatMessageInProgress(message, pageData.loadedAt) && !activeSends.some((send) => send.messageUid === message.uid),
  );
  const unattendedMessageUid = unattendedMessage?.uid;
  // biome-ignore lint/correctness/useExhaustiveDependencies: one wait per message; the rest is what the page had when the wait began.
  useEffect(() => {
    if (!unattendedMessage || !selectedConversation) return;
    const { uid: conversationUid, title, messages } = selectedConversation;
    const messageUid = unattendedMessage.uid;
    const requestId = crypto.randomUUID();
    setActiveSends((current) => [
      ...current,
      {
        requestId,
        conversationUid,
        messageUid,
        title,
        startedAt: unattendedMessage.createdAt,
        questionCount: messages.length,
        baseLoadedAt: pageData.loadedAt.getTime(),
        awaitingRefresh: true,
        progress: unattendedMessage.progress ?? [],
        activeProgressIds: [],
      },
    ]);
    void waitForStoredChatAnswer({ conversationUid, messageUid }, leaveRef.current.signal).then((outcome) => {
      if (!outcome) return;
      setActiveSends((current) =>
        current.map((send) =>
          send.requestId === requestId ? { ...send, outcome: { ...outcome, conversationUid, messageUid } } : send,
        ),
      );
      revalidator.revalidate();
    });
  }, [unattendedMessageUid]);
  // Questions can come back while the page is open: the week resets, or a question whose connection was lost gives its
  // place back. A used-up limit locks the composer, so it is read again until it is not used up.
  const { limit, used, resetsAt } = pageData.quota;
  const hasLimit = limit !== null;
  const isUsedUp = hasLimit && used >= limit;
  const { revalidate } = revalidator;
  useEffect(() => {
    if (!hasLimit) return;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      if (isUsedUp || Date.now() >= new Date(resetsAt).getTime()) revalidate();
    };
    const interval = isUsedUp ? window.setInterval(refresh, USED_UP_QUOTA_REFRESH_MS) : undefined;
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [hasLimit, isUsedUp, resetsAt, revalidate]);
  const onConsent = async (consented: boolean) => {
    try {
      const result = await postChatAction<{ ok: boolean }>({ intent: consented ? "consent" : "revoke" });
      return result.ok;
    } catch {
      return false;
    }
  };
  // A rating changes nothing the page data shows, so it does not read the page again.
  const onFeedback = async (messageUid: string, feedback: ChatAnswerFeedback | null): Promise<ChatFeedbackOutcome> => {
    try {
      const result = await postChatAction<{ intent: "feedback"; ok: boolean; code?: string }>({
        intent: "feedback",
        messageUid,
        feedback,
      });
      return result.ok ? { ok: true } : { ok: false, sessionExpired: result.code === "session_expired" };
    } catch (error) {
      return { ok: false, sessionExpired: mapChatActionErrorCode(error) === "session_expired" };
    }
  };
  const answerFeedback = useChatAnswerFeedback({ send: onFeedback, sessionExpiredCopy: SESSION_EXPIRED_COPY });
  const onAsk = async (input: ChatInput, handlers: ChatAskHandlers): Promise<QuestionChatActionResult> => {
    const requestId = crypto.randomUUID();
    const savedConversation = pageData.conversations.find((conversation) => conversation.uid === input.conversationUid);
    const selectedConversation =
      pageData.selectedConversation?.uid === input.conversationUid ? pageData.selectedConversation : null;
    const existingQuestionCount = savedConversation?.questionCount ?? selectedConversation?.messages.length ?? 0;
    const title = savedConversation?.title ?? selectedConversation?.title ?? chatConversationTitle(input.question);
    setActiveSends((current) => [
      ...current.filter((send) => !input.retryMessageUid || send.messageUid !== input.retryMessageUid),
      {
        requestId,
        conversationUid: input.conversationUid,
        title,
        startedAt: new Date(),
        questionCount: existingQuestionCount + (input.retryMessageUid ? 0 : 1),
        baseLoadedAt: pageData.loadedAt.getTime(),
        awaitingRefresh: false,
        progress: [],
        activeProgressIds: [],
      },
    ]);
    let response: QuestionChatActionResult;
    let startedMessageUid: string | undefined;
    let startedConversationUid: string | undefined;
    try {
      const result = await postChatAction<
        | { intent: "question"; ok: true; result: QuestionRunResult; conversationUid: string; messageUid: string }
        | { intent: "question"; ok: false; code: ChatErrorCode; conversationUid?: string; messageUid?: string }
      >({ intent: "question", ...input }, fetch, {
        onStarted: (started) => {
          startedMessageUid = started.messageUid;
          startedConversationUid = started.conversationUid;
          handlers.onStarted(started);
          if (input.conversationUid === null) {
            // A start that comes late, after its screen was left, changes nothing on the screen now on show.
            setScreen((current) =>
              current.id === screen.id ? { ...current, startedUid: started.conversationUid } : current,
            );
          }
          setActiveSends((current) =>
            current.map((send) =>
              send.requestId === requestId
                ? {
                    ...send,
                    conversationUid: started.conversationUid,
                    messageUid: started.messageUid,
                    awaitingRefresh: true,
                  }
                : send,
            ),
          );
          revalidator.revalidate();
        },
        onEvent: (event: QuestionRunEvent) => {
          handlers.onEvent(event);
          setActiveSends((current) =>
            current.map((send) =>
              send.requestId === requestId ? { ...send, ...applyChatProgressEvent(send, event) } : send,
            ),
          );
        },
      });
      response = result.ok
        ? { ok: true, result: result.result, conversationUid: result.conversationUid, messageUid: result.messageUid }
        : { ok: false, code: result.code, conversationUid: result.conversationUid, messageUid: result.messageUid };
      // A retry is refused when the question is still being answered or has its answer by now: that answer is what the
      // retry is for.
      if (
        !response.ok &&
        (response.code === "conversation_busy" || response.code === "invalid_request") &&
        input.retryMessageUid &&
        input.conversationUid
      ) {
        const ids = { conversationUid: input.conversationUid, messageUid: input.retryMessageUid };
        const stored = await waitForStoredChatAnswer(ids, leaveRef.current.signal);
        if (stored?.ok) response = { ...stored, ...ids };
      }
    } catch (error) {
      // The question is stored once it has started, so a retry must ask that message again.
      response = {
        ok: false,
        code: mapChatActionErrorCode(error),
        conversationUid: startedConversationUid,
        messageUid: startedMessageUid,
      };
      // Only the connection is lost: the server goes on with the question, so the page keeps waiting for its answer.
      if (response.code === "network" && startedConversationUid && startedMessageUid) {
        const ids = { conversationUid: startedConversationUid, messageUid: startedMessageUid };
        const stored = await waitForStoredChatAnswer(ids, leaveRef.current.signal);
        if (stored) response = { ...stored, ...ids };
      }
    }
    const messageUid = response.messageUid ?? startedMessageUid;
    const conversationUid = response.conversationUid ?? startedConversationUid;
    if (messageUid) {
      setActiveSends((current) =>
        current.map((send) =>
          send.requestId === requestId
            ? {
                ...send,
                conversationUid: conversationUid ?? send.conversationUid,
                messageUid,
                outcome: response,
                awaitingRefresh: true,
              }
            : send,
        ),
      );
      revalidator.revalidate();
    } else {
      setActiveSends((current) => current.filter((send) => send.requestId !== requestId));
      // Questions asked in another tab used the week up, so the page still shows an older count.
      if (!response.ok && response.code === "weekly_quota_exceeded") revalidator.revalidate();
    }
    return response;
  };
  const onConversationUid = (uid: string) => navigate(`/chat?c=${encodeURIComponent(uid)}`);
  const selectedProgress = activeSends.find((send) => send.conversationUid === pageData.selectedUid && send.messageUid);
  const selectedOutcome = findChatSendOutcome(activeSends, selectedProgress?.messageUid);
  const liveProgress = useMemo(
    () =>
      selectedProgress?.messageUid
        ? { ...selectedProgress, messageUid: selectedProgress.messageUid, outcome: selectedOutcome }
        : undefined,
    [selectedProgress, selectedOutcome],
  );

  return (
    <V2Page width="wide">
      <ChatHeader title={pageData.selectedConversation?.title ?? null} onNewConversation={onNewConversation} />
      <PageMain>
        <div className="mx-auto min-h-[calc(100dvh-8rem)] min-w-0 max-w-3xl">
          {pageData.selectedUid !== null && !pageData.selectedConversation ? (
            <div className="flex min-h-48 flex-col items-start justify-center gap-4">
              <p className="text-base text-v2-fg">대화를 찾을 수 없어요</p>
              <Button onClick={onNewConversation}>새 대화</Button>
            </div>
          ) : (
            <QuestionChat
              key={screen.id}
              isSignedIn={pageData.isSignedIn}
              initialConsent={pageData.initialConsent}
              consentUnavailable={pageData.consentUnavailable}
              onConsent={onConsent}
              onAsk={onAsk}
              answerFeedback={answerFeedback}
              initialConversationUid={pageData.selectedUid}
              initialMessages={pageData.selectedConversation?.messages ?? []}
              liveProgress={liveProgress}
              loadedAt={pageData.loadedAt}
              onConversationUid={onConversationUid}
              onPhaseChange={setPhase}
              quota={pageData.quota}
            />
          )}
        </div>
      </PageMain>
      <PageAside>
        <ChatHistoryPanel
          conversations={addInFlightChatSends(pageData.conversations, activeSends)}
          selectedUid={pageData.selectedUid}
          loadedAt={pageData.loadedAt}
          onNewConversation={onNewConversation}
        />
      </PageAside>
      <ChatAurora phase={pageData.selectedUid !== null && !pageData.selectedConversation ? "start" : phase} />
    </V2Page>
  );
}
