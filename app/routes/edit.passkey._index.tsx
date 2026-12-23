import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { startRegistration } from "@simplewebauthn/browser";
import type { PublicKeyCredentialCreationOptionsJSON } from "@simplewebauthn/server";
import dayjs from "dayjs";
import { useState } from "react";
import { type LoaderFunctionArgs, Link, redirect, useLoaderData, useRevalidator } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getV2LinkTransitionProps } from "~/components/v2/layout";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { getPasskeysBySensei } from "~/models/passkey";

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) {
    return redirect("/unauthorized");
  }
  return { passkeys: await getPasskeysBySensei(env, sensei, { ctx }) };
};

export default function EditPasskeyIndex() {
  const { passkeys } = useLoaderData<typeof loader>();
  const revalidator = useRevalidator();

  const [error, setError] = useState<string | null>(null);

  const addPasskey = async () => {
    setError(null);
    try {
      const creationOptions = await fetch("/auth/passkey/register");
      const creationOptionsBody = await creationOptions.json<unknown>();
      if (!creationOptions.ok) {
        setError("Passkey를 추가하는 중 오류가 발생했어요.");
        return;
      }
      const creationResponse = await startRegistration({
        optionsJSON: creationOptionsBody as PublicKeyCredentialCreationOptionsJSON,
      });

      const creationResult = await fetch("/auth/passkey/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(creationResponse),
      });

      if (!creationResult.ok) {
        setError("Passkey를 추가하는 중 오류가 발생했어요.");
        return;
      }

      const registrationResult = await creationResult.json<{ error?: unknown }>();
      if (registrationResult.error) {
        setError("Passkey를 추가하는 중 오류가 발생했어요.");
        return;
      }

      revalidator.revalidate();
    } catch {
      setError("Passkey를 추가하는 중 오류가 발생했어요.");
    }
  };

  return (
    <div className="space-y-v2-group-gap">
      {passkeys.length > 0 ? (
        <ul className="overflow-hidden rounded-lg bg-v2-surface">
          {passkeys.map((passkey) => {
            const daysDiff = dayjs().diff(dayjs(passkey.createdAt), "day");
            return (
              <li key={passkey.uid}>
                <Link
                  to={`/edit/passkey/${passkey.uid}`}
                  className={`${v2FocusRing} flex min-h-v2-row-min items-center gap-3 px-v2-block-p py-3 text-sm hover:bg-v2-hover v2-interaction-transition`}
                  {...getV2LinkTransitionProps("forward")}
                >
                  <span className="min-w-0 flex-1 truncate font-medium text-v2-fg">{passkey.memo}</span>
                  <span className="shrink-0 text-v2-fg-secondary tabular-nums">
                    {daysDiff === 0 ? "오늘" : `${daysDiff}일 전`}
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="flex flex-col items-start gap-v2-block-gap">
        <Button type="button" variant="primary" onClick={addPasskey}>
          Passkey 추가
        </Button>
        {error ? <StatusNotice tone="danger">{error}</StatusNotice> : null}
      </div>
    </div>
  );
}
