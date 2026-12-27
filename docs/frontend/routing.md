# Routing

This document does not enumerate route files. Routes change often, so it focuses on the durable file-naming rules and responsibility boundaries.

## File naming

MolluLog uses React Router flat routes.

- `.` maps to `/` in the URL.
  - Example: `students.$id.grade.tsx` → `/students/:id/grade`
- `_index.tsx` is the index route of its parent path.
  - Example: `students._index.tsx` → `/students`
- `$param` is a URL parameter.
  - Example: `events.$uid.tsx` → `/events/:uid`
- A parent layout route is the file sharing the same prefix.
  - Example: `raids.$raidType.$seasonIndex.tsx` is the layout, with `...statistics.tsx` and `...videos.tsx` as its child routes.

For the exact current route list, read the `app/routes/` directory. The documentation does not keep a full list.

## Route responsibilities

A route file is expected to handle only the following:

- `loader`
- `action`
- parameter parsing
- access control
- `meta`
- top-level screen assembly

The following do not belong in a route file for long:

- large screen fragments
- client hooks used by a single screen
- repeated render blocks
- reusable domain UI
- composition of multiple data sources and cache policy (→ `app/views`)

Data composition belongs to `app/views` functions when a screen needs multiple sources, and route-cache/SWR policy always belongs there. A simple single-source read or mutation may call one model directly from the route when no composition or route cache is needed. The route authenticates, parses parameters, assembles the response, and never calls cache, BAQL, or database infrastructure helpers directly.

### Database and server boundaries

- PostgreSQL clients are created and released per model operation through `withPostgresClient`; do not retain a client in module or request-global state or share it across operations.
- Use the `.server.ts` suffix only when a module must stay out of the browser bundle because it uses Node runtimes, secrets, PostgreSQL clients, or another server-only dependency. A loader/action-only call path does not require the suffix; client components and shared browser-reachable modules must not import `.server.ts` modules.
- A view may call multiple models and domain functions to compose a screen, and is required for that composition or route-cache/SWR policy. A route may call one model for a simple single-source operation or call a view after authentication and parameter validation, but direct cache, BAQL, and database infrastructure access remains below the route boundary.

## Route-local composition

Code used only within one route or route family lives next to the route.

- `app/routes/<route>._components/*`
- `app/routes/<route>/_components/*`

Criteria:

- A UI fragment used by a single screen is route-local.
- A hook specific to that route is route-local.
- UI reused across multiple routes is promoted to `app/components/features/<domain>`.

## Authentication pattern

Routes that require authentication check it directly in both `loader` and `action`.

```ts
export async function loader({ request, context }: LoaderFunctionArgs) {
  const env = context.cloudflare.env;
  const sensei = await getAuthenticator(env).isAuthenticated(request);
  if (!sensei) {
    return redirect("/unauthorized");
  }
}
```

- Pages with read restrictions are blocked in the `loader`.
- Write actions re-check in the `action`.
- Conditional rendering on the client never substitutes for authorization.

## Parent/child route data sharing

- Design so that children do not re-fetch data the parent already read.
- When a parent layout holds shared data, use `Outlet context` or restructure the routes.
- Use `shouldRevalidate` explicitly only on screens that need that optimization.

## Meta tags

