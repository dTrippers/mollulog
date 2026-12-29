import type { boxGachaLocale, CardGameRichText, cardGameLocale } from "~/locales/ko";

// The Japanese minigame texts whose Korean originals are in `~/locales/ko`.

const number = (value: number) => value.toLocaleString("ja-JP");

export const boxGachaJa: typeof boxGachaLocale = {
  costLabel: "消費財貨",
  rewardLabel: "獲得報酬",
  compositionTitle: "報酬の内訳",
  roundTabsLabel: "回目",
  roundsLabel: (rounds: number[]) => `${rounds.join("・")}回目`,
  repeatsFromLabel: (round: number) => `${round}回目以降`,
  drawCostLabel: "1回の消費",
  drawCountLabel: "リストあたりの交換",
  drawCountValue: (count: number) => `${number(count)}回`,
  boxCostLabel: "リストあたりの消費",
  prizeTag: "当たり",
  compositionInvalid: "情報を読み込めませんでした",
};

export const minigameDescriptionJa: Record<string, string> = {
  fortune_gacha: "予想報酬は平均値で計算し、各種ボーナスは適用しません",
  box_gacha: "各回の報酬をすべて獲得した場合を基準に計算します",
  clue_search: "選択した周回の痕跡と獲得報酬をまとめて計算します",
};

