import { LockClosedIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useId } from "react";
import { Select } from "~/components/v2/primitives/Select";
import { Switch } from "~/components/v2/primitives/Switch";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { DiscordNotificationSettingsInput } from "~/domain/discord-notifications";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/notifications/notification-groups";

type BooleanSettingKey = Exclude<keyof DiscordNotificationSettingsInput, "leadHours">;

type NotificationRow = { key: BooleanSettingKey; title: string; description: string };

const GAME_CONTENT_KEYS = [
  "eventStartEnabled",
  "eventEndEnabled",
  "rewardExchangeEndEnabled",
  "recruitmentStartEnabled",
  "shopResetEnabled",
  "couponExpiryEnabled",
] as const satisfies readonly BooleanSettingKey[];

const MOLLULOG_KEYS = [
  "feedbackReplyEnabled",
  "eventOpinionReplyEnabled",
] as const satisfies readonly BooleanSettingKey[];

const LEAD_HOURS = Array.from({ length: 24 }, (_, index) => index + 1);

export const ENABLED_SETTING_KEYS: readonly BooleanSettingKey[] = [...GAME_CONTENT_KEYS, ...MOLLULOG_KEYS];

// The 2.0 Switch row has its own text sizes. This wrapper only gives its name the medium weight and its description
// the line height of the approved screen, without changing the Switch for other screens.
const switchRowClassName =
  "[&_[id$='-label']]:font-medium [&_[id$='-description']]:mt-[3px] [&_[id$='-description']]:leading-normal";

function SwitchRow({
  row,
  checked,
  onCheckedChange,
}: {
  row: NotificationRow;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className={switchRowClassName}>
      <Switch
        id={`notification-${row.key}`}
        label={row.title}
        description={row.description}
        checked={checked}
        onCheckedChange={onCheckedChange}
      />
    </div>
  );
}

// Without an active connection the rows have nothing to switch, so they are text only.
function UnavailableRow({ row }: { row: NotificationRow }) {
  return (
    <div className="min-w-0">
      <p className="text-sm font-medium text-v2-fg-disabled">{row.title}</p>
      <p className="mt-[3px] text-xs leading-normal text-v2-fg-disabled">{row.description}</p>
    </div>
  );
}

function GroupCard({
  title,
  unavailableReason,
  children,
}: {
  title: string;
  // Set while the connection is not active: the words beside the lock.
  unavailableReason: string | null;
  children: ReactNode;
}) {
  const headingId = useId();
  const reasonId = useId();
  return (
    // A disabled fieldset is a group that assistive technology reads as unavailable, and it disables the lead time
    // select inside it. The words beside the lock describe it.
    <fieldset
      disabled={unavailableReason !== null}
      aria-labelledby={headingId}
      aria-describedby={unavailableReason ? reasonId : undefined}
      className="m-0 min-w-0 rounded-lg border-0 bg-v2-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id={headingId} className="text-base font-semibold text-v2-fg">
          {title}
        </h2>
        {unavailableReason ? (
          <span
            id={reasonId}
            className="inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap text-v2-fg-secondary"
          >
            <LockClosedIcon className="size-4 shrink-0" aria-hidden="true" />
            {unavailableReason}
          </span>
        ) : null}
      </div>
      <div className="mt-5 flex flex-col gap-5">{children}</div>
    </fieldset>
  );
}

export type NotificationGroupsProps = {
  settings: DiscordNotificationSettingsInput;
  // Null when the connection is active; otherwise the words beside the lock.
  unavailableReason: string | null;
  onChange: (next: DiscordNotificationSettingsInput) => void;
};

export function NotificationGroups({ settings, unavailableReason, onChange }: NotificationGroupsProps) {
  const available = unavailableReason === null;
  const text = messages[useSiteLanguage()];
  const renderRow = (key: BooleanSettingKey) => {
    const row: NotificationRow = { key, ...text.rows[key] };
    return available ? (
      <SwitchRow
        key={row.key}
        row={row}
        checked={settings[row.key]}
        onCheckedChange={(checked) => onChange({ ...settings, [row.key]: checked })}
      />
    ) : (
      <UnavailableRow key={row.key} row={row} />
    );
  };

  return (
    <>
      <GroupCard title={text.gameContent} unavailableReason={unavailableReason}>
        {GAME_CONTENT_KEYS.map(renderRow)}
        <div className={cn("min-w-0", !available && "text-v2-fg-disabled")}>
          <p className={cn("text-sm font-medium", available ? "text-v2-fg" : "text-v2-fg-disabled")}>{text.timing}</p>
          <p
            className={cn("mt-[3px] text-xs leading-normal", available ? "text-v2-fg-tertiary" : "text-v2-fg-disabled")}
          >
            {text.timingHint}
          </p>
          {/* The group's fieldset disables this select, so it cannot be operated or focused. */}
          <div className={cn("mt-3", !available && "opacity-50")}>
            <Select
              label={text.timing}
              value={String(settings.leadHours)}
              options={LEAD_HOURS.map((hours) => ({ value: String(hours), label: text.hoursBefore({ hours }) }))}
              onChange={(value) => onChange({ ...settings, leadHours: Number(value) })}
              className="w-full sm:max-w-60 [&>select]:w-full"
            />
          </div>
        </div>
      </GroupCard>
      <GroupCard title={text.mollulog} unavailableReason={unavailableReason}>
        {MOLLULOG_KEYS.map(renderRow)}
      </GroupCard>
    </>
  );
}
