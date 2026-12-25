import { useEffect, useRef, useState } from "react";
import { Form, useNavigation } from "react-router";
import { Button } from "~/components/v2/primitives/Button";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";

const messages = defineMessages({
  ko: {
    trigger: "이 Passkey 삭제",
    legend: "Passkey 삭제 확인",
    notice: "정말 삭제할까요? 삭제된 Passkey는 복구할 수 없어요.",
    cancel: "취소",
    deleting: "삭제 중...",
    confirm: "삭제",
  },
  en: {
    trigger: "Delete this passkey",
    legend: "Confirm deleting the passkey",
    notice: "Delete this passkey? A deleted passkey can't be recovered.",
    cancel: "Cancel",
    deleting: "Deleting...",
    confirm: "Delete",
  },
});

// The delete button and its inline confirmation. The confirmation is a DELETE form of its own, so it sits outside the rename form.
export function PasskeyDeleteConfirmation() {
  const triggerId = "passkey-delete";
  const confirmationRef = useRef<HTMLFieldSetElement>(null);
  const restoreTriggerFocusRef = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const navigation = useNavigation();
  const text = messages[useSiteLanguage()];
  // The form method stays set until the list has loaded, so the open confirmation cannot delete twice.
  const isSubmitting = navigation.formMethod !== undefined;
  const isDeleting = isSubmitting && navigation.formMethod?.toLowerCase() === "delete";

  useEffect(() => {
    if (confirming) {
      confirmationRef.current?.focus();
    } else if (restoreTriggerFocusRef.current) {
      document.getElementById(triggerId)?.focus();
      restoreTriggerFocusRef.current = false;
    }
  }, [confirming]);

  function cancelConfirmation() {
    restoreTriggerFocusRef.current = true;
    setConfirming(false);
  }

  return (
    <>
      <Button
        id={triggerId}
        type="button"
        variant="danger"
        disabled={isSubmitting || confirming}
        onClick={() => setConfirming(true)}
      >
        {text.trigger}
      </Button>
      {confirming ? (
        <fieldset
          ref={confirmationRef}
          tabIndex={-1}
          className="mt-v2-group-gap w-full space-y-4 rounded-md bg-v2-inset p-4"
        >
          <legend className="sr-only">{text.legend}</legend>
          <p className="break-keep text-sm">{text.notice}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="text" disabled={isSubmitting} onClick={cancelConfirmation}>
              {text.cancel}
            </Button>
            <Form method="delete">
              <Button type="submit" variant="danger" disabled={isSubmitting}>
                {isDeleting ? text.deleting : text.confirm}
              </Button>
            </Form>
          </div>
        </fieldset>
      ) : null}
    </>
  );
}
