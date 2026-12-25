import { ArrowsPointingOutIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
import { Dialog } from "~/components/v2/primitives/Dialog";
import { IconButton } from "~/components/v2/primitives/IconButton";
import { useImageFailure } from "~/components/v2/primitives/use-image-failure";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { studentStandingImageUrl } from "~/models/assets";

const messages = defineMessages({
  ko: {
    expand: "일러스트 크게 보기",
    dialogTitle: (name: string) => `${name} 일러스트`,
    imageAlt: (name: string) => `${name} 스탠딩 일러스트`,
  },
  en: {
    expand: "View full illustration",
    dialogTitle: (name: string) => `${name} illustration`,
    imageAlt: (name: string) => `${name} standing illustration`,
  },
});

export type StudentStandingImage = ReturnType<typeof useStudentStandingImage>;

// One load state for the backdrop and its expand button: a failed illustration leaves out both, and the button waits for the
// illustration it opens, so it never opens an empty dialog.
export function useStudentStandingImage(uid: string | null) {
  const src = uid ? studentStandingImageUrl(uid) : null;
  return { src, ...useImageFailure(src) };
}

// The standing illustration beside the profile facts, cropped below the knees and fading toward the text and the panel below.
// It is decorative, so a failed image is simply left out.
export function StudentStandingBackdrop({ image, className }: { image: StudentStandingImage; className?: string }) {
  if (!image.src || image.failed) return null;
  return (
    <div aria-hidden="true" className={cn("pointer-events-none flex justify-center overflow-hidden mask-l-from-55% mask-b-from-75%", className)}>
      <img ref={image.ref} src={image.src} alt="" onError={image.onError} onLoad={image.onLoad} className="mt-2 h-[150%] w-auto max-w-none shrink-0" />
    </div>
  );
}

// Opens the whole illustration in a dialog sized to it, since some illustrations are portrait and others wide.
// The button floats over the backdrop on a faint surface, so the illustration shows through it.
export function StudentStandingExpandButton({ image, name, className }: { image: StudentStandingImage; name: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const t = messages[useSiteLanguage()];
  if (!image.src || !image.loaded) return null;
  return (
    <>
      <IconButton
        icon={ArrowsPointingOutIcon}
        label={t.expand}
        onClick={() => setOpen(true)}
        className={cn("bg-v2-surface/40 text-v2-fg-secondary backdrop-blur-sm hover:bg-v2-surface/70 hover:text-v2-fg", className)}
      />
      <Dialog open={open} title={t.dialogTitle(name)} onClose={() => setOpen(false)} size="fit" titleHidden>
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-md bg-v2-inset">
          <img src={image.src} alt={t.imageAlt(name)} className="max-h-[calc(100dvh-4.5rem)] w-auto max-w-[calc(100vw-4.5rem)] object-contain" />
        </div>
      </Dialog>
    </>
  );
}
