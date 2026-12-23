import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { Switch } from "~/components/v2/primitives/Switch";
import type { EventFilterState } from "~/views/event-list-filter";

// Filter panel body. The count line belongs to the PanelSheet that hosts this body.
export function EventFilterPanel({
  filter,
  onFilterChange,
}: {
  filter: EventFilterState;
  onFilterChange: (filter: EventFilterState) => void;
}) {
  return (
    <div className="space-y-4">
      <Switch
        id="event-only-upcoming"
        label="다가오는 이벤트만 보기"
        checked={filter.onlyUpcoming}
        onCheckedChange={(onlyUpcoming) => onFilterChange({ ...filter, onlyUpcoming })}
      />
      <div className="space-y-2">
        <p className="text-xs font-semibold text-v2-fg-tertiary">이름으로 찾기</p>
        <SearchInput
          value={filter.search}
          aria-label="이름으로 찾기"
          placeholder="이벤트 이름"
          onChange={(search) => onFilterChange({ ...filter, search })}
        />
      </div>
    </div>
  );
}