- Navigable screens have `meta` by default.
- Title and description are computed from route data.
- Title strings prioritize the Korean user experience. A translated screen passes the language to
  `socialMeta` and `localizedPageLinks`; see [Site languages](#site-languages).
- A page anyone can open also spreads `socialMeta` from `~/lib/seo` with its title, its description (when it has
  one), and its pathname. Link previews such as X read the card title from these tags, not from `<title>`, and ignore
  Open Graph tags written with `name`. Do not write `og:*` or `twitter:*` text tags by hand; a route writes only its
  own card image (`og:image`, `twitter:image`, with `handle.ownsOpenGraphImage`) and card type.

```ts
export const meta: MetaFunction<typeof loader> = ({ data }) => [
  { title: data?.title ? `${data.title} | 몰루로그` : "몰루로그" },
];
```

## Site languages

Korean pages keep their plain addresses, and the translated pages have the same paths under `/en` and `/ja`. The language
is part of the address, never of a cookie or a header, so each language is indexed on its own.

- `~/lib/site-language` is the only place that knows the prefix. The Worker runs the same routes under one router
  basename per language, so links, `navigate`, and `useLocation` use the site path without the prefix.
- `isJapaneseSiteOpen` in `~/lib/japanese-site` keeps the Japanese site closed in production: `/ja` addresses lead to the
  Korean ones, and no page or sitemap names them. List the languages a visitor can open with `openSiteLanguages()` or
  `siteLanguagesOf(sitePath)`, not with `SITE_LANGUAGES`.
- `request.url`, `formAction`, `nextUrl` in `shouldRevalidate`, `window.location`, and the pending `useNavigation().location`
  keep the prefix. Never compare them with a site path directly. Read them with
  `parseSiteAddress`, and write an address that leaves the router (a cookie, a canonical link) with `localizedPath`.
- A loader that builds a redirect from `url.pathname` must use the site path, because the router adds the basename again.
- The Worker redirects a page address that ends with a slash to the one without it, so a screen has one address. API,
  sign-in, OAuth, and internal addresses are left alone.
- `TRANSLATED_SITE_PATHS` lists the screens that are translated, into every language at once. The notice below, indexing, the canonical alternates, and
  the sitemap follow it. List a page with parameters once, with a `:name` segment for each one, such as
  `/raids/:raidType/:seasonIndex`. A tab under it has its own entry.
- A `:name` segment matches any value, so the route's loader is what says whether an address exists: it answers 404 for
  one that does not, and a 404 is never indexed. A loader that reads a number leniently, such as with `parseInt`,
  requires a plain number on a translated address.
- Any other page under `/en` or `/ja` renders its Korean content in the shell of its language. `root.tsx` decides it once: it wraps the content
  in `lang="ko"`, makes `useSiteLanguage()` read `ko` inside it, and provides `useUntranslatedPage()`. The shared page
  headers then show the notice under the title, and the root shows it above the content of a page without one. Do not
  add the notice in a route. The page is `noindex` and its canonical is the Korean address.
- The translated title of a menu or signed-in screen that is still in Korean is in `untranslated-page-title.tsx`, for both
  the heading and the browser tab. A title built from several elements wraps its text in `PageTitleText`, and the route's
  `meta` wraps its `title` in `pageDocumentTitle`. The `socialMeta` values and the canonical link stay Korean.
- `/oauth/authorize` is the one page that picks the language itself, because an application opens the same address for
  everyone and the page is not indexed. It uses the language chosen in the settings popover, else the browser's first
  one, and redirects to the address of that language.
- Inside a page, `useAddressLanguage()` gives the language for a link the router does not build. Share a page with
  `shareableAddress`, which gives the Korean address of a page that is not translated. `MarkdownContent` puts links of stored
  content that lead to the site under the language of the page.
- Moving between languages needs a document load (`reloadDocument`, `redirectDocument`), because the router in the browser
  has one basename.
- The settings popover holds the language links. Choosing a language, or closing the language hint, saves
  `siteLanguageSettled` in the preference cookie, which ends the hint. The hint never redirects.
- A bar that a screen keeps at the bottom of the page carries `data-page-bottom-bar`, so the hint gives way to it on
  desktop.
- A site banner belongs to one language. Its internal link has no prefix; the router adds the one of the page.

Text of a translated screen:

- It lives in `messages/<language>/<group>.json`, in the section of its component or route. `pnpm run messages` writes
  `app/messages/<group>/<section>.ts` from it; import `messages` from there and never edit those files. Commit both.
  `pnpm run lint` fails when they differ, and a key or parameter that one language lacks stops the script.
- A text with a value uses ICU MessageFormat: `{name}`, `{count, number}` for thousands separators,
  `{count, plural, one {# day} other {# days}}`, `{isOpen, select, true {Open} other {Closed}}`. It becomes a function
  that takes one object: `t.daysLeft({ days })`. A language that has no use for a value wraps
  the text in `{count, plural, other {…}}` for a number or `{name, select, other {…}}` for a string, so every
  language takes the same parameters. In Korean, `{name}을(를)`, `{name}은(는)` and `{name}(으)로` get the
  particle that fits the value.
- `"@key"` beside a key holds a note for translators.
- Components read the language with `useSiteLanguage()`. Loaders, `meta` (`metaSiteLanguage(matches)`), and pure functions
  take it as an argument. Never keep it in module state, because one Worker serves every language at once.
- Game terms come from `gameTerms` in `~/locales`. English terms are the ones the Global client
  uses, and Japanese terms the ones the Japanese client uses.
- A game value without English is shown in Japanese on the English site. Read it with a `localized*` field of BAQL and the
  languages of `GAME_TEXT_LANGUAGES` (`[en, ja]` for English, `[ja]` for Japanese), never with a field that fills a gap in another language by itself, and convert it with `toGameText`. A
  `GameText` that is not in the language of the page carries its language, and `GameTextSpan` marks it with `lang`. A
  value in none of them is null, and the screen says that it is missing.
- Data that only exists in Korean, such as an event name in the navigation, stays Korean and is marked `lang="ko"`.
- A stored choice that is known by a translated name, such as the outfit filter of the student directory, is kept for each
  language, so one language's page never drops another's.
- A cached value that depends on the language carries the language in its key. The Korean key stays as it is.

Capitalization of English text: menu names, page titles, game terms, and the labels of filters, sort orders, and display
options use Title Case. Buttons that perform an action, sentences, notices, errors, and screen-reader text use sentence
case.

Before adding a path to `TRANSLATED_SITE_PATHS`, check every text on the screen, including error and empty states, and every
use of a raw request path in its loaders and actions.

## API routes

- Internal API routes use the `api.` prefix.
- Keep route-level work to thin input validation and response assembly, and push real logic down to `views` or `models`.
- Endpoints tied directly to browser interactions — cache flush, likes, comments, settings — belong here.

## Naming

- Name files so the URL structure is visible first.
- Prefer descriptive parameter names over abbreviations.
  - Example: `$raidType`, `$seasonIndex`, `$uid`
- A route-local directory name follows its route prefix exactly.

## Checklist

Before adding a new route:

1. Does this need a new route, or is route-local separation enough?
2. Is the auth check needed in both `loader` and `action`?
3. Does this screen need meta tags?
4. Should a large screen fragment be split into route-local components?
5. Does a child route avoid re-fetching parent data?
