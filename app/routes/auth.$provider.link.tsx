import { type ActionFunctionArgs, redirect } from "react-router";
import { isProviderOAuthProvider, startProviderOAuth } from "~/auth/provider-oauth.server";

export const action = async ({ context, params, request }: ActionFunctionArgs) => {
  const { env } = context.cloudflare;
  if (!isProviderOAuthProvider(params.provider)) {
    return redirect("/edit?auth_error=failed");
  }
  return startProviderOAuth(env, request, params.provider, "link");
};
