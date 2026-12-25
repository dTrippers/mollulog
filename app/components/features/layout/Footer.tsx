import { ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";
import { FaXTwitter } from "react-icons/fa6";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";

const messages = defineMessages({
  ko: {
    logo: { bold: "몰루", rest: "로그" },
    rights: "게임 <블루 아카이브>의 에셋 및 콘텐츠의 권리는 넥슨, 넥슨게임즈 및 Yostar에 있습니다.",
    unofficial: "몰루로그는 <블루 아카이브>의 비공식 팬 사이트이며 컨텐츠를 상업적으로 이용하지 않습니다.",
    terms: "서비스 이용 약관",
    privacy: "개인정보처리방침",
  },
  en: {
    logo: { bold: "Mollu", rest: "Log" },
    rights: "All rights to the assets and content of Blue Archive belong to Nexon, Nexon Games and Yostar.",
    unofficial: "MolluLog is an unofficial Blue Archive fan site and does not use the content commercially.",
    terms: "Terms of Service",
    privacy: "Privacy Policy",
  },
});

export default function Footer() {
  const t = messages[useSiteLanguage()];
  return (
    <div className="mt-16 pt-16 pb-[var(--mobile-page-bottom-padding)] lg:pb-16">
      <p className="font-ingame text-lg">
        <span className="font-bold">{t.logo.bold}</span>
        {t.logo.rest}
      </p>

      <p className="my-2 text-sm text-muted-foreground">
        {t.rights}
        <br />
        {t.unofficial}
      </p>

      <p className="mt-2 mb-4 text-xs text-muted-foreground">© 2026 Dimension Trippers. All rights reserved.</p>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
        <Link to="/terms" className="transition-colors hover:text-foreground">
          {t.terms}
        </Link>
        <Link to="/privacy" className="transition-colors hover:text-foreground">
          {t.privacy}
        </Link>
        <a
          href="https://github.com/dtrippers/mollulog"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-0.5 transition-colors hover:text-foreground"
        >
          <ArrowTopRightOnSquareIcon className="size-3" />
          <span>GitHub</span>
        </a>
        <a
          href="https://x.com/mollulog"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
        >
          <FaXTwitter className="size-3" aria-hidden="true" />
          <span>Twitter (X)</span>
        </a>
      </div>
    </div>
  );
}
