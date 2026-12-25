import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { KeyIcon } from "@heroicons/react/24/outline";
import { startAuthentication } from "@simplewebauthn/browser";
import type { PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/server";
import { useEffect, useRef, useState } from "react";
import { FaDiscord, FaGithub } from "react-icons/fa6";
import { FcGoogle } from "react-icons/fc";
import { useFetcher, useLocation, useRouteLoaderData } from "react-router";
import { Button } from "~/components/primitives";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { rememberPendingAuthEvent } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import { localizedPath } from "~/lib/site-language";

const messages = defineMessages({
  ko: {
    title: "로그인",
    close: "로그인 창 닫기",
    google: "Google 계정으로 로그인",
    discord: "Discord 계정으로 로그인",
    github: "GitHub 계정으로 로그인",
    passkey: "Passkey로 로그인",
    description: "로그인 후 학생 정보, 미래시 계획을 관리해보세요.",
    passkeyUnavailable: "이 브라우저에서는 Passkey를 사용할 수 없어요. 다른 방법으로 로그인해주세요.",
    passkeyFailed: "Passkey 조회에 실패했어요. 다른 방법으로 로그인해주세요.",
  },
  en: {
    title: "Sign in",
    close: "Close sign-in",
    google: "Sign in with Google",
    discord: "Sign in with Discord",
    github: "Sign in with GitHub",
    passkey: "Sign in with a passkey",
    description: "Sign in to manage your students and content forecast plans.",
    passkeyUnavailable: "This browser doesn't support passkeys. Please sign in another way.",
    passkeyFailed: "Passkey sign-in failed. Please sign in another way.",
  },
});

type RootLoaderData = { currentUsername: string | null };
type SignInBottomSheetProps = { initialError?: string | null };

export default function SignInBottomSheet({ initialError = null }: SignInBottomSheetProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const location = useLocation();
  const fetcher = useFetcher<{ error?: string }>();
  const rootData = useRouteLoaderData("root") as RootLoaderData | undefined;
  const currentUsername = rootData?.currentUsername ?? null;

  const { isSignInVisible, hideSignIn } = useSignIn();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [clientError, setClientError] = useState<string | null>(initialError);

  useEffect(() => {
    setClientError(initialError);
  }, [initialError]);

  const prevUsernameRef = useRef(currentUsername);
  useEffect(() => {
    if (prevUsernameRef.current === null && currentUsername !== null) {
      hideSignIn();
    }
    prevUsernameRef.current = currentUsername;
  }, [currentUsername, hideSignIn]);

  if (!isSignInVisible) {
    return null;
  }

  const isSubmitting = fetcher.state !== "idle";
  const buttonDisabled = isSubmitting;
  const serverError = fetcher.data?.error ?? null;
  const displayError = clientError ?? serverError;

  const redirectTarget = new URL(location.pathname + location.search, "https://mollulog.invalid");
  redirectTarget.searchParams.delete("auth_error");
  // The provider sends the browser back to an address outside the router, so the cookie names the full one.
  const returnAddress = localizedPath(redirectTarget.pathname + redirectTarget.search, language);
  const redirectToCookie = `redirectTo=${encodeURIComponent(returnAddress)}; path=/; max-age=300;`;

  const signInWithGoogle = () => {
    setClientError(null);
    rememberPendingAuthEvent("login", "google");
    document.cookie = redirectToCookie;
    fetcher.submit({}, { action: "/auth/google/signin", method: "post", encType: "application/json" });
  };

  const signInWithGithub = () => {
    setClientError(null);
    rememberPendingAuthEvent("login", "github");
    document.cookie = redirectToCookie;
    fetcher.submit({}, { action: "/auth/github/signin", method: "post", encType: "application/json" });
  };

  const signInWithDiscord = () => {
    setClientError(null);
    rememberPendingAuthEvent("login", "discord");
    document.cookie = redirectToCookie;
    fetcher.submit({}, { action: "/auth/discord/signin", method: "post", encType: "application/json" });
  };

  const signInWithPasskey = async () => {
    setClientError(null);
    if (!navigator.credentials) {
      setClientError(t.passkeyUnavailable);
      return;
    }

    let authenticationResponse: Awaited<ReturnType<typeof startAuthentication>>;
    try {
      const res = await fetch("/auth/passkey/signin");
      const responseBody = await res.json<unknown>();
      if (!res.ok) {
        setClientError(t.passkeyFailed);
        return;
      }
      const authenticationOptions = responseBody as PublicKeyCredentialRequestOptionsJSON;
      authenticationResponse = await startAuthentication({ optionsJSON: authenticationOptions });
    } catch {
      setClientError(t.passkeyFailed);
      return;
    }

    document.cookie = redirectToCookie;
    rememberPendingAuthEvent("login", "passkey");
    fetcher.submit(JSON.stringify(authenticationResponse), {
      action: "/auth/passkey/signin",
      method: "post",
      encType: "application/json",
    });
  };

  // A dialog of its own puts the sheet on top of any open v2 sheet. Headless UI then treats the sheet under it as inactive,
  // so that sheet neither covers these buttons nor takes their clicks, and it is still open after the sign-in sheet closes.
  return (
    <Dialog open onClose={hideSignIn} initialFocus={titleRef} className="relative z-layer-modal">
      <button
        type="button"
        className="w-screen h-full min-h-screen top-0 left-0 fixed bg-black opacity-50 z-layer-backdrop"
        onClick={hideSignIn}
        aria-label={t.close}
      />
      <DialogPanel className="fixed bottom-0 left-1/2 z-layer-modal mx-auto w-full -translate-x-1/2 rounded-t-lg bg-popover p-4 text-popover-foreground shadow-t-xl md:max-w-3xl md:p-8">
        <DialogTitle
          as="h2"
          ref={titleRef}
          tabIndex={-1}
          className="mt-4 mb-4 text-2xl font-bold focus:outline-none md:mb-8 md:text-3xl"
        >
          {t.title}
        </DialogTitle>
        {displayError && <p className="my-4 text-sm text-destructive md:text-base">{displayError}</p>}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Button
            className="py-2"
            type="submit"
            variant="default"
            onClick={signInWithGoogle}
            disabled={buttonDisabled}
            fullWidth
          >
            <span className="flex w-full items-center">
              <FcGoogle className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-center">{t.google}</span>
            </span>
          </Button>
          <Button
            className="py-2"
            type="button"
            variant="default"
            onClick={signInWithDiscord}
            disabled={buttonDisabled}
            fullWidth
          >
            <span className="flex w-full items-center">
              <FaDiscord className="size-5 shrink-0" color="#5865F2" aria-hidden="true" />
              <span className="flex-1 text-center">{t.discord}</span>
            </span>
          </Button>
          <Button
            className="py-2"
            type="button"
            variant="default"
            onClick={signInWithGithub}
            disabled={buttonDisabled}
            fullWidth
          >
            <span className="flex w-full items-center">
              <FaGithub className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-center">{t.github}</span>
            </span>
          </Button>
          <Button
            className="py-2"
            type="button"
            variant="default"
            onClick={signInWithPasskey}
            disabled={buttonDisabled}
            fullWidth
          >
            <span className="flex w-full items-center">
              <KeyIcon className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-center">{t.passkey}</span>
            </span>
          </Button>
        </div>
        <p className="my-4 text-center text-sm text-muted-foreground">
          {t.description}
        </p>
      </DialogPanel>
    </Dialog>
  );
}
