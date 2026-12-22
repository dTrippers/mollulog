import type { LoaderFunctionArgs } from "react-router";
import { handleProviderOAuthCallback } from "~/auth/provider-oauth.server";

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  return handleProviderOAuthCallback(env, request, "github", "signin", ctx);
};
