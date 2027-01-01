import { Fragment } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  type CardGameConfig,
  type CardGameDisplay,
  buildStageRewardTable,
  cardGameResourceKey,
} from "~/domain/event-shop/card-game";
import { gameNameLang } from "~/domain/event-shop/game-name";
import { resourceCountLabel } from "~/domain/event-shop/utils";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { cardGameMessages } from "~/locales/event-shop-messages";
import { CardGameResourceThumb } from "./CardGameResource";
import { CardGameSection } from "./CardGameSection";

// S4: one table for stages 1-1 to 3-7 with the cumulative reward at each. The rewards that only change when a floor
// starts sit in one row of icons under that floor's first stage. The plan is not marked here.
export function CardGameStageTable({ config, display }: { config: CardGameConfig; display: CardGameDisplay }) {
  const language = useSiteLanguage();
  const t = cardGameMessages[language].stages;
  const fmt = (n: number) => n.toLocaleString(NUMBER_LOCALES[language]);
  const table = buildStageRewardTable(config, display);
  const columnCount = table.columns.length + 1;
  return (
    <CardGameSection title={t.title}>
      <p className="mb-0.5 text-xs text-v2-fg-tertiary">{t.note}</p>
      <table className="w-full table-fixed border-collapse tabular-nums">
        <thead>
          <tr>
            <th scope="col" className="w-[5.5rem]">
              <span className="sr-only">{t.stageHeader}</span>
            </th>
            {table.columns.map((resource) => (
              <th key={cardGameResourceKey(resource)} scope="col" className="px-px pb-1 font-normal">
                <span className="inline-flex">
                  <CardGameResourceThumb resource={resource} size="sm" />
                </span>
              </th>
            ))}
          </tr>
        </thead>
        {config.floors.map(({ floor }, floorIndex) => {
          const rows = table.rows.filter((row) => row.floor === floor);
          const bundle = table.bundles.find((item) => item.floor === floor);
          return (
            <tbody key={floor}>
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={columnCount}
                  id={`card-game-floor-${floor}`}
                  className={cn(
                    "px-2 pb-1.5 text-left text-sm font-bold text-v2-fg",
                    floorIndex === 0 ? "pt-1" : "border-t border-v2-divider pt-4",
                  )}
                >
                  {t.floor(floor)}
                </th>
              </tr>
              {rows.map((row) => (
                <Fragment key={row.progress}>
                  <tr>
                    <th scope="row" className="py-[5px] pr-px pl-2 text-left text-[0.78125rem] font-medium whitespace-nowrap text-v2-fg">
                      {floor}-{row.stage}
                    </th>
                    {row.values.map((value, index) => {
                      const resource = table.columns[index];
                      const previous = row.progress > 1 ? table.rows[row.progress - 2]?.values[index] : undefined;
                      const same = previous !== undefined && previous === value;
                      return (
                        <td
                          key={cardGameResourceKey(resource)}
                          title={`${resource.resourceName ?? ""} ${fmt(value)}${same ? ` (${t.same})` : ""}`}
                          lang={gameNameLang(resource.resourceName, language)}
                          className={cn(
                            "px-px py-[5px] text-center text-[0.78125rem]",
                            same ? "font-normal text-v2-fg-secondary" : "font-medium text-v2-fg",
                          )}
                        >
                          {value ? resourceCountLabel(value) : "–"}
                        </td>
                      );
                    })}
                  </tr>
                  {row.stage === 1 && bundle ? (
                    <tr>
                      <th
                        scope="row"
                        id={`card-game-bundle-${floor}`}
                        className="pt-[7px] pr-px pb-2 pl-2 text-left align-top text-[0.71875rem] font-normal text-v2-fg-tertiary"
                      >
                        {t.floorBundle(floor)}
                      </th>
                      <td
                        colSpan={table.columns.length}
                        headers={`card-game-floor-${floor} card-game-bundle-${floor}`}
                        className="px-px pt-0.5 pb-2"
                      >
                        <ul className="flex flex-wrap gap-1">
                          {bundle.rewards.map(({ resource, quantity }) => (
                            <li key={cardGameResourceKey(resource)}>
                              <CardGameResourceThumb
                                resource={resource}
                                quantity={quantity}
                                size="drop"
                                labelPlacement="inset"
                              />
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          );
        })}
      </table>
    </CardGameSection>
  );
}
