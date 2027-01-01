# BAQL API

This document covers how BAQL GraphQL queries are handled inside MolluLog: where
reads live, how generated types are used, and how upstream failures stay distinct
from missing data.

## Basics

- Default endpoint: `https://api.baql.net/graphql`
- Development override: `VITE_BAQL_URL`
- Shared execution function: `runQuery` in [`app/lib/baql/index.ts`](../../app/lib/baql/index.ts)
- Authentication: `runQuery` sends the `BAQL_API_KEY` Worker secret as
  `Authorization: Bearer <key>`. `app/lib/baql/index.ts` is reachable from browser
  code, so it never reads the Worker env: each Worker entry module
  (`workers/app.ts`, `workers/cron.ts`, and the API Worker's entry) hands the secret over with
  `configureBaqlApiKey` when it loads. The value is trimmed, an empty value sends
  requests without a key, and any other value that is not letters, digits, and
  underscores fails the request with an error that names `BAQL_API_KEY` but not the
  value ([`app/lib/baql/api-key.ts`](../../app/lib/baql/api-key.ts)). The key needs
  BAQL's `query` permission; `pnpm codegen` sends `BAQL_API_KEY` from the process
  environment by the same rule and needs `introspection` as well.

`runQuery` accepts a `TypedDocumentNode` and its variables and returns urql's
`OperationResult`. A GraphQL operation can return an `error`, and transport or
timeout failures can throw; callers must preserve both failure paths.

## Data rules

- BAQL holds only neutral facts: what the game client states, or what an
  official channel confirms, for JP and GL alike. What MolluLog chooses to show,
  such as which students a page lists and under which heading, is MolluLog's own
  data even when it is about a game entity. Keep it in MolluLog; never put it in
  BAQL.
- Refer to a BAQL entity only by its BAQL `uid`, as BAQL returned it. BAQL's
  `client_uid` (the in-game id) stays inside BAQL; MolluLog never stores or keys
  on it.
- Match game records only by stored identifiers and in-game values: a BAQL
  record by its `uid` as BAQL returned it (with a qualifier such as `run_type` or
  `occurrence` where its type has one), a raid season by its raid type and season
  index, a MolluLog row by its stored key (its `uid`, or its auto-increment `id`
  where it has no `uid`). Never build a BAQL `uid` from a rule (such as
  `gl_{type}_{season}`) or parse one, and never find or deduplicate game records
  by an identifier assembled from a rule. Equal attributes do not make two
  records the same: a joint firing drill season with the same type, terrain and
  defense type is not the same season.
- BAQL holds the confirmed JP and GL data on equal terms, in the same shape and
  with the same derivation; that the GL client gives less data decides only where
  BAQL's GL rows come from. MolluLog chooses per screen which region's data it
  shows, and its Korean-server reading rules and forecasts live in MolluLog and
  the package `@dtrippers/mollulog-sdk`, not in BAQL.
- New identifiers for 페스 use `fes`. An existing public value `festival` (such
  as BAQL's student acquisition type) stays for backward compatibility.

## Writing queries

- Define GraphQL queries with `graphql(...)` inside `app/**/*.{ts,tsx}`.
- After adding or changing a query, run `mise exec -- pnpm codegen`.
- Do not edit generated files under `app/graphql/` by hand.

Codegen output collects in:

- `app/graphql/gql.ts`
- `app/graphql/graphql.ts`
- `app/graphql/fragment-masking.ts`

## Types and timestamps

Prefer the type inference codegen produces; do not hand-declare the same result
shape in a route or component. `codegen.ts` maps `ISO8601DateTime` to TypeScript
`Date`, but this is only a static mapping. GraphQL JSON does not parse a wire
timestamp into a `Date` object at runtime, so a response can still contain a
string. Do not silently change that mapping. `ISO8601Date` maps to `string`,
because BAQL sends calendar dates such as `0000-02-05` that are not instants.

Codegen keeps schema enums as native TypeScript enums (`enumType: "native"`),
because app code and tests use them as runtime values such as `Attack.Sonic`.
Codegen only rewrites output whose documents changed, so a codegen upgrade must
be checked by deleting `app/graphql/graphql.ts` and regenerating it.

Normalize source timestamps at the model boundary with `toUtcIso` or
`normalizeInstant`, and expose the UTC ISO string contract described in
[Date and Time](./date-time.md). Do not put `Date` objects in a new cache payload.

## Where reads live

- Models own BAQL reads, source caching, and upstream-to-domain normalization.
- Views may use `fetchRouteCached` to compose multiple model/domain results and
  own route-cache/SWR policy, but do not call BAQL or database infrastructure.
- Routes own authentication, parameter parsing, response and screen assembly.
  A route may call one model for a simple single-source operation. Routes and
  components do not call BAQL, database, or cache infrastructure directly.

The [event model](../../app/models/event-content.ts#L141-L173) shows a source
query with `runQuery` and `fetchSourceCached`. Its current
`getEventContentsList` return includes the generated BAQL date fields, so treat
that raw cache shape as existing implementation, not the normative shape
for new model work. The [event view](../../app/views/events.ts#L118-L190)
combines event and timeline models with `fetchRouteCached`, and the
[event route](../../app/routes/events._index.tsx#L42-L47) consumes the view.

### Model and loader pattern

The following timestamp-free model fragment is illustrative rather than a new
API. It follows the current `runQuery` signature and keeps the query in the
model, not in the route:

```ts
async function readEventNames() {
  const { data, error } = await runQuery(eventContentsListQuery, {});
  if (error || !data) {
    throw error ?? new Error("failed to fetch event contents");
  }
  return data.eventContents.map(({ uid, name }) => ({ uid, name }));
}
```

If a model returns schedule timestamps, normalize each wire value with
`toUtcIso` before returning or caching it. The existing model anchor above is
kept for orientation and should not be copied as a new `Date`-valued cache
contract.

The route consumes a view in the current loader shape:

```ts
export const loader = async ({ context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  return { events: await getEventList(env, nowUtcIso(), false, ctx) };
};
```

The loader delegates to the view used by the current events route. A model may
return `null` for a record that is absent when its domain contract calls for
that, but it must not turn a GraphQL error, transport failure, or timeout into
`null`, a 404, or a fake empty result. An empty list from a successful response
is a data result and should remain distinct from an upstream failure.

## Caching

- `fetchSourceCached` caches BAQL reference data in models; normalize timestamps
  in new payloads as described above.
- `fetchRouteCached` caches a composed screen result (including SWR) in views.
- `app/views/student-page.server.ts` is an exception: it keeps BAQL's raw answers
  for a student's page, and the models add the Korean release and the names on
  every read. Raise a read's version there whenever its query changes. An action
  that checks a save calls the model without this cache.
- Cache responsibility belongs to the read or composition layer, not the route.
- Cron and background work that needs a forced refresh uses the `forceRefresh`
  pattern.

## Korean-server raid seasons

BAQL names Korean-server raid schedules `gl`, and a `gl` schedule can link the
JP season it repeats through `jpSchedule` (null when BAQL has no such link). Raid
timeline rows carry their own link to the season: their `content_uid` holds the
uid of BAQL's JP schedule, and `gl_raid_season_index` the Korean season number
(nullable). An operator chooses the JP schedule and enters the number in Yuuka; no
job writes them.

A row with a `content_uid` shows, in this order:

1. the `gl` schedule whose `jpSchedule` is the JP schedule of that uid;
2. otherwise that JP schedule, with the row's start and end, the row's
   `gl_raid_season_index` as its season number, the `gl` spelling of the boss
   uid, and the JP schedule's uid;
3. otherwise no schedule data.

A row without a `content_uid` shows no schedule data. The rule lives in the
package `@dtrippers/mollulog-sdk`, without I/O. A match that more than one schedule claims
resolves to no schedule. Never build or parse a schedule uid.

A forecast season (rule 2) owns its number only when its row has not ended, no
`gl` schedule of its raid type has that number, and no other unfinished row's
forecast season claims it. The resolver decides this, so a forecast season that
does not own its number reaches every reader with no number, exactly like a row
whose `gl_raid_season_index` is null. A season without a number has no season
page, so screens that link to or print a season number leave it out.

Readers that list or open Korean-server seasons go through
`app/models/raid-season.server.ts`, which reads the raid rows and BAQL's lists
and joins BAQL's `gl` seasons with the forecast seasons of unfinished raid rows
by the package's season functions. A request that needs several of them
reads the rows and BAQL's lists once and passes the result on (`seasons`).
A season is identified across that change by `getRaidSeasonIdentityUid`: the
uid of its JP schedule as BAQL returned it (the schedule's own uid when a `gl`
schedule has no JP schedule). It is the same whether BAQL lists the `gl`
schedule or the season is shown as a forecast.

A `gl` schedule with a JP schedule shows that JP schedule's terrain, attack type
and defense types (`toKoreanGlRaidSchedules` and `toKoreanGlRaidSchedule` of the
package), in lists and details alike; BAQL's `gl` values of those attributes are
not shown. A `gl` schedule whose JP schedule BAQL does not return fails the read.

A raid record is keyed by server, raid type and season number, so the seasons a
record can be saved to are BAQL's own schedules only. A predicted Korean season
number never becomes part of a stored record; record screens may show it only as
a JP season's Korean counterpart.

## Korean-server dates of timeline rows

A timeline row's dates are BAQL's `gl` record of the content it points at, and
otherwise the row's own dates as a forecast; `confirmed` is true when BAQL has
that record, and a row that points at no BAQL content keeps its own. The rule is
`createTimelineDateResolver` of the package. Readers in web get rows with those
dates from `app/models/timeline-dates.server.ts`: they read every row of the
types they show, give them their dates by the rule, and only then apply their
period. Never filter rows by the stored `start_at` or `end_at` in SQL.

## Background work

- Worker cron branches in `workers/app.ts`.
- BAQL-based sync work is handled by `app/jobs/scheduled.ts` together with
  models. The hourly timeline job (`app/models/timeline-auto-sync.server.ts`)
  creates and updates campaign rows only, with BAQL's dates.
- Cron cache warming calls `warm*Cache(env)` functions exported by models and
  views.

## Checklist

1. Is the query defined with `graphql(...)`?
2. Did you run `mise exec -- pnpm codegen` after a query change?
3. Are generated GraphQL types used directly?
4. Are timestamps normalized to the UTC ISO contract at the model boundary?
5. Does the model/view own BAQL and cache work instead of the route?
6. Are upstream errors and absent data represented separately?
