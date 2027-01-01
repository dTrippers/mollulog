import { describe, expect, it } from "@jest/globals";
import { MAX_NAVIGATION_FAVORITE_IDS } from "~/domain/navigation-favorites";
import { getPreference, serializePreference } from "../../../app/auth/preference.server";
import { submitPreference } from "../../../app/lib/preference-submission.client";
import { action } from "../../../app/routes/api.preference";

const env = { SESSION_SECRET: "test-secret" } as Env;

async function callAction(body: Record<string, unknown>, cookie?: string) {
  return action({
    request: new Request("https://mollulog.net/api/preference", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
    context: { cloudflare: { env } },
    params: {},
  } as never);
}

describe("api.preference", () => {
  it("serializes same-tab preference requests", async () => {
    const originalFetch = globalThis.fetch;
    let activeRequests = 0;
    let maxActiveRequests = 0;
    const bodies: string[] = [];
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      activeRequests += 1;
      maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
      bodies.push(String(init?.body));
      await new Promise((resolve) => setTimeout(resolve, 5));
      activeRequests -= 1;
      return new Response(null, { status: 204 });
    }) as typeof fetch;

    try {
      await Promise.all([submitPreference({ darkMode: false }), submitPreference({ haloMode: true })]);
    } finally {
      globalThis.fetch = originalFetch;
    }

    expect(maxActiveRequests).toBe(1);
    expect(bodies).toEqual(['{"darkMode":false}', '{"haloMode":true}']);
  });

  it("uses dark mode by default when no preference cookie exists", async () => {
    const preference = await getPreference(env, new Request("https://mollulog.net"));

    expect(preference.darkMode).toBe(true);
    expect(preference.haloMode).toBe(false);
  });

  it("persists halo mode and merges later preference updates", async () => {
    const firstResponse = await callAction({ haloMode: true });
    const firstCookie = firstResponse.headers.get("Set-Cookie");
    const secondResponse = await callAction({ darkMode: false }, firstCookie ?? undefined);
    const secondCookie = secondResponse.headers.get("Set-Cookie");
    const preference = await getPreference(
      env,
      new Request("https://mollulog.net", { headers: secondCookie ? { Cookie: secondCookie } : {} }),
    );

    expect(preference.haloMode).toBe(true);
    expect(preference.darkMode).toBe(false);
  });

  it("keeps the settled site language through later updates and never reopens it", async () => {
    const settled = await callAction(
      { siteLanguageSettled: true, siteLanguage: "en" },
      await serializePreference(env, { darkMode: false }),
    );
    const later = await callAction(
      { haloMode: true, siteLanguageSettled: false, siteLanguage: "fr" },
      settled.headers.get("Set-Cookie") ?? undefined,
    );
    const preference = await getPreference(
      env,
      new Request("https://mollulog.net", { headers: { Cookie: later.headers.get("Set-Cookie") ?? "" } }),
    );

    expect(preference).toMatchObject({
      siteLanguageSettled: true,
      siteLanguage: "en",
      haloMode: true,
      darkMode: false,
    });
    expect((await getPreference(env, new Request("https://mollulog.net"))).siteLanguageSettled).toBeUndefined();
  });

  it("keeps an explicit light mode preference", async () => {
    const cookie = await serializePreference(env, { darkMode: false });
    const preference = await getPreference(
      env,
      new Request("https://mollulog.net", {
        headers: { Cookie: cookie },
      }),
    );

    expect(preference.darkMode).toBe(false);
  });

  it("uses feed and students as the default mobile navigation pair", async () => {
    const preference = await getPreference(env, new Request("https://mollulog.net"));

    expect(preference.mobileNavigationIds).toEqual(["feed", "students"]);
  });

  it("accepts old preference cookies without desktop navigation state", async () => {
    const cookie = await serializePreference(env, { darkMode: false, mobileNavigationIds: ["feed", "students"] });
    const preference = await getPreference(env, new Request("https://mollulog.net", { headers: { Cookie: cookie } }));

    expect(preference.desktopNavigationCollapsed).toBeUndefined();
    expect(preference.desktopNavigationExpandedGroups).toBeUndefined();
  });

  it("persists desktop rail and group state while merging later preference updates", async () => {
    const firstResponse = await callAction(
      {
        desktopNavigationCollapsed: true,
        desktopNavigationExpandedGroups: { favorites: false, game: true, oldSection: true },
      },
      await serializePreference(env, { darkMode: false, favoriteNavigationIds: ["profile"] }),
    );
    const firstCookie = firstResponse.headers.get("Set-Cookie");
    expect(firstCookie).toBeTruthy();

    const secondResponse = await callAction({ darkMode: true }, firstCookie ?? undefined);
    const secondCookie = secondResponse.headers.get("Set-Cookie");
    const preference = await getPreference(
      env,
      new Request("https://mollulog.net", { headers: secondCookie ? { Cookie: secondCookie } : {} }),
    );

    expect(preference.darkMode).toBe(true);
    expect(preference.favoriteNavigationIds).toEqual(["profile"]);
    expect(preference.desktopNavigationCollapsed).toBe(true);
    expect(preference.desktopNavigationExpandedGroups).toEqual({ game: true });
  });

  it("merges timezone updates without dropping dark mode", async () => {
    const cookie = await serializePreference(env, { darkMode: true });
    const response = await callAction({ timeZone: "America/New_York" }, cookie);
    const setCookie = response.headers.get("Set-Cookie");

    const preference = await getPreference(
      env,
      new Request("https://mollulog.net", {
        headers: setCookie ? { Cookie: setCookie } : {},
      }),
    );

    expect(preference.darkMode).toBe(true);
    expect(preference.timeZone).toBe("America/New_York");
  });

  it("merges favorite-only updates without dropping existing preferences", async () => {
    const cookie = await serializePreference(env, {
      darkMode: false,
      timeZone: "Asia/Seoul",
      favoriteNavigationIds: ["profile"],
    });
    const response = await callAction(
      { favoriteNavigationIds: [" contact ", "profile", "contact", "missing"] },
      cookie,
    );
    const setCookie = response.headers.get("Set-Cookie");

    const preference = await getPreference(
      env,
      new Request("https://mollulog.net", {
        headers: setCookie ? { Cookie: setCookie } : {},
      }),
    );

    expect(preference.darkMode).toBe(false);
    expect(preference.timeZone).toBe("Asia/Seoul");
    expect(preference.favoriteNavigationIds).toEqual(["contact", "profile", "missing"]);
  });

  it("merges mobile navigation updates without dropping desktop favorites", async () => {
    const cookie = await serializePreference(env, {
      darkMode: false,
      favoriteNavigationIds: ["events"],
      mobileNavigationIds: ["feed", "students"],
    });
    const response = await callAction({ mobileNavigationIds: ["events", "raids"] }, cookie);
    const setCookie = response.headers.get("Set-Cookie");

    const preference = await getPreference(
      env,
      new Request("https://mollulog.net", {
        headers: setCookie ? { Cookie: setCookie } : {},
      }),
    );

    expect(preference.darkMode).toBe(false);
    expect(preference.favoriteNavigationIds).toEqual(["events"]);
    expect(preference.mobileNavigationIds).toEqual(["events", "raids"]);
  });

  it("returns a JSON success response without redirecting", async () => {
    const response = await callAction({ mobileNavigationIds: ["events", "raids"] });

    expect(response.status).toBe(200);
    expect(response.headers.get("Location")).toBeNull();
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  it("restores the default mobile pair for invalid submissions", async () => {
    for (const mobileNavigationIds of [["events", "events"], "events", ["events"]]) {
      const response = await callAction({ mobileNavigationIds });
      const setCookie = response.headers.get("Set-Cookie");

      const preference = await getPreference(
        env,
        new Request("https://mollulog.net", {
          headers: setCookie ? { Cookie: setCookie } : {},
        }),
      );

      expect(preference.mobileNavigationIds).toEqual(["feed", "students"]);
    }
  });

  it("uses a 400-day max age for every serialized preference cookie", async () => {
    const cookie = await serializePreference(env, { darkMode: false });

    expect(cookie).toContain("Max-Age=34560000");
  });

  it("keeps a maximum normalized favorites preference below the cookie size limit", async () => {
    const favoriteNavigationIds = Array.from(
      { length: MAX_NAVIGATION_FAVORITE_IDS },
      (_, index) => `id-${String(index).padStart(2, "0")}-${"x".repeat(56)}`,
    );
    const cookie = await serializePreference(env, { favoriteNavigationIds });

    expect(cookie.length).toBeLessThan(4096);
  });

  it("falls back to UTC for invalid timezone submissions", async () => {
    const response = await callAction({ timeZone: "Not/AZone" });
    const setCookie = response.headers.get("Set-Cookie");

    const preference = await getPreference(
      env,
      new Request("https://mollulog.net", {
        headers: setCookie ? { Cookie: setCookie } : {},
      }),
    );

    expect(preference.timeZone).toBe("UTC");
  });

  it("appends dismissed site banners without losing other preferences", async () => {
    const firstResponse = await callAction({ dismissedSiteBannerUid: "banner-1", darkMode: false });
    const secondResponse = await callAction(
      { dismissedSiteBannerUid: "banner-2" },
      firstResponse.headers.get("Set-Cookie") ?? undefined,
    );
    const cookie = secondResponse.headers.get("Set-Cookie");
    const preference = await getPreference(
      env,
      new Request("https://mollulog.net", { headers: cookie ? { Cookie: cookie } : {} }),
    );

    expect(preference.dismissedSiteBannerUids).toEqual(["banner-1", "banner-2"]);
    expect(preference.darkMode).toBe(false);
  });
});
