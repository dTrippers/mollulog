import type { ActionFunctionArgs } from "react-router";
import { startProviderOAuth } from "~/auth/provider-oauth.server";

export const action = async ({ context, request }: ActionFunctionArgs) => {
  const { env } = context.cloudflare;
  return startProviderOAuth(env, request, "google", "signin");
  // Redirected to /auth/google/callback
};
