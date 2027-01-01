import { Transition } from "@headlessui/react";
import { CheckIcon, HeartIcon, MinusIcon, StarIcon, XMarkIcon } from "@heroicons/react/16/solid";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { AttributeBadge } from "~/components/primitives";
import { useStudentCardPopup } from "~/contexts/StudentCardPopupProvider";
import { useHaloMode } from "~/contexts/HaloModeContext";
import type { Attack, Defense } from "~/graphql/graphql";
import { cn } from "~/lib/utils";
import {
  attackTypeColor,
  attackTypeLocale,
  defenseTypeColor,
  defenseTypeLocale,
  roleColor,
  roleLocale,
} from "~/locales/ko";
import StudentPortrait from "~/components/primitives/StudentPortrait";
import type { Role } from "~/models/content.d";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { parseVisibleNames } from "~/models/student-name";

type StudentCardProps = {
  uid: string | null;
  name?: string | null;
  nameSize?: "small" | "normal";
  namePlacement?: "below" | "overlay";
  hideNameOnMobile?: boolean;

  tier?: number | null;
  level?: number | null;
  label?: ReactNode;
  labelPlacement?: "default" | "top-right";
  isAssist?: boolean;
  /** In-game form number of a student with several forms. */
  formIndex?: number;
  attackType?: Attack;
  defenseType?: Defense;
  role?: Role;

  favorited?: boolean;
  favoritedCount?: number;
  completed?: boolean;
  grayscale?: boolean;
  checked?: boolean;
  indeterminate?: boolean;
  selectionStyle?: "check" | "ring";
  hideName?: boolean;
  circular?: boolean;
  flush?: boolean;

  onSelect?: (id: string) => void;
  popups?: StudentCardPopupProps["popups"];
  popupId?: string | null;
};

const popupWidth = 288;
const popupEstimatedHeight = 220;
const popupMargin = 16;
const popupGap = 8;

type PopupPosition = {
  left: number;
  top: number;
};

function visibileTier(tier: number): [number, boolean] {
  if (tier <= 5) {
    return [tier, false];
  }
  return [tier - 5, true];
}

function getStudentCardAction({
  uid,
  onSelect,
  popupId,
  activePopupId,
  setActivePopupId,
}: {
  uid: string | null;
  onSelect?: (id: string) => void;
  popupId: string | null;
  activePopupId: string | null;
  setActivePopupId: (id: string | null) => void;
}) {
  if (!uid && (!popupId || onSelect)) {
    return undefined;
  }

  return () => {
    if (onSelect) {
      if (uid) {
        onSelect(uid);
      }
      return;
    }

    setActivePopupId(popupId === activePopupId ? null : popupId);
  };
}

