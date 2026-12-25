import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { Switch } from "~/components/v2/primitives/Switch";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import type { EventFilterState } from "~/views/event-list-filter";

const messages = defineMessages({
  ko: {
    onlyUpcoming: "다가오는 이벤트만 보기",
    searchHeading: "이름으로 찾기",
    searchLabel: "이름으로 찾기",
    searchPlaceholder: "이벤트 이름",
  },
  en: {
    onlyUpcoming: "Upcoming Events Only",
    searchHeading: "Search by Name",
    searchLabel: "Search by name",
    searchPlaceholder: "Event name",
  },
});

// Filter panel body. The count line belongs to the PanelSheet that hosts this body.
export function EventFilterPanel({
  filter,
  onFilterChange,
}: {
  filter: EventFilterState;
  onFilterChange: (filter: EventFilterState) => void;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <div className="space-y-4">
      <Switch
        id="event-only-upcoming"
        label={t.onlyUpcoming}
        checked={filter.onlyUpcoming}
        onCheckedChange={(onlyUpcoming) => onFilterChange({ ...filter, onlyUpcoming })}
      />
      <div className="space-y-2">
        <p className="text-xs font-semibold text-v2-fg-tertiary">{t.searchHeading}</p>
        <SearchInput
          value={filter.search}
          aria-label={t.searchLabel}
          placeholder={t.searchPlaceholder}
          onChange={(search) => onFilterChange({ ...filter, search })}
        />
      </div>
    </div>
  );
}
