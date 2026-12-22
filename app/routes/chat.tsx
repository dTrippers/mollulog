import { useEffect, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData, useNavigate, useRevalidator } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { RouteErrorBoundary } from "~/components/features/layout";
import { PageAside, PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { Button } from "~/components/v2/primitives/Button";
import {
  CHAT_CONVERSATION_LIST_DAYS,
  type ChatConversation,
  type ChatConversationSummary,
  type ChatErrorCode,
  type ChatProgressStep,
  chatConversationTitle,
} from "~/domain/chat-conversation";
import { isAdminSensei } from "~/domain/sensei-role";
import { getLogger } from "~/lib/observability.server";
import type { QuestionRunEvent, QuestionRunResult } from "~/models/al1s-question-contract";
import { listChatConversations, readChatConversation } from "~/models/chat-conversation";
import { getQuestionMemberDataConsentAt } from "~/models/sensei";
import { renderQuestionAnswer } from "~/models/al1s-question.server";
import { ChatHistoryPanel, ChatMobileToolbar } from "./chat._components/ChatHistoryPanel";
import { mapChatActionErrorCode, postChatAction } from "./chat._components/chat-client";
import {
  addInFlightChatSends,
  applyChatProgressEvent,
  findChatSendOutcome,
  getChatScreenKey,
  type InFlightChatSend,
  shouldKeepInFlightChatSend,
} from "./chat._components/chat-ui-state";
import {
  type ChatAskHandlers,
  type ChatInput,
  QuestionChat,
  type QuestionChatActionResult,
} from "./chat._components/QuestionChat";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";

type ChatSensei = { id: number; username: string; role: "guest" | "app_developer" | "admin" };
type ChatPageData = {
  isSignedIn: boolean;
  initialConsent: boolean;
  consentUnavailable: boolean;
  conversations: ChatConversationSummary[];
  selectedUid: string | null;
  selectedConversation: ChatConversation | null;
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

export const meta: MetaFunction = () => [{ title: "AI 챗봇 | 몰루로그" }];
export const ErrorBoundary = RouteErrorBoundary;

export async function loadChatPageData(
  resolveSensei: () => Promise<ChatSensei | null>,
  readConsent: (senseiId: number) => Promise<Date | null>,
  readChatData: (
    senseiId: number,
    conversationUid: string | null,
    loadedAt: Date,
  ) => Promise<{ conversations: ChatConversationSummary[]; selectedConversation: ChatConversation | null }>,
  conversationUid: string | null,
  reportConsentReadError: (error: unknown) => void = () => undefined,
): Promise<ChatPageData> {
  const sensei = await resolveSensei();
  if (!isAdminSensei(sensei)) throw new Response("Not Found", { status: 404 });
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
  const { conversations, selectedConversation } = await readChatData(sensei.id, conversationUid, loadedAt);
  return {
    isSignedIn: true,
    initialConsent,
    consentUnavailable,
    conversations,
    selectedUid: conversationUid,
    selectedConversation,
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
    () => getActiveSensei(env, request, ctx),
    (senseiId) => getQuestionMemberDataConsentAt(env, senseiId, { ctx }),
    async (senseiId, uid, now) => {
      const [conversations, selectedConversation] = await Promise.all([
        listChatConversations(env, { senseiId, now, listDays: CHAT_CONVERSATION_LIST_DAYS }, { ctx }),
        uid !== null ? readChatConversation(env, { senseiId, conversationUid: uid }, { ctx }) : Promise.resolve(null),
      ]);
      return {
        conversations,
        selectedConversation: selectedConversation && renderConversationAnswers(selectedConversation),
      };
    },
    conversationUid,
    (error) => logger.error("Failed to read AI question consent", error),
  );
};

export default function ChatRoute() {
  const pageData = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const [resetToken, setResetToken] = useState(0);
  const [activeSends, setActiveSends] = useState<RouteInFlightChatSend[]>([]);
  const selectedConversation = pageData.selectedConversation;
  const onNewConversation = () => {
    setResetToken((token) => token + 1);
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
  const onConsent = async (consented: boolean) => {
    try {
      const result = await postChatAction<{ ok: boolean }>({ intent: consented ? "consent" : "revoke" });
      return result.ok;
    } catch {
      return false;
    }
  };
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
    } catch (error) {
      response = { ok: false, code: mapChatActionErrorCode(error) };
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
    }
    return response;
  };
  const onConversationUid = (uid: string) => navigate(`/chat?c=${encodeURIComponent(uid)}`);
  const selectedProgress = activeSends.find((send) => send.conversationUid === pageData.selectedUid && send.messageUid);
  const selectedOutcome = findChatSendOutcome(activeSends, selectedProgress?.messageUid);

  return (
    <V2Page width="wide">
      <PageHeader title="AI 챗봇" />
      <ChatMobileToolbar title={pageData.selectedConversation?.title ?? ""} onNewConversation={onNewConversation} />
      <PageMain>
        <div className="min-h-[calc(100dvh-8rem)] min-w-0 max-w-3xl">
          {pageData.selectedUid !== null && !pageData.selectedConversation ? (
            <div className="flex min-h-48 flex-col items-start justify-center gap-4">
              <p className="text-base text-v2-fg">대화를 찾을 수 없어요</p>
              <Button onClick={onNewConversation}>새 대화</Button>
            </div>
          ) : (
            <QuestionChat
              key={getChatScreenKey(pageData.selectedUid, pageData.selectedUid === null ? resetToken : 0)}
              isSignedIn={pageData.isSignedIn}
              initialConsent={pageData.initialConsent}
              consentUnavailable={pageData.consentUnavailable}
              onConsent={onConsent}
              onAsk={onAsk}
              initialConversationUid={pageData.selectedUid}
              initialMessages={pageData.selectedConversation?.messages ?? []}
              liveProgress={
                selectedProgress?.messageUid
                  ? {
                      ...selectedProgress,
                      messageUid: selectedProgress.messageUid,
                      outcome: selectedOutcome,
                    }
                  : undefined
              }
              loadedAt={pageData.loadedAt}
              onConversationUid={onConversationUid}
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
    </V2Page>
  );
}
