import { copyTextToClipboard } from "~/lib/clipboard.client";

// `shared`: the share sheet completed. `cancelled`: the person closed it, or no share target was picked, so nothing
// else happens. `copied` and `copy_failed`: there was no share sheet, or it failed, so the link was copied instead.
export type PageShareResult = "shared" | "cancelled" | "copied" | "copy_failed";

function isAbortError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && error.name === "AbortError";
}

export async function sharePage({ title, url }: { title: string; url: string }): Promise<PageShareResult> {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title, url });
      return "shared";
    } catch (error) {
      if (isAbortError(error)) {
        return "cancelled";
      }
    }
  }

  try {
    await copyTextToClipboard(url);
    return "copied";
  } catch {
    return "copy_failed";
  }
}
