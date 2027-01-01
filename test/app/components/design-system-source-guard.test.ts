import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "@jest/globals";

const appRoot = join(process.cwd(), "app");
const tailwindSource = readFileSync(join(appRoot, "tailwind.css"), "utf8");

const sharedSurfaceFiles = [
  "components/primitives/FilterButtons.tsx",
  "components/primitives/PanelBody.tsx",
  "components/primitives/PanelBodyControls.tsx",
  "components/primitives/SectionCard.tsx",
  "components/features/layout/Page.tsx",
  "components/features/layout/PageLink.tsx",
  "components/features/layout/PagePanel.tsx",
  "components/features/layout/PageScreenSelector.tsx",
];

function themeBlock(selector: string): string {
  const blockStart = tailwindSource.indexOf(`${selector} {`);
  const blockEnd = tailwindSource.indexOf("\n}", blockStart);
  return tailwindSource.slice(blockStart, blockEnd);
}

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(path);
    }
    return /\.(?:css|ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

function findViolations(pattern: RegExp): string[] {
  return sourceFiles(appRoot).flatMap((path) => {
    const source = readFileSync(path, "utf8");
    return source
      .split("\n")
      .flatMap((line, index) => (pattern.test(line) ? [`${relative(process.cwd(), path)}:${index + 1}`] : []));
  });
}

function findFileViolations(paths: string[], pattern: RegExp): string[] {
  return paths.flatMap((path) => {
    const source = readFileSync(join(appRoot, path), "utf8");
    return source.split("\n").flatMap((line, index) => (pattern.test(line) ? [`app/${path}:${index + 1}`] : []));
  });
}

describe("design system source guard", () => {
  it("keeps the light and dark page/card luminance hierarchy", () => {
    expect(themeBlock(":root")).toContain("--background: oklch(0.985 0 0);");
    expect(themeBlock(":root")).toContain("--card: oklch(1 0 0);");
    expect(themeBlock(":root")).toContain("--sidebar: oklch(1 0 0);");
    expect(themeBlock(".dark")).toContain("--background: oklch(0.269 0 0);");
    expect(themeBlock(".dark")).toContain("--card: oklch(0.235 0 0);");
    expect(themeBlock(".dark")).toContain("--sidebar: oklch(0.215 0 0);");
  });

  it("keeps surface radii at rounded-lg or smaller", () => {
    expect(findViolations(/rounded(?:-[trbl]{1,2})?-(?:xl|[2-9]xl)\b/)).toEqual([]);
  });

  it("keeps shared structural surfaces on semantic color tokens", () => {
    expect(findFileViolations(sharedSurfaceFiles, /(?:bg|text|border|from|via|to|ring|shadow)-neutral-/)).toEqual([]);
  });

  it("does not reintroduce removed color and list button variants", () => {
    expect(findViolations(/(?:tint-blue|tint-red|variant=["']list["']|size=["']list["'])/)).toEqual([]);
  });
});

const v2Root = "components/v2";
// Migrated route files and their route-only components (relative to app/) join the 2.0 guard here.
const migratedRouteFiles: string[] = [
  "routes/utils.relationship.tsx",
  "routes/utils.relationship._components/RelationshipShell.tsx",
  "routes/utils.relationship._components/RelationshipStudentScreen.tsx",
  "routes/utils.relationship._components/RelationshipGiftScreen.tsx",
  "routes/utils.relationship._components/relationship-types.ts",
  "routes/utils.relationship._components/use-relationship-student-items.ts",
  "routes/utils.resources.inventory.tsx",
  "routes/utils.resources._components/ResourceInventoryEditor.tsx",
  "routes/utils.resources._components/ResourceInventoryFilterPanel.tsx",
  "routes/utils.resources._components/resource-inventory-model.ts",
  "routes/students.$id.tsx",
  "routes/students.$id._index.tsx",
  "routes/students.$id.statistics.tsx",
  "routes/students.$id.gradings.tsx",
  "routes/students.$id.grade.tsx",
  "routes/students.$id._components/StudentDetailErrorBoundary.tsx",
  "routes/students.$id._components/StudentBasicInfo.tsx",
  "routes/students.$id._components/StudentDeepCounselSection.tsx",
  "routes/students.$id._components/GrowthEditorSheet.tsx",
  "routes/students.$id._components/StudentAiSummaryCard.tsx",
  "routes/students.$id._components/StudentGradingChart.tsx",
  "routes/students.$id._components/StudentKnowledgeAnnotations.tsx",
  "routes/students.$id._components/StudentRaidUsageChart.tsx",
  "routes/students.$id._components/StudentRaidUsageChartModel.ts",
  "routes/students.$id._components/StudentRaidSummaryCard.tsx",
  "routes/students.$id._components/StudentRaidSummaryModel.ts",
  "routes/students.$id._components/StudentRaidInvestmentChart.tsx",
  "routes/students.$id._components/StudentBossUsageChart.tsx",
  "routes/students.$id._components/StudentDifficultyUsageChart.tsx",
  "routes/students.$id._components/StudentDifficultyUsageModel.ts",
  "routes/students.$id._components/StudentSynergyPartners.tsx",
  "routes/students.$id._components/StudentRaidRecordList.tsx",
  "routes/students.$id._components/UsageBarChart.tsx",
  "routes/students.$id._components/raidTierVisual.ts",
  "routes/students.$id._components/formatUsagePercent.ts",
  "routes/chat._components/AnswerBlocks.tsx",
  "routes/chat._components/AnswerFeedback.tsx",
  "routes/chat._components/AnswerLinks.tsx",
  "routes/chat._components/ChatHistoryPanel.tsx",
  "routes/chat._components/QuestionChat.tsx",
  "routes/chat._components/chat-client.ts",
  "routes/chat._components/chat-ui-state.ts",
  "routes/community.tsx",
  "routes/community._components/FeedTypeChips.tsx",
  "routes/community._components/feed-type-filter.ts",
  "routes/ai.recruit.tsx",
  "routes/ai._index.tsx",
  "routes/futures.tsx",
  "routes/guide.tsx",
  "routes/guide._index.tsx",
  "routes/guide.recruitment.tsx",
  "routes/guide._components/guide-content.ts",
  "routes/guide._components/guide-context.ts",
  "routes/guide._components/GuideDiagram.tsx",
  "routes/guide._components/GuideStageSection.tsx",
  "routes/guide._components/GuideTopicSection.tsx",
  "routes/guide._components/recruitment-guide-content.ts",
  "routes/guide._components/use-hash-focus.ts",
  "routes/guide.recruitment._components/CostQuestion.tsx",
  "routes/guide.recruitment._components/GuideQuestion.tsx",
  "routes/guide.recruitment._components/QuestionNav.tsx",
  "routes/guide.recruitment._components/RateQuestion.tsx",
  "routes/guide.recruitment._components/StaticQuestions.tsx",
  "routes/futures._components/futures-navigation.ts",
  "routes/futures._components/futures-view-state.ts",
  "routes/futures._components/use-futures-navigation.ts",
  "routes/futures._components/recruitment-opinion-tutorial.ts",
  "routes/futures._components/viewer-state.ts",
  "routes/_index.tsx",
  "routes/_index._components/home-format.ts",
  "routes/_index._components/home-viewer-state.ts",
  "routes/_index._components/HomePrimitives.tsx",
  "routes/_index._components/HomeEventSection.tsx",
  "routes/_index._components/HomeRecruitmentSection.tsx",
  "routes/_index._components/HomeRaidSection.tsx",
  "routes/_index._components/HomeContentSection.tsx",
  "routes/_index._components/HomeBottomSection.tsx",
  "routes/_index._components/HomeAside.tsx",
  "routes/_index._components/HomeSkeleton.tsx",
  "routes/_index._components/HomeHeader.tsx",
  "routes/_index._components/HomeMain.tsx",
  "routes/news.tsx",
  "routes/news._components/news-scroll-state.ts",
  "routes/products._index.tsx",
  "routes/products.recruit-tickets.tsx",
  "routes/products.recruit-tickets._components/RecruitTicketCard.tsx",
  "routes/products.recruit-tickets._components/recruit-ticket-format.ts",
  "routes/posts.$uid.tsx",
  "routes/scanner.tsx",
  "routes/scanner._index.tsx",
  "routes/scanner.resource.tsx",
  "routes/scanner.student.tsx",
  "routes/scanner._components/ScannerFileList.tsx",
  "routes/scanner._components/ScannerImageDialog.tsx",
  "routes/scanner._components/ScannerJobSkeleton.tsx",
  "routes/scanner._components/ScannerJobsPanel.tsx",
  "routes/scanner._components/ScannerUploadSection.tsx",
  "routes/scanner._components/ScannerUploadTargetGuide.tsx",
  "routes/scanner._components/UploadQuotaMeter.tsx",
  "routes/scanner._components/scanner-client.ts",
  "routes/scanner._components/scanner-messages.ts",
  "routes/scanner._components/scanner-step-body.ts",
  "routes/scanner._components/scanner-upload.ts",
  "routes/scanner._components/sha256-client.ts",
  "routes/scanner._components/sha256.ts",
  "routes/scanner._components/sha256.worker.ts",
  "routes/scanner._components/useScannerJob.ts",
  "routes/scanner._components/useScannerQuota.ts",
  "routes/scanner.resource._components/ResourceScanner.tsx",
  "routes/scanner.resource._components/resource-cell-review.tsx",
  "routes/scanner.student._components/StudentScanner.tsx",
  "routes/contact._index.tsx",
  "routes/coupons.tsx",
  "routes/contact.$uid.tsx",
  "routes/developers.tsx",
  "routes/developers._index.tsx",
  "routes/developers.docs.tsx",
  "routes/developers.keys.tsx",
  "routes/developers.history.tsx",
  "routes/developers._components/ApiDocsComponents.tsx",
  "routes/developers._components/ApiDocsToc.tsx",
  "routes/developers._components/OAuthGuide.tsx",
  "routes/developers._components/api-key-expiry.ts",
  "routes/connect.export._index.tsx",
  "routes/connect.import._index.tsx",
  "routes/connect.import.$draftUid.tsx",
  "routes/connect._components/connect-navigation.tsx",
  "routes/connect._components/ConnectStateMessage.tsx",
  "routes/connect._components/PendingSyncDraftList.tsx",
  "routes/connect._components/sync-draft-labels.ts",
  "routes/connect._components/TierFace.tsx",
  "routes/connect.import._components/review-shared.tsx",
  "routes/connect.import._components/review-types.ts",
  "routes/connect.import._components/StudentStateDraftReview.tsx",
  "routes/connect.import._components/SyncDraftReview.tsx",
  "routes/data-history.tsx",
  "routes/data-history._components/HistoryList.tsx",
  "routes/students.tsx",
  "routes/students._index.tsx",
  "routes/students._components/student-directory-cookie.ts",
  "routes/students._components/use-student-directory-filter-state.ts",
  "routes/events.$uid.tsx",
  "routes/events.$uid._index.tsx",
  "routes/events.$uid.$.tsx",
  "routes/events.$uid.shop.tsx",
  "routes/events.$uid.shop._index.tsx",
  "routes/events.$uid.shop.card-flip.tsx",
  "routes/events.$uid.shop.card-game.tsx",
  "routes/events.$uid._components/CardGameScreen.tsx",
  "routes/events.$uid.shop.event-location.tsx",
  "routes/events.$uid._components/EventLocationScreen.tsx",
  "routes/events.$uid.recruitment-simulator.tsx",
  "routes/events.$uid.treasure-hunt.tsx",
  "routes/events.$uid._components/CardFlipScreen.tsx",
  "routes/events.$uid._components/CloudSlashIcon.tsx",
  "routes/events.$uid._components/event-screens.tsx",
  "routes/events.$uid._components/JankenScreen.tsx",
  "routes/events.$uid.shop.janken.tsx",
  "routes/events.$uid._components/EventOpinions.tsx",
  "routes/events.$uid._components/EventShopCalculator.tsx",
  "routes/events.$uid._components/EventShopController.tsx",
  "routes/events.$uid._components/ShopMobileResultBar.tsx",
  "routes/events.$uid._components/shop/EventShopPicker.tsx",
  "routes/events.$uid._components/shop/shop-model.ts",
  "routes/events.$uid._components/shop/shop-ui.tsx",
  "routes/events.$uid._components/shop/ShopBalanceSection.tsx",
  "routes/events.$uid._components/shop/ShopBonusSection.tsx",
  "routes/events.$uid._components/shop/ShopItemsSection.tsx",
  "routes/events.$uid._components/shop/ShopMinigameSection.tsx",
  "routes/events.$uid._components/shop/ShopResultPanel.tsx",
  "routes/events.$uid._components/shop/ShopStagesSection.tsx",
  "routes/events.$uid._components/TreasureHuntScreen.tsx",
  "routes/events.$uid._components/event-shop-availability.ts",
  "routes/events._index.tsx",
  "routes/events._index._components/EventBanner.tsx",
  "routes/events._index._components/EventCard.tsx",
  "routes/events._index._components/EventFilterPanel.tsx",
  "routes/events._index._components/event-schedule.ts",
  "routes/lives.$uid.tsx",
  "routes/$username.tsx",
  "routes/$username._components/UserFollowButton.tsx",
  "routes/$username._components/UserHeaderDetails.tsx",
  "routes/$username._components/user-layout.ts",
  "routes/$username._index.tsx",
  "routes/$username._index._components/OfficialAccountNotice.tsx",
  "routes/$username._index._components/ProfileRecordSummary.tsx",
  "routes/$username.friends.tsx",
  "routes/$username.futures.tsx",
  "routes/$username.futures._components/FavoriteEventCard.tsx",
  "routes/$username.futures._components/favorite-events.ts",
  "routes/$username.friends._components/FriendList.tsx",
  "routes/$username.students.tsx",
  "routes/$username.students._components/growth-edit-state.ts",
  "routes/$username.students._components/growth-layout.ts",
  "routes/$username.students._components/ResultToast.tsx",
  "routes/$username.students._components/ShareStudentGrowthButton.tsx",
  "routes/$username.students._components/StudentGrowthTable.tsx",
  "routes/$username.students._components/students-filter.ts",
  "routes/$username.students._components/StudentsFilterPanel.tsx",
  "routes/$username.students._components/StudentsGrid.tsx",
  "routes/$username.students._components/TierMark.tsx",
  "routes/$username.pickups._components/PickupEventPicker.tsx",
  "routes/$username.pickups._components/PickupHistoryImporter.tsx",
  "routes/$username.pickups._components/PickupHistoryList.tsx",
  "routes/$username.pickups._components/PickupHistoryView.tsx",
  "routes/$username.pickups._components/PickupStats.tsx",
  "routes/$username.pickups._components/PickupStudentList.tsx",
  "routes/$username.pickups._components/PickupStudentPicker.tsx",
  "routes/$username.pickups._components/pickup-record-validation.ts",
  "routes/$username.pickups._components/pickup-record.ts",
  "routes/$username.pickups._index.tsx",
  "routes/$username_.pickups.edit.$id.tsx",
  "routes/$username._components/UserStateMessage.tsx",
  "routes/$username.raids._index.tsx",
  "routes/$username.raids._components/RaidRecordPageError.tsx",
  "routes/$username.raids._components/raid-record-form.server.ts",
  "routes/$username.raids._components/raid-record-list-query.ts",
  "routes/$username.raids._components/raid-record-owner.server.ts",
  "routes/$username.raids._components/raid-record-table.server.ts",
  "routes/$username_.raids.$id.tsx",
  "routes/$username_.raids.$id_.edit.tsx",
  "routes/$username_.raids.new.tsx",
  "routes/$username_.raids.table.tsx",
  "routes/raids.$raidType.$seasonIndex.tsx",
  "routes/raids.$raidType.$seasonIndex._index.tsx",
  "routes/raids.$raidType.$seasonIndex.students.tsx",
  "routes/raids.$raidType.$seasonIndex.combos.tsx",
  "routes/raids.$raidType.$seasonIndex.ranks.tsx",
  "routes/raids.$raidType.$seasonIndex.compare.tsx",
  "routes/raids.$raidType.$seasonIndex.videos.tsx",
  "routes/raids.$raidType.$seasonIndex._components/FilterChoiceRow.tsx",
  "routes/raids.$raidType.$seasonIndex._components/RaidChartMyRecord.tsx",
  "routes/raids.$raidType.$seasonIndex._components/RaidPartyListParts.tsx",
  "routes/raids.$raidType.$seasonIndex._components/RaidRangeSnapshot.tsx",
  "routes/raids.$raidType.$seasonIndex._components/RaidRankStudentPicker.tsx",
  "routes/raids.$raidType.$seasonIndex._components/RaidScoreHistogram.tsx",
  "routes/raids.$raidType.$seasonIndex._components/RaidScoreHistogramBars.tsx",
  "routes/raids.$raidType.$seasonIndex._components/RaidSeasonFrame.tsx",
  "routes/raids.$raidType.$seasonIndex._components/RaidUnavailableState.tsx",
  "routes/raids.$raidType.$seasonIndex._components/RaidVideosPanel.tsx",
  "routes/raids.$raidType.$seasonIndex._components/StudentValueRows.tsx",
  "routes/raids.$raidType.$seasonIndex._components/raid-range-stats.ts",
  "routes/raids.$raidType.$seasonIndex._components/raid-score-distribution-model.ts",
  "routes/raids.$raidType.$seasonIndex._components/use-raid-ranks.ts",
  "routes/raids.$raidType.$seasonIndex._components/use-ranks-data.ts",
  "routes/raids.$raidType.$seasonIndex._components/use-score-distribution.ts",
  "routes/furniture.tsx",
  "routes/furniture._components/action-data.ts",
  "routes/furniture._components/furniture-state.ts",
  "routes/furniture._components/FurnitureQuantityField.tsx",
  "routes/furniture._components/FurnitureCatalogScreen.tsx",
  "routes/timelines.$uid.tsx",
  "routes/timelines._index.tsx",
  "routes/timelines.parties.$username.tsx",
  "routes/timelines.parties._components/PartiesRouteError.tsx",
  "routes/timelines.parties._components/PartyView.tsx",
  "routes/timelines.parties._components/UserPartiesScreen.tsx",
  "routes/more._index.tsx",
  "routes/story.tsx",
  "routes/story._index.tsx",
  "routes/story.main.tsx",
  "routes/story.mini.tsx",
  "routes/story.group.tsx",
  "routes/story._components/GroupStoryBlock.tsx",
  "routes/story._components/MainStoryReleaseOrder.tsx",
  "routes/story._components/MainStoryStoryOrder.tsx",
  "routes/story._components/StoryParts.tsx",
  "routes/story._components/story-screens.ts",
  "routes/raids._index.tsx",
  "routes/raids._components/RaidPortalClearChart.tsx",
  "routes/raids._components/RaidPortalHero.tsx",
  "routes/raids._components/RaidPortalScreen.tsx",
  "routes/raids._components/RaidPortalSeasonDirectory.tsx",
  "routes/raids._components/RaidPortalStudentUsage.tsx",
  "routes/raids._components/RaidPortalVideoCard.tsx",
  "routes/raids._components/raid-portal-parts.tsx",
  "routes/edit.leave.tsx",
  "routes/edit.leave._components/AccountLeaveNotice.tsx",
  "routes/edit.passkey.tsx",
  "routes/edit.passkey._index.tsx",
  "routes/edit.passkey.$uid.tsx",
  "routes/edit.passkey._components/PasskeyDeleteConfirmation.tsx",
  "routes/privacy.tsx",
  "routes/terms.tsx",
  "routes/unauthorized.tsx",
  "routes/unauthorized._components/UnauthorizedState.tsx",
  "routes/utils.event-shop.tsx",
  "routes/utils.event-shop._components/EventShopEmptyState.tsx",
  "routes/utils.raidscore.tsx",
  "routes/utils.raidscore._components/CalculatorParts.tsx",
  "routes/utils.raidscore._components/ScoreToTimeCalculator.tsx",
  "routes/utils.raidscore._components/TimeToScoreCalculator.tsx",
  "routes/register.tsx",
  "routes/notifications.tsx",
  "routes/notifications._components/NotificationConnectionPanel.tsx",
  "routes/notifications._components/NotificationGroups.tsx",
  "routes/notifications._components/notification-autosave.ts",
  "routes/notifications._components/useNotificationAutosave.ts",
  "routes/timeline-extractor._index.tsx",
  "routes/timeline-extractor.$uid.tsx",
  "routes/timeline-extractor._components/extraction-view.ts",
  "routes/timeline-extractor._components/use-extraction-view.ts",
  "routes/timeline-extractor._components/editor-draft.server.ts",
  "routes/timeline-extractor._components/entry-access.server.ts",
  "routes/timeline-extractor._components/route-data.server.ts",
  "routes/timeline-extractor._components/source-video.server.ts",
  "routes/timeline-extractor._components/submit.server.ts",
  "routes/timeline-extractor._components/worker-progress.server.ts",
  "routes/timeline-extractor._components/worker-request.server.ts",
];
// Allowed exceptions: the file, the line pattern, and the reason.
const v2GuardExceptions: { file: string; pattern: RegExp; reason: string }[] = [
  {
    file: "routes/timelines.$uid.tsx",
    pattern: /"~\/components\/features\/walkthrough-timeline\/useWalkthroughViewerWindow"/,
    reason: "The timeline viewer window stays on the 1.x viewer until MLLG-73 redesigns it.",
  },
  {
    file: "routes/notifications._components/NotificationConnectionPanel.tsx",
    pattern: /color="#5865F2"/,
    reason: "The Discord logo keeps the brand color of the Discord guidelines, which no token expresses.",
  },
];

const colorPrefixes =
  "ring-offset|border-[trblxyse]|bg|text|border|ring|outline|fill|stroke|from|via|to|divide|placeholder|caret|accent|decoration|shadow";
const utilityValue = new RegExp(`(?<![\\w-])(?:${colorPrefixes})-(\\[[^\\]]*\\]|\\w[\\w./%-]*)`, "g");
const hues =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const semanticColors =
  "background|foreground|(?:card|popover|primary|secondary|muted|accent)(?:-foreground)?|destructive|border|input|ring|sidebar(?:-[a-z]+)*|chart-\\d|floating(?:-[a-z]+)*";
const forbiddenColorValue = new RegExp(`^(?:white|black|(?:${hues})(?:-\\d{2,3})?|${semanticColors})(?:\\/[\\d.]+)?$`);
// CSS named colors. A bracket value that is one of these (for example `bg-[red]`) is a color; other keywords such as `thin` are not.
const cssColorKeywords =
  "aliceblue|antiquewhite|aqua|aquamarine|azure|beige|bisque|black|blanchedalmond|blue|blueviolet|brown|burlywood|cadetblue|chartreuse|chocolate|coral|cornflowerblue|cornsilk|crimson|cyan|darkblue|darkcyan|darkgoldenrod|darkgray|darkgreen|darkgrey|darkkhaki|darkmagenta|darkolivegreen|darkorange|darkorchid|darkred|darksalmon|darkseagreen|darkslateblue|darkslategray|darkslategrey|darkturquoise|darkviolet|deeppink|deepskyblue|dimgray|dimgrey|dodgerblue|firebrick|floralwhite|forestgreen|fuchsia|gainsboro|ghostwhite|gold|goldenrod|gray|green|greenyellow|grey|honeydew|hotpink|indianred|indigo|ivory|khaki|lavender|lavenderblush|lawngreen|lemonchiffon|lightblue|lightcoral|lightcyan|lightgoldenrodyellow|lightgray|lightgreen|lightgrey|lightpink|lightsalmon|lightseagreen|lightskyblue|lightslategray|lightslategrey|lightsteelblue|lightyellow|lime|limegreen|linen|magenta|maroon|mediumaquamarine|mediumblue|mediumorchid|mediumpurple|mediumseagreen|mediumslateblue|mediumspringgreen|mediumturquoise|mediumvioletred|midnightblue|mintcream|mistyrose|moccasin|navajowhite|navy|oldlace|olive|olivedrab|orange|orangered|orchid|palegoldenrod|palegreen|paleturquoise|palevioletred|papayawhip|peachpuff|peru|pink|plum|powderblue|purple|rebeccapurple|red|rosybrown|royalblue|saddlebrown|salmon|sandybrown|seagreen|seashell|sienna|silver|skyblue|slateblue|slategray|slategrey|snow|springgreen|steelblue|tan|teal|thistle|tomato|turquoise|violet|wheat|white|whitesmoke|yellow|yellowgreen";
const namedColorValue = new RegExp(`^\\[(?:${cssColorKeywords})\\]$`, "i");
const colorLiteral = /#[0-9a-fA-F]{3,8}\b|\b(?:oklch|oklab|rgba?|hsla?|color-mix)\(/;
const literalDuration = /\b\d+(?:\.\d+)?(?:ms|s)\b/;
const cubicBezier = /cubic-bezier\(/;
const utilityDuration = /(?<![\w-])duration-(?:\d|\[)/;
const utilityEase = /(?<![\w-])ease-(?:linear|in|out|in-out|\[)/;
// Hover feedback never moves or resizes an element (Motion in design-system-v2.md).
const hoverMotion = /(?:^|[\s"'`:])(?:group-|peer-)?hover:(?:[\w-]+:)*-?(?:scale|translate|rotate|skew)-/;
const importSpecifier = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["']([^"']+)["']/g;
// 1.x color variables (semantic names, `--color-<hue>-<shade>`, white, black) referenced through var().
// Also matches the Tailwind 4 shorthand `prefix-(--name)` and `prefix-(color:--name)`.
const colorVariable = new RegExp(
  `(?:var\\(|(?<![\\w-])(?:${colorPrefixes})-\\()\\s*(?:color:)?--(?:color-)?(?:${semanticColors}|white|black|(?:${hues})(?:-\\d{2,3})?)\\s*[,)]`,
);

function v2SourceFiles(): string[] {
  return sourceFiles(join(appRoot, v2Root)).map((path) => relative(appRoot, path).split(sep).join("/"));
}

function guardedFiles(): string[] {
  return [...v2SourceFiles(), ...migratedRouteFiles];
}

function isForbiddenImport(file: string, specifier: string): boolean {
  const target = specifier.startsWith("~/")
    ? specifier.slice(2)
    : specifier.startsWith(".")
      ? relative(appRoot, resolve(appRoot, dirname(file), specifier))
      : "";
  return /^components\/(?:primitives|features)(?:\/|$)/.test(target.split(sep).join("/"));
}

function isForbiddenColor(value: string): boolean {
  if (!value.startsWith("[")) {
    return forbiddenColorValue.test(value);
  }
  // A `color:` type hint is allowed only when it points at a v2 variable.
  const typeHint = value.startsWith("[color:") && !/^\[color:(?:var\()?--(?:color-)?v2-/.test(value);
  return typeHint || colorLiteral.test(value) || namedColorValue.test(value);
}

function hasStyleViolation(line: string): boolean {
  if (colorLiteral.test(line) || literalDuration.test(line) || cubicBezier.test(line)) {
    return true;
  }
  if (colorVariable.test(line) || utilityDuration.test(line) || utilityEase.test(line) || hoverMotion.test(line)) {
    return true;
  }
  return [...line.matchAll(utilityValue)].some(([, value]) => isForbiddenColor(value));
}

function lineOf(source: string, offset: number): number {
  return source.slice(0, offset).split("\n").length;
}

function findSourceViolations(file: string, source: string, exceptions = v2GuardExceptions): string[] {
  const lines = source.split("\n");
  // Imports are matched over the whole source. The reported line is the one holding the module path.
  const importLines = [...source.matchAll(importSpecifier)].flatMap((match) => {
    const specifier = match[1];
    const offset = (match.index ?? 0) + match[0].length - 1 - specifier.length;
    return isForbiddenImport(file, specifier) ? [lineOf(source, offset)] : [];
  });
  const styleLines = lines.flatMap((line, index) => (hasStyleViolation(line) ? [index + 1] : []));
  return [...new Set([...importLines, ...styleLines])]
    .sort((a, b) => a - b)
    .filter((line) => !exceptions.some((item) => item.file === file && item.pattern.test(lines[line - 1])))
    .map((line) => `app/${file}:${line}`);
}

function findGuardViolations(): string[] {
  return guardedFiles().flatMap((file) => findSourceViolations(file, readFileSync(join(appRoot, file), "utf8")));
}

const importViolationFixtures: [string, string][] = [
  ["components/v2/features/Fixture.tsx", `import { Button } from "~/components/primitives/Button";`],
  ["components/v2/layout/Fixture.tsx", `import { Panel } from "../../primitives/Panel";`],
  ["components/v2/features/Fixture.tsx", `const Card = lazy(() => import("~/components/features/students/Card"));`],
  ["routes/fixture.tsx", `export { Page } from "~/components/features/layout/Page";`],
  ["routes/fixture.tsx", `import "../components/primitives/SectionCard";`],
  [
    "components/v2/features/Fixture.tsx",
    `const Card = lazy(() => import(\n  "~/components/features/students/StudentCard"\n));`,
  ],
  ["components/v2/features/Fixture.tsx", `import { Button } from\n  "~/components/primitives/Button";`],
];

const styleViolationFixtures: [string, string][] = [
  ["components/v2/features/Fixture.tsx", `<div className="bg-neutral-100" />`],
  ["components/v2/features/Fixture.tsx", `<p className="text-red-500" />`],
  ["components/v2/features/Fixture.tsx", `<p className="text-white" />`],
  ["components/v2/features/Fixture.tsx", `<div className="bg-card text-muted-foreground" />`],
  ["components/v2/features/Fixture.tsx", `<div className="border-border" />`],
  ["components/v2/features/Fixture.tsx", `<div className="bg-[#fff]" />`],
  ["components/v2/features/Fixture.tsx", `<p className="text-[oklch(0.5_0_0)]" />`],
  ["components/v2/features/Fixture.tsx", `<div className="shadow-black/10" />`],
  ["components/v2/features/Fixture.tsx", `<div className="ring-primary" />`],
  ["components/v2/features/Fixture.tsx", `<div className="duration-200" />`],
  ["components/v2/features/Fixture.tsx", `<div className="duration-[200ms]" />`],
  ["components/v2/features/Fixture.tsx", `<div className="ease-in" />`],
  ["components/v2/features/Fixture.tsx", `<div className="ease-[cubic-bezier(0,0,0,1)]" />`],
  ["components/v2/features/Fixture.tsx", `<div style={{ color: "#fff" }} />`],
  ["components/v2/features/Fixture.css", `  color: #fff;`],
  ["components/v2/features/Fixture.css", `  background: oklch(0.5 0 0);`],
  ["components/v2/features/Fixture.css", `  transition: opacity 200ms ease;`],
  ["components/v2/features/Fixture.css", `  transition-timing-function: cubic-bezier(0.2, 0, 0, 1);`],
  ["routes/fixture.tsx", `<div className="bg-neutral-50" />`],
  ["components/v2/features/Fixture.tsx", `<div className="bg-[var(--card)]" />`],
  ["components/v2/features/Fixture.tsx", `<p className="text-[var(--color-neutral-500)]" />`],
  ["components/v2/features/Fixture.css", `  color: var(--muted-foreground);`],
  ["components/v2/features/Fixture.css", `  background: var(--color-red-500);`],
  ["components/v2/features/Fixture.tsx", `<div className="border-t-red-500" />`],
  ["components/v2/features/Fixture.tsx", `<div className="border-x-border" />`],
  ["components/v2/features/Fixture.tsx", `<div className="bg-[red]" />`],
  ["components/v2/features/Fixture.tsx", `<p className="text-[color:rebeccapurple]" />`],
  ["components/v2/features/Fixture.tsx", `<div className="bg-(--card)" />`],
  ["components/v2/features/Fixture.tsx", `<div className="bg-(color:--muted)" />`],
  ["components/v2/features/Fixture.tsx", `<a className="hover:scale-105" />`],
  ["components/v2/features/Fixture.tsx", `<a className="[@media(hover:hover)_and_(pointer:fine)]:hover:scale-105" />`],
  ["components/v2/features/Fixture.tsx", `<svg className="group-hover:translate-x-0.5" />`],
  ["routes/fixture.tsx", `<a className="hover:-translate-y-0.5" />`],
];

const allowedFixtures: [string, string][] = [
  [
    "components/v2/features/Fixture.tsx",
    `<div className="bg-v2-canvas text-v2-fg-tertiary ring-v2-focus outline-v2-focus" />`,
  ],
  ["components/v2/features/Fixture.tsx", `<div className="bg-transparent text-current border-inherit" />`],
  ["components/v2/layout/Fixture.tsx", `<div className="py-v2-row-y gap-v2-block-gap min-h-v2-row-min" />`],
  ["components/v2/layout/Fixture.tsx", `<div className="duration-v2-base ease-v2-enter shadow-lg border-2 text-sm" />`],
  ["components/v2/features/Fixture.css", `  outline: 2px solid var(--v2-focus);`],
  ["components/v2/features/Fixture.css", `  transition-duration: var(--transition-duration-v2-base);`],
  ["components/v2/features/Fixture.tsx", `import { Stack } from "~/components/v2/layout/Stack";`],
  ["components/v2/features/Fixture.tsx", `import { Row } from "./Row";`],
  ["components/v2/layout/Fixture.tsx", `import { formatDate } from "~/lib/date";`],
  ["components/v2/features/Fixture.tsx", `<div className="bg-[var(--v2-canvas)]" />`],
  ["components/v2/features/Fixture.css", `  padding-bottom: var(--mobile-nav-height);`],
  ["components/v2/features/Fixture.tsx", `<div className="border-t-v2-inset" />`],
  ["components/v2/features/Fixture.tsx", `<div className="bg-(--v2-surface)" />`],
  ["components/v2/features/Fixture.tsx", `<p className="text-[13px] border-[1.5px]" />`],
  ["components/v2/features/Fixture.tsx", `<div className="bg-[url(/a.png)]" />`],
  ["components/v2/features/Fixture.tsx", `<div className="border-[thin] bg-[transparent]" />`],
  ["components/v2/features/Fixture.tsx", `<a className="hover:opacity-80 v2-interaction-transition" />`],
  ["components/v2/features/Fixture.tsx", `<svg className="motion-safe:transition-transform group-open:rotate-180" />`],
];

describe("design system 2.0 source guard", () => {
  it("keeps 2.0 files off 1.x components, non-v2 colors, durations, and easings, and hover motion", () => {
    expect(findGuardViolations()).toEqual([]);
  });

  it("flags 1.x imports and non-v2 styling in 2.0 and migrated-route sources", () => {
    const missed = [...importViolationFixtures, ...styleViolationFixtures]
      .filter(([file, source]) => findSourceViolations(file, source).length === 0)
      .map(([file, source]) => `${file}: ${source}`);
    expect(missed).toEqual([]);
  });

  it("accepts v2 tokens, v2 imports, and allowed literals", () => {
    expect(allowedFixtures.flatMap(([file, source]) => findSourceViolations(file, source))).toEqual([]);
  });

  it("applies an exception only to its listed file and pattern", () => {
    const exceptions = [{ file: "components/v2/features/Fixture.tsx", pattern: /bg-card/, reason: "fixture" }];
    const source = `<div className="bg-card" />`;
    expect(findSourceViolations("components/v2/features/Fixture.tsx", source, exceptions)).toEqual([]);
    expect(findSourceViolations("routes/fixture.tsx", source, exceptions)).toHaveLength(1);
  });

  it("reports the line that holds the module path of a multi-line import", () => {
    const source = `import { Button } from\n  "~/components/primitives/Button";`;
    expect(findSourceViolations("components/v2/features/Fixture.tsx", source)).toEqual([
      "app/components/v2/features/Fixture.tsx:2",
    ]);
  });
});
