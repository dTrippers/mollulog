import type { Ref, TextareaHTMLAttributes } from "react";
import { cn } from "~/lib/utils";
import { v2FieldControlClassName } from "./field-control-style";

export type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> };

// A multi-line text field that the user can resize in height. Give it the props `FormField` passes to its children.
export function TextArea({ className, rows = 4, ...props }: TextAreaProps) {
  return <textarea rows={rows} className={cn(v2FieldControlClassName, "resize-y", className)} {...props} />;
}
