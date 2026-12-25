/**
 * @jest-environment jsdom
 */
import { describe, expect, it } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { FormField } from "~/components/v2/primitives/FormField";
import { TextArea } from "~/components/v2/primitives/TextArea";
import { TextInput } from "~/components/v2/primitives/TextInput";

describe("FormField", () => {
  it("labels the control and shows the optional tag and the hint beside the label", () => {
    render(
      <FormField label="친구 코드" optional hint="8자리 영문자">
        {(control) => <TextInput {...control} name="friendCode" />}
      </FormField>,
    );

    const input = screen.getByLabelText("친구 코드");
    expect(input.tagName).toBe("INPUT");
    expect(screen.getByText("선택")).toBeTruthy();
    expect(screen.getByText("8자리 영문자")).toBeTruthy();
    // The tag and the hint describe the control, so a screen reader hears them after its name.
    expect(input.getAttribute("aria-describedby")?.split(" ")).toEqual([
      screen.getByText("선택").id,
      screen.getByText("8자리 영문자").id,
    ]);
    expect(input.getAttribute("aria-invalid")).toBeNull();
  });

  it("marks no tag and no description on a plain required field", () => {
    render(<FormField label="닉네임">{(control) => <TextInput {...control} name="username" />}</FormField>);

    expect(screen.queryByText("선택")).toBeNull();
    expect(screen.getByLabelText("닉네임").getAttribute("aria-describedby")).toBeNull();
  });

  it("wires the error text to the control with aria-invalid and aria-describedby", () => {
    render(
      <FormField label="닉네임" hint="4~20글자의 영숫자 및 _ 기호" error="이미 사용 중인 닉네임이에요.">
        {(control) => <TextInput {...control} name="username" />}
      </FormField>,
    );

    const input = screen.getByLabelText("닉네임");
    const error = screen.getByText("이미 사용 중인 닉네임이에요.");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")?.split(" ")).toContain(error.id);
    expect(input.getAttribute("aria-describedby")?.split(" ")).toContain(screen.getByText("4~20글자의 영숫자 및 _ 기호").id);
  });

  it("gives every field its own ids", () => {
    render(
      <>
        <FormField label="가">{(control) => <TextInput {...control} name="a" />}</FormField>
        <FormField label="나">{(control) => <TextArea {...control} name="b" />}</FormField>
      </>,
    );

    expect(screen.getByLabelText("가").id).not.toBe(screen.getByLabelText("나").id);
    expect(screen.getByLabelText("나").tagName).toBe("TEXTAREA");
  });
});

describe("TextInput and TextArea", () => {
  it("pass the native props through and use 16px text on phones", () => {
    render(
      <>
        <TextInput aria-label="입력" name="a" defaultValue="값" placeholder="입력" required />
        <TextArea aria-label="여러 줄" name="b" rows={3} />
      </>,
    );

    const input = screen.getByLabelText("입력") as HTMLInputElement;
    expect(input.value).toBe("값");
    expect(input.required).toBe(true);
    expect(input.type).toBe("text");
    expect(input.className).toContain("text-base");
    expect(input.className).toContain("sm:text-sm");
    expect((screen.getByLabelText("여러 줄") as HTMLTextAreaElement).rows).toBe(3);
  });
});
