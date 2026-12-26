import {
  ChevronUpIcon,
  ClockIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  ListBulletIcon,
} from "@heroicons/react/16/solid";
import { MobileActionBar, useV2Page } from "~/components/v2/layout";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { EventShopPlanContext } from "~/lib/event-shop/plan-context";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/event-shop/shop-mobile-result-bar";
import { messages as resultMessages } from "~/messages/event-shop/shop-result-panel";
import { resourceShortfalls, resultSlotState, stageRunRows } from "./shop/shop-model";
import { formatCount, NamedText, Pill } from "./shop/shop-ui";

// Stacked layouts float the result summary above the bottom navigation. Tapping it opens the result sheet; the event
// selector beside it opens the "events" sheet when another event's shop is available.
export function ShopMobileResultBar({
  plan,
  eventPicker = false,
}: {
  plan: EventShopPlanContext;
  eventPicker?: boolean;
}) {
  const { stacked, openSheet, sheetPanelId } = useV2Page();
  const language = useSiteLanguage();
  if (!stacked) return null;
  const t = messages[language];
  const slot = resultSlotState(plan, language);
  const recalculating = slot.kind === "ready" && plan.isCalculating;
  const ap = plan.stageCalculations.totalApWithExtras;
  const shortfalls = resourceShortfalls(plan);
  const short = plan.collectableResources.filter(({ uid }) => shortfalls[uid]);
  const stageCount = stageRunRows(plan).length;

  return (
    <MobileActionBar
      panels={
        eventPicker ? [{ panelId: "events", title: t.selectEvent, shortTitle: t.event, Icon: ListBulletIcon }] : []
      }
      leading={
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={sheetPanelId === "result"}
          aria-label={t.openResult}
          aria-description={
            slot.kind === "ready" && short.length === 0 && plan.collectableResources.length > 0 ? t.allEnough : undefined
          }
          onClick={() => openSheet("result")}
          className={cn(
            "flex w-full items-center gap-3 rounded-[14px] bg-v2-popover-surface px-3.5 py-3 text-left shadow-lg backdrop-blur-md",
            v2FocusRing,
          )}
        >
          <span className="min-w-0 grow">
            {slot.kind === "ready" ? (
              <>
                <span className={cn("flex min-w-0 items-center gap-2", recalculating && "opacity-50")}>
                  <span
                    className={cn(
                      "text-lg leading-[1.2] font-bold tabular-nums",
                      ap > 0 ? "text-v2-ap" : "text-v2-fg-tertiary",
                    )}
                  >
                    {formatCount(ap)}
                  </span>
                  {short.length === 1 ? (
                    <Pill tone="danger" className="min-w-0">
                      <span className="truncate">
                        <NamedText
                          text={t.short({ name: short[0]?.name ?? "", amount: shortfalls[short[0]?.uid ?? ""] ?? 0 })}
                          name={short[0]?.name}
                        />
                      </span>
                    </Pill>
                  ) : short.length > 1 ? (
                    <Pill tone="danger">{t.shortCurrencies({ count: short.length })}</Pill>
                  ) : plan.collectableResources.length > 0 ? (
                    <span className={cn("flex", language === "en" && "@container/coverage min-w-0 grow")}>
                      <Pill tone="success">
                        <span className="hidden @max-[9rem]/coverage:inline">{resultMessages[language].enough}</span>
                        <span className="@max-[9rem]/coverage:hidden">{t.allEnough}</span>
                      </Pill>
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-xs text-v2-fg-tertiary">
                  {recalculating ? t.calculating : t.requiredAp({ stages: stageCount })}
                </span>
              </>
            ) : slot.kind === "empty" ? (
              <>
                <span className="block text-lg leading-[1.2] font-bold text-v2-fg-tertiary">—</span>
                <span className="mt-0.5 block text-xs text-v2-fg-tertiary">{t.chooseItems}</span>
              </>
            ) : slot.kind === "blocked" ? (
              <span className="flex items-center gap-1.5 text-sm text-v2-warning">
                <ExclamationTriangleIcon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{slot.text}</span>
              </span>
            ) : slot.kind === "waiting" ? (
              <span className="flex items-center gap-1.5 text-sm text-v2-fg-secondary">
                <ClockIcon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{slot.text}</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-sm font-medium text-v2-danger">
                <ExclamationCircleIcon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{slot.text}</span>
              </span>
            )}
          </span>
          <ChevronUpIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
        </button>
      }
    />
  );
}
