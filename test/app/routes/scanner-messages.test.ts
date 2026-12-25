import { describe, expect, it } from "@jest/globals";
import {
  getScannerJobStatusLabel,
  getScannerNewUploadConfirmation,
  getScannerTerminalJobDescription,
  getScannerTerminalJobTitle,
  getScannerUnavailableResultMessage,
  scannerMessages,
} from "~/routes/scanner._components/scanner-messages";
import { meta } from "~/routes/scanner.resource";

describe("shared scanner terminal messages", () => {
  it("keeps status and job-kind copy explicit without exposing internal identifiers", () => {
    expect(getScannerTerminalJobTitle("cancelled", "item_inventory_images_v1")).toBe("삭제한 인식 결과예요");
    expect(getScannerTerminalJobTitle("expired", "item_inventory_images_v1")).toBe("업로드에 실패했어요");
    expect(getScannerTerminalJobDescription("expired", "item_inventory_images_v1")).toBe(
      "업로드가 15분 안에 끝나지 않아 작업이 만료됐어요. 파일을 다시 선택해 업로드해 주세요.",
    );
    expect(getScannerTerminalJobTitle("failed", "student_detail_images_v1")).toBe("학생 이미지를 인식하지 못했어요");
    expect(getScannerTerminalJobDescription("failed", "student_detail_video_v1")).toBe(
      "학생 기본 정보 화면을 확인할 수 있는 이미지나 영상을 선택해 다시 시도해 주세요.",
    );
  });

  it("preserves the student image dimension failure message", () => {
    expect(
      getScannerTerminalJobDescription("failed", "student_detail_images_v1", [
        {
          status: "failed",
          error: { code: "image_dimensions_exceeded" },
        },
      ]),
    ).toBe("이미지 해상도가 너무 커요. 4K급 이미지를 사용해 주세요.");
  });

  it("splits an upload expiry from a recognition failure in the job list", () => {
    expect(getScannerJobStatusLabel("expired", false)).toBe("업로드 실패");
    expect(getScannerJobStatusLabel("failed", false)).toBe("인식 실패");
    expect(getScannerJobStatusLabel("review_ready", true)).toBe("반영 완료");
    expect(getScannerJobStatusLabel("review_ready", false)).toBe("검토 필요");
  });
});

describe("scanner job list labels", () => {
  it("labels a cancelled job as deleted", () => {
    expect(getScannerJobStatusLabel("cancelled", false)).toBe("삭제됨");
  });
});

describe("screen-share job copy", () => {
  const item = "item_inventory_images_v1" as const;

  it("does not ask a screen-share job for an upload", () => {
    expect(getScannerTerminalJobTitle("failed", item, "screen_share")).toBe("화면 공유로 아이템을 인식하지 못했어요");
    expect(getScannerTerminalJobDescription("failed", item, [], "screen_share")).toBe(
      "화면 공유로 다시 인식해 주세요.",
    );
    expect(getScannerTerminalJobTitle("cancelled", item, "screen_share")).toBe("삭제한 인식 결과예요");
    expect(getScannerTerminalJobDescription("cancelled", item, [], "screen_share")).toBe(
      "다시 인식하려면 ‘새 인식 시작’을 눌러 주세요.",
    );
    expect(getScannerNewUploadConfirmation("screen_share")).toBe(
      "현재 인식 결과를 반영하지 않고 새 인식을 시작할까요?",
    );
    expect(getScannerUnavailableResultMessage("screen_share")).toBe(
      "인식 결과를 확인하지 못했어요. 새 인식을 시작해 주세요.",
    );
    expect(scannerMessages.item.newScanAction).toBe("새 인식 시작");
  });

  it("keeps the upload wording for a screenshot job", () => {
    for (const inputSource of [undefined, "upload"]) {
      expect(getScannerTerminalJobTitle("failed", item, inputSource)).toBe("아이템 스크린샷을 인식하지 못했어요");
      expect(getScannerTerminalJobDescription("failed", item, [], inputSource)).toBe(
        "인식하지 못한 스크린샷이 있어요. 새로 업로드해 다시 시도해 주세요.",
      );
      expect(getScannerTerminalJobDescription("cancelled", item, [], inputSource)).toBe(
        "새로 업로드해 다시 인식을 시작해 주세요.",
      );
      expect(getScannerNewUploadConfirmation(inputSource)).toBe("현재 인식 결과를 반영하지 않고 새로 업로드할까요?");
      expect(getScannerUnavailableResultMessage(inputSource)).toBe(
        "인식 결과를 안전하게 확인하지 못했어요. 새로 업로드해 주세요.",
      );
    }
    expect(scannerMessages.item.uploadAction).toBe("새로 업로드");
    expect(scannerMessages.student.uploadAction).toBe("새로 업로드");
  });

  it("titles the item scanner tab for both inputs", () => {
    expect(meta({ location: { pathname: "/scanner/resource" }, matches: [] } as never)).toEqual([
      { title: "아이템 인식 | 몰루로그" },
    ]);
  });
});
