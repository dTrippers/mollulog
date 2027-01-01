import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "@jest/globals";
import { renderLegalDocument } from "~/lib/legal-document.server";

function legalSource(name: string): string {
  return readFileSync(join(process.cwd(), "app/content/legal", `${name}.md`), "utf8");
}

describe("renderLegalDocument", () => {
  it("returns the title of the source and a body that does not repeat it", () => {
    const terms = renderLegalDocument(legalSource("terms"));
    expect(terms.title).toBe("서비스 이용 약관");
    expect(terms.html).not.toContain("<h1");
    expect(terms.html).not.toContain("서비스 이용 약관");
    expect(terms.html).toContain("<h2>1. 개요</h2>");

    const privacy = renderLegalDocument(legalSource("privacy"));
    expect(privacy.title).toBe("개인정보처리방침");
    expect(privacy.html).not.toContain("<h1");
    expect(privacy.html).toContain("<table>");
    expect(privacy.html).toContain("시행일: 2026년 12월 23일");
  });

  it("keeps the whole body after the title", () => {
    const { html } = renderLegalDocument("# 제목\r\n\r\n작성일: 2026년 1월 1일\r\n\r\n## 1. 첫째\r\n\r\n본문\r\n");
    expect(html).toContain("작성일: 2026년 1월 1일");
    expect(html).toContain("<h2>1. 첫째</h2>");
  });

  it("fails when the source does not open with a title", () => {
    expect(() => renderLegalDocument("작성일: 2026년 1월 1일\n\n## 1. 첫째\n")).toThrow("must open with a `# ` title");
  });
});
