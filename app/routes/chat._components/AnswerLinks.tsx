import { FireIcon, SparklesIcon } from "@heroicons/react/24/outline";
import type { ElementType, ReactNode } from "react";
import { Link } from "react-router";
import { ContentMedia } from "~/components/v2/features/futures/ContentMedia";
import StudentPortrait from "~/components/v2/features/students/StudentPortrait";
import { NAVIGATION_ICONS } from "~/components/v2/layout/navigation/navigation-icons";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { raidSeasonPagePath } from "~/domain/raid";
import { cn } from "~/lib/utils";
import { raidTypeLocale } from "~/locales/ko";
import type { AnswerLink } from "~/models/al1s-question-contract";
import type { RaidType } from "~/models/content.d";
import { revealProps } from "./AnswerBlocks";

// Titles are the names of the screens in the navigation menu and in each page's tabs.
const PAGES: Record<Extract<AnswerLink, { type: "page" }>["page"], { title: string; to: string; Icon: ElementType }> = {
  recruit_recommendation: { title: "모집 추천 (β)", to: "/ai/recruit", Icon: SparklesIcon },
  pyroxene_planner: {
    title: "청휘석 플래너",
    to: "/utils/pyroxene",
    Icon: NAVIGATION_ICONS["pyroxene-planner"].OutlineIcon,
  },
  student_growth_planner: {
    title: "학생 성장 플래너",
    to: "/utils/growth/students",
    Icon: NAVIGATION_ICONS["student-growth-planner"].OutlineIcon,
  },
  futures: { title: "미래시", to: "/futures", Icon: NAVIGATION_ICONS.futures.OutlineIcon },
  raids: { title: "총력전 / 대결전", to: "/raids", Icon: FireIcon },
};

const RAID_VIEWS: Record<Extract<AnswerLink, { type: "raid" }>["view"], { path: string; text?: string }> = {
  overview: { path: "" },
  students: { path: "/students", text: "학생 메타" },
  combos: { path: "/combos", text: "인기 조합" },
};

type LinkCard = { to: string; title: string; label?: string; picture: ReactNode };

function linkCard(link: AnswerLink): LinkCard | null {
  if (link.type === "student") {
    const statistics = link.view === "statistics";
    return {
      to: `/students/${encodeURIComponent(link.uid)}${statistics ? "/statistics" : ""}`,
      title: link.name,
      label: statistics ? "편성/통계" : "학생 정보",
      picture: <StudentPortrait uid={link.uid} className="size-full object-cover" />,
    };
  }
  if (link.type === "event") {
    return {
      to: `/events/${encodeURIComponent(link.uid)}`,
      title: link.name,
      label: "이벤트",
      picture: (
        <ContentMedia
          source={{ kind: "logo", image: { eventUid: link.eventUid, locales: ["kr", "jp"] } }}
          contentType="event"
          typeLabel="이벤트"
          size="row"
        />
      ),
    };
  }
  if (link.type === "raid") {
    const path = raidSeasonPagePath(link);
    if (path === null) return null;
    const raidType = link.raidType as RaidType;
    const view = RAID_VIEWS[link.view];
    return {
      to: `${path}${view.path}`,
      title: link.bossName,
      label: `${raidTypeLocale[raidType]} · ${view.text ?? `시즌 ${link.seasonIndex}`}`,
      picture: (
        <ContentMedia
          source={link.boss ? { kind: "boss", boss: link.boss } : { kind: "type" }}
          contentType={raidType}
          typeLabel={raidTypeLocale[raidType]}
          size="row"
        />
      ),
    };
  }
  const { title, to, Icon } = PAGES[link.page];
  return { to, title, picture: <Icon className="size-4" aria-hidden="true" /> };
}

/**
 * The MolluLog pages an answer leads to, as small cards below its text. They have no tint: every answer can carry them, so
 * they stay quieter than the answer, and the tinted cards of the start screen stay the ones that ask a question.
 */
export function AnswerLinks({ links, reveal = false, n = 0 }: { links: AnswerLink[]; reveal?: boolean; n?: number }) {
  const cards = links.flatMap((link) => linkCard(link) ?? []);
  if (cards.length === 0) return null;
  const entrance = revealProps(reveal, n);
  return (
    <nav aria-label="관련 페이지" style={entrance.style} className={cn("mt-5", entrance.className)}>
      <ul className="grid grid-cols-2 gap-2">
        {cards.map((card) => (
          <li key={card.to} className="min-w-0">
            <Link
              to={card.to}
              className={cn(
                "flex h-full min-h-[3.25rem] items-center gap-2.5 rounded-2xl bg-v2-surface px-2.5 py-2 text-[0.8125rem] leading-[1.125rem] text-v2-fg hover:bg-v2-inset v2-interaction-transition",
                v2FocusRing,
              )}
            >
              <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-[0.625rem] bg-v2-inset">
                {card.picture}
              </span>
              <span className="min-w-0 flex-1">
                {card.label ? (
                  <span className="block truncate text-xs leading-4 text-v2-fg-secondary">{card.label}</span>
                ) : null}
                <span className="line-clamp-2 font-semibold break-keep [overflow-wrap:anywhere]">{card.title}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
