/**
 * @jest-environment jsdom
 */
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { Switch } from "~/components/v2/primitives/Switch";

describe("Switch inline AI tone", () => {
  it("keeps the same switch behavior and adds the gradient track only when asked", () => {
    const onCheckedChange = jest.fn();
    const { container, rerender } = render(
      <Switch id="s1" layout="inline" checked={false} onCheckedChange={onCheckedChange} label="내 데이터 함께 보내기" />,
    );
    expect(container.querySelector(".bg-v2-ai-user")).toBeNull();

    rerender(
      <Switch id="s2" layout="inline" tone="ai" checked={false} onCheckedChange={onCheckedChange} label="내 데이터 함께 보내기" />,
    );
    expect(container.querySelector(".bg-v2-ai-user")).not.toBeNull();

    const toggle = screen.getByRole("switch", { name: "내 데이터 함께 보내기" });
    fireEvent.click(toggle);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it("does not toggle while disabled", () => {
    const onCheckedChange = jest.fn();
    render(
      <Switch id="s3" layout="inline" tone="ai" checked={false} disabled onCheckedChange={onCheckedChange} label="내 데이터" />,
    );
    fireEvent.click(screen.getByRole("switch", { name: "내 데이터" }));
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
