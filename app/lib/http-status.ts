import type { SiteLanguage } from "./site-language";

export type HttpStatusMessage = {
  title: string;
  message: string;
};

const DEFAULT_STATUS = 500;

type ErrorStatus = 400 | 401 | 403 | 404 | 405 | 500;

const statusMessages: Record<SiteLanguage, Record<ErrorStatus, HttpStatusMessage>> = {
  ko: {
    400: {
      title: "요청을 처리할 수 없어요",
      message: "입력한 내용을 확인한 뒤 다시 시도해주세요.",
    },
    401: {
      title: "로그인이 필요해요",
      message: "계속하려면 먼저 로그인해주세요.",
    },
    403: {
      title: "접근 권한이 없어요",
      message: "이 페이지를 볼 수 있는 권한이 없어요.",
    },
    404: {
      title: "페이지를 찾을 수 없어요",
      message: "주소가 올바른지 확인해주세요.",
    },
    405: {
      title: "지원하지 않는 요청이에요",
      message: "현재 방식으로는 요청을 처리할 수 없어요.",
    },
    500: {
      title: "알 수 없는 오류가 발생했어요",
      message: "잠시 후 다시 시도해주세요.",
    },
  },
  en: {
    400: {
      title: "We couldn't process your request",
      message: "Please check what you entered and try again.",
    },
    401: {
      title: "Sign-in required",
      message: "Please sign in to continue.",
    },
    403: {
      title: "Access denied",
      message: "You don't have permission to view this page.",
    },
    404: {
      title: "Page not found",
      message: "Please check that the address is correct.",
    },
    405: {
      title: "Request not supported",
      message: "This request can't be processed this way.",
    },
    500: {
      title: "Something went wrong",
      message: "Please try again in a moment.",
    },
  },
  ja: {
    400: {
      title: "リクエストを処理できません",
      message: "入力内容を確認してから、もう一度お試しください。",
    },
    401: {
      title: "ログインが必要です",
      message: "続けるには、先にログインしてください。",
    },
    403: {
      title: "アクセス権限がありません",
      message: "このページを表示する権限がありません。",
    },
    404: {
      title: "ページが見つかりません",
      message: "アドレスが正しいか確認してください。",
    },
    405: {
      title: "対応していないリクエストです",
      message: "この方法ではリクエストを処理できません。",
    },
    500: {
      title: "エラーが発生しました",
      message: "しばらくしてからもう一度お試しください。",
    },
  },
};

export function normalizeHttpErrorStatus(status: unknown) {
  return typeof status === "number" && status >= 400 ? status : DEFAULT_STATUS;
}

export function getHttpStatusMessage(status: number, language: SiteLanguage = "ko"): HttpStatusMessage {
  const messages: Partial<Record<number, HttpStatusMessage>> & Record<ErrorStatus, HttpStatusMessage> =
    statusMessages[language];
  return messages[status] ?? (status >= 500 ? messages[500] : messages[400]);
}
