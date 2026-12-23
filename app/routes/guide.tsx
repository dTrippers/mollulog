import type { LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import type { GuideOutletContext } from "./guide._components/guide-context";

// The guide is public. The signed-in Sensei only changes where the record cards lead and drops the sign-in marks, so the
// guide's screens share one read of who is signed in.
export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  return { username: sensei?.username ?? null };
};

export default function GuideLayout() {
  const { username } = useLoaderData<typeof loader>();
  return <Outlet context={{ username } satisfies GuideOutletContext} />;
}