function StudentCardFrame({
  interactive,
  pressed,
  onClick,
  children,
}: {
  interactive: boolean;
  pressed?: boolean | "mixed";
  onClick?: () => void;
  children: ReactNode;
}) {
  const className = interactive
    ? "block w-full [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105 transition text-left cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    : "";

  if (!interactive) {
    return <div>{children}</div>;
  }

  return (
    <button type="button" className={className} aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}

export default function StudentCard({
  uid,
  name,
  nameSize,
  namePlacement = "below",
  hideNameOnMobile = false,
  tier,
  level,
  label,
  labelPlacement = "default",
  isAssist,
  formIndex,
  attackType,
  defenseType,
  role,
  favorited,
  favoritedCount,
  completed,
  grayscale,
  checked,
  indeterminate,
  selectionStyle = "check",
  hideName,
  circular,
  flush = false,
  onSelect,
  popups,
  popupId = uid,
}: StudentCardProps) {
  const { activePopupId, setActivePopupId } = useStudentCardPopup();
  const { haloMode } = useHaloMode();
  const showPopup = popupId === activePopupId;
  const rootRef = useRef<HTMLDivElement>(null);
  const [canUsePopupPortal, setCanUsePopupPortal] = useState(false);
  const [usesMobilePopupLayout, setUsesMobilePopupLayout] = useState(false);
  const [popupPosition, setPopupPosition] = useState<PopupPosition | null>(null);
  const interactive = Boolean(onSelect ? uid : popups && popupId);
  const hasPopup = Boolean((uid || popupId) && name && popups && popups.length > 0);
  const handleCardClick = getStudentCardAction({
    uid,
    onSelect,
    popupId,
    activePopupId,
    setActivePopupId,
  });

  // Long lists render cards without popups, so only cards that can open one pay for the portal state and the media
  // query listener.
  useEffect(() => {
    if (!hasPopup) {
      return;
    }
    setCanUsePopupPortal(true);
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const updatePopupLayout = () => setUsesMobilePopupLayout(mediaQuery.matches);
    updatePopupLayout();
    mediaQuery.addEventListener("change", updatePopupLayout);

    return () => mediaQuery.removeEventListener("change", updatePopupLayout);
  }, [hasPopup]);

  useEffect(() => {
    if (!showPopup) {
      return;
    }

    const updatePopupPosition = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }
      if (rect.width === 0 || rect.height === 0) {
        setPopupPosition(null);
        return;
      }

      if (usesMobilePopupLayout) {
        setPopupPosition({ left: 0, top: 0 });
        return;
      }

      const maxLeft = Math.max(popupMargin, window.innerWidth - popupWidth - popupMargin);
      const bottomTop = rect.bottom + popupGap;
      const top =
        bottomTop + popupEstimatedHeight > window.innerHeight - popupMargin
          ? Math.max(popupMargin, rect.top - popupEstimatedHeight - popupGap)
          : bottomTop;
      setPopupPosition({
        left: Math.min(Math.max(rect.left, popupMargin), maxLeft),
        top,
      });
    };

    updatePopupPosition();
    window.addEventListener("resize", updatePopupPosition);
    window.addEventListener("scroll", updatePopupPosition, true);

    return () => {
      window.removeEventListener("resize", updatePopupPosition);
      window.removeEventListener("scroll", updatePopupPosition, true);
    };
  }, [showPopup, usesMobilePopupLayout]);

  const visibleNames = parseVisibleNames(name ?? "");
  const showName = Boolean(name && !hideName);
  const showsOverlayName = showName && namePlacement === "overlay";
  const showsTopRightLabel = Boolean(label && (showsOverlayName || labelPlacement === "top-right"));
  const selectionRingClass =
    selectionStyle === "ring"
      ? checked
        ? "ring-2 ring-inset ring-primary"
        : indeterminate
          ? "ring-2 ring-inset ring-primary/50"
          : ""
      : "";
  const showTier = typeof tier === "number" && tier > 0;
  const showsBottomBand =
    !showsOverlayName && Boolean(isAssist || (label && labelPlacement === "default") || (!label && showTier));
  const overlaySubName = visibleNames.length === 2 ? visibleNames[1] : "";
  const overlayMainName = visibleNames[0] ?? name;
  const cardAspectClassName = circular ? "aspect-square" : showsOverlayName ? "aspect-5/6" : "";
  const showPositionedPopup = showPopup && popupPosition !== null;
  const statusBadgeColorClass = completed
    ? "bg-green-600/90 text-white"
    : favorited === undefined || favorited === true
      ? "bg-red-500/90 text-white"
      : "bg-neutral-900/80 text-white";
  const popupStyle: CSSProperties | undefined = usesMobilePopupLayout
    ? undefined
    : {
        left: popupPosition?.left,
        top: popupPosition?.top,
        maxHeight: "calc(100vh - 2rem)",
      };
  const pressed = onSelect ? (indeterminate && !checked ? "mixed" : checked) : undefined;
  const popup = hasPopup && name && popups && (
    <Transition
      show={showPositionedPopup}
      as="div"
      enter="transition duration-200 ease-out"
      enterFrom="opacity-0 scale-95"
      enterTo="scale-100"
      leave="transition duration-100 ease-in"
      leaveFrom="scale-100"
      leaveTo="opacity-0 scale-95"
      className={`fixed left-0 bottom-4 w-full min-w-72 overflow-y-auto whitespace-nowrap z-layer-modal md:bottom-auto md:w-auto ${
        !usesMobilePopupLayout && !popupPosition ? "md:invisible" : ""
      }`}
      style={popupStyle}
    >
      <StudentCardPopup
        student={{ uid, name, attackType, defenseType, role }}
        popups={popups}
        onClose={() => setActivePopupId(null)}
      />
    </Transition>
  );

  return (
    <div ref={rootRef} className="relative">
      <StudentCardFrame interactive={interactive} pressed={pressed} onClick={handleCardClick}>
        <div className={flush ? "" : "my-1"}>
          <div className="relative">
            <div
              className={`relative ${circular ? "rounded-full" : "rounded-lg"} overflow-hidden ${cardAspectClassName} ${selectionRingClass}`}
            >
              <StudentPortrait
                uid={uid}
                alt={name ?? undefined}
                className={cn(
                  "w-full h-full object-cover",
                  grayscale && "grayscale opacity-75",
                  !haloMode && "transition",
                )}
                haloAboveBand
                haloScale={circular ? "80%" : "72%"}
              />
              <div className="absolute top-0.5 right-0.5 flex items-start gap-0.5">
                <div className="flex shrink-0 origin-top-right scale-80 flex-col items-end gap-0.5 text-xs font-bold">
                  {level && <span className="px-1.5 bg-neutral-900/90 rounded-lg text-neutral-100">Lv. {level}</span>}
                  {showsTopRightLabel && (
                    <span className="whitespace-nowrap rounded-md bg-black/70 px-1.5 py-0.5 leading-tight text-white backdrop-blur-sm">
                      {label}
                    </span>
                  )}
                  {showsOverlayName && !label && showTier && (
                    <span
                      className={`inline-flex items-center gap-0.5 px-1.5 rounded-md bg-black/70 backdrop-blur-sm leading-tight ${visibileTier(tier)[1] ? "text-teal-300" : "text-yellow-300"}`}
                    >
                      {tier <= 5 ? (
                        <StarIcon className="size-3 shrink-0" />
                      ) : (
                        <img className="size-3.5 shrink-0" src="/icons/exclusive_weapon.png" alt="고유 장비" />
                      )}
                      <span>{visibileTier(tier)[0]}</span>
                    </span>
                  )}
                </div>

                {(favoritedCount || favorited || completed) && (
                  <div className={`flex shrink-0 items-center rounded-lg px-1 transition ${statusBadgeColorClass}`}>
                    {completed ? <CheckIcon className="size-3.5" /> : <HeartIcon className="size-3.5" />}
                    {favoritedCount && <span className="text-xs font-bold">{favoritedCount}</span>}
                  </div>
                )}
              </div>

              {showsOverlayName && isAssist && (
                <div className="absolute top-0.5 left-0.5 px-1 md:px-1.5 rounded-md text-xs font-bold bg-linear-to-br from-cyan-300 to-sky-500 dark:from-cyan-400 dark:to-sky-600 text-white text-center">
                  A
                </div>
              )}

              {selectionStyle === "check" && checked && (
                <div className="absolute top-0.5 right-0.5 w-3/10 aspect-square text-white border rounded-full flex items-center justify-center bg-blue-500/90">
                  <CheckIcon className="w-full p-0.5" />
                </div>
              )}

              {selectionStyle === "check" && !checked && indeterminate && (
                <div className="absolute top-0.5 right-0.5 flex aspect-square w-3/10 items-center justify-center rounded-full border bg-blue-500/90 text-white">
                  <MinusIcon className="w-full p-0.5" />
                </div>
              )}

              {showsOverlayName ? (
                <div
                  className={cn(
                    "absolute inset-0 flex flex-col justify-end bg-linear-15 from-black/60 from-10% via-transparent via-50% to-transparent px-1 pb-0.5 text-left md:px-1.5 md:pb-1 dark:from-black/80",
                    hideNameOnMobile && "hidden sm:flex",
                  )}
                >
                  <p
                    className={`whitespace-nowrap font-bold scale-75 origin-left leading-none tracking-tighter text-white ${nameSize === "small" ? "text-[10px]" : "text-xs"}`}
                  >
                    {overlaySubName}
                  </p>
                  <p
                    className={`${nameSize === "small" ? "text-[10px]" : "text-xs"} font-bold leading-tight tracking-tighter text-white line-clamp-1`}
                  >
                    {overlayMainName ? <ForeignText>{overlayMainName}</ForeignText> : null}
                  </p>
                </div>
              ) : showsBottomBand ? (
                <div className="absolute bottom-0 w-full flex justify-center text-xs font-bold bg-black/90">
                  {isAssist && (
                    <div className="px-1 md:px-1.5 text-xs font-bold bg-linear-to-br from-cyan-300 to-sky-500 dark:from-cyan-400 dark:to-sky-600 text-white text-center">
                      A
                    </div>
                  )}
                  {labelPlacement === "default" && label}
                  {!label && showTier && (
                    <div
                      className={`flex-grow flex justify-center items-center ${visibileTier(tier)[1] ? "text-teal-300" : "text-yellow-300"}`}
                    >
                      {tier <= 5 ? (
                        <StarIcon className="size-3.5 mr-0.5 inline-block" />
                      ) : (
                        <img
                          className="w-4 h-4 mr-0.5 inline-block"
                          src="/icons/exclusive_weapon.png"
                          alt="고유 장비"
                        />
                      )}
                      <span>{visibileTier(tier)[0]}</span>
                    </div>
                  )}
                </div>
              ) : null}

              {formIndex !== undefined && (
                <span
                  role="img"
                  aria-label={`폼 ${formIndex}`}
                  title={`폼 ${formIndex}`}
                  className={cn(
                    "pointer-events-none absolute right-0.5 flex size-3 items-center justify-center rounded-xs bg-white text-[10px] leading-none font-bold tabular-nums text-neutral-900 shadow-sm ring-1 ring-black/10",
                    showsBottomBand ? "bottom-[18px]" : "bottom-0.5",
                  )}
                >
                  {formIndex}
                </span>
              )}
            </div>
            {showName && namePlacement === "below" && (
              <div
                className={cn("mt-1 text-center leading-tight tracking-tighter", hideNameOnMobile && "hidden sm:block")}
              >
                <p className={nameSize === "small" ? "text-xs" : "text-sm"}>{visibleNames[0]}</p>
                {visibleNames.length === 2 && <p className="text-xs">{visibleNames[1]}</p>}
              </div>
            )}
          </div>
        </div>
      </StudentCardFrame>

      {canUsePopupPortal && popup ? createPortal(popup, document.body) : popup}
    </div>
  );
}

