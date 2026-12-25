import type { InputHTMLAttributes, Ref } from "react";
import { cn } from "~/lib/utils";
import { v2FieldControlClassName } from "./field-control-style";

export type TextInputProps = InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> };

// A single-line text field. Give it the props `FormField` passes to its children for the label, the hint and the error.
export function TextInput({ className, type = "text", ...props }: TextInputProps) {
  return <input type={type} className={cn(v2FieldControlClassName, className)} {...props} />;
}
