import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { Link, useLoaderData, useRevalidator } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { LoadFailureState } from "~/components/v2/features/students/LoadFailureState";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { nowUtcIso } from "~/lib/date-time";
import { getLogger } from "~/lib/observability.server";
import { metaSiteLanguage, socialMeta } from "~/lib/seo";
import { isTranslatedLanguage, parseSiteAddress, type TranslatedLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { messages as favoriteMessages } from "~/messages/profile/favorite";
import { type ContentCommentWithSensei, getContentsComments } from "~/models/content.server";
import { getUserFavoritedStudents } from "~/models/favorite-students";
import { getHideRecruitmentOpinions } from "~/models/sensei";
import { getAllStudentsMap, getStudentSkillItemsBatch } from "~/models/student";
import { getFutureContents } from "~/views/futures";
import { getRouteSensei } from "./$username._components/route-sensei.server";
import { useUserLayout } from "./$username._components/user-layout";
import { FavoriteEventCard } from "./$username.futures._components/FavoriteEventCard";
import {
  buildFavoriteEvent,
  KOREAN_FAVORITE_NAMING,
  selectFavoriteEventContents,
} from "./$username.futures._components/favorite-events";
import { loadTranslatedFavoriteNaming } from "./$username.futures._components/favorite-naming.server";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

export const meta: MetaFunction = ({ params, location, matches }) => {
  const language = metaSiteLanguage(matches);
  const t = favoriteMessages[language];
  const title = t.metaTitle({ username: params.username || "" });
  const description = t.metaDescription({ username: params.username ?? "" });
  return [
    { title },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
  ];
};

export const loader = async ({ context, params, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request, ctx);
  const sensei = await getRouteSensei(env, params, currentUser?.id, { ctx });
  const logger = getLogger(env, ctx, { route: "$username.futures" });
  const now = nowUtcIso();
  const { language } = parseSiteAddress(new URL(request.url).pathname);

  const [favorites, futureContents, studentsByUid] = await Promise.all([
    getUserFavoritedStudents(env, sensei.id, undefined, { ctx }),
    getFutureContents(env, false, ctx),
    getAllStudentsMap(env, true),
  ]);

  const selected = selectFavoriteEventContents(futureContents, favorites);
  const contentUids = selected.map(({ content }) => content.uid);
  const studentUids = selected.flatMap(({ content, favoriteKeys }) =>
    content.recruitments.flatMap((recruitment) =>
      recruitment.student && favoriteKeys.has(recruitment.favoriteKey) ? [recruitment.student.uid] : [],
    ),
  );

  // The opinions are a summary under each event, so a failed lookup marks that summary failed instead of failing the page.
  // They follow the viewer's setting for recruitment results, as on the event screen.
  const loadOpinions = async () => {
    const hideRecruitmentOpinions = await getHideRecruitmentOpinions(env, currentUser, { ctx });
    return getContentsComments(env, contentUids, currentUser?.id, { hideRecruitmentOpinions, ctx });
  };
  const loadNaming = (language: TranslatedLanguage) =>
    loadTranslatedFavoriteNaming(
      env, language,
      selected.map(({ content }) => content),
      (error) => logger.error("Favorite students translated names failed to load", error),
    );
  const [naming, skillItemsByUid, opinionsByContent] = await Promise.all([
    isTranslatedLanguage(language) ? loadNaming(language) : KOREAN_FAVORITE_NAMING,
    getStudentSkillItemsBatch(env, studentUids),
    contentUids.length === 0
      ? Promise.resolve<Record<string, ContentCommentWithSensei[]>>({})
      : loadOpinions().catch((error: unknown) => {
          logger.error("Favorite students opinions failed to load", error);
          return null;
        }),
  ]);

  return {
    now,
    namesUnavailable: naming.unavailable,
    events: selected.map(({ content, favoriteKeys }) =>
      buildFavoriteEvent({
        content,
        favoriteKeys,
        studentsByUid,
        skillItemsByUid,
        opinions: opinionsByContent === null ? null : (opinionsByContent[content.uid] ?? []),
        ownerUsername: sensei.username,
        now,
        language,
        naming,
      }),
    ),
  };
};

export function ErrorBoundary() {
  const revalidator = useRevalidator();
  const t = favoriteMessages[useSiteLanguage()];
  return <LoadFailureState title={t.loadFailed} onRetry={() => revalidator.revalidate()} />;
}

export default function UserFavoriteStudents() {
  const { events, now, namesUnavailable } = useLoaderData<typeof loader>();
  const { isOwner } = useUserLayout();
  const t = favoriteMessages[useSiteLanguage()];

  return (
    <section aria-labelledby="favorite-students-title" className="flex flex-col gap-v2-block-gap">
      <h2 id="favorite-students-title" className="text-base font-bold text-v2-fg">
        {t.title}
      </h2>
      {namesUnavailable ? <NamesUnavailableNotice /> : null}
      {events.length === 0 ? (
        <div className="rounded-lg bg-v2-surface px-4 py-10 text-center">
          <p className="text-sm font-semibold text-v2-fg">{t.empty}</p>
          {isOwner ? (
            <Link
              to="/futures"
              className={cn(
                "mt-2 inline-block text-sm font-medium text-v2-link underline underline-offset-2",
                v2FocusRing,
              )}
            >
              {t.addFromForecast}
            </Link>
          ) : null}
        </div>
      ) : (
        events.map((event) => <FavoriteEventCard key={event.uid} event={event} now={now} />)
      )}
    </section>
  );
}
