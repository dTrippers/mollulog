import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { PasskeyAuthenticationError, signInWithPasskey } from "~/auth/authenticator.server";
import { getLogger } from "~/lib/observability.server";
import { createPasskeyAuthenticationOptions } from "~/models/passkey";

export const loader = async ({ context }: LoaderFunctionArgs) => {
  const { env } = context.cloudflare;
  return await createPasskeyAuthenticationOptions(env);
};

export const action = async ({ context, request }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, {
    route: "auth.passkey.signin",
  });
  try {
    return await signInWithPasskey(env, request, ctx);
  } catch (error) {
    logger.error("Passkey sign-in failed", error);
    if (error instanceof PasskeyAuthenticationError) {
      return { error: error.message };
    }
    throw error;
  }
};
