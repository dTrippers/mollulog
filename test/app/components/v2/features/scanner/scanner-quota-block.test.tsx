/**
 * @jest-environment jsdom
 */
import { describe, expect, it } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { ScannerQuota, ScannerQuotaMeter } from "~/components/v2/features/scanner/ScannerQuota";

describe("scanner quota block", () => {
  it("names the remaining recognition quota, which screen-share captures use too", () => {
    render(
      <ScannerQuota>
        <ScannerQuotaMeter subject="이미지" state={{ kind: "normal", remaining: 150, limit: 200 }} />
        <ScannerQuotaMeter subject="영상" state={{ kind: "low", remaining: 1, limit: 5 }} />
      </ScannerQuota>,
    );

    expect(screen.getByRole("region", { name: "남은 인식 한도 (최근 7일)" })).not.toBeNull();
    expect(screen.getByText("남은 인식 한도 (최근 7일)")).not.toBeNull();
    expect(screen.getByLabelText("남은 이미지 한도, 150 / 200장")).not.toBeNull();
    expect(screen.getByLabelText("남은 영상 한도, 1 / 5개")).not.toBeNull();
    expect(screen.queryByText(/업로드/)).toBeNull();
  });
});
