import { Button } from "~/components/v2/primitives/Button";
import { Dialog } from "~/components/v2/primitives/Dialog";

type EnglishScopeDialogProps = {
  open: boolean;
  onClose: () => void;
};

// Shown once each time the visitor chooses English, on the first English page. Every screen exists in Korean, so
// English is the only language that needs it.
export function EnglishScopeDialog({ open, onClose }: EnglishScopeDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Some features aren't translated yet" size="sm">
      <p className="text-sm text-v2-fg-secondary">
        Some pages are still in Korean, and names without an English version are shown in Japanese.
      </p>
      <div className="flex justify-end">
        <Button variant="primary" onClick={onClose}>
          Got it
        </Button>
      </div>
    </Dialog>
  );
}
