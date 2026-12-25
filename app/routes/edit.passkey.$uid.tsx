import {
  type ActionFunctionArgs,
  Form,
  type LoaderFunctionArgs,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Button } from "~/components/v2/primitives/Button";
import { foreignTextLang } from "~/components/v2/primitives/ForeignText";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { deletePasskey, getPasskeysBySensei, updatePasskeyMemo } from "~/models/passkey";
import { PasskeyDeleteConfirmation } from "./edit.passkey._components/PasskeyDeleteConfirmation";

const messages = defineMessages({
  ko: { name: "이름", saved: "Passkey 이름을 저장했어요.", saving: "저장 중...", save: "이름 저장" },
  en: { name: "Name", saved: "Passkey name saved.", saving: "Saving...", save: "Save name" },
});

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) {
    return redirect("/unauthorized");
  }

  const { uid } = params;
  const passkeys = await getPasskeysBySensei(env, sensei, { ctx });
  const passkey = passkeys.find((passkey) => passkey.uid === uid);
  if (!passkey) {
    return redirect("/edit/passkey");
  }
  return { passkey };
};

export const action = async ({ context, request, params }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) {
    return redirect("/unauthorized");
  }

  const { uid } = params;
  if (request.method === "PATCH") {
    const formData = await request.formData();
    const memo = formData.get("memo") as string;
    if (!uid) {
      return redirect("/edit/passkey");
    }

    await updatePasskeyMemo(env, sensei, uid, memo, { ctx });
    return { success: true };
  }
  if (request.method === "DELETE") {
    if (!uid) {
      return redirect("/edit/passkey");
    }
    await deletePasskey(env, sensei, uid, { ctx });
    return redirect("/edit/passkey");
  }
  return new Response(null, { status: 405 });
};

export default function EditPasskey() {
  const { passkey } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const language = useSiteLanguage();
  const text = messages[language];
  const navigation = useNavigation();
  // The form method stays set until the page after the action has loaded, so a form cannot be sent twice.
  const isSubmitting = navigation.formMethod !== undefined;
  const isSaving = isSubmitting && navigation.formMethod?.toLowerCase() === "patch";
  const saved = actionData && "success" in actionData && actionData.success;

  return (
    <section className="rounded-lg bg-v2-surface p-v2-block-p">
      <Form id="passkey-rename" method="patch" className="flex flex-col gap-1.5">
        <label htmlFor="passkey-memo" className="text-sm font-medium text-v2-fg">
          {text.name}
        </label>
        <input
          id="passkey-memo"
          type="text"
          name="memo"
          defaultValue={passkey.memo}
          lang={foreignTextLang(passkey.memo, language)}
          className={`${v2FocusRing} min-h-v2-input-min w-full rounded-md border border-v2-control-border bg-v2-surface px-3 py-2 text-sm text-v2-fg focus:border-v2-control-border-strong`}
        />
      </Form>
      <div className="mt-v2-group-gap flex flex-wrap items-center justify-end gap-2">
        <div className="mr-auto">{saved ? <StatusNotice tone="success">{text.saved}</StatusNotice> : null}</div>
        <Button type="submit" form="passkey-rename" variant="primary" disabled={isSubmitting}>
          {isSaving ? text.saving : text.save}
        </Button>
        <PasskeyDeleteConfirmation />
      </div>
    </section>
  );
}
