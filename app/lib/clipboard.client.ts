// Copies text with the Clipboard API, or with a selected textarea where that API is missing or blocked. Rejects when
// neither copies, so the caller can show the failure.
export async function copyTextToClipboard(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // Try the selection-based copy method if Clipboard API access is blocked.
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  try {
    if (!document.execCommand("copy")) {
      throw new Error("clipboard unavailable");
    }
  } finally {
    textarea.remove();
  }
}
