import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages as commentMessages } from "~/messages/comments/comment";
import { Switch } from "../../primitives/Switch";

// The saved opinion setting as the filter panel shows it. The route owns the save (see
// app/routes/futures._components/recruitment-opinion-setting.ts), so a save survives the panel moving between the aside
// and the stacked sheet.
export type RecruitmentOpinionSettingView = {
  // The value the switch shows: the requested value while a save is in flight, otherwise the last saved value.
  value: boolean;
  saving: boolean;
  saved: boolean;
  error: string | null;
  toggle: (next: boolean) => void;
};

// 모집 결과 숨기기 switch for the filter panel.
export function RecruitmentOpinionToggle({ id, setting }: { id: string; setting: RecruitmentOpinionSettingView }) {
  const language = useSiteLanguage();
  const t = commentMessages[language];
  return (
    <div className="space-y-1">
      <Switch
        id={id}
        label={t.hideResults}
        description={t.hideResultsDescription}
        checked={setting.value}
        disabled={setting.saving}
        onCheckedChange={setting.toggle}
      />
      {setting.saving ? (
        <p role="status" aria-live="polite" className="text-xs text-v2-fg-tertiary">
          {t.saving}
        </p>
      ) : null}
      {!setting.saving && setting.saved ? (
        <p role="status" aria-live="polite" className="text-xs text-v2-success">
          {t.saved}
        </p>
      ) : null}
      {setting.error ? (
        <p role="alert" className="text-xs text-v2-danger">
          {/* The server writes its reason in Korean. */}
          {language === "ko" ? setting.error : t.saveFailed}
        </p>
      ) : null}
    </div>
  );
}
