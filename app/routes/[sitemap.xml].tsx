import type { Dayjs } from "dayjs";
import dayjs from "dayjs";
import type { LoaderFunctionArgs } from "react-router";
import { raidSeasonPagePath } from "~/domain/raid";
import { GUIDE_CONTENT_UPDATED_ON } from "~/domain/recruitment-guide";
import { getRaidRowSeasonPages } from "~/models/raid-season.server";
import { getAllStudents } from "~/models/student";
import { getAllTimelineContentsMeta } from "~/models/timeline-content.server";
import { applyTimelineDateRule } from "~/models/timeline-dates.server";

type SitemapItem = {
  link: string;
  lastmod: Dayjs;
  changefreq: string;
  priority: number;
};

const HOST = "https://mollulog.net";
// Canonical and crawler rendering fixes materially updated every event, raid, and student page on this date.
const SEO_REINDEXED_AT = dayjs("2026-07-12");

const EVENT_CONTENT_TYPES = new Set([
  "event",
  "live",
  "fes",
  "collab",
  "immortal_event",
  "main_story",
  "pickup",
  "mini_event",
  "allied",
]);

function applySeoReindexFloor(lastmod: Dayjs) {
  return lastmod.isAfter(SEO_REINDEXED_AT) ? lastmod : SEO_REINDEXED_AT;
}

export const loader = async ({ context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const publicReadEnv = env;
  const items: SitemapItem[] = [
    { link: `${HOST}/futures`, lastmod: dayjs(), changefreq: "daily", priority: 1.0 },
    { link: `${HOST}/more`, lastmod: dayjs(), changefreq: "daily", priority: 0.9 },
    { link: `${HOST}/guide`, lastmod: dayjs(GUIDE_CONTENT_UPDATED_ON), changefreq: "monthly", priority: 0.8 },
    {
      link: `${HOST}/guide/recruitment`,
      lastmod: dayjs(GUIDE_CONTENT_UPDATED_ON),
      changefreq: "monthly",
      priority: 0.8,
    },
    { link: `${HOST}/events`, lastmod: dayjs(), changefreq: "daily", priority: 0.9 },
    { link: `${HOST}/utils/relationship`, lastmod: dayjs(), changefreq: "daily", priority: 0.9 },
    { link: `${HOST}/utils/pyroxene`, lastmod: dayjs(), changefreq: "daily", priority: 0.9 },
    { link: `${HOST}/utils/raidscore`, lastmod: dayjs(), changefreq: "daily", priority: 0.9 },
    { link: `${HOST}/timelines`, lastmod: dayjs(), changefreq: "daily", priority: 0.9 },
    { link: `${HOST}/coupons`, lastmod: dayjs(), changefreq: "daily", priority: 0.9 },
    { link: `${HOST}/students`, lastmod: dayjs(), changefreq: "monthly", priority: 0.5 },
    { link: `${HOST}/story/main`, lastmod: dayjs(), changefreq: "weekly", priority: 0.5 },
    { link: `${HOST}/story/mini`, lastmod: dayjs(), changefreq: "weekly", priority: 0.5 },
    { link: `${HOST}/story/group`, lastmod: dayjs(), changefreq: "weekly", priority: 0.5 },
  ];

  const now = dayjs();
  const [contents, students] = await Promise.all([
    // `lastmod` follows each row's dates by the rule.
    getAllTimelineContentsMeta(publicReadEnv, { ctx }).then((rows) => applyTimelineDateRule(env, rows, { ctx })),
    getAllStudents(env),
  ]);
  const raidSeasonPages = await getRaidRowSeasonPages(env, contents, { ctx });

  for (const content of contents) {
    let link: string | null = null;
    if (content.contentType === "raid") {
      const seasonPage = raidSeasonPages.get(content.uid);
      const seasonPagePath = seasonPage ? raidSeasonPagePath(seasonPage) : null;
      if (seasonPagePath) {
        link = `${HOST}${seasonPagePath}`;
      }
    } else if (content.contentType === "live") {
      link = `${HOST}/lives/${content.uid}`;
    } else if (EVENT_CONTENT_TYPES.has(content.contentType)) {
      link = `${HOST}/events/${content.uid}`;
    }

    if (!link) {
      continue;
    }

    const until = content.endAt ? dayjs(content.endAt) : now;
    const isOutdated = until.isBefore(now);
    const lastmod = isOutdated ? until : now;
    items.push({
      link,
      lastmod: applySeoReindexFloor(lastmod),
      changefreq: isOutdated ? "yearly" : "daily",
      priority: isOutdated ? 0.3 : 1.0,
    });
  }

  const beginningOfMonth = now.startOf("month");
  for (const student of students) {
    items.push({
      link: `${HOST}/students/${student.uid}`,
      lastmod: applySeoReindexFloor(beginningOfMonth),
      changefreq: "monthly",
      priority: 0.5,
    });
  }

  const xmlUrls = items
    .map((item) => {
      return `
<url>
  <loc>${item.link}</loc>
  <lastmod>${item.lastmod.format("YYYY-MM-DD")}</lastmod>
  <priority>${item.priority.toFixed(1)}</priority>
</url>`.trim();
    })
    .join("\n");

  const xmlPrefix = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
  const xmlPostfix = "</urlset>";
  const sitemap = [xmlPrefix, xmlUrls, xmlPostfix].join("\n");

  return new Response(sitemap, {
    status: 200,
    headers: {
      "Content-Type": "application/xml",
      "xml-version": "1.0",
      encoding: "utf-8",
    },
  });
};
