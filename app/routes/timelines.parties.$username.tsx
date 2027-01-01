import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { hideOnPrivateProfile, type PageShareHandle } from "~/lib/page-share";
import { socialMeta } from "~/lib/seo";
import { getUserParties } from "~/models/party.server";
import { getNumberedKoreanRaidSchedules } from "~/models/raid-season.server";
import { getRecruitedStudentTiers } from "~/models/recruited-student";
import { getAllStudents } from "~/models/student";
import { getRouteSensei } from "./$username._components/route-sensei.server";
import { PartiesRouteError } from "./timelines.parties._components/PartiesRouteError";
import { UserPartiesScreen } from "./timelines.parties._components/UserPartiesScreen";

export const meta: MetaFunction = ({ params, location }) => {
  const title = `${params.username ?? ""} - 이전 편성·공략`.trim();
  return [
    { title: `${title} | 몰루로그` },
    { name: "robots", content: "noindex" },
    ...socialMeta({ title, pathname: location.pathname }),
  ];
};

export const ErrorBoundary = PartiesRouteError;

// Outside the `$username` layout, so it declares the profile rule itself.
export const handle = { pageShare: hideOnPrivateProfile } satisfies PageShareHandle;

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request, ctx);
  const sensei = await getRouteSensei(env, params, currentUser?.id, { ctx });
  const me = sensei.id === currentUser?.id;

  const [allStudents, recruitedStudentTiers, allRaids, userParties] = await Promise.all([
    getAllStudents(env, true),
    getRecruitedStudentTiers(env, sensei.id),
    getNumberedKoreanRaidSchedules(env, { ctx }),
    getUserParties(env, sensei.username, { includePrivate: me }),
  ]);

  return {
    username: sensei.username,
    profileVisibility: sensei.profileVisibility,
    parties: userParties.reverse(),
    students: allStudents.map((student) => ({
      uid: student.uid,
      name: student.name,
      tier: recruitedStudentTiers[student.uid] ?? null,
    })),
    raids: allRaids,
  };
};

export default function UserPartiesPage() {
  const { username, parties, students, raids } = useLoaderData<typeof loader>();

  return <UserPartiesScreen username={username} parties={parties} students={students} raids={raids} />;
}