type StudentCardPopupProps = {
  student: {
    uid: string | null;
    name: string;
    attackType?: Attack;
    defenseType?: Defense;
    role?: Role;
  };
  popups: {
    Icon?: React.ElementType;
    iconClassName?: string;
    text?: string;
    children?: ReactNode;
    link?: string;
    onClick?: () => void;
  }[];
  onClose: () => void;
};

export function StudentCardPopup({ student, popups, onClose }: StudentCardPopupProps) {
  const { name, attackType, defenseType, role } = student;

  return (
    <div className="popover-surface relative m-4 p-2 text-sm leading-normal md:m-0">
      <div className="px-2 pt-2 pb-3">
        <p className="pr-8 text-sm font-semibold">{name}</p>
        {attackType && defenseType && role && (
          <div className="mt-2 flex flex-wrap gap-1 text-xs">
            <AttributeBadge text={attackTypeLocale[attackType]} color={attackTypeColor[attackType]} />
            <AttributeBadge text={defenseTypeLocale[defenseType]} color={defenseTypeColor[defenseType]} />
            <AttributeBadge text={roleLocale[role]} color={roleColor[role]} />
          </div>
        )}
        <button
          type="button"
          className="absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
          onClick={onClose}
          aria-label="학생 카드 팝업 닫기"
        >
          <XMarkIcon className="size-4" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-0.5">
        {popups.map((popup, index) => {
          const itemClassName =
            "flex min-h-10 w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm font-normal transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/30";

          const content = (
            <>
              {popup.Icon && (
                <popup.Icon
                  className={cn("size-4 shrink-0", popup.iconClassName ?? "text-muted-foreground")}
                  aria-hidden="true"
                />
              )}
              {popup.text && <span>{popup.text}</span>}
              {popup.children}
            </>
          );

          const key = `${popup.text ?? popup.link ?? `popup-${index}`}`;
          if (popup.link?.startsWith("/")) {
            return (
              <Link key={key} to={popup.link} className={itemClassName} onClick={onClose}>
                {content}
              </Link>
            );
          }
          if (popup.link) {
            return (
              <a
                key={key}
                href={popup.link}
                target="_blank"
                rel="noopener noreferrer"
                className={itemClassName}
                onClick={onClose}
              >
                {content}
              </a>
            );
          }
          return (
            <button
              key={key}
              type="button"
              className={itemClassName}
              onClick={() => {
                popup.onClick?.();
                onClose();
              }}
            >
              {content}
            </button>
          );
        })}
      </div>
    </div>
  );
}
