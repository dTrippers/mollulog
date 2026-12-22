import { describe, expect, it } from "@jest/globals";
import { createApiHostNotice } from "~/lib/api-host-notice.server";

const env = { HOST: "https://mollulog.net", API_HOST: "api.mollulog.net" };

describe("createApiHostNotice", () => {
  it.each(["/v1", "/v1/me", "/v1/me/students?cursor=x"])("points %s on the web host to the API host", async (path) => {
    const response = createApiHostNotice(new Request(`https://mollulog.net${path}`), env);

    expect(response?.status).toBe(404);
    expect(response?.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response?.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(response?.headers.get("Vary")).toBe("Authorization");
    await expect(response?.json()).resolves.toEqual({
      error: {
        code: "not_found",
        message: "몰루로그 API는 https://api.mollulog.net/v1 주소로 요청해주세요",
        docs: "https://mollulog.net/developers/docs#error-not_found",
      },
    });
  });

  it.each(["/", "/v10", "/v1x", "/developers/docs", "/llms.txt"])("leaves %s to the app", (path) => {
    expect(createApiHostNotice(new Request(`https://mollulog.net${path}`), env)).toBeNull();
  });

  it("leaves /v1 to the app when API_HOST is not set", () => {
    expect(createApiHostNotice(new Request("https://mollulog.net/v1/me"), { HOST: env.HOST })).toBeNull();
  });
});
