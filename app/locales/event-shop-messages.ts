import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import {
  boxGachaLocale,
  cardFlipLocale,
  cardGameLocale,
  jankenLocale,
  minigameDescription,
  roadPuzzleLocale,
  treasureHuntLocale,
} from "~/locales/ko";

// The minigame screens' text in both site languages. The Korean text stays in `~/locales/ko`.

const number = (value: number) => value.toLocaleString("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const plural = (count: number, one: string, other = `${one}s`) => `${number(count)} ${count === 1 ? one : other}`;

export const cardFlipMessages = defineMessages({
  ko: {
    ...cardFlipLocale,
    rarityName: (rarity: string) => `${rarity} 등급`,
    rewardAmount: (name: string, quantity: number) => `${name} ${quantity.toLocaleString("ko-KR")}개`,
    rewardQuantity: (quantity: number) => `${quantity.toLocaleString("ko-KR")}개`,
    planTableLabel: "현재 계획 재화 표",
    currencyColumn: "재화",
    neededColumn: "필요",
    obtainedColumn: "획득",
    balanceColumn: "남음/부족",
    cardListLabel: "카드별 보상",
    resultTitle: "계산 결과",
  },
  en: {
    rarityName: (rarity: string) => `${rarity} rarity`,
    rewardAmount: (name: string, quantity: number) => `${name} ×${number(quantity)}`,
    rewardQuantity: (quantity: number) => `×${number(quantity)}`,
    planTableLabel: "Currencies in the current plan",
    currencyColumn: "Currency",
    neededColumn: "Needed",
    obtainedColumn: "Obtained",
    balanceColumn: "Left/Short",
    cardListLabel: "Rewards by card",
    resultTitle: "Results",
    menuTitle: "Card Shop",
    menuDescription: "Compare the currency each strategy spends and the rewards to expect",
    minigameDescription: "Calculated from the expected value of the selected strategy",
    countLabel: "Cards to Flip",
    strategyTitle: "Compare Strategies",
    strategyDescription:
      "Compares what each strategy spends and earns for the same number of cards. Only the selected strategy counts in the shop calculation",
    strategyControlLabel: "Card Shop strategy",
    strategies: {
      "one-open": {
        label: (_count: number) => "Open 1 Card",
        shortLabel: "Open 1 Card",
        rule: () => "Opens 1 card, then shuffles right away",
      },
      "sr-reset": {
        label: (_count: number) => "Shuffle on SR+",
        shortLabel: "Shuffle on SR+",
        rule: (_count: number) => "Shuffles when an SR or higher card appears",
      },
      "all-open": {
        label: (_count: number) => "Open All",
        shortLabel: "Open All",
        rule: (count: number) => `Always opens all ${count} cards`,
      },
    },
    costLabel: "Currency Spent",
    rewardLabel: "Rewards",
    rewardHeaders: { resource: "Reward", quantity: "Expected" },
    noCardCountTitle: "Enter the number of cards to flip",
    noCardCountDescription: "Enter a card count to compare what each strategy spends and earns",
    averageRewards: "Expected Rewards",
    studentNameUnavailable: "Student name unavailable",
    resourceNameUnavailable: "Couldn't load the item name",
    amountUnavailable: "Can't calculate",
    maximumAmount: "Highest Expected",
    maximumAmountDescription: "The highest expected amount before rounding",
    averageBadge: "Expected",
    averageDisclosure: "These are expected values, so what you get may differ",
    listLinkTitle: "Compare strategies and card rewards",
    listLinkDescription: (count: number) =>
      `See what the three strategies spend and earn, and the rewards for all ${plural(count, "card")}`,
    listLinkDescriptionWithoutCount: "See what the three strategies spend and earn, and what each card rewards",
    cardListTitle: (count: number) => `Card Rewards (${plural(count, "Card")})`,
    cardListDescription: "What you can get from flipping 1 card. The flip order doesn't matter",
    currentPlan: "Current Plan",
    currentPlanDescription: "Uses the same inputs as the shop calculator",
    strategyLabel: "Strategy",
    minigameRequiredLabel: "Card Shop",
    averageMinigameLabel: "Card Shop (expected)",
    returnToCalculator: "Back to shop calculator",
    returnToCalculatorDescription: "Change purchase and owned amounts in the shop calculator",
    noCardCountShortDescription: "Enter a card count to see the result of the selected strategy",
    unavailableTitle: "Card reward details aren't available yet",
    unavailableDescription: "The shop calculator can't calculate the Card Shop either",
    invalidTitle: "Couldn't load the card reward details",
    invalidDescription: "Some card details are invalid, so the shop calculator can't calculate the Card Shop either",
    rarity: {
      1: { text: "N", color: "grey" },
      2: { text: "R", color: "blue" },
      3: { text: "SR", color: "orange" },
      4: { text: "SSR", color: "purple" },
    },
  },
});

export const boxGachaMessages: Record<SiteLanguage, typeof boxGachaLocale> = {
  ko: boxGachaLocale,
  en: {
    costLabel: "Currency Spent",
    rewardLabel: "Rewards",
    compositionTitle: "Box Contents",
    roundTabsLabel: "Round",
    roundsLabel: (rounds: number[]) => `${rounds.length === 1 ? "Round" : "Rounds"} ${rounds.join(", ")}`,
    repeatsFromLabel: (round: number) => `From round ${round}`,
    drawCostLabel: "Cost per Draw",
    drawCountLabel: "Draws per Box",
    drawCountValue: (count: number) => number(count),
    boxCostLabel: "Cost per Box",
    prizeTag: "Prize",
    compositionInvalid: "Couldn't load the information",
  },
};

export function localizedMinigameDescription(minigameType: string, language: SiteLanguage): string | null {
  if (language === "ko") return minigameDescription(minigameType);
  if (minigameType === "card_flip") return cardFlipMessages.en.minigameDescription;
  if (minigameType === "fortune_gacha") return "Expected rewards are averages and don't include any bonuses";
  if (minigameType === "box_gacha") return "Assumes you collect every reward of each round";
  if (minigameType === "clue_search") return "Calculates the clues and rewards of the selected rounds together";
  return null;
}

const treasureRoundAfter = (round: number) => `Round ${round}+`;

export const treasureHuntMessages = defineMessages({
  ko: {
    ...treasureHuntLocale,
    round: (round: number) => `${round}회차`,
    treasureCellLabel: (row: number, column: number, width: number, height: number) =>
      `${row}행 ${column}열, ${width}×${height} 보물`,
    cellPosition: (row: number, column: number) => `${row}행 ${column}열`,
    emptyCell: "빈 칸",
    emptyCellLabel: (position: string) => `${position}, 빈 칸으로 기록됨`,
    pendingCellLabel: (position: string) => `${position}, 확률 계산 중`,
    probabilityCellLabel: (position: string, probability: number, recommended: boolean) =>
      `${position}, 보물 확률 ${probability}%${recommended ? ", 추천 칸" : ""}`,
    selectedNotice: (width: number, height: number) => `${width}×${height} 보물을 선택했어요.`,
    placementNotice: (width: number, height: number) => `${width}×${height} 보물을 놓을 칸을 선택해주세요.`,
    idleNotice: "칸을 선택해 빈 칸 또는 보물 위치를 기록하세요.",
    foundCount: (count: number) => `${count}개 보물 기록`,
    theoreticalRange: (minimum: number, maximum: number) =>
      `이론상 ${minimum.toLocaleString("ko-KR")}~${maximum.toLocaleString("ko-KR")}`,
    shapeCount: (width: number, height: number, count: number) =>
      `${width}×${height} · ${count.toLocaleString("ko-KR")}개`,
  },
  en: {
    round: (round: number) => `Round ${round}`,
    treasureCellLabel: (row: number, column: number, width: number, height: number) =>
      `Row ${row}, column ${column}, ${width}×${height} treasure`,
    cellPosition: (row: number, column: number) => `Row ${row}, column ${column}`,
    emptyCell: "Empty cell",
    emptyCellLabel: (position: string) => `${position}, recorded as empty`,
    pendingCellLabel: (position: string) => `${position}, calculating odds`,
    probabilityCellLabel: (position: string, probability: number, recommended: boolean) =>
      `${position}, ${probability}% treasure chance${recommended ? ", suggested cell" : ""}`,
    selectedNotice: (width: number, height: number) => `Selected a ${width}×${height} treasure.`,
    placementNotice: (width: number, height: number) => `Select a cell for the ${width}×${height} treasure.`,
    idleNotice: "Select a cell to record an empty cell or a treasure position.",
    foundCount: (count: number) => `${plural(count, "treasure")} recorded`,
    theoreticalRange: (minimum: number, maximum: number) => `Theoretical: ${number(minimum)}–${number(maximum)}`,
    shapeCount: (width: number, height: number, count: number) => `${width}×${height} · ${plural(count, "pc", "pcs")}`,
    title: "Treasure Hunt",
    simulatorTitle: "Treasure Hunt Simulator",
    simulatorDescription: "Predict where the treasures are and check the rewards of each round",
    boardTitle: "Treasure Location Odds",
    boardRound: "Round",
    boardCaption: "Numbers are the chance (%) of a treasure",
    boardCalculating: "Calculating",
    boardFailed: "Couldn't calculate the treasure odds.",
    boardInconsistent: "No treasure layout matches your record. Undo your last entry or check the round.",
    recommendation: (count: number, probability: number) =>
      `${plural(count, "suggested cell")} · ${probability}% treasure chance`,
    noRemainingTreasure: "No treasures left",
    allTreasuresFound: "All treasures found",
    emptyBoardHelp: "Tap empty cells to record them, and pick a treasure shape from the list below",
    emptyRecorded: "Empty cell recorded",
    emptyRecordRemoved: "Empty cell removed",
    placementInstruction: (width: number, height: number, orientation: string) =>
      `Tap the top-left cell of the ${width}×${height} ${orientation} treasure`,
    placementOverlap: "This overlaps a recorded cell. Tap another cell.",
    placementOutOfBounds: "This goes off the board. Tap another cell.",
    treasureRecorded: (width: number, height: number) => `Recorded a ${width}×${height} treasure`,
    treasureSelected: (width: number, height: number) => `Selected a ${width}×${height} treasure`,
    clearTreasureRecord: "Remove treasure",
    cancel: "Cancel",
    undo: "Undo",
    reset: "Reset",
    nextRound: "Next round",
    remainingTreasures: "Treasures Left",
    horizontal: "Horizontal",
    vertical: "Vertical",
    place: "Place",
    remainingCount: (remaining: number, total: number) => `${remaining}/${total} left`,
    roundAfter: treasureRoundAfter,
    nextRoundLabel: (roundLabel: string) => `Next round (${roundLabel})`,
    targetRoundLimit: "The Treasure Hunt target round can be 100 at most.",
    roundLimitResult:
      "The target round is over 100, so Sweeps and AP can't be calculated. Lower the target round to 100 or less.",
    top10: "Top 10%",
    typical: "Typical",
    bottom10: "Bottom 10%",
    calculating: "Calculating the Treasure Hunt cost...",
    calculationComplete: "Treasure Hunt cost calculated",
    progress: (percentage: number) => `Calculating ${percentage}%`,
    simulationAssumption: "Results assume you open every treasure",
    totalRewards: "Total Rewards",
    treasureRewards: "Treasure Rewards",
    openRewards: "Open Rewards",
    roundDetails: "Treasures by Round",
    boardSize: "Board Size",
    cellCost: "Cost per Cell",
    openCellReward: "Reward per Cell",
    calculatingShort: "Calculating",
    calculationFailed: "Calculation failed",
    noData: "Treasure Hunt rewards are coming soon",
    incompatible: "The cell cost differs between rounds, so the Treasure Hunt cost can't be calculated",
    failed: "Couldn't calculate the Treasure Hunt cost. Set the target round to 0 to leave the Treasure Hunt out.",
    retry: "Try again",
    selectTarget: "Select a target round",
    provisionalResult: "The Treasure Hunt cost is still being calculated, so the result may change a little",
    failedResult: "The Treasure Hunt cost couldn't be calculated, so Sweeps and AP can't be shown",
  },
});

const roadRewardTileCount = (count: number) => plural(count, "reward cell");

export const roadPuzzleMessages = defineMessages({
  ko: {
    ...roadPuzzleLocale,
    railColumn: "레일 종류",
    highlightRail: { straight: "직선 레일 강조", longCurve: "큰 곡선 레일 강조", shortCurve: "작은 곡선 레일 강조" },
    remainingInput: (type: string) => `${type} ${roadPuzzleLocale.remainingCount}`,
    cell: (row: number | undefined, column: number | undefined) =>
      `${row}${roadPuzzleLocale.rowUnit} ${column}${roadPuzzleLocale.columnUnit}`,
  },
  en: {
    railColumn: "Rail Type",
    highlightRail: {
      straight: "Highlight straight rails",
      longCurve: "Highlight wide curve rails",
      shortCurve: "Highlight tight curve rails",
    },
    remainingInput: (type: string) => `${type} rails left`,
    cell: (row: number | undefined, column: number | undefined) => `Row ${row}, column ${column}`,
    menuTitle: "Railroad Puzzle",
    menuDescription: "Check the maps of each round and the cost of laying rails",
    title: "Railroad Puzzle",
    minimum: "Minimum",
    expected: "Expected",
    maximum: "Maximum",
    totalRewards: "Rewards",
    roundLabel: (round: number) => `Round ${round}`,
    pathRewards: "Route Rewards",
    roundDetails: "Rewards by Round",
    viewerGuide: "Tap a cell to add a spot the route has to pass",
    noData: "No Railroad Puzzle data was found",
    rewardDataMissing: "No Railroad Puzzle reward data was found",
    calculating: "Calculating",
    calculationComplete: "Required resources calculated",
    calculationFailed: "Couldn't calculate the required resources",
    retry: "Try again",
    round: "Round",
    map: "Map",
    mapNumber: (map: number) => `${map}`,
    routeCount: "Needed",
    deckCount: "Deck",
    remainingCount: "Left",
    drawnRequired: "Placed/Needed",
    planTableCaption: "Rails needed and left by type",
    progressTableCaption: "Rails placed, needed and left by type",
    drawnRequiredLabel: (required: number, drawn: number) => `${drawn} placed of ${required} needed`,
    viewerRequiredResources: "Required Resources",
    viewerAdditionalRequiredResources: "Additional Resources",
    canCompleteNow: "You can complete it with the rails you have placed",
    reset: "Reset",
    undo: "Undo",
    noRouteThroughMarks: "No route passes all the marked cells. Check that the round and map are right.",
    reward: "Reward",
    rewardHelp: "Tap the reward cells the route has to pass",
    rewardTileCount: roadRewardTileCount,
    noRouteMapTitle: (title: string, count: number) => `${title}, ${roadRewardTileCount(count)}: no route`,
    rowUnit: "row",
    columnUnit: "column",
    routePassesCell: "on the route",
    shortestDelta: (value: number, expected: boolean) =>
      `${expected ? "About " : ""}${number(value)} more than the shortest route`,
    progressExpectationLive: (value: number) => `About ${number(value)} more resources expected`,
    progressCostHelp:
      "Rails you have placed are left out. The expected value is what you need on average if the remaining rails appear in random order and you stop once the route is complete.",
    railTypes: {
      straight: "Straight",
      longCurve: "Wide Curve",
      shortCurve: "Tight Curve",
    },
    start: "Start",
    end: "End",
    transit: "Stop",
    routeFailed: "Couldn't calculate a route",
    routeNotFound: "No route was found",
    computingRoute: "Calculating",
    viewerCostHelp:
      "The expected value is what you need on average if the remaining rails appear in random order and you stop once the route is complete.",
    plannerPending: "Calculating the Railroad Puzzle cost...",
    plannerFailed: "The Railroad Puzzle cost couldn't be calculated, so Sweeps and AP can't be shown",
    resultTitle: (title: string, total: number, counts: { straight: number; longCurve: number; shortCurve: number }) =>
      `${title}, ${plural(total, "rail")}: ${counts.straight} straight, ${counts.longCurve} wide curve, ${counts.shortCurve} tight curve`,
    mapTitle: (round: number) => `Round ${round} map`,
    loopMapTitle: (map: number) => `Round 7+ map ${map}`,
    loopRound: "Round 7+",
    witnessStep: (index: number, type: string) => `Step ${index + 1}: ${type}`,
  },
});

/** A score in each language's short form: 만 units in Korean and compact units in English. */
export function formatJankenScore(score: number, language: SiteLanguage): string {
  return language === "en" ? compact.format(score) : `${Math.floor(score / 10_000).toLocaleString()}만`;
}

/** The short score of a reward tier's option. The Korean one has no thousands separator. */
export function formatJankenPresetScore(score: number, language: SiteLanguage): string {
  return language === "en" ? compact.format(score) : `${Math.floor(score / 10_000)}만`;
}
const jankenTime = (count: number) => plural(count, "time");

export const jankenMessages = defineMessages({
  // The empty prefixes are where the English sentence puts the words that come before the link.
  ko: {
    ...jankenLocale,
    recruitedSourcePrefix: "",
    inventorySourcePrefix: "",
    customScore: (score: number) => `${score.toLocaleString("ko-KR")}점`,
  },
  en: {
    recruitedSourcePrefix: "From your ",
    customScore: (score: number) => `${number(score)} ${score === 1 ? "point" : "points"}`,
    inventorySourcePrefix: "From the ",
    pageTitle: "Crab Tournament Settings",
    menuTitle: "Crab Tournament",
    gameTitle: "Crab Tournament",
    current: "Current",
    goal: "Goal",
    owned: "Owned",
    noGoal: "None",
    shopLinked: "From shop calculator",
    shopManual: "Enter manually",
    equipmentGoalHint: (count: number) => `Equipment upgrade currency · upgrades all ${count} pieces together`,
    shopCurrencyTarget: (shopCurrency: string) => `${shopCurrency} shortfall`,
    shopCurrencyTargetAmount: (shopCurrency: string, amount: number) => `${number(amount)} ${shopCurrency}`,
    studentGoalTarget: (resource: string, tier: string) => `${resource} ${tier}`,
    scoreGoalTarget: (score: string) => `${score} total score`,
    equipmentGoalTarget: (tier: number) => `Tournament equipment T${tier}`,
    shopAverageMissingWarning:
      "Plays couldn't be calculated because the detailed settings have no average score per play.",
    scoreAverageSummary: "Enter an average score per play to calculate.",
    shopCalculatorLink: "View in shop calculator",
    goals: "Goals",
    steps: "Suggested Order",
    references: "Reference Figures",
    referencesDescription: "Rewards per 1,000 entry currency · total score rewards · equipment upgrade costs",
    expand: "Show",
    summary: "Play Plan",
    studentUnknownName: "Eleph",
    studentUnknownHint: "This event's Eleph student isn't available yet",
    notCalculated: "Not calculated",
    currentTier: "Current Star Level",
    heldQuantity: "Owned",
    currentEquipmentTierShort: "Current Tier",
    targetEquipmentTierShort: "Goal Tier",
    required: "Needed",
    shopCurrencySubtitle: "Shop currency",
    shortfall: (amount: number) => `${number(amount)} short`,
    scoreShortfall: (score: number) => `${number(score)} ${score === 1 ? "point" : "points"} short`,
    largeScoreShortfall: (score: string) => `${score} points short`,
    enough: "Enough",
    reached: "Already reached",
    averageInputPlaceholder: "Enter",
    noGoalsLead: "No goals are set. Calculating only the ",
    noGoalsTail: " needed for the shop.",
    noSteps: "No more stages to play",
    firstClearSummary: (count: number) => plural(count, "first clear"),
    stagePlaysSummary: (stage: string, plays: number) => `${stage} · ${jankenTime(plays)}`,
    approximate: (amount: number) => `About ${number(amount)}`,
    mobileBarCaption: (ap: string) => `Entry currency needed · AP: ${ap}`,
    openSummary: "Open the play plan",
    stageGroups: { story: "Story", normal: "Normal", challenge: "Challenge" },
    conflictTitle: "This plan was changed elsewhere",
    conflictBody: "A plan saved on another device is newer than the one on this screen.",
    overwriteHere: "Overwrite with these values",
    reloadNewer: "Load the newer plan",
    scoreTierLabel: (tier: number, score: number) => `Tier ${tier} · ${number(score)}`,
    initialTierNotice: "Not recruited yet, so the initial Star Level is used.",
    recruitedSourceLabel: "recruited students",
    recruitedSourceSuffix: "",
    inventoryPlanner: "Resource Planner",
    inventorySourceSuffix: (date: string) => `, as of ${date}`,
    currentEquipmentTier: "Current Equipment Tier",
    heldEquipmentCurrency: "Owned Equipment Upgrade Currency",
    clearedStages: "Cleared Stages",
    scoreGoal: "Challenge Total Score",
    equipmentGoal: "Tournament Equipment",
    targetTier: "Goal Star Level",
    manualShopCurrency: "Shop Currency Needed",
    targetScore: "Goal Score",
    averageScore: "Average Score per Play",
    averageScoreShort: "Per Play",
    scorePreset: (score: string, tier: number) => `${score} · Tier ${tier}`,
    scoreAverageRequired: "Enter the average score per play.",
    scoreAverageNeeded: "Average needed",
    prerequisiteStep: "First Clear",
    prerequisiteNote: "Once each · 3★ clear · includes first-clear rewards",
    equipmentStep: (tier: number) => `Up to equipment T${tier}`,
    scoreStep: (score: string) => `${score} total score`,
    remainingStep: "Remaining Goals",
    normalStage: (stage: number) => `Normal ${stage}`,
    storyStage: (stage: number) => `Story ${stage}`,
    challengeStage: "Challenge",
    playCountBadge: (count: number) => `×${count}`,
    stagePlaysPill: (stage: string, plays: number) => `${stage} × ${number(plays)}`,
    multiplierBadge: (multiplier: number, count: number) => `${multiplier}× · ${jankenTime(count)}`,
    multiplierNote: "Multiplier after a 3★ clear",
    scoreResult: (score: number) => `+${number(score)} points expected`,
    equipmentStepResult: (name: string, have: number, need: number, tier: number) =>
      `${name} ${number(have)} / ${number(need)} → equipment T${tier}`,
    studentStepResult: (have: number, need: number) => `Eleph ${number(have)} / ${number(need)}`,
    efficiencyTab: "Efficiency",
    scoreRewardsTab: "Total Score Rewards",
    equipmentTab: "Equipment Upgrades",
    stageColumn: "Stage",
    entryCostColumn: "Entry Cost",
    efficiencyHelp: "Expected amount per 1,000 entry currency · bold is the best efficiency for that reward",
    scoreClaimedHelp: "Rewards up to your current score count as received.",
    targetTag: "Goal",
    showAll: "Show all",
    collapse: "Show less",
    equipmentCostRow: (tier: number, cost: number, cumulative: number) =>
      `Upgrade to T${tier} · ${number(cost)} · ${number(cumulative)} total`,
    entryCurrencyRequired: "Entry Currency Needed",
    requiredApTitle: "Required AP",
    calculationPending: "Calculating...",
    calculationFailed: "Couldn't calculate",
    retryCalculation: "Try again",
    invalidSaveInput: "Check your plan.",
    loginRequired: "Sign in first.",
    unreadableSaveInput: "Couldn't read the request.",
    saveFailed: "Couldn't save the plan.",
    guestSaveFailed: "Couldn't save your progress in this browser.",
    unavailable: "Tournament details aren't available yet.",
    invalid: "Couldn't check the tournament settings.",
    conflict: "The planner changed in another tab or on another device",
    reload: "Load latest",
    overwrite: "Save my input",
    entryCurrency: "Entry Currency",
    studentGrowth: "Student Growth",
    tierLabel: (tier: number) => `${tier}★`,
    weaponTierLabel: (level: number) => `Exclusive Weapon ${level}`,
    shopCurrency: "Shop Currency",
    equipmentCurrency: "Equipment Upgrade Currency",
    stageCleared: (stage: string) => `${stage} cleared`,
    otherReward: "Reward Currency",
  },
});

/** A student's tier goal: stars up to 5, then the level of the exclusive weapon. */
export function formatJankenTier(tier: number, language: SiteLanguage): string {
  const t = jankenMessages[language];
  return tier <= 5 ? t.tierLabel(tier) : t.weaponTierLabel(tier - 5);
}

type CardGameMessages = typeof cardGameLocale;

const cardGameEn: CardGameMessages = {
  pageTitle: "Card Game",
  menuTitle: "Card Game",
  unavailable: "Card Game details aren't available yet.",
  invalid: "Couldn't check the Card Game settings.",
  guide: {
    title: "How to Play",
    expand: "Show",
    collapse: "Hide",
    lead: (facts) => [
      `A roguelike deck-building card game. You start with a basic deck and add a card each time you win a battle. You can clear floors 1 to ${facts.floorCount}, and the deck you built resets when a game ends.`,
    ],
    parts: (facts) => {
      const deckCount = facts.deck.reduce((sum, { copies }) => sum + copies, 0);
      const sameCopies = facts.deck.length > 0 && facts.deck.every(({ copies }) => copies === facts.deck[0].copies);
      const deckText = facts.deck.flatMap(({ name }, index) => [...(index > 0 ? [", "] : []), { name }]);
      return [
        {
          column: 1,
          title: "Entry and Starting Setup",
          blocks: [
            {
              kind: "p",
              text: [
                "You can play after reading Ep. 9 of the event story. Starting a game takes ",
                { icon: "entry" },
                { b: `${number(facts.entryQuantity)} ${facts.entryName}` },
                " collected from event quests.",
              ],
            },
            {
              kind: "p",
              text: [
                "You start with one student, ",
                { b: facts.strikerName },
                `, and ${plural(deckCount, "card")} (`,
                ...deckText,
                sameCopies ? `, ${facts.deck[0].copies} of each).` : ").",
              ],
            },
          ],
        },
        {
          column: 1,
          title: "Maps and Battles",
          blocks: [
            {
              kind: "p",
              text: [
                "The map has ",
                { b: `floors 1 to ${facts.floorCount}` },
                ", and each floor has ",
                { b: `${facts.stagesPerFloor} stages` },
                `. The last stage of each floor (${Array.from({ length: facts.floorCount }, (_, index) => `${index + 1}-${facts.stagesPerFloor}`).join(", ")}) is a boss battle. Where the path splits, you choose the next stage.`,
              ],
            },
            {
              kind: "ul",
              items: [
                [{ b: "Battle:" }, " win to pick 1 of 3 cards for your deck."],
                [{ b: "Encounter:" }, " a random student joins. If your team is full, you choose whether to swap."],
                [{ b: "Rest:" }, " recover HP, bring back a retreated student, or remove a card from your deck."],
              ],
            },
            {
              kind: "p",
              text: [
                "In battle, you play cards from your hand using the ",
                { b: "Cost" },
                " refilled each turn. You can attack or protect your team. Cost you don't use is lost at the end of the turn.",
              ],
            },
            {
              kind: "p",
              text: [
                "Students stand in the ",
                { b: "front row" },
                " or the ",
                { b: "back row" },
                ", and you can swap them for 1 Cost. When a front-row student uses an EX Skill, the turn ends.",
              ],
            },
            { kind: "p", text: ["HP doesn't recover after a battle. It only recovers at a rest stage."] },
          ],
        },
        {
          column: 2,
          title: "Ending a Game and Rewards",
          blocks: [
            { kind: "p", text: ["A game ends in one of these ways."] },
            {
              kind: "ul",
              items: [["You quit"], ["All students fall"], [`You clear the ${facts.lastStageLabel} boss battle`]],
            },
            {
              kind: "p",
              text: [
                "You then receive the total rewards up to the last stage you cleared in that game. The more stages you clear, the bigger the rewards. Besides ",
                { b: facts.perkCurrencyName },
                ...(facts.studentGrowthName ? [", the growth material ", { b: facts.studentGrowthName }] : []),
                ...(facts.shopCurrencyName ? [", and the event shop currency ", { b: facts.shopCurrencyName }] : []),
                ", you also get Credits, Activity Reports and growth materials.",
              ],
            },
          ],
        },
        {
          column: 2,
          title: "Perks and Sweep",
          blocks: [
            {
              kind: "p",
              text: [
                "Use ",
                { icon: "perk" },
                { b: facts.perkCurrencyName },
                " to unlock ",
                { b: "perks" },
                ". Unlocked perks stay for your next games.",
              ],
            },
            {
              kind: "p",
              text: [
                "For example: +1 max HP for ",
                { name: facts.strikerName },
                ", −1 Cost for 1 card in your starting hand, +1 reroll on the reward selection screen",
              ],
            },
            {
              kind: "p",
              text: [
                "There are ",
                { b: plural(facts.perkCount, "perk") },
                " in total, and unlocking all of them takes ",
                { b: `${number(facts.perkTotalCost)} ${facts.perkCurrencyName}` },
                ".",
              ],
            },
            {
              kind: "p",
              text: [
                { b: `Sweep opens once you beat the ${facts.lastStageLabel} boss for the first time.` },
                ` After that, you can spend ${number(facts.entryQuantity)} `,
                { name: facts.entryName },
                ` to get the ${facts.lastStageLabel} rewards right away without playing the map. To earn currency efficiently, clear up to the ${facts.lastStageLabel} battle once as early as you can, then Sweep.`,
              ],
            },
          ],
        },
      ];
    },
    pointer: [
      "In ",
      { b: "Play Plan" },
      " below, enter how far each game gets to see how many games it takes to reach your goal and what rewards to expect.",
    ],
  },
  plan: {
    title: "Play Plan",
    edit: "Edit plan",
    game: (n) => `Game ${n}`,
    settled: "Collected",
    sweep: "Sweep",
    sweepCount: (n) => number(n),
    sweepsDone: (n) => `${number(n)} ${n === 1 ? "Sweep" : "Sweeps"} done`,
    sweepLocked: "Opens after a full clear",
    afterFullClear: "After a full clear · max rewards",
    progress: {
      none: "Nothing cleared",
      stage: (floor, stage) => `Stage ${floor}-${stage}`,
      full: "Full clear · Sweep open",
    },
    progressBarLabel: (progress) => `Progress: ${progress}`,
  },
  sheet: {
    title: "Edit Plan",
    close: "Close",
    gamesTitle: "Games Until the First Full Clear",
    afterTitle: "Games and Sweeps After a Full Clear",
    addGame: "Add game",
    removeGame: (n) => `Remove game ${n}`,
    barLabel: (n) => `Progress of game ${n}`,
    decrease: (n) => `Game ${n}: one stage less`,
    increase: (n) => `Game ${n}: one stage more`,
    settledDescription: "Its rewards count as already owned and are left out of what you will get",
    sweepCount: "Sweeps",
    sweepsDone: "Sweeps already done",
    sweepLocked: "Set one game to a full clear to enter Sweeps",
    runs: (n) => `${number(n)} ${n === 1 ? "game or Sweep" : "games or Sweeps"}`,
  },
  result: {
    title: "Results",
    noMission: "No mission data",
    entryLabel: "Entry currency needed · whole event",
    entryName: "Entry Currency",
    shopCurrency: "Shop Currency",
    shopLink: "View in shop calculator",
    short: (n) => `${number(n)} short`,
    enough: "Enough",
    shopPending: "Calculating",
    shopFailed: "Calculation failed",
    shopNoGoal: "No goal",
    shopTooltip: (required, held) =>
      `The items picked in the shop calculator need ${number(required)} · ${number(held)} owned`,
    goalsTitle: "Goals Reached",
    noGoals: "This plan reaches no goals",
    rewardsTitle: "Rewards · Whole Event",
    noRewards: "No rewards",
    axisEnd: (n) => number(n),
    axisLabel: "One block is one game or Sweep",
    markerMission: (run, quantity) =>
      `Run ${run} · mission reward for ${run === 1 ? "1 game or Sweep" : `${run} games or Sweeps`}: ${number(quantity)}`,
    markerFirstClear: (run, quantity) => `Run ${run} · first-clear reward of the last stage: ${number(quantity)}`,
    markerPerks: (run, count, total) => `Run ${run} · enough to unlock all ${plural(count, "perk")} (${number(total)})`,
    markerShop: (run, required) =>
      `Run ${run} · enough shop currency for the items picked in the shop calculator (${number(required)})`,
    markerPerksText: "All perks",
    markerShopText: "Shop",
  },
  stages: {
    title: "Rewards by Progress",
    note: "Each value adds up the rewards to the stage you clear. A floor reward is added when you clear the first stage of that floor.",
    stageHeader: "Stage",
    floor: (n) => `Floor ${n}`,
    floorBundle: (n) => `Floor ${n} reward`,
    same: "same as above",
  },
  perks: {
    title: "Perks",
    intro: "Unlock perks with the currency you earn by playing to get extra effects in new games.",
    mission: "Perk unlock missions:",
    cumulative: (n) => `${number(n)} total`,
    required: (names) => `Requires ${names}`,
    nodeLabel: (name, cost) => `${name} · ${number(cost)}`,
  },
  save: {
    invalidInput: "Check your plan.",
    loginRequired: "Sign in first.",
    unreadableInput: "Couldn't read the request.",
    failed: "Couldn't save the plan.",
    guestFailed: "Couldn't save the plan in this browser.",
  },
  shopCell: {
    detailLink: "Settings",
    summary: (settlements, sweeps) =>
      sweeps > 0 ? `${plural(settlements, "game")} · ${plural(sweeps, "Sweep")}` : plural(settlements, "game"),
    doneNote: (settlementsDone, sweepsDone) =>
      [
        settlementsDone > 0 ? `${plural(settlementsDone, "game")} collected` : null,
        sweepsDone > 0 ? `${plural(sweepsDone, "Sweep")} done` : null,
      ]
        .filter((part) => part != null)
        .join(" · "),
    noPlan: "No plan yet",
    entryRequired: "Entry Currency Needed",
    shopSupply: "Shop Currency to Get",
  },
};

export const cardGameMessages: Record<SiteLanguage, CardGameMessages> = { ko: cardGameLocale, en: cardGameEn };
