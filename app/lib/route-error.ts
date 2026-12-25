import { isRouteErrorResponse } from "react-router";
import { getHttpStatusMessage, normalizeHttpErrorStatus } from "./http-status";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "./site-language";

export type RouteErrorPayload = {
  error: {
    code?: string;
    message?: string;
    details?: unknown;
    data?: unknown;
  };
};

export type NormalizedRouteError = {
  status: number;
  title: string;
  message: string;
  code?: string;
  details?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractPayload(data: unknown): RouteErrorPayload["error"] | null {
  if (!isRecord(data)) {
    return null;
  }

  const error = data.error;
  if (typeof error === "string") {
    return { message: error };
  }

  if (!isRecord(error)) {
    return null;
  }

  const message = typeof error.message === "string" ? error.message : undefined;
  const code = typeof error.code === "string" ? error.code : undefined;
  const details = error.details ?? error.data;

  return { code, message, details };
}

export function normalizeRouteError(
  error: unknown,
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): NormalizedRouteError {
  const status = isRouteErrorResponse(error)
    ? normalizeHttpErrorStatus(error.status)
    : error instanceof Response
      ? normalizeHttpErrorStatus(error.status)
      : normalizeHttpErrorStatus(undefined);
  const fallback = getHttpStatusMessage(status, language);

  if (isRouteErrorResponse(error)) {
    const payload = extractPayload(error.data);
    // Loaders write the message of an error they throw in Korean.
    const ownMessage = status < 500 && language === DEFAULT_SITE_LANGUAGE ? payload?.message : undefined;
    const message = ownMessage ?? fallback.message;
    return {
      status,
      title: fallback.title,
      message,
      code: payload?.code,
      details: payload?.details,
    };
  }

  return {
    status,
    title: fallback.title,
    message: fallback.message,
  };
}

export function isServerRouteError(error: NormalizedRouteError) {
  return error.status >= 500;
}
