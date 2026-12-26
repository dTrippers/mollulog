import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/data-connection/tier-face";

/** A tier as the connect screens show it: "★n" up to 5, then the exclusive weapon icon with its level. */
export function TierFace({ tier }: { tier: number }) {
  const text = messages[useSiteLanguage()];
  if (tier <= 5) {
    return (
      <span role="img" aria-label={text.stars({ tier })}>
        ★{tier}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={text.weapon({ level: tier - 5 })}>
      <img className="size-3 shrink-0" src="/icons/exclusive_weapon.png" alt="" aria-hidden="true" />
      <span aria-hidden="true">{tier - 5}</span>
    </span>
  );
}
