import { ChevronDownIcon, ListBulletIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import { v2FocusRing } from "~/components/v2/layout/styles";
import {
  API_DOCS_ANCHORS,
  API_GUIDE_COPY,
  API_ROUTE_GROUP_ANCHORS,
  getApiRouteAnchor,
  getApiRouteGroupRoutes,
} from "~/domain/mollulog-api-guide";
import { API_ROUTE_GROUPS, type ApiRouteMethod } from "~/domain/mollulog-api-spec";
import { cn } from "~/lib/utils";
import { MethodLabel } from "./ApiDocsComponents";

type TocEntry = { id: string; text: string; level: 0 | 1 | 2; method?: ApiRouteMethod };

const tocEntries: TocEntry[] = [
  { id: API_DOCS_ANCHORS.guide, text: API_GUIDE_COPY.groups.guide, level: 0 },
  { id: API_DOCS_ANCHORS.agent, text: API_GUIDE_COPY.sections.agent, level: 1 },
  { id: API_DOCS_ANCHORS.connection, text: API_GUIDE_COPY.sections.connection, level: 1 },
  { id: API_DOCS_ANCHORS.api, text: API_GUIDE_COPY.groups.api, level: 0 },
  ...API_ROUTE_GROUPS.flatMap((group): TocEntry[] => [
    { id: API_ROUTE_GROUP_ANCHORS[group.id], text: group.title, level: 1 },
    ...getApiRouteGroupRoutes(group.id).map(
      (route): TocEntry => ({ id: getApiRouteAnchor(route), text: route.path, level: 2, method: route.method }),
    ),
  ]),
  { id: API_DOCS_ANCHORS.common, text: API_GUIDE_COPY.groups.common, level: 0 },
  { id: API_DOCS_ANCHORS.errors, text: API_GUIDE_COPY.sections.errors, level: 1 },
  { id: API_DOCS_ANCHORS.limits, text: API_GUIDE_COPY.sections.limits, level: 1 },
  { id: API_DOCS_ANCHORS.paging, text: API_GUIDE_COPY.sections.paging, level: 1 },
];

const TOC_CHANGE_EVENT = "mollulog:api-docs-toc";

/**
 * Opens the folded blocks around an anchor and the route's own fold, so a link to it shows its content. A route card's
 * fold is the anchor's first child, not an ancestor. Returns whether anything opened.
 */
function openAnchorTarget(target: HTMLElement): boolean {
  let opened = false;
  const own = target.querySelector<HTMLDetailsElement>(":scope > details");
  for (const node of [own, ...ancestors(target)]) {
    if (node instanceof HTMLDetailsElement && !node.open) {
      node.open = true;
      opened = true;
    }
  }
  return opened;
}

function ancestors(target: HTMLElement): HTMLElement[] {
  const nodes: HTMLElement[] = [];
  for (let node: HTMLElement | null = target; node; node = node.parentElement) nodes.push(node);
  return nodes;
}

/**
 * The block the reader is in: the last `[data-toc-target]` whose top has passed a line a little below the top of the
 * viewport. Both tables of contents listen for the same event, so the Aside and the stacked row agree.
 */
export function useApiDocsScrollSpy() {
  useEffect(() => {
    let frame = 0;
    let current: string | null = null;
    const update = () => {
      frame = 0;
      const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-toc-target]"));
      const line = Math.min(160, window.innerHeight * 0.3);
      let next: string | null = targets[0]?.id ?? null;
      let lineIndex = 0;
      for (const [index, target] of targets.entries()) {
        if (target.getBoundingClientRect().top - line <= 0) {
          next = target.id;
          lineIndex = index;
        } else break;
      }
      // At the end of the page the last blocks can never reach the line. There the reader is at the block they jumped
      // to, when it is in view, or else at the last block.
      const last = targets.at(-1);
      if (last && last.getBoundingClientRect().bottom <= window.innerHeight + 1) {
        const hashIndex = targets.findIndex((target) => target.id === decodeURIComponent(window.location.hash.slice(1)));
        const hashTop = hashIndex >= 0 ? targets[hashIndex].getBoundingClientRect().top : -1;
        next =
          hashIndex >= lineIndex && hashTop >= 0 && hashTop < window.innerHeight ? targets[hashIndex].id : last.id;
      }
      if (next !== current) {
        current = next;
        window.dispatchEvent(new CustomEvent(TOC_CHANGE_EVENT, { detail: next }));
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // Open a folded block that holds the hash target, so following a link never lands on hidden content.
    const openHashTarget = (scroll: boolean) => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      const opened = openAnchorTarget(target);
      if (opened || scroll) target.scrollIntoView({ block: "start" });
      schedule();
    };
    const onHashChange = () => openHashTarget(false);
    // On load the browser jumps to the hash before the sticky toolbar reports its height, and the page scrolls inside
    // a content container, so jump again once the offsets are known.
    let initialFrame = requestAnimationFrame(() => {
      initialFrame = requestAnimationFrame(() => openHashTarget(true));
    });
    schedule();
    // Capture phase: the page may scroll inside a content container rather than the window.
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      cancelAnimationFrame(initialFrame);
      document.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);
}

function useCurrentTocId() {
  const [currentId, setCurrentId] = useState<string | null>(null);
  useEffect(() => {
    const onChange = (event: Event) => setCurrentId((event as CustomEvent<string | null>).detail);
    window.addEventListener(TOC_CHANGE_EVENT, onChange);
    return () => window.removeEventListener(TOC_CHANGE_EVENT, onChange);
  }, []);
  return currentId;
}

function TocList({ currentId, onNavigate }: { currentId: string | null; onNavigate?: () => void }) {
  return (
    <ul className="text-sm">
      {tocEntries.map((entry) => {
        const current = entry.id === currentId;
        return (
          <li key={entry.id} className={cn(entry.level === 0 && "mt-2 first:mt-0")}>
            <a
              href={`#${entry.id}`}
              data-toc-link={entry.id}
              aria-current={current ? "location" : undefined}
              onClick={() => {
                // Open before the browser jumps, including when the hash is already this entry and no hashchange fires.
                const target = document.getElementById(entry.id);
                if (target) openAnchorTarget(target);
                onNavigate?.();
              }}
              className={cn(
                "flex min-h-7 min-w-0 items-center rounded-md py-0.5 pr-2.5 hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
                entry.level === 0 && "pl-2.5 font-semibold text-v2-fg",
                entry.level === 1 && "pl-5 text-v2-fg-secondary",
                entry.level === 2 && "pl-7.5 text-v2-fg-secondary",
                current && "bg-v2-filled-hover text-v2-fg",
                v2FocusRing,
              )}
            >
              {entry.method ? (
                <>
                  <MethodLabel method={entry.method} className="w-12 flex-none text-[0.65625rem]" />
                  <code className="min-w-0 truncate text-xs" title={entry.text}>
                    {entry.text}
                  </code>
                </>
              ) : (
                <span className="min-w-0 truncate">{entry.text}</span>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** The table of contents in the Aside, below the screen tabs. It keeps the current entry in view as the reader scrolls. */
export function ApiDocsAsideToc() {
  const currentId = useCurrentTocId();
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!currentId) return;
    const link = navRef.current?.querySelector<HTMLElement>(`[data-toc-link="${CSS.escape(currentId)}"]`);
    const aside = navRef.current?.closest<HTMLElement>(".v2-aside");
    if (!link || !aside) return;
    const linkBox = link.getBoundingClientRect();
    const asideBox = aside.getBoundingClientRect();
    if (linkBox.top < asideBox.top + 8 || linkBox.bottom > asideBox.bottom - 8) {
      aside.scrollTop += linkBox.top - asideBox.top - asideBox.height / 2;
    }
  }, [currentId]);
  return (
    <nav ref={navRef} aria-label={API_GUIDE_COPY.toc}>
      <p className="px-2.5 pb-1.5 text-xs font-semibold text-v2-fg-tertiary">{API_GUIDE_COPY.toc}</p>
      <TocList currentId={currentId} />
    </nav>
  );
}

/** The table of contents on stacked layouts: one sticky row that opens the list and shows where the reader is. */
export function ApiDocsStackedToc() {
  const currentId = useCurrentTocId();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const current = tocEntries.find((entry) => entry.id === currentId);
  return (
    <details
      ref={detailsRef}
      onToggle={(event) => {
        const details = event.currentTarget;
        if (!details.open || !currentId) return;
        details
          .querySelector<HTMLElement>(`[data-toc-link="${CSS.escape(currentId)}"]`)
          ?.scrollIntoView({ block: "center" });
      }}
      className="group/toc v2-stacked-only sticky top-[var(--v2-toolbar-sticky-height,0px)] z-20 -mx-1 mb-v2-group-gap"
    >
      <summary
        className={cn(
          "flex h-11 cursor-pointer list-none items-center gap-2 rounded-lg bg-v2-popover-surface px-3.5 text-sm shadow-v2-popover backdrop-blur-md [&::-webkit-details-marker]:hidden",
          v2FocusRing,
        )}
      >
        <ListBulletIcon aria-hidden="true" className="size-4 flex-none text-v2-fg-secondary" />
        <b className="flex-none font-semibold">{API_GUIDE_COPY.toc}</b>
        <span className="min-w-0 flex-1 truncate text-v2-fg-secondary">
          {current ? (current.method ? `${current.method} ${current.text}` : current.text) : null}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-4 flex-none text-v2-fg-tertiary motion-safe:transition-transform motion-safe:duration-v2-base motion-safe:ease-v2-standard group-open/toc:rotate-180"
        />
      </summary>
      <nav
        aria-label={API_GUIDE_COPY.toc}
        className="absolute inset-x-0 top-full mt-1 max-h-[min(70dvh,32rem)] overflow-y-auto rounded-lg bg-v2-popover-surface p-2 shadow-v2-popover backdrop-blur-md"
      >
        <TocList
          currentId={currentId}
          onNavigate={() => {
            if (detailsRef.current) detailsRef.current.open = false;
          }}
        />
      </nav>
    </details>
  );
}
