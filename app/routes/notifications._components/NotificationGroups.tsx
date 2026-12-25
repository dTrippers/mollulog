import { LockClosedIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useId } from "react";
import { Select } from "~/components/v2/primitives/Select";
import { Switch } from "~/components/v2/primitives/Switch";
import type { DiscordNotificationSettingsInput } from "~/domain/discord-notifications";
import { cn } from "~/lib/utils";

type BooleanSettingKey = Exclude<keyof DiscordNotificationSettingsInput, "leadHours">;

type NotificationRow = { key: BooleanSettingKey; title: string; description: string };

const GAME_CONTENT_ROWS: readonly NotificationRow[] = [
  { key: "eventStartEnabled", title: "이벤트 시작", description: "새로운 이벤트 시작 알림" },
  { key: "eventEndEnabled", title: "이벤트 종료", description: "이벤트 플레이 종료 시점 알림" },
  {
    key: "rewardExchangeEndEnabled",
    title: "이벤트 보상 교환 종료",
    description: "상점, 미션 등 이벤트 보상 획득 종료 시점 알림",
  },
  { key: "recruitmentStartEnabled", title: "학생 모집 시작", description: "관심 학생의 모집 시작 시점 알림" },
  { key: "shopResetEnabled", title: "상점 초기화 알림", description: "매월 1일 상점 초기화 알림" },
  {
    key: "couponExpiryEnabled",
    title: "쿠폰 만료",
    description: "사용 완료로 기록하지 않은 쿠폰의 만료 시점 알림",
  },
];

const MOLLULOG_ROWS: readonly NotificationRow[] = [
  { key: "feedbackReplyEnabled", title: "제안/문의 답글", description: "제안/문의에 답변이 작성되면 알림" },
  { key: "eventOpinionReplyEnabled", title: "이벤트 의견 답글", description: "내 이벤트 의견에 답글이 작성되면 알림" },
];

const LEAD_HOUR_OPTIONS = Array.from({ length: 24 }, (_, index) => ({
  value: String(index + 1),
  label: `${index + 1}시간 전`,
}));

export const ENABLED_SETTING_KEYS: readonly BooleanSettingKey[] = [...GAME_CONTENT_ROWS, ...MOLLULOG_ROWS].map(
  (row) => row.key,
);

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
          <span id={reasonId} className="inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap text-v2-fg-secondary">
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
  const renderRow = (row: NotificationRow) =>
    available ? (
      <SwitchRow
        key={row.key}
        row={row}
        checked={settings[row.key]}
        onCheckedChange={(checked) => onChange({ ...settings, [row.key]: checked })}
      />
    ) : (
      <UnavailableRow key={row.key} row={row} />
    );

  return (
    <>
      <GroupCard title="게임 컨텐츠 알림" unavailableReason={unavailableReason}>
        {GAME_CONTENT_ROWS.map(renderRow)}
        <div className={cn("min-w-0", !available && "text-v2-fg-disabled")}>
          <p className={cn("text-sm font-medium", available ? "text-v2-fg" : "text-v2-fg-disabled")}>알림 시점</p>
          <p className={cn("mt-[3px] text-xs leading-normal", available ? "text-v2-fg-tertiary" : "text-v2-fg-disabled")}>
            알림은 기준 시점부터 수 분 정도 걸릴 수 있어요
          </p>
          {/* The group's fieldset disables this select, so it cannot be operated or focused. */}
          <div className={cn("mt-3", !available && "opacity-50")}>
            <Select
              label="알림 시점"
              value={String(settings.leadHours)}
              options={LEAD_HOUR_OPTIONS}
              onChange={(value) => onChange({ ...settings, leadHours: Number(value) })}
              className="w-full sm:max-w-60 [&>select]:w-full"
            />
          </div>
        </div>
      </GroupCard>
      <GroupCard title="몰루로그 알림" unavailableReason={unavailableReason}>
        {MOLLULOG_ROWS.map(renderRow)}
      </GroupCard>
    </>
  );
}
