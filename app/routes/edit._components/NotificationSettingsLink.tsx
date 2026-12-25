import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { BellIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { SectionCard } from "~/components/primitives";
import type { DiscordConnectionStatus } from "~/db/postgres/schema";
import { discordConnectionStatusLabel } from "~/domain/discord-notification-view";

// The Discord notification connection lives on the notification settings screen; the profile screen only links there
// and shows where the connection stands.
export default function NotificationSettingsLink({ status }: { status: DiscordConnectionStatus | null }) {
  return (
    <SectionCard>
      <Link
        to="/notifications"
        className="flex items-center gap-3 rounded-md bg-background px-4 py-3 text-foreground transition-colors hover:bg-muted/60"
      >
        <BellIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">알림 설정</p>
          <p className="text-sm text-muted-foreground">{`Discord ${discordConnectionStatusLabel(status)}`}</p>
        </div>
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </SectionCard>
  );
}
