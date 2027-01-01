/** @jest-environment jsdom */
import "../../layout/layout-test-polyfills";
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { RelationshipNumberInput } from "~/components/v2/features/relationship/RelationshipNumberInput";

afterEach(cleanup);

function Field({
  initial,
  nullable = false,
  minValue = 1,
  maxValue,
  onChange,
}: {
  initial: number | null;
  nullable?: boolean;
  minValue?: number;
  maxValue?: number;
  onChange: (value: number | null) => void;
}) {
  const [value, setValue] = useState<number | null>(initial);
  return (
    <RelationshipNumberInput
      aria-label="랭크"
      value={value}
      nullable={nullable}
      minValue={minValue}
      maxValue={maxValue}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

const input = () => screen.getByRole("spinbutton", { name: "랭크" }) as HTMLInputElement;

describe("RelationshipNumberInput", () => {
  it("reports a valid number on every keystroke", () => {
    const onChange = jest.fn();
    render(<Field initial={20} onChange={onChange} maxValue={100} />);

    fireEvent.change(input(), { target: { value: "35" } });
    expect(onChange).toHaveBeenLastCalledWith(35);
  });

  it("clamps a number to the range", () => {
    const onChange = jest.fn();
    render(<Field initial={20} onChange={onChange} maxValue={100} />);

    fireEvent.change(input(), { target: { value: "250" } });
    expect(onChange).toHaveBeenLastCalledWith(100);
    fireEvent.change(input(), { target: { value: "-4" } });
    expect(onChange).toHaveBeenLastCalledWith(1);
  });

  it("reports null for an empty field at once only where an empty rank is a value not entered yet", () => {
    const nullable = jest.fn();
    render(<Field initial={20} nullable onChange={nullable} />);
    fireEvent.change(input(), { target: { value: "" } });
    expect(nullable).toHaveBeenLastCalledWith(null);
  });

  it("keeps an emptied legacy field as a draft that reports nothing until it loses focus, then applies the minimum", () => {
    const legacy = jest.fn();
    render(<Field initial={20} minValue={1} onChange={legacy} />);

    fireEvent.change(input(), { target: { value: "" } });
    expect(legacy).not.toHaveBeenCalled();
    expect(input().value).toBe("");

    fireEvent.blur(input());
    expect(legacy).toHaveBeenCalledTimes(1);
    expect(legacy).toHaveBeenLastCalledWith(1);
    expect(input().value).toBe("1");
  });

  it("reports a number typed after the field was emptied and does not apply the minimum on blur", () => {
    const legacy = jest.fn();
    render(<Field initial={20} minValue={1} onChange={legacy} />);

    fireEvent.change(input(), { target: { value: "" } });
    fireEvent.change(input(), { target: { value: "7" } });
    expect(legacy).toHaveBeenCalledTimes(1);
    expect(legacy).toHaveBeenLastCalledWith(7);
    fireEvent.blur(input());
    expect(legacy).toHaveBeenCalledTimes(1);
  });

  it("keeps what is typed while focused and shows the stored value after the field loses focus", () => {
    render(<Field initial={20} onChange={() => undefined} maxValue={100} />);

    fireEvent.change(input(), { target: { value: "250" } });
    expect(input().value).toBe("250");
    fireEvent.blur(input());
    expect(input().value).toBe("100");
  });

  it("shows an empty field for a value not entered", () => {
    render(<Field initial={null} nullable onChange={() => undefined} />);

    expect(input().value).toBe("");
  });

  it("steps the value within the range, from the number just typed", () => {
    const onChange = jest.fn();
    render(<Field initial={20} onChange={onChange} maxValue={36} />);
    const step = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

    step("랭크 증가");
    expect(onChange).toHaveBeenLastCalledWith(21);
    step("랭크 감소");
    expect(onChange).toHaveBeenLastCalledWith(20);

    fireEvent.change(input(), { target: { value: "35" } });
    step("랭크 증가");
    expect(onChange).toHaveBeenLastCalledWith(36);
    expect(input().value).toBe("36");
    onChange.mockClear();
    step("랭크 증가");
    expect(onChange).not.toHaveBeenCalled();
    expect(input().value).toBe("36");
  });

  it("starts from the minimum when a rank not entered yet is stepped", () => {
    const onChange = jest.fn();
    render(<Field initial={null} nullable onChange={onChange} maxValue={100} />);

    fireEvent.click(screen.getByRole("button", { name: "랭크 증가" }));
    expect(onChange).toHaveBeenLastCalledWith(1);
  });

  it("reports nothing when a field loses focus unchanged", () => {
    const onChange = jest.fn();
    render(<Field initial={20} onChange={onChange} />);

    fireEvent.focus(input());
    fireEvent.blur(input());
    expect(onChange).not.toHaveBeenCalled();
  });
});
