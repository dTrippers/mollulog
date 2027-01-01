import type { SiteLanguage } from "~/lib/site-language";
import { boxGachaJa, cardGameJa, minigameDescriptionJa } from "~/locales/event-shop-ja";
import { boxGachaLocale, cardGameLocale, minigameDescription } from "~/locales/ko";
import { messages as cardFlipMessages } from "~/messages/event-minigames/card-flip";
import { messages as jankenMessages } from "~/messages/event-minigames/janken";

// The minigame screens' text in every site language; the Japanese one is in `./event-shop-ja`. The Korean text stays in `~/locales/ko`.

const number = (value: number) => value.toLocaleString("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const plural = (count: number, one: string, other = `${one}s`) => `${number(count)} ${count === 1 ? one : other}`;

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
  ja: boxGachaJa,
};

export function localizedMinigameDescription(minigameType: string, language: SiteLanguage): string | null {
  if (language === "ko") return minigameDescription(minigameType);
  if (minigameType === "card_flip") return cardFlipMessages[language].minigameDescription;
  if (language === "ja") return minigameDescriptionJa[minigameType] ?? null;
  if (minigameType === "fortune_gacha") return "Expected rewards are averages and don't include any bonuses";
  if (minigameType === "box_gacha") return "Assumes you collect every reward of each round";
  if (minigameType === "clue_search") return "Calculates the clues and rewards of the selected rounds together";
  return null;
}

/** A score in each language's short form: 만 units in Korean, 万 in Japanese and compact units in English. */
export function formatJankenScore(score: number, language: SiteLanguage): string {
  if (language === "en") return compact.format(score);
  return `${Math.floor(score / 10_000).toLocaleString()}${language === "ja" ? "万" : "만"}`;
}

/** The short score of a reward tier's option. The Korean one has no thousands separator. */
export function formatJankenPresetScore(score: number, language: SiteLanguage): string {
  if (language === "en") return compact.format(score);
  return `${Math.floor(score / 10_000)}${language === "ja" ? "万" : "만"}`;
}

/** A student's tier goal: stars up to 5, then the level of the exclusive weapon. */
export function formatJankenTier(tier: number, language: SiteLanguage): string {
  const t = jankenMessages[language];
  return tier <= 5 ? t.tierLabel({ tier }) : t.weaponTierLabel({ level: tier - 5 });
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

export const cardGameMessages: Record<SiteLanguage, CardGameMessages> = { ko: cardGameLocale, en: cardGameEn, ja: cardGameJa };
