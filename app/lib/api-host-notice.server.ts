import { createApiErrorBody } from "~/domain/mollulog-api-spec";

type ApiHostNoticeEnv = Pick<Env, "HOST"> & { API_HOST?: string };

/**
 * The API runs in its own Worker on API_HOST. A `/v1` request that reaches the web Worker gets the same JSON 404
 * that pointed callers to the API host before the split, instead of an HTML page. Without API_HOST the request
 * goes on to the app as before.
 */
export function createApiHostNotice(request: Request, env: ApiHostNoticeEnv): Response | null {
  if (!env.API_HOST) return null;
  const { pathname } = new URL(request.url);
  if (pathname !== "/v1" && !pathname.startsWith("/v1/")) return null;
  const body = createApiErrorBody(env.HOST, "not_found", `몰루로그 API는 https://${env.API_HOST}/v1 주소로 요청해주세요`);
  return new Response(JSON.stringify(body), {
    status: 404,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/json; charset=utf-8",
      Vary: "Authorization",
    },
  });
}
