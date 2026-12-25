import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction, ShouldRevalidateFunction } from "react-router";
import { Await, Outlet, redirect, useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { AsideLinks, LinkTarget, MobileActionBar, PageAside, PageHeader, V2Page } from "~/components/v2/layout";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { loadDeferredGrowthPlannerData } from "./utils.growth._components/growth-data.server";
import { mergeGrowthStudentUpdate } from "./utils.growth._components/growth-student-update";
import type {
  GrowthLayoutContext,
  GrowthResourceRequirementsByStudent,
  GrowthStudent,
} from "./utils.growth._components/types";
import { getGrowthPlannerPageLinks } from "./utils.resources._components/resource-page-links";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

const messages = defineMessages({
  ko: {
    title: "학생 성장 플래너",
    metaDescription: "<블루 아카이브> 학생들의 현재 성장 상태와 목표를 입력하고 필요한 재화량을 계산해보세요.",
    description: "학생들의 현재 성장 상태와 목표를 입력하고 필요한 재화량을 계산해보세요.",
  },
  en: {
    title: "Student Growth Planner",
    metaDescription:
      "Enter your Blue Archive students' current growth and goals to work out the items you need to raise them.",
    description: "Enter your students' current growth and goals to see the items you need.",
  },
});

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const t = messages[language];
  const title = `${t.title} | ${SITE_NAMES[language]}`;
  return [
    { title },
    { name: "description", content: t.metaDescription },
    // The Korean card has always carried the site name in its title.
    ...socialMeta({
      title: language === "ko" ? title : t.title,
      description: t.metaDescription,
      pathname: location.pathname,
      language,
    }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

export const shouldRevalidate: ShouldRevalidateFunction = ({
  actionResult,
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}) => {
  if (currentUrl.pathname !== nextUrl.pathname) return true;

  if (actionResult && typeof actionResult === "object") {
    if ("kind" in actionResult && actionResult.kind === "listChange") return true;
    if ("kind" in actionResult && actionResult.kind === "studentUpdate") return false;
    // The screen already shows a saved sort choice or order.
    if ("kind" in actionResult && (actionResult.kind === "sortOrder" || actionResult.kind === "order")) return false;
    if ("error" in actionResult) return false;
  }

  return defaultShouldRevalidate;
};

// The signed-in person's own growth plans; the layout loader needs sign-in for every screen under it.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const env = context.cloudflare.env;
  const logger = getLogger(env, context.cloudflare.ctx, { route: "utils.growth.loader" });
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) {
    return redirect("/unauthorized");
  }

  const { language } = parseSiteAddress(new URL(request.url).pathname);
  return loadDeferredGrowthPlannerData(env, currentUser.id, { logger, language });
};

function GrowthResourceRequirementsSync({
  resourceRequirements,
  onResolve,
}: {
  resourceRequirements: GrowthResourceRequirementsByStudent;
  onResolve: (resourceRequirements: GrowthResourceRequirementsByStudent) => void;
}) {
  useEffect(() => {
    onResolve(resourceRequirements);
  }, [onResolve, resourceRequirements]);

  return null;
}

export default function GrowthLayout() {
  const loaderData = useLoaderData<typeof loader>();

  const [managedStudents, setManagedStudents] = useState(loaderData.managedStudents);
  // The names are part of the list, so reading them again after a failure replaces "Name unavailable".
  const managedStudentListKey = loaderData.managedStudents.map((student) => `${student.uid}=${student.name}`).join(":");
  const syncedManagedStudentListKeyRef = useRef(managedStudentListKey);
  const managedStudentPositionsKey = loaderData.managedStudents
    .map((student) => `${student.uid}=${student.plannerPosition ?? ""}`)
    .join(":");
  const syncedManagedStudentPositionsKeyRef = useRef(managedStudentPositionsKey);
  const latestResourceRequirementsRef = useRef<GrowthResourceRequirementsByStudent>({});

  useEffect(() => {
    if (syncedManagedStudentListKeyRef.current === managedStudentListKey) {
      // The same students in another stored order, such as after a rejected order save: show the stored order.
      if (syncedManagedStudentPositionsKeyRef.current === managedStudentPositionsKey) return;
      syncedManagedStudentPositionsKeyRef.current = managedStudentPositionsKey;
      const positions = new Map(loaderData.managedStudents.map((student) => [student.uid, student.plannerPosition]));
      setManagedStudents((prev) =>
        prev.map((student) => ({ ...student, plannerPosition: positions.get(student.uid) ?? null })),
      );
      return;
    }
    syncedManagedStudentListKeyRef.current = managedStudentListKey;
    syncedManagedStudentPositionsKeyRef.current = managedStudentPositionsKey;
    // Preserve per-row optimistic updates and resource results that may have resolved before this list sync.
    setManagedStudents(
      loaderData.managedStudents.map((student) => ({
        ...student,
        resourceRequirements: latestResourceRequirementsRef.current[student.uid] ?? student.resourceRequirements,
      })),
    );
  }, [loaderData.managedStudents, managedStudentListKey, managedStudentPositionsKey]);

  const updateStudent = useCallback((next: GrowthStudent) => {
    setManagedStudents((prev) => {
      const idx = prev.findIndex((s) => s.uid === next.uid);
      if (idx === -1) return prev;
      const copy = prev.slice();
      copy[idx] = mergeGrowthStudentUpdate(prev[idx], next);
      return copy;
    });
  }, []);

  const updateResourceRequirements = useCallback((resourceRequirements: GrowthResourceRequirementsByStudent) => {
    latestResourceRequirementsRef.current = resourceRequirements;
    setManagedStudents((prev) =>
      prev.map((student) => ({
        ...student,
        // These come from a new read of the whole planner, which reports its own failure.
        namesUnavailable: undefined,
        resourceRequirements: resourceRequirements[student.uid] ?? student.resourceRequirements,
      })),
    );
  }, []);

  const setStudentPositions = useCallback((positions: Record<string, number | null>) => {
    setManagedStudents((prev) =>
      prev.map((student) =>
        Object.hasOwn(positions, student.uid)
          ? { ...student, plannerPosition: positions[student.uid] ?? null }
          : student,
      ),
    );
  }, []);

  const [stacked, setStacked] = useState(true);
  const language = useSiteLanguage();
  const t = messages[language];
  const namesUnavailable = loaderData.namesUnavailable || managedStudents.some((student) => student.namesUnavailable);
  const links = getGrowthPlannerPageLinks(language);

  const contextValue: GrowthLayoutContext = {
    managedStudents,
    availableStudents: loaderData.availableStudents,
    sortOrder: loaderData.sortOrder,
    sortOrderStored: loaderData.sortOrderStored,
    updateStudent,
    setStudentPositions,
    stacked,
  };

  return (
    <V2Page width="full" onStackedChange={setStacked}>
      <PageHeader
        title={t.title}
        description={t.description}
        trailing={
          <div className="flex flex-wrap gap-2">
            {links.map(({ to, title, Icon }) => (
              <LinkTarget key={to} to={to} className={v2ButtonClassName({ variant: "secondary" })}>
                <Icon className="size-4" aria-hidden="true" />
                {title}
                <ChevronRightIcon className="-ml-0.5 size-3.5 text-v2-fg-tertiary" aria-hidden="true" />
              </LinkTarget>
            ))}
          </div>
        }
        // The Aside holds these links from 96rem; the stacked layout has them in the action bar.
        trailingInline
        trailingClassName="hidden @min-[48rem]/page-available:block @min-[96rem]/page-available:hidden"
      />
      {namesUnavailable ? <NamesUnavailableNotice className="mb-4" /> : null}
      <Suspense fallback={null}>
        <Await resolve={loaderData.resourceRequirements}>
          {(resourceRequirements) => (
            <GrowthResourceRequirementsSync
              resourceRequirements={resourceRequirements}
              onResolve={updateResourceRequirements}
            />
          )}
        </Await>
      </Suspense>
      <Outlet context={contextValue satisfies GrowthLayoutContext} />
      <PageAside revealAt="extra-wide">
        <AsideLinks
          items={links.map(({ to, title, description, Icon }) => ({ key: to, title, description, Icon, to }))}
        />
      </PageAside>
      <MobileActionBar
        links={links.map(({ to, title, shortTitle, Icon }) => ({ key: to, title, shortTitle, Icon, to }))}
      />
    </V2Page>
  );
}
