import { ClockIcon } from "@heroicons/react/24/outline";
import { raidTypeLocale } from "~/locales/ko";
import type { RaidType } from "~/models/content.d";

type RaidUnavailableStateProps = {
  raidType?: RaidType;
};

export default function RaidUnavailableState({ raidType }: RaidUnavailableStateProps) {
  return (
    <div className="flex w-full flex-col items-center justify-center gap-2 px-6 py-16 text-center">
      {raidType ? <ClockIcon className="size-8 text-v2-fg-tertiary" aria-hidden="true" /> : null}
      <p className="text-base font-semibold text-v2-fg">
        {raidType ? `${raidTypeLocale[raidType]} 정보를 준비 중이에요` : "정보를 준비 중이에요"}
      </p>
      <p className="text-sm text-v2-fg-secondary">정보가 준비된 콘텐츠를 선택해 확인해 보세요</p>
    </div>
  );
}
