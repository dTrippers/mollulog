import { QueueListIcon } from "@heroicons/react/16/solid";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import type { Party } from "~/models/party";
import PartyView, { type PartyViewRaid, type PartyViewStudent } from "./PartyView";

// The parties a Sensei registered with the retired party editor. Nothing can be edited here.
export function UserPartiesScreen({
  username,
  parties,
  students,
  raids,
}: {
  username: string;
  parties: Party[];
  students: PartyViewStudent[];
  raids: PartyViewRaid[];
}) {
  return (
    <V2Page width="wide">
      <PageHeader
        back={{ title: "공략/택틱 영상", to: "/timelines" }}
        title="이전 편성·공략"
        description={`@${username} 선생님이 이전 방식으로 등록한 편성과 공략이에요`}
      />
      <PageMain>
        <div className="flex flex-col gap-v2-group-gap">
          <StatusNotice tone="warning" boxed Icon={QueueListIcon} className="max-w-3xl">
            <p className="font-semibold">공략/타임라인 작성 기능이 추가됐어요</p>
            <p className="text-v2-fg-secondary">
              기존 페이지에서는 더 이상 작성할 수 없어요. 새로운 공략/타임라인 기능을 이용해 주세요.
            </p>
          </StatusNotice>

          {parties.length === 0 ? (
            <p role="status" className="py-16 text-center text-sm text-v2-fg">
              아직 등록한 공략 정보가 없어요
            </p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] items-start gap-v2-group-gap">
              {parties.map((party) => (
                <PartyView key={party.uid} party={party} students={students} raids={raids} />
              ))}
            </div>
          )}
        </div>
      </PageMain>
    </V2Page>
  );
}
