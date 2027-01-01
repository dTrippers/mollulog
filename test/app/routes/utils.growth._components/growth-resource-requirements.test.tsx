/** @jest-environment jsdom */

import "../../components/v2/layout/layout-test-polyfills";
import { afterEach, expect, it } from "@jest/globals";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { emptyWeaponExpByBonusFamily } from "~/domain/growth-material-exp";
import { GrowthResourceRequirements } from "~/routes/utils.growth._components/GrowthResourceRequirements";

afterEach(cleanup);

const requirements = {
  items: [],
  characterExp: 0,
  equipmentExp: 0,
  weaponExp: emptyWeaponExpByBonusFamily(),
  credit: 0,
  skillUnavailable: true,
};

it("distinguishes missing skill costs from a completed goal", () => {
  const props = { studentName: "하루나", calculating: false };
  const { rerender } = render(<GrowthResourceRequirements {...props} requirements={requirements} />);
  expect(screen.queryByText("필요한 재화가 없어요")).toBeNull();
  expect(screen.getByText("필요 재화를 계산하지 못했어요")).toBeTruthy();
  rerender(<GrowthResourceRequirements {...props} requirements={{ ...requirements, skillUnavailable: false }} />);
  expect(screen.getByText("필요한 재화가 없어요")).toBeTruthy();
});

it("keeps known costs accessible when some skill costs are missing", () => {
  render(
    <GrowthResourceRequirements studentName="하루나" calculating={false} requirements={{ ...requirements, credit: 100 }} />,
  );
  expect(screen.getByText("(필요량 일부 계산 못함)")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "하루나 필요 재화 펼치기" }));
  expect(screen.getByText("100")).toBeTruthy();
});
