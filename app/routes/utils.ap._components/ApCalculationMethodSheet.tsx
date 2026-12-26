import { BottomSheet } from "~/components/primitives";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/ap-planner/ap-calculation-method-sheet";

export default function ApCalculationMethodSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = messages[useSiteLanguage()];
  if (!open) return null;
  const methodGroups = [
    { title: t.baseTitle, items: [t.baseRegen, t.baseCafe, t.baseDaily] },
    { title: t.optionalTitle, items: [t.optionalPyroxene, t.optionalTactical, t.optionalPackage] },
    { title: t.stockpileTitle, items: [t.stockpile] },
  ];
  return (
    <BottomSheet title={t.title} fitContent onClose={onClose}>
      <div className="space-y-5 break-keep pb-4 text-sm">
        {methodGroups.map((group) => (
          <section key={group.title} className="space-y-1">
            <h3 className="font-semibold text-foreground">{group.title}</h3>
            <ul className="space-y-1 text-muted-foreground">
              {group.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </BottomSheet>
  );
}
