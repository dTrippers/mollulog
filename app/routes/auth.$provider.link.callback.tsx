import { type LoaderFunctionArgs, redirect } from "react-router";
import { handleProviderOAuthCallback, isProviderOAuthProvider } from "~/auth/provider-oauth.server";

export const loader = async ({ context, params, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  if (!isProviderOAuthProvider(params.provider)) {
    return redirect("/edit?auth_error=failed");
  }
  return handleProviderOAuthCallback(env, request, params.provider, "link", ctx);
};
