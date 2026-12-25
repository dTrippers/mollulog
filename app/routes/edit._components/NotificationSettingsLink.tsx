import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { BellIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { SectionCard } from "~/components/primitives";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { DiscordConnectionStatus } from "~/db/postgres/schema";
import { discordConnectionStatusLabel } from "~/domain/discord-notification-view";
import { defineMessages } from "~/lib/messages";

const messages = defineMessages({
  ko: { title: "알림 설정", status: (status: string) => `Discord ${status}` },
  en: { title: "Notification Settings", status: (status: string) => `Discord: ${status}` },
});

// The Discord notification connection lives on the notification settings screen; the profile screen only links there
// and shows where the connection stands.
export default function NotificationSettingsLink({ status }: { status: DiscordConnectionStatus | null }) {
  const language = useSiteLanguage();
  const text = messages[language];
  return (
    <SectionCard>
      <Link
        to="/notifications"
        className="flex items-center gap-3 rounded-md bg-background px-4 py-3 text-foreground transition-colors hover:bg-muted/60"
      >
        <BellIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{text.title}</p>
          <p className="text-sm text-muted-foreground">{text.status(discordConnectionStatusLabel(status, language))}</p>
        </div>
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </SectionCard>
  );
}
