import { InformationCircleIcon } from "@heroicons/react/16/solid";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { CardGameEvaluation, CardGameResource, CardGameView } from "~/domain/event-shop/card-game";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { cardGameMessages } from "~/locales/event-shop-messages";
import { CardGameGoalAxis } from "./CardGameGoalAxis";
import { CardGameResourceThumb } from "./CardGameResource";
import { CardGameSection } from "./CardGameSection";

// The shop currency comparison: the shortfall in the danger color, `충분` in success. A calculation that is not ready
// or failed says so instead of showing 0 or `충분`, and so does a shop calculator that needs none of this currency
// (`required` 0): no goal is set, so nothing is reached.
export function CardGameShopStatus({
  short,
  required,
  unsettled = "pending",
}: {
  short: number | null;
  required: number | null;
  unsettled?: "pending" | "failed";
}) {
  const t = cardGameMessages[useSiteLanguage()].result;
  if (short == null) {
    return <span className="text-v2-fg-tertiary">{unsettled === "failed" ? t.shopFailed : t.shopPending}</span>;
  }
  if (required === 0) return <span className="text-v2-fg-tertiary">{t.shopNoGoal}</span>;
  return short === 0 ? (
    <span className="font-semibold text-v2-success">{t.enough}</span>
  ) : (
    <span className="font-semibold text-v2-danger">{t.short(short)}</span>
  );
}

// S3: what the plan costs and pays, and which goals it reaches.
export function CardGameResultPanel({
  view,
  evaluation,
  entryResource,
  shopLink,
  shopUnsettled,
}: {
  view: CardGameView;
  evaluation: CardGameEvaluation;
  entryResource: CardGameResource;
  shopLink: string;
  shopUnsettled?: "pending" | "failed";
}) {
  const language = useSiteLanguage();
  const t = cardGameMessages[language].result;
  const { shop } = view;
  return (
    <CardGameSection
      title={t.title}
      trailing={
        view.config.missions ? null : (
          <span className="inline-flex items-center gap-1 text-[0.8125rem] text-v2-fg-tertiary">
            <InformationCircleIcon className="size-3.5" aria-hidden="true" />
            {t.noMission}
          </span>
        )
      }
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <CardGameResourceThumb resource={entryResource} size="md" name={t.entryName} />
            <div>
              <div className="text-xl leading-tight font-bold tabular-nums">
                {evaluation.entry.quantity.toLocaleString(NUMBER_LOCALES[language])}
              </div>
              <div className="text-[0.8125rem] text-v2-fg-tertiary">{t.entryLabel}</div>
            </div>
          </div>
          {shop ? (
            <div className="flex min-w-0 items-center gap-2.5" title={t.shopTooltip(shop.required, shop.held)}>
              <CardGameResourceThumb resource={shop.currency} size="md" name={t.shopCurrency} />
              <div>
                <div className={cn("text-xl leading-tight font-bold tabular-nums")}>
                  <CardGameShopStatus
                    short={shopUnsettled ? null : evaluation.shopShort}
                    required={evaluation.shopRequired}
                    unsettled={shopUnsettled}
                  />
                </div>
                <div className="flex flex-wrap gap-x-1.5 text-[0.8125rem] text-v2-fg-tertiary">
                  {t.shopCurrency}
                  <Link to={shopLink} className="text-v2-link no-underline hover:underline">
                    {t.shopLink}
                  </Link>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div>
          <h3 className="mb-2.5 text-[0.8125rem] font-semibold text-v2-fg-secondary">{t.goalsTitle}</h3>
          <CardGameGoalAxis view={view} evaluation={evaluation} />
        </div>

        <div>
          <h3 className="mb-2.5 text-[0.8125rem] font-semibold text-v2-fg-secondary">{t.rewardsTitle}</h3>
          {evaluation.rewards.length === 0 && evaluation.growth.length === 0 ? (
            <p className="text-[0.8125rem] text-v2-fg-tertiary">{t.noRewards}</p>
          ) : (
            <>
              {evaluation.rewards.length > 0 ? (
                <ul className="flex flex-wrap gap-2.5">
                  {evaluation.rewards.map(({ resource, quantity }) => (
                    <li key={`${resource.resourceType}:${resource.resourceUid}`}>
                      <CardGameResourceThumb resource={resource} quantity={quantity} size="md" />
                    </li>
                  ))}
                </ul>
              ) : null}
              {evaluation.growth.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                  {evaluation.growth.map((group) => (
                    <ul key={group.map(({ resource }) => resource.resourceUid).join("-")} className="flex gap-1.5">
                      {group.map(({ resource, quantity }) => (
                        <li key={`${resource.resourceType}:${resource.resourceUid}`}>
                          <CardGameResourceThumb resource={resource} quantity={quantity} size="drop" />
                        </li>
                      ))}
                    </ul>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </CardGameSection>
  );
}
