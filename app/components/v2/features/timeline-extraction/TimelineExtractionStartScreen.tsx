import { ExclamationTriangleIcon, LinkIcon } from "@heroicons/react/16/solid";
import { type FormEvent, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { extractionFailureText, type TimelineExtractionErrorCode } from "~/domain/timeline-extraction";
import { cn } from "~/lib/utils";
import { PageMain } from "../../layout/PageMain";
import { getV2LinkTransitionProps } from "../../layout/screen-transition";
import { v2FocusRing } from "../../layout/styles";
import { V2Page } from "../../layout/V2Page";
import { Button, v2ButtonClassName } from "../../primitives/Button";
import { ChatAurora } from "../ai/ChatAurora";
import { TimelineExtractionHeader } from "./TimelineExtractionHeader";
import { TimelineExtractionRecentList, type TimelineExtractionRecentListProps } from "./TimelineExtractionRecentList";

export type TimelineExtractionStartScreenProps = TimelineExtractionRecentListProps & {
  onSubmit: (url: string) => void;
  submitting?: boolean;
  // What the submitted address was turned down for.
  submitError?: string | null;
  // The address already in the field, such as the failed video's.
  defaultUrl?: string;
  // Why the extraction the page came from did not work.
  failure?: TimelineExtractionErrorCode | null;
  // Offers "다시 시도" under a general failure.
  onRetry?: () => void;
  // The account's video that is still being read. Another one is taken only after it.
  inProgressPath?: string | null;
  // Whether the submitted address was turned down for that video.
  turnedDown?: boolean;
};

function Failure({ title, detail, onRetry }: { title: string; detail: string | null; onRetry?: () => void }) {
  return (
    <div role="alert" className="mt-4 text-left">
      <p className="flex items-center gap-1.5 text-sm font-semibold break-keep text-v2-danger">
        <ExclamationTriangleIcon className="size-4 shrink-0" aria-hidden="true" />
        {title}
      </p>
      {detail ? <p className="mt-1 text-sm break-keep text-v2-fg-secondary">{detail}</p> : null}
      {onRetry ? (
        <Button onClick={onRetry} className="mt-3">
          다시 시도
        </Button>
      ) : null}
    </div>
  );
}

// The extractor's start: the field for a YouTube address, and the videos extracted before.
export function TimelineExtractionStartScreen({
  onSubmit,
  submitting = false,
  submitError,
  defaultUrl = "",
  failure,
  onRetry,
  inProgressPath,
  turnedDown = false,
  ...recent
}: TimelineExtractionStartScreenProps) {
  const [url, setUrl] = useState(defaultUrl);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (!url.trim()) {
      inputRef.current?.focus();
      return;
    }
    onSubmit(url.trim());
  };
  return (
    <V2Page width="wide">
      <TimelineExtractionHeader />
      <PageMain>
        <div className="mx-auto w-full max-w-[60rem]">
          <div className="mx-auto mt-[clamp(1.5rem,7vh,5rem)] max-w-[40rem] text-center">
            <h2 className="bg-v2-ai-text bg-clip-text text-[1.75rem] leading-[1.3] font-bold tracking-[-0.02em] text-balance break-keep text-transparent sm:text-4xl">
              레이드 영상을
              <br />
              타임라인으로
            </h2>
            <form onSubmit={submit} className="mt-6">
              <div className="v2-chat-frame" data-answering={submitting} data-focused={focused}>
                <div className="v2-chat-glow" aria-hidden="true" />
                <div className="v2-chat-ring-frame">
                  <div className="v2-chat-ring" aria-hidden="true" />
                  <div className="v2-chat-composer-inner flex min-w-0 items-center gap-2">
                    <label htmlFor={inputId} className="sr-only">
                      유튜브 영상 주소
                    </label>
                    <LinkIcon className="size-5 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
                    <input
                      ref={inputRef}
                      id={inputId}
                      type="text"
                      inputMode="url"
                      autoComplete="off"
                      value={url}
                      placeholder="유튜브 영상 주소"
                      onChange={(event) => setUrl(event.currentTarget.value)}
                      onFocus={() => setFocused(true)}
                      onBlur={() => setFocused(false)}
                      className="min-w-0 flex-1 bg-transparent text-base leading-9 text-v2-fg outline-none placeholder:text-v2-fg-tertiary"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className={cn(
                        "inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-v2-ai-gradient px-4 text-sm font-semibold text-v2-on-media hover:opacity-90 disabled:cursor-default disabled:opacity-60 v2-interaction-transition",
                        v2FocusRing,
                      )}
                    >
                      추출하기
                    </button>
                  </div>
                </div>
              </div>
            </form>
            {inProgressPath ? (
              <div
                role={turnedDown ? "alert" : undefined}
                className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-left text-sm break-keep"
              >
                <p className={turnedDown ? "font-semibold text-v2-danger" : "text-v2-fg-secondary"}>
                  진행 중인 영상 추출이 끝나면 다음 영상을 추출할 수 있어요.
                </p>
                <Link
                  to={inProgressPath}
                  {...getV2LinkTransitionProps("forward")}
                  className={v2ButtonClassName({ size: "sm" })}
                >
                  추출 중인 영상 보기
                </Link>
              </div>
            ) : null}
            {submitError ? <Failure title={submitError} detail={null} /> : null}
            {!submitError && failure ? (
              <Failure {...extractionFailureText(failure)} onRetry={failure === "failed" ? onRetry : undefined} />
            ) : null}
          </div>
          <TimelineExtractionRecentList {...recent} />
        </div>
      </PageMain>
      <ChatAurora phase="start" />
    </V2Page>
  );
}
