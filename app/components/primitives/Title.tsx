import { ChevronLeftIcon } from "@heroicons/react/24/solid";
import { Link } from "react-router";
import { UntranslatedPageNotice } from "~/components/v2/layout/UntranslatedPageNotice";
import { PageTitleText } from "~/components/v2/layout/untranslated-page-title";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";

const messages = defineMessages({ ko: { back: "상위 페이지로 이동" }, en: { back: "Go back" } });

type TitleProps = {
  text: string;
  description?: string;
  className?: string;
  parentPath?: string;
};

export default function Title({ text, description, className, parentPath }: TitleProps) {
  const message = messages[useSiteLanguage()];
  return (
    <header className={cn("py-6", className)}>
      <div className="flex items-center gap-2">
        {parentPath && (
          <Link
            to={parentPath}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label={message.back}
          >
            <ChevronLeftIcon className="size-7" strokeWidth={2} />
          </Link>
        )}
        <h1 className="text-2xl font-bold text-foreground md:text-3xl">
          <PageTitleText>{text}</PageTitleText>
        </h1>
      </div>
      {description ? <p className="mt-2 text-sm text-muted-foreground">{description}</p> : null}
      <UntranslatedPageNotice placement="title" className="mt-3" />
    </header>
  );
}
