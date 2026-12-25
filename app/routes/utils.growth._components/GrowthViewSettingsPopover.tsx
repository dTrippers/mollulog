import { AdjustmentsHorizontalIcon } from "@heroicons/react/16/solid";
import { useId, useRef, useState } from "react";
import { Button } from "~/components/v2/primitives/Button";
import { Popover } from "~/components/v2/primitives/Popover";
import { Select, type SelectOption } from "~/components/v2/primitives/Select";
import { Switch } from "~/components/v2/primitives/Switch";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { GrowthSortOrder } from "~/domain/growth-planner";
import { messages } from "~/messages/growth-planner/growth-view-settings-popover";

const SORT_OPTION_MESSAGES = [
  ["planner-newest", "plannerNewest"],
  ["planner-oldest", "plannerOldest"],
  ["student-newest", "studentNewest"],
  ["student-oldest", "studentOldest"],
  ["name", "name"],
  ["manual", "manual"],
] as const;

export default function GrowthViewSettingsPopover({
  studentCount,
  sortOrder,
  showNumberInputShortcuts,
  onSortOrderChange,
  onShowNumberInputShortcutsChange,
}: {
  studentCount: number;
  sortOrder: GrowthSortOrder;
  showNumberInputShortcuts: boolean;
  onSortOrderChange: (sortOrder: GrowthSortOrder) => void;
  onShowNumberInputShortcutsChange: (show: boolean) => void;
}) {
  const t = messages[useSiteLanguage()];
  const sortOptions: SelectOption<GrowthSortOrder>[] = SORT_OPTION_MESSAGES.map(([value, key]) => ({
    value,
    label: t[key],
  }));
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const switchId = useId();

  return (
    <>
      <Button
        ref={triggerRef}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <AdjustmentsHorizontalIcon className="size-4" aria-hidden="true" />
        {t.trigger}
      </Button>
      <Popover
        open={open}
        label={t.trigger}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
        className="w-[min(18rem,calc(100vw-2rem))] p-3"
      >
        <section>
          <h2 className="text-xs font-semibold text-v2-fg-secondary">{t.sort}</h2>
          {studentCount > 1 ? (
            <Select
              label={t.sort}
              value={sortOrder}
              options={sortOptions}
              onChange={onSortOrderChange}
              className="mt-2 w-full [&_select]:w-full"
            />
          ) : (
            <p className="mt-2 text-sm text-v2-fg-secondary">{t.needsTwo}</p>
          )}
        </section>
        <section className="mt-4">
          <h2 className="text-xs font-semibold text-v2-fg-secondary">{t.view}</h2>
          <div className="mt-1">
            <Switch
              id={switchId}
              size="sm"
              label={t.shortcuts}
              checked={showNumberInputShortcuts}
              onCheckedChange={onShowNumberInputShortcutsChange}
            />
          </div>
        </section>
      </Popover>
    </>
  );
}
