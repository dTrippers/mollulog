import type { LoaderFunctionArgs } from "react-router";
import { isStudentNotFoundError } from "~/lib/baql/errors";
import { getLogger } from "~/lib/observability.server";
import { getStudentFavoriteItems } from "~/models/resource";
import { loadTranslatedResourceNaming } from "~/views/planner-names";
import { isSiteLanguage, isTranslatedLanguage } from "~/lib/site-language";

// A translated screen asks with `?language=en`, for example, because this address carries no language of its own.
export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const uid = params.uid;
  if (!uid) {
    throw new Response(JSON.stringify({ error: { message: "학생 정보가 누락되었어요" } }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let student: Awaited<ReturnType<typeof getStudentFavoriteItems>>;
  try {
    student = await getStudentFavoriteItems(context.cloudflare.env, uid);
  } catch (error) {
    if (isStudentNotFoundError(error)) {
      throw new Response(JSON.stringify({ error: { message: "학생 정보를 찾을 수 없어요" } }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    throw new Response(JSON.stringify({ error: { message: "학생 정보를 불러오지 못했어요" } }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!student) {
    throw new Response(JSON.stringify({ error: { message: "학생 정보를 찾을 수 없어요" } }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }
  const language = new URL(request.url).searchParams.get("language") ?? "";
  if (!isSiteLanguage(language) || !isTranslatedLanguage(language)) return student;

  let namesFailed = false;
  const naming = await loadTranslatedResourceNaming(context.cloudflare.env, language, (error) => {
    namesFailed = true;
    getLogger(context.cloudflare.env, context.cloudflare.ctx, { route: "api.students.items" }).error(
      "Failed to load translated gift names",
      error,
    );
  });
  // The screen shows its gift list failure with a retry.
  if (namesFailed) throw new Response(null, { status: 503 });
  return {
    ...student,
    favoriteItems: student.favoriteItems.map((gift) => {
      const { name, nameLanguage } = naming({ uid: gift.item.uid, type: "item", name: gift.item.name });
      return { ...gift, item: { ...gift.item, name, ...(nameLanguage ? { nameLanguage } : {}) } };
    }),
  };
};