export const cardGameJa: typeof cardGameLocale = {
  pageTitle: "カードゲーム",
  menuTitle: "カードゲーム",
  unavailable: "カードゲームの情報はまだ利用できません。",
  invalid: "カードゲームの設定を確認できませんでした。",
  guide: {
    title: "遊び方",
    expand: "開く",
    collapse: "閉じる",
    lead: (facts) => [
      `ローグライクのデッキ構築型カードゲームです。基本デッキで始めて、戦闘に勝つたびにカードが追加されます。1段階から${facts.floorCount}段階までクリアでき、1回のゲームが終わると集めたデッキはリセットされます。`,
    ],
    parts: (facts) => {
      const deckCount = facts.deck.reduce((sum, { copies }) => sum + copies, 0);
      const sameCopies = facts.deck.length > 0 && facts.deck.every(({ copies }) => copies === facts.deck[0].copies);
      const deckText: CardGameRichText = facts.deck.flatMap(({ name }, index) => [...(index > 0 ? ["、"] : []), { name }]);
      return [
        {
          column: 1,
          title: "入場と初期構成",
          blocks: [
            {
              kind: "p",
              text: [
                "イベントストーリーの9話まで読むとプレイできます。1回のゲームを始めるには、イベントクエストで集めた",
                { icon: "entry" },
                { b: `${facts.entryName}${number(facts.entryQuantity)}個` },
                "が必要です。",
              ],
            },
            {
              kind: "p",
              text: [
                "最初は生徒",
                { b: facts.strikerName },
                `1人と、カード${number(deckCount)}枚（`,
                ...deckText,
                sameCopies ? `を各${facts.deck[0].copies}枚）で始めます。` : "）で始めます。",
              ],
            },
          ],
        },
        {
          column: 1,
          title: "マップの進行と戦闘",
          blocks: [
            {
              kind: "p",
              text: [
                "マップは",
                { b: `1段階から${facts.floorCount}段階` },
                "まであり、各段階で",
                { b: `${facts.stagesPerFloor}ステージ` },
                `を進みます。各段階の最後のステージ（${Array.from({ length: facts.floorCount }, (_, index) => `${index + 1}-${facts.stagesPerFloor}`).join("、")}）はボス戦です。道が分かれる場合は、次に進むステージを1つ選べます。`,
              ],
            },
            {
              kind: "ul",
              items: [
                [{ b: "戦闘：" }, "勝つと、カード3枚から1枚を選んでデッキに加えられます。"],
                [{ b: "事件：" }, "生徒1人がランダムで加わります。編成に空きがない場合は、入れ替えるかどうかを選べます。"],
                [{ b: "休憩：" }, "HPの回復、退却した生徒の復帰、デッキからのカード除外のうち、1つを選べます。"],
              ],
            },
            {
              kind: "p",
              text: [
                "戦闘では、毎ターン回復する",
                { b: "コスト" },
                "の範囲で手札のカードを使います。攻撃や味方の保護ができ、使わずに残ったコストは次のターンに持ち越されずに消えます。",
              ],
            },
            {
              kind: "p",
              text: [
                "生徒は",
                { b: "前列" },
                "と",
                { b: "後列" },
                "に配置され、コストを1消費すると前列と後列の生徒を交代できます。ただし、前列の生徒がEXスキルを使うと、そのターンは終了します。",
              ],
            },
            { kind: "p", text: ["HPは戦闘が終わっても回復せず、休憩ステージでのみ回復できます。"] },
          ],
        },
        {
          column: 2,
          title: "ゲームの終了と報酬",
          blocks: [
            { kind: "p", text: ["1回のゲームは、次のいずれかの条件で終了します。"] },
            {
              kind: "ul",
              items: [
                ["プレイをやめる"],
                ["生徒が全員倒れる"],
                [`${facts.lastStageLabel}のボス戦までクリアする`],
              ],
            },
            {
              kind: "p",
              text: [
                "終了すると、そのゲームでクリアしたステージまでの累計報酬をまとめて受け取ります。クリアしたステージが多いほど報酬が増え、",
                { b: facts.perkCurrencyName },
                ...(facts.studentGrowthName ? ["、育成素材である", { b: facts.studentGrowthName }] : []),
                ...(facts.shopCurrencyName ? ["、イベントショップの財貨である", { b: facts.shopCurrencyName }] : []),
                "のほか、クレジット・レポート・育成素材も獲得できます。",
              ],
            },
          ],
        },
        {
          column: 2,
          title: "特性と掃討",
          blocks: [
            {
              kind: "p",
              text: [
                { icon: "perk" },
                { b: facts.perkCurrencyName },
                "を使って",
                { b: "特性" },
                "を活性化できます。活性化した特性は、次のゲーム以降も持続します。",
              ],
            },
            {
              kind: "p",
              text: [
                "例：",
                { name: facts.strikerName },
                "の最大HP+1、ゲーム開始時の手札1枚のコスト−1、報酬選択画面での再抽選回数+1",
              ],
            },
            {
              kind: "p",
              text: [
                "特性は全部で",
                { b: `${number(facts.perkCount)}個` },
                `あり、すべて活性化するには${facts.perkCurrencyName}が`,
                { b: `${number(facts.perkTotalCost)}個` },
                "必要です。",
              ],
            },
            {
              kind: "p",
              text: [
                { b: `${facts.lastStageLabel}のボス戦を初めてクリアすると、掃討が解放されます。` },
                `それ以降はマップを進まずに、${facts.entryName}${number(facts.entryQuantity)}個で${facts.lastStageLabel}の報酬をすぐに受け取れます。効率よく財貨を集めたい場合は、早めに${facts.lastStageLabel}の戦闘まで1回クリアして、その後は掃討するのがおすすめです。`,
              ],
            },
          ],
        },
      ];
    },
    pointer: [
      "下の",
      { b: "プレイ計画" },
      "でゲームごとの到達ステージを入力すると、目標の財貨を集めるまでのプレイ回数と予想報酬を計算できます。",
    ],
  },
  plan: {
    title: "プレイ計画",
    edit: "計画を編集",
    game: (n: number) => `ゲーム${n}`,
    settled: "精算済み",
    sweep: "掃討",
    sweepCount: (n: number) => `${number(n)}回`,
    sweepsDone: (n: number) => `掃討済み${number(n)}回`,
    sweepLocked: "完走後に解放",
    afterFullClear: "完走後の精算・最大報酬",
    progress: {
      none: "クリアなし",
      stage: (floor: number, stage: number) => `${floor}-${stage}ステージ`,
      full: "完走・掃討解放",
    },
    progressBarLabel: (progress: string) => `進行度：${progress}`,
  },
  sheet: {
    title: "計画を編集",
    close: "閉じる",
    gamesTitle: "初完走までのゲーム",
    afterTitle: "完走後の精算・掃討",
    addGame: "ゲームを追加",
    removeGame: (n: number) => `ゲーム${n}を削除`,
    barLabel: (n: number) => `ゲーム${n}の進行度`,
    decrease: (n: number) => `ゲーム${n}を1ステージ減らす`,
    increase: (n: number) => `ゲーム${n}を1ステージ増やす`,
    settledDescription: "報酬は所持数に反映済みとみなし、今後受け取る量から除きます",
    sweepCount: "掃討回数",
    sweepsDone: "そのうち掃討済みの回数",
    sweepLocked: "いずれかのゲームを完走に設定すると、掃討回数を入力できます",
    runs: (n: number) => `精算・掃討${number(n)}回`,
  },
  result: {
    title: "計算結果",
    noMission: "ミッション情報なし",
    entryLabel: "必要な入場アイテム・イベント全体",
    entryName: "入場アイテム",
    shopCurrency: "ショップの財貨",
    shopLink: "ショップ計算機で見る",
    short: (n: number) => `${number(n)}個不足`,
    enough: "十分",
    shopPending: "計算中",
    shopFailed: "計算失敗",
    shopNoGoal: "目標なし",
    shopTooltip: (required: number, held: number) =>
      `ショップ計算機で選んだ商品に${number(required)}個必要・所持${number(held)}個`,
    goalsTitle: "達成できる目標",
    noGoals: "この計画で達成できる目標はありません",
    rewardsTitle: "受け取る報酬・イベント全体",
    noRewards: "受け取る報酬はありません",
    axisEnd: (n: number) => `${number(n)}回`,
    axisLabel: "1マスは精算・掃討1回分",
    markerMission: (run: number, quantity: number) =>
      `${run}回目（精算・掃討${run}回）のミッション報酬${number(quantity)}個`,
    markerFirstClear: (run: number, quantity: number) =>
      `${run}回目・最終ステージの初回クリア報酬${number(quantity)}個`,
    markerPerks: (run: number, count: number, total: number) =>
      `${run}回目・特性${number(count)}個すべてに必要な${number(total)}個に到達`,
    markerShop: (run: number, required: number) =>
      `${run}回目・ショップ計算機で選んだ商品に必要なショップの財貨${number(required)}個に到達`,
    markerPerksText: "全特性",
    markerShopText: "ショップ",
  },
  stages: {
    title: "進行度別の精算報酬",
    note: "クリアしたステージまでの報酬をすべて合計した値です。段階報酬は、その段階の最初のステージをクリアすると精算報酬に加わります。",
    stageHeader: "ステージ",
    floor: (n: number) => `${n}段階`,
    floorBundle: (n: number) => `${n}段階の報酬`,
    same: "上と同じ",
  },
  perks: {
    title: "特性",
    intro: "ゲームをプレイして獲得した財貨で特性を活性化すると、新しいゲームで様々な追加効果を獲得できます。",
    mission: "特性の活性化ミッション：",
    cumulative: (n: number) => `累計${number(n)}`,
    required: (names: string) => `前提：${names}`,
    nodeLabel: (name: string, cost: number) => `${name}・${number(cost)}`,
  },
  save: {
    invalidInput: "計画の内容を確認してください。",
    loginRequired: "ログインが必要です。",
    unreadableInput: "リクエストの内容を読み取れませんでした。",
    failed: "計画を保存できませんでした。",
    guestFailed: "ブラウザに計画を保存できませんでした。",
  },
  shopCell: {
    detailLink: "詳細設定",
    summary: (settlements: number, sweeps: number) =>
      sweeps > 0 ? `精算${number(settlements)}回・掃討${number(sweeps)}回` : `精算${number(settlements)}回`,
    doneNote: (settlementsDone: number, sweepsDone: number) =>
      [
        settlementsDone > 0 ? `精算済み${number(settlementsDone)}回` : null,
        sweepsDone > 0 ? `掃討済み${number(sweepsDone)}回` : null,
      ]
        .filter((part) => part != null)
        .join("・"),
    noPlan: "計画は未設定です",
    entryRequired: "必要な入場アイテム",
    shopSupply: "受け取るショップの財貨",
  },
};
