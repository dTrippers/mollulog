import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction, ShouldRevalidateFunction } from "react-router";
import { useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getLogger } from "~/lib/observability.server";
import { localizedPageLinks, metaSiteLanguage, socialMeta } from "~/lib/seo";
import { parseSiteAddress, type TranslatedLanguage } from "~/lib/site-language";
import { messages as furnitureMessages } from "~/messages/furniture/furniture";
import { messages as serverMessages } from "~/messages/furniture/server";
import { messages } from "~/messages/furniture/page";
import { getFurnitureCatalogSource } from "~/models/furniture-catalog";
import {
  parseUserFurnitureInventoryQuantity,
  saveUserFurnitureInventory,
  USER_FURNITURE_INVENTORY_QUANTITY_ERROR,
} from "~/models/user-furniture-inventory";
import { getFurnitureCatalogView } from "~/views/furniture-catalog";
import type { FurnitureInventoryActionResult } from "./furniture._components/action-data";
import FurnitureCatalogScreen from "./furniture._components/FurnitureCatalogScreen";

const furnitureQuantityErrors: Record<TranslatedLanguage, string> = {
  en: "Enter a whole number from 0 to 2,147,483,647.",
  ja: "0〜2,147,483,647の整数を入力してください。",
};

// Only the loader and the action read these, so the server-only module behind the quantity message stays out of the
// client bundle.

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const title = messages[language].documentTitle;
  const description = furnitureMessages[language].pageDescription;
  return [
    { title },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

export const shouldRevalidate: ShouldRevalidateFunction = ({
  currentUrl,
  nextUrl,
  formAction,
  formMethod,
  formData,
  json,
  defaultShouldRevalidate,
}) => {
  if (
    !formMethod &&
    !formAction &&
    currentUrl.pathname === nextUrl.pathname &&
    currentUrl.hash === nextUrl.hash &&
    currentUrl.search !== nextUrl.search &&
    onlyThemeParamChanged(currentUrl.searchParams, nextUrl.searchParams)
  ) {
    return false;
  }

  if (
    currentUrl.pathname !== nextUrl.pathname ||
    currentUrl.search !== nextUrl.search ||
    currentUrl.hash !== nextUrl.hash ||
    formMethod?.toUpperCase() !== "POST" ||
    !formAction
  ) {
    return defaultShouldRevalidate;
  }

  const actionUrl = new URL(formAction, currentUrl);
  const submittedOperation = (isRecord(json) ? json.operation : undefined) ?? formData?.get("operation");
  const actionTargetsCurrentRoute =
    actionUrl.pathname === currentUrl.pathname || actionUrl.pathname === `${currentUrl.pathname}.data`;
  const isFurnitureInventorySave =
    actionUrl.origin === currentUrl.origin && actionTargetsCurrentRoute && submittedOperation === "set";

  return isFurnitureInventorySave ? false : defaultShouldRevalidate;
};

function onlyThemeParamChanged(current: URLSearchParams, next: URLSearchParams): boolean {
  const withoutTheme = (params: URLSearchParams) => {
    const copy = new URLSearchParams(params);
    copy.delete("theme");
    copy.sort();
    return copy.toString();
  };
  return current.get("theme") !== next.get("theme") && withoutTheme(current) === withoutTheme(next);
}

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "furniture.loader" });
  const currentUser = await getActiveSensei(env, request, ctx);
  const { language } = parseSiteAddress(new URL(request.url).pathname);

  try {
    const view = await getFurnitureCatalogView(env, currentUser?.id ?? null, false, language);
    return { view, signedIn: currentUser !== null, loadError: null };
  } catch (error) {
    logger.error("Furniture catalog load failed", error);
    return {
      view: null,
      signedIn: currentUser !== null,
      loadError: serverMessages[language].loadError,
    };
  }
}

export async function action({ context, request }: ActionFunctionArgs): Promise<Response> {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "furniture.action" });
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const t = serverMessages[language];
  const submitted = await request.json<unknown>().catch(() => null);
  if (!isRecord(submitted)) return actionResponse({ ok: false, requestId: "", error: t.invalidRequest }, 400);

  const requestId = typeof submitted.requestId === "string" ? submitted.requestId : "";
  if (!requestId) return actionResponse({ ok: false, requestId, error: t.invalidRequest }, 400);

  const currentUser = await getActiveSensei(env, request, ctx);
  if (!currentUser) {
    return actionResponse({ ok: false, requestId, error: t.signInToSave }, 401);
  }

  if (submitted.operation !== "set") {
    return actionResponse({ ok: false, requestId, error: t.invalidSaveRequest }, 400);
  }

  try {
    const catalog = await getFurnitureCatalogSource(env);
    const validUids = new Set(catalog.furnitures.map(({ uid }) => uid));

    const furnitureUid = typeof submitted.furnitureUid === "string" ? submitted.furnitureUid.trim() : "";
    if (!furnitureUid || !validUids.has(furnitureUid)) {
      return actionResponse({ ok: false, requestId, error: t.furnitureNotFound }, 400);
    }

    let quantity: number;
    try {
      quantity = parseUserFurnitureInventoryQuantity(submitted.quantity);
    } catch {
      return actionResponse(
        {
          ok: false,
          requestId,
          error:
            language === "ko"
              ? USER_FURNITURE_INVENTORY_QUANTITY_ERROR
              : furnitureQuantityErrors[language],
        },
        400,
      );
    }

    await saveUserFurnitureInventory(env, currentUser.id, { furnitureUid, quantity });
    return actionResponse({ ok: true, requestId, quantities: { [furnitureUid]: quantity } });
  } catch (error) {
    logger.error("Furniture inventory save failed", error);
    return actionResponse({ ok: false, requestId, error: t.saveFailed }, 500);
  }
}

function actionResponse(result: FurnitureInventoryActionResult, status = 200): Response {
  return new Response(JSON.stringify(result), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export default function FurnitureCatalogRoute() {
  const { view, signedIn, loadError } = useLoaderData<typeof loader>();
  return <FurnitureCatalogScreen view={view} signedIn={signedIn} loadError={loadError} />;
}
