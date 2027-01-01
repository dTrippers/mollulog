import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { SectionTabs } from "~/components/v2/primitives/SectionTabs";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { metaSiteLanguage, socialMeta } from "~/lib/seo";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { messages as friendMessages } from "~/messages/profile/friend";
import { getFollowershipLists } from "~/models/followership";
import { getRouteSensei } from "./$username._components/route-sensei.server";
import { FriendList, type FriendTab } from "./$username.friends._components/FriendList";

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request, ctx);
  const sensei = await getRouteSensei(env, params, currentUser?.id, { ctx });
  return getFollowershipLists(env, sensei.id, currentUser?.id, { ctx });
};

export const meta: MetaFunction = ({ params, location, matches }) => {
  const language = metaSiteLanguage(matches);
  const title = friendMessages[language].metaTitle({ username: params.username || "" });
  return [{ title }, ...socialMeta({ title, pathname: location.pathname, language })];
};

// The tab lives in the URL (`?tab=followers`), so the profile's follower link and a reload land on the same list.
export default function UserFriends() {
  const { following, followers } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: FriendTab = searchParams.get("tab") === "followers" ? "followers" : "following";
  const language = useSiteLanguage();
  const t = friendMessages[language];

  return (
    <section aria-labelledby="friends-title" className="@container flex flex-col gap-v2-block-gap">
      <h2 id="friends-title" className="text-base font-bold text-v2-fg">
        {t.title}
      </h2>
      <SectionTabs
        label={t.tabsLabel}
        selectedId={tab}
        onChange={(id) => setSearchParams({ tab: id })}
        items={[
          { id: "following", label: t.following({ count: following.length.toLocaleString(NUMBER_LOCALES[language]) }) },
          { id: "followers", label: t.followers({ count: followers.length.toLocaleString(NUMBER_LOCALES[language]) }) },
        ]}
      />
      <FriendList tab={tab} senseis={tab === "followers" ? followers : following} />
    </section>
  );
}
