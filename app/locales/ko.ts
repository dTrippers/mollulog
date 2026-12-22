import dayjs from "dayjs";
import type { MinigameConfig } from "~/domain/event-shop";
import type { Attack, Defense, RecruitmentTypeEnum } from "~/graphql/graphql";
import { normalizeTimeZone } from "~/lib/date-time";
import type { EventType, RaidType, Role, TacticRole, Terrain } from "~/models/content.d";
import type { TimelineContentType } from "~/models/timeline-content";

export const attackTypeLocale: Record<Attack, string> = {
  explosive: "폭발",
  piercing: "관통",
  mystic: "신비",
  sonic: "진동",
  chemical: "분해",
  normal: "일반",
};

export const attackTypeColor: Record<Attack, "red" | "yellow" | "green" | "blue" | "purple" | "grey"> = {
  explosive: "red",
  piercing: "yellow",
  mystic: "blue",
  sonic: "purple",
  chemical: "green",
  normal: "grey",
};

export const defenseTypeLocale: Record<Defense, string> = {
  light: "경장갑",
  heavy: "중장갑",
  special: "특수장갑",
  elastic: "탄력장갑",
  composite: "복합장갑",
  normal: "일반",
};

export const defenseTypeShortLocale: Record<Defense, string> = {
  light: "경장",
  heavy: "중장",
  special: "특수",
  elastic: "탄력",
  composite: "복합",
  normal: "일반",
};

export const defenseTypeColor: Record<Defense, "red" | "yellow" | "green" | "blue" | "purple" | "grey"> = {
  light: "red",
  heavy: "yellow",
  special: "blue",
  elastic: "purple",
  composite: "green",
  normal: "grey",
};

export const roleLocale: Record<Role, string> = {
  striker: "스트라이커",
  special: "스페셜",
};

export const roleColor: Record<Role, "red" | "yellow" | "blue" | "purple"> = {
  striker: "red",
  special: "blue",
};

export const terrainLocale: Record<Terrain, string> = {
  indoor: "실내",
  outdoor: "야외",
  street: "시가지",
};

export const difficultyLocale: Record<string, string> = {
  normal: "노말",
  hard: "하드",
  very_hard: "베리하드",
  hardcore: "하드코어",
  extreme: "익스트림",
  insane: "인세인",
  torment: "토먼트",
  lunatic: "루나틱",
};

export const eventTypeLocale: Record<EventType, string> = {
  live: "공식 방송",
  event: "이벤트",
  immortal_event: "이벤트 상설화",
  mini_event: "미니 이벤트",
  guide_mission: "가이드 미션",
  collab: "콜라보 이벤트",
  fes: "페스 이벤트",
  pickup: "픽업 모집",
  campaign: "캠페인",
  joint_firing_drill: "종합전술시험",
  main_story: "메인 스토리",
  mini_story: "미니 스토리",
  ko_voice: "한국어 더빙",
  battle_pass: "배틀 패스",
  update: "점검/업데이트",
};

export const timelineContentTypeLocale: Record<TimelineContentType, string> = {
  live: "공식 방송",
  event: "이벤트",
  mini_event: "미니 이벤트",
  pickup: "픽업 모집",
  main_story: "메인 스토리",
  mini_story: "미니 스토리",
  ko_voice: "한국어 더빙",
  campaign: "캠페인",
  joint_firing_drill: "종합전술시험",
  raid: "레이드",
  total_assault: "총력전",
  elimination: "대결전",
  unlimit: "제약해제결전",
  allied: "연합작전",
};

export const drillTypeLocale: Record<string, string> = {
  shooting: "사격",
  defense: "방어",
  assault: "돌파",
  escort: "호위",
};

export const campaignCategoryLocale: Record<string, string> = {
  bounty_hunt: "현상수배",
  commision: "특별의뢰",
  exp: "계정 경험치",
  mission_hard: "임무(Hard)",
  mission_normal: "임무(Normal)",
  schedule: "스케줄",
  scrimmage: "학원교류회",
};

export const pickupGroupTypeLocale: Record<string, string> = {
  limited: "한정 모집",
  usual: "픽업 모집",
  fes: "페스 모집",
  encore: "앙코르 모집",
  archive: "아카이브 모집",
  recollect: "리콜렉트 모집",
  given: "배포",
};

export const raidTypeLocale: Record<RaidType, string> = {
  raid: "레이드",
  total_assault: "총력전",
  elimination: "대결전",
  unlimit: "제약해제결전",
  allied: "연합작전",
};

export const contentTypeLocale: Record<EventType | RaidType, string> = {
  ...eventTypeLocale,
  ...raidTypeLocale,
};

export function recruitmentLabelLocale({
  recruitmentType: type,
  rerun,
}: {
  recruitmentType: RecruitmentTypeEnum;
  rerun: boolean;
}): string {
  if (type === "archive") {
    return "아카이브";
  } else if (type === "recollect") {
    return "리콜렉트";
  } else if (type === "encore") {
    return "앙코르";
  } else if (type === "usual") {
    return rerun ? "통상 복각" : "통상 신규";
  } else if (type === "limited") {
    return rerun ? "한정 복각" : "한정 신규";
  } else if (type === "fes") {
    return rerun ? "페스 복각" : "페스 신규";
  } else if (type === "premium_dash") {
    return "프리미엄";
  } else if (type === "given") {
    return "배포";
  }
  return "-";
}

export const schoolNameLocale: Record<string, string> = {
  abydos: "아비도스 고등학교",
  shanhaijing: "산해경 고급중학교",
  hyakkiyako: "백귀야행 연합학원",
  millennium: "밀레니엄 사이언스 스쿨",
  srt: "SRT 특수학원",
  arius: "아리우스 분교",
  trinity: "트리니티 종합학원",
  gehenna: "게헨나 학원",
  valkyrie: "발키리 경찰학교",
  redwinter: "붉은겨울 연방학원",
  sakugawa: "사쿠가와 중학교",
  tokiwadai: "토키와다이 중학교",
  highlander: "하이랜더 철도학원",
  wildhunt: "와일드헌트 예술학원",
  odyssey: "오디세이아 해양학교",
  others: "기타 학원",
};

/** Compact labels for the student directory card and group headings. */
export const schoolShortLocale: Record<string, string> = {
  abydos: "아비도스",
  shanhaijing: "산해경",
  hyakkiyako: "백귀야행",
  millennium: "밀레니엄",
  srt: "SRT",
  arius: "아리우스",
  trinity: "트리니티",
  gehenna: "게헨나",
  valkyrie: "발키리",
  redwinter: "붉은겨울",
  sakugawa: "사쿠가와",
  tokiwadai: "토키와다이",
  highlander: "하이랜더",
  wildhunt: "와일드헌트",
  odyssey: "오디세이아",
  others: "기타",
};

export const tacticRoleLocale: Record<TacticRole, string> = {
  attacker: "딜러",
  tank: "탱커",
  healer: "힐러",
  support: "서포터",
  tactical_support: "T.S.",
};

export const positionLocale: Record<"front" | "middle" | "back", string> = {
  front: "FRONT",
  middle: "MIDDLE",
  back: "BACK",
};

export const equipmentTypeLocale: Record<string, string> = {
  hat: "모자",
  gloves: "장갑",
  shoes: "신발",
  bag: "가방",
  badge: "배지",
  hairpin: "헤어핀",
  charm: "부적",
  watch: "시계",
  necklace: "목걸이",
};

export const equipmentTypeOrder = [
  "hat",
  "gloves",
  "shoes",
  "bag",
  "badge",
  "hairpin",
  "charm",
  "watch",
  "necklace",
] as const;

type RelativeTimeOptions = {
  now?: dayjs.Dayjs;
  timeZone?: string | null;
};

function getRelativeTimeParts(at: dayjs.Dayjs, { now = dayjs(), timeZone }: RelativeTimeOptions = {}) {
  const normalizedTimeZone = normalizeTimeZone(timeZone);
  const target = at.tz(normalizedTimeZone);
  const current = now.tz(normalizedTimeZone);

  const remainingDays = target.startOf("day").diff(current.startOf("day"), "day");
  const remainingHours = target.startOf("hour").diff(current.startOf("hour"), "hour");

  return { remainingDays, remainingHours };
}

export function relativeTime(at: dayjs.Dayjs, options: RelativeTimeOptions = {}): string {
  const { remainingDays, remainingHours } = getRelativeTimeParts(at, options);
  if (remainingDays >= 2) {
    return `${remainingDays}일 후`;
  }
  if (remainingDays === 1) {
    return "내일";
  }
  return `${remainingHours}시간 후`;
}

export function remainingTime(
  at: dayjs.Dayjs,
  options: RelativeTimeOptions = {},
): { text: string; finishSoon: boolean } {
  const { remainingDays, remainingHours } = getRelativeTimeParts(at, options);
  if (remainingDays >= 2) {
    return { text: `${remainingDays}일`, finishSoon: false };
  }
  if (remainingDays === 1) {
    return { text: "내일 종료", finishSoon: false };
  }
  return { text: `${remainingHours}시간 남음`, finishSoon: true };
}

export const jankenLocale = {
  pageTitle: "천하게일 무술대회 세부 설정",
  menuTitle: "천하게일 무술대회",
  gameTitle: "천하게일 무술대회",
  current: "현재",
  goal: "목표",
  owned: "보유",
  noGoal: "없음",
  shopLinked: "상점 계산기 기준",
  shopManual: "직접 입력",
  equipmentGoalHint: (count: number) => `장비 강화 재화 · 장비 ${count}개가 함께 강화돼요`,
  shopCurrencyTarget: (shopCurrency: string) => `${shopCurrency} 부족분`,
  shopCurrencyTargetAmount: (shopCurrency: string, amount: number) => `${shopCurrency} ${amount.toLocaleString()}개`,
  studentGoalTarget: (resource: string, tier: string) => `${resource} ${tier}`,
  scoreGoalTarget: (score: number) => `누적 스코어 ${Math.floor(score / 10_000).toLocaleString()}만 점`,
  equipmentGoalTarget: (tier: number) => `무술대회 장비 T${tier}`,
  shopAverageMissingWarning: "세부 설정에 1회 평균 스코어가 없어서 플레이 횟수를 계산하지 못했어요.",
  scoreAverageSummary: "1회 평균 스코어를 입력하면 계산해요.",
  shopCalculatorLink: "상점 계산기에서 보기",
  goals: "목표",
  steps: "추천 진행 순서",
  references: "참고 수치",
  referencesDescription: "입장 재화 1,000당 효율 · 누적 스코어 보상 · 장비 강화 비용",
  expand: "펼치기",
  summary: "플레이 계획",
  studentUnknownName: "엘레프",
  studentUnknownHint: "이 이벤트의 엘레프 학생 정보가 아직 없어요",
  notCalculated: "계산 안 함",
  currentTier: "현재 성급",
  heldQuantity: "보유 수량",
  currentEquipmentTierShort: "현재 티어",
  targetEquipmentTierShort: "목표 티어",
  required: "필요",
  shopCurrencySubtitle: "상점 재화",
  shortfall: (amount: number) => `${amount.toLocaleString()}개 부족`,
  scoreShortfall: (score: number) =>
    score >= 10_000 ? `${Math.floor(score / 10_000).toLocaleString()}만 점 부족` : `${score.toLocaleString()}점 부족`,
  enough: "충분해요",
  reached: "이미 이뤘어요",
  averageInputPlaceholder: "입력",
  noGoalsLead: "목표가 없어요. 상점에 필요한 ",
  noGoalsTail: "만 계산해요.",
  noSteps: "더 플레이할 스테이지가 없어요",
  firstClearSummary: (count: number) => `초회 클리어 ${count}곳`,
  stagePlaysSummary: (stage: string, plays: number) => `${stage} · ${plays.toLocaleString()}회`,
  approximate: (amount: number) => `약 ${amount.toLocaleString()}`,
  mobileBarCaption: (ap: string) => `필요 입장 재화 · AP ${ap}`,
  openSummary: "플레이 계획 열기",
  stageGroups: { story: "스토리", normal: "노말", challenge: "챌린지" },
  conflictTitle: "다른 곳에서 바뀐 계획이 있어요",
  conflictBody: "다른 기기에서 저장한 계획이 이 화면의 계획보다 새로워요.",
  overwriteHere: "이 화면 값으로 덮어쓰기",
  reloadNewer: "새 계획 불러오기",
  scoreTierLabel: (tier: number, score: number) => `${tier}단계 · ${score.toLocaleString()}`,
  initialTierNotice: "모집하지 않은 학생이라 초기 등급으로 계산해요.",
  recruitedSourceLabel: "모집한 학생",
  recruitedSourceSuffix: "에서 불러왔어요",
  inventoryPlanner: "재화 플래너",
  inventorySourceSuffix: (date: string) => `에서 불러왔어요 · ${date} 기준`,
  currentEquipmentTier: "현재 장비 단계",
  heldEquipmentCurrency: "보유 장비 강화 재화",
  clearedStages: "클리어한 스테이지",
  scoreGoal: "챌린지 누적 스코어",
  equipmentGoal: "무술대회 장비",
  targetTier: "목표 성급",
  manualShopCurrency: "필요한 상점 재화",
  targetScore: "목표 스코어",
  averageScore: "1회 평균 스코어",
  averageScoreShort: "1회 평균",
  scorePreset: (score: number, tier: number) => `${Math.floor(score / 10_000)}만 · ${tier}단계`,
  scoreAverageRequired: "1회 평균 스코어를 입력해 주세요.",
  scoreAverageNeeded: "1회 평균 필요",
  scoreInMan: (score: number) => `${Math.floor(score / 10_000).toLocaleString()}만`,
  prerequisiteStep: "초회 클리어",
  prerequisiteNote: "각 1회 · ☆3 클리어 · 초회 보상 포함",
  equipmentStep: (tier: number) => `장비 T${tier}까지`,
  scoreStep: (score: number) => `누적 스코어 ${jankenLocale.scoreInMan(score)}`,
  remainingStep: "남은 목표",
  normalStage: (number: number) => `노말 ${number}`,
  storyStage: (number: number) => `스토리 ${number}`,
  challengeStage: "챌린지",
  playCountBadge: (count: number) => `×${count}`,
  stagePlaysPill: (stage: string, plays: number) => `${stage} × ${plays.toLocaleString()}`,
  multiplierBadge: (multiplier: number, count: number) => `${multiplier}배 ${count}회`,
  multiplierNote: "☆3 클리어 후 배율",
  scoreResult: (score: number) => `예상 +${score.toLocaleString()}점`,
  equipmentStepResult: (name: string, have: number, need: number, tier: number) =>
    `${name} ${Math.floor(have).toLocaleString()} / ${need.toLocaleString()} → 장비 T${tier}`,
  studentStepResult: (have: number, need: number) =>
    `엘레프 ${Math.floor(have).toLocaleString()} / ${need.toLocaleString()}`,
  efficiencyTab: "효율 비교",
  scoreRewardsTab: "누적 스코어 보상",
  equipmentTab: "장비 강화",
  stageColumn: "스테이지",
  entryCostColumn: "입장 재화",
  efficiencyHelp: "입장 재화 1,000당 기대 획득량 · 굵은 값이 보상별 최고 효율",
  scoreClaimedHelp: "현재 스코어까지의 보상은 받은 것으로 계산해요.",
  targetTag: "목표",
  showAll: "전체 보기",
  collapse: "접기",
  equipmentCostRow: (tier: number, cost: number, cumulative: number) =>
    `T${tier} 강화 · ${cost.toLocaleString()}개 · 누적 ${cumulative.toLocaleString()}개`,
  entryCurrencyRequired: "필요 입장 재화",
  requiredApTitle: "필요 AP",
  calculationPending: "계산 중…",
  calculationFailed: "계산하지 못했어요",
  retryCalculation: "다시 계산",
  invalidSaveInput: "계획 내용을 확인해 주세요.",
  loginRequired: "로그인이 필요해요.",
  unreadableSaveInput: "요청 내용을 읽지 못했어요.",
  saveFailed: "계획을 저장하지 못했어요.",
  guestSaveFailed: "브라우저에 진행 상황을 저장하지 못했어요.",
  unavailable: "무술대회 정보를 아직 사용할 수 없어요.",
  invalid: "무술대회 설정을 확인하지 못했어요.",
  conflict: "다른 탭이나 기기에서 플래너가 바뀌었어요",
  reload: "최신 값 불러오기",
  overwrite: "내 입력으로 저장",
  entryCurrency: "입장 재화",
  studentGrowth: "학생 성장",
  tierLabel: (tier: number) => (tier <= 5 ? `${tier}성` : `고유무기 ${tier - 5}`),
  shopCurrency: "상점 재화",
  equipmentCurrency: "장비 강화 재화",
  stageCleared: (stage: string) => `${stage} 클리어`,
  otherReward: "보상 재화",
} as const;

export const cardFlipLocale = {
  menuTitle: "카드 뒤집기",
  menuDescription: "전략별 소비 재화와 기대 획득 보상을 비교해보세요",
  minigameDescription: "선택한 전략의 기대값으로 계산해요",
  countLabel: "뒤집을 카드 수",
  strategyTitle: "전략별 비교",
  strategyDescription:
    "같은 카드 수를 뒤집을 때 전략마다 소비 재화와 획득 보상을 비교해요. 선택한 전략만 상점 계산에 반영돼요",
  strategyControlLabel: "카드 뒤집기 전략",
  strategies: {
    "one-open": {
      label: (_count: number) => "1장만 열기",
      shortLabel: "1장만 열기",
      rule: () => "1장만 열고 바로 셔플해요",
    },
    "sr-reset": {
      label: (_count: number) => "SR 이상 셔플",
      shortLabel: "SR 이상 셔플",
      rule: (_count: number) => "SR 이상이 나오면 셔플해요",
    },
    "all-open": {
      label: (_count: number) => "모두 열기",
      shortLabel: "모두 열기",
      rule: (count: number) => `항상 ${count}장을 모두 열어요`,
    },
  },
  costLabel: "소비 재화",
  rewardLabel: "획득 보상",
  rewardHeaders: { resource: "보상", quantity: "기대량" },
  noCardCountTitle: "뒤집을 카드 수를 입력해 주세요",
  noCardCountDescription: "카드 수를 입력하면 전략별 소비 재화와 획득 보상을 비교할 수 있어요",
  averageRewards: "기대 획득 보상",
  studentNameUnavailable: "학생 이름을 확인할 수 없어요",
  resourceNameUnavailable: "리소스 이름을 불러오지 못했어요",
  amountUnavailable: "계산 불가",
  maximumAmount: "최대 기대량",
  maximumAmountDescription: "반올림 전 기대량이 가장 많아요",
  averageBadge: "기대값",
  averageDisclosure: "기대값이라 실제 획득량은 달라질 수 있어요",
  listLinkTitle: "전략 비교와 카드별 보상 보기",
  listLinkDescription: (count: number) => `세 전략의 소비 재화·획득 보상과 카드 ${count}종의 보상 구성을 확인해보세요`,
  listLinkDescriptionWithoutCount: "세 전략의 소비 재화·획득 보상과 카드별 보상 구성을 확인해보세요",
  cardListTitle: (count: number) => `카드별 보상 (${count}종)`,
  cardListDescription: "카드 1장을 뒤집었을 때 나올 수 있는 보상 구성이에요. 뒤집는 순서와는 관계없어요",
  currentPlan: "현재 계획",
  currentPlanDescription: "상점 계산기와 같은 입력값으로 계산해요",
  strategyLabel: "전략",
  minigameRequiredLabel: "카드 뒤집기",
  averageMinigameLabel: "카드 뒤집기 (기대값)",
  returnToCalculator: "상점 계산기로 돌아가기",
  returnToCalculatorDescription: "구매 수량·보유 수량은 상점 계산기에서 바꿀 수 있어요",
  noCardCountShortDescription: "뒤집을 카드 수를 입력하면 선택 전략의 결과를 확인할 수 있어요",
  unavailableTitle: "카드별 보상 정보가 아직 없어요",
  unavailableDescription: "상점 계산기의 카드 뒤집기 계산도 할 수 없어요",
  invalidTitle: "카드별 보상 정보를 불러오지 못했어요",
  invalidDescription: "일부 카드 정보가 올바르지 않아 상점 계산기의 카드 뒤집기 계산도 할 수 없어요",
  cardCostStatement: (resourceName: string, costs: { flip: number; quantity: number }[]) => {
    if (costs.every(({ quantity }) => quantity === costs[0]?.quantity)) {
      return `카드 1장당 ${resourceName} ${costs[0]?.quantity.toLocaleString() ?? 0}개가 필요해요`;
    }
    return `뒤집는 순서별 소비 재화: ${costs
      .map(({ flip, quantity }) => `${flip}장째 ${resourceName} ${quantity.toLocaleString()}개`)
      .join(" · ")}`;
  },
  rarity: {
    1: { text: "N", color: "grey" },
    2: { text: "R", color: "blue" },
    3: { text: "SR", color: "orange" },
    4: { text: "SSR", color: "purple" },
  },
} as const;

export function getCardFlipRarity(rarity: number | null): (typeof cardFlipLocale.rarity)[1 | 2 | 3 | 4] | null {
  if (rarity === 1 || rarity === 2 || rarity === 3 || rarity === 4) {
    return cardFlipLocale.rarity[rarity];
  }
  return null;
}

export const boxGachaLocale = {
  costLabel: "소비 재화",
  rewardLabel: "획득 보상",
  compositionTitle: "상자 구성",
  roundTabsLabel: "회차",
  roundsLabel: (rounds: number[]) => `${rounds.join("·")}회차`,
  repeatsFromLabel: (round: number) => `${round}회차부터`,
  drawCostLabel: "1회 비용",
  drawCountLabel: "상자당 뽑기",
  drawCountValue: (count: number) => `${count.toLocaleString("ko-KR")}회`,
  boxCostLabel: "상자당 비용",
  prizeTag: "당첨",
  compositionInvalid: "정보를 불러오지 못했어요",
};

export function minigameDescription(minigameType: string): string | null {
  if (minigameType === "card_flip") {
    return cardFlipLocale.minigameDescription;
  } else if (minigameType === "fortune_gacha") {
    return "예상 보상은 평균값으로 계산하며 각종 보정치는 적용되지 않아요";
  } else if (minigameType === "box_gacha") {
    return "회차별 모든 보상을 획득했을 때를 기준으로 계산해요";
  } else if (minigameType === "clue_search") {
    return "선택한 회차의 단서와 획득 보상을 함께 계산해요";
  }
  return null;
}

export const treasureHuntLocale = {
  title: "보물찾기",
  simulatorTitle: "보물찾기 시뮬레이션",
  simulatorDescription: "보물 위치 예측과 회차별 보상을 확인해보세요",
  boardTitle: "보물 위치 예측",
  boardRound: "회차",
  boardCaption: "숫자는 보물이 있을 확률(%)이에요",
  boardCalculating: "계산 중",
  boardFailed: "보물 확률을 계산하지 못했어요",
  boardInconsistent: "기록과 맞는 보물 배치가 없어요. 마지막 기록을 되돌리거나 회차를 확인해주세요",
  recommendation: (count: number, probability: number) => `추천 칸 ${count}곳 · 보물 확률 ${probability}%`,
  noRemainingTreasure: "남은 보물이 없어요",
  allTreasuresFound: "모든 보물을 찾았어요",
  emptyBoardHelp: "빈 칸은 눌러서 기록하고, 보물은 아래 목록에서 모양을 골라주세요",
  emptyRecorded: "빈 칸을 기록했어요",
  emptyRecordRemoved: "빈 칸 기록을 취소했어요",
  placementInstruction: (width: number, height: number, orientation: string) =>
    `${width}×${height} ${orientation} 보물의 왼쪽 위 칸을 눌러주세요`,
  placementOverlap: "이미 기록한 칸과 겹쳐요. 다른 칸을 눌러주세요",
  placementOutOfBounds: "판 밖으로 벗어나요. 다른 칸을 눌러주세요",
  treasureRecorded: (width: number, height: number) => `${width}×${height} 보물을 기록했어요`,
  treasureSelected: (width: number, height: number) => `${width}×${height} 보물을 선택했어요`,
  clearTreasureRecord: "보물 기록 지우기",
  cancel: "취소",
  undo: "되돌리기",
  reset: "초기화",
  nextRound: "다음 회차",
  remainingTreasures: "남은 보물",
  horizontal: "가로",
  vertical: "세로",
  place: "놓기",
  remainingCount: (remaining: number, total: number) => `${remaining}/${total} 남음`,
  roundAfter: (round: number) => `${round}회차 이후`,
  nextRoundLabel: (roundLabel: string) => `다음 회차 (${roundLabel})`,
  targetRoundLimit: "보물찾기 목표 회차는 최대 100회차까지 설정할 수 있어요.",
  roundLimitResult:
    "목표 회차가 100회를 넘어 소탕 횟수와 필요 AP를 계산할 수 없어요. 목표 회차를 100회 이하로 낮춰주세요.",
  top10: "상위 10%",
  typical: "보통",
  bottom10: "하위 10%",
  calculating: "보물찾기 비용을 계산하고 있어요",
  calculationComplete: "보물찾기 비용 계산을 마쳤어요",
  progress: (percentage: number) => `계산 중 ${percentage}%`,
  simulationAssumption: "모든 보물을 여는 가정의 시뮬레이션 결과에요",
  totalRewards: "총 획득 보상",
  treasureRewards: "보물 보상",
  openRewards: "오픈 보상",
  roundDetails: "회차별 보물 및 보상",
  boardSize: "판 크기",
  cellCost: "칸당 필요 재화",
  openCellReward: "칸당 오픈 보상",
  calculatingShort: "계산 중",
  calculationFailed: "계산 실패",
  noData: "보물찾기 보상 정보를 준비중이에요",
  incompatible: "회차마다 칸 비용이 달라 보물찾기 비용을 계산할 수 없어요",
  failed: "보물찾기 비용을 계산하지 못했어요. 목표 회차를 0으로 두면 보물찾기를 빼고 계산해요.",
  retry: "다시 시도",
  selectTarget: "목표 회차를 선택해주세요",
  provisionalResult: "보물찾기 비용을 계산 중이라 결과가 조금 바뀔 수 있어요",
  failedResult: "보물찾기 비용을 계산하지 못해 소탕 횟수와 필요한 AP를 보여드릴 수 없어요",
} as const;

export const roadPuzzleLocale = {
  menuTitle: "철도 연결",
  menuDescription: "회차별 맵과 레일 배치 비용을 확인해보세요",
  title: "철도 연결",
  minimum: "최소값",
  expected: "기대값",
  maximum: "최대값",
  totalRewards: "획득 보상",
  roundLabel: (round: number) => `${round}회차`,
  pathRewards: "경로 보상",
  roundDetails: "회차별 보상",
  viewerGuide: "패널을 클릭해서 경유할 위치를 추가해주세요",
  noData: "철도 연결 데이터를 찾지 못했어요",
  rewardDataMissing: "철도 연결 보상 정보를 찾지 못했어요",
  calculating: "계산 중",
  calculationComplete: "필요 재화 계산을 마쳤어요",
  calculationFailed: "필요 재화를 계산하지 못했어요",
  retry: "다시 시도",
  round: "회차",
  map: "맵",
  mapNumber: (number: number) => `${number}`,
  routeCount: "필요 수",
  deckCount: "덱 수",
  remainingCount: "남은 수",
  drawnRequired: "배치/필요",
  planTableCaption: "레일 종류별 필요 수와 남은 수",
  progressTableCaption: "레일 종류별 배치한 수와 필요한 수, 남은 수",
  drawnRequiredLabel: (required: number, drawn: number) => `필요 ${required}개, ${drawn}개 배치`,
  viewerRequiredResources: "필요 재화",
  viewerAdditionalRequiredResources: "추가 필요 재화",
  canCompleteNow: "지금 배치한 레일로 완성할 수 있어요",
  reset: "초기화",
  undo: "되돌리기",
  noRouteThroughMarks: "표시한 칸을 모두 지나는 경로가 없어요. 회차와 맵이 맞는지 확인해보세요",
  reward: "보상",
  rewardHelp: "경로가 지나야 하는 보상 칸을 눌러 표시해요",
  rewardTileCount: (count: number) => `보상 칸 ${count}개`,
  noRouteMapTitle: (round: number, map: number, count: number) =>
    `${roadPuzzleLocale.mapTitle(round, map)}, ${roadPuzzleLocale.rewardTileCount(count)}: 경로 없음`,
  rowUnit: "행",
  columnUnit: "열",
  routePassesCell: "경로가 지나는 칸",
  shortestDelta: (value: number, expected: boolean) =>
    `최단 경로보다 ${expected ? "약 " : ""}${value.toLocaleString()}개 더 필요해요`,
  progressExpectationLive: (value: number) => `추가 필요 재화 기대값 약 ${value.toLocaleString()}개`,
  progressCostHelp:
    "배치한 레일은 빼고 계산해요. 기대값은 남은 레일이 무작위 순서로 등장하고, 경로가 완성되면 멈출 때 평균적으로 필요한 재화예요.",
  railTypes: {
    straight: "직선",
    longCurve: "큰 곡선",
    shortCurve: "작은 곡선",
  },
  start: "출발",
  end: "도착",
  transit: "경유",
  routeFailed: "경로를 계산하지 못했어요",
  routeNotFound: "경로를 찾지 못했어요",
  computingRoute: "계산 중",
  viewerCostHelp: "기대값은 남은 레일이 무작위 순서로 등장하고, 경로가 완성되면 멈출 때 평균적으로 필요한 재화예요.",
  plannerPending: "철도 연결 비용을 계산하고 있어요",
  plannerFailed: "철도 연결 비용을 계산하지 못해 소탕 횟수와 필요한 AP를 보여드릴 수 없어요",
  resultTitle: (round: number, map: number, counts: { straight: number; longCurve: number; shortCurve: number }) =>
    `${roadPuzzleLocale.mapRound(round)} 맵${round >= 7 ? ` ${map}` : ""}, 레일 ${counts.straight + counts.longCurve + counts.shortCurve}개: 직선 ${counts.straight}, 큰 곡선 ${counts.longCurve}, 작은 곡선 ${counts.shortCurve}`,
  mapTitle: (round: number, map: number) => `${roadPuzzleLocale.mapRound(round)}${round >= 7 ? ` 맵 ${map}` : " 맵"}`,
  mapRound: (round: number) => (round >= 7 ? "7회차~" : `${round}회차`),
  witnessStep: (index: number, type: string) => `${index + 1}단계: ${type}`,
} as const;

// Draft copy taken from the approved prototype; the Korean copy audit runs after the screen is built.
export type CardGameRichText = (string | { b: string } | { icon: "entry" | "perk" })[];
export type CardGameGuideBlock = { kind: "p"; text: CardGameRichText } | { kind: "ul"; items: CardGameRichText[] };
export type CardGameGuideFacts = {
  entryName: string;
  entryQuantity: number;
  strikerName: string;
  deck: { name: string; copies: number }[];
  floorCount: number;
  stagesPerFloor: number;
  lastStageLabel: string;
  perkCount: number;
  perkTotalCost: number;
  perkCurrencyName: string;
  studentGrowthName: string | null;
  shopCurrencyName: string | null;
};

export const cardGameLocale = {
  pageTitle: "카드 게임",
  menuTitle: "카드 게임",
  unavailable: "카드 게임 정보를 아직 사용할 수 없어요.",
  invalid: "카드 게임 설정을 확인하지 못했어요.",
  guide: {
    title: "게임 방법",
    expand: "펼치기",
    collapse: "접기",
    lead: (facts: CardGameGuideFacts): CardGameRichText => [
      `로그라이크 덱 빌딩 카드 게임이에요. 기본 덱으로 출발해 전투에서 이길 때마다 카드가 추가돼요. 1단계부터 ${facts.floorCount}단계까지 클리어할 수 있으며, 한 게임이 끝나면 모은 덱은 초기화돼요.`,
    ],
    parts: (facts: CardGameGuideFacts): { column: 1 | 2; title: string; blocks: CardGameGuideBlock[] }[] => {
      const deckCount = facts.deck.reduce((sum, { copies }) => sum + copies, 0);
      const deckNames = facts.deck.map(({ name }) => name).join(", ");
      const sameCopies = facts.deck.length > 0 && facts.deck.every(({ copies }) => copies === facts.deck[0].copies);
      const deckText = sameCopies ? `${deckNames} 각 ${facts.deck[0].copies}장` : deckNames;
      return [
        {
          column: 1,
          title: "입장과 시작 구성",
          blocks: [
            {
              kind: "p",
              text: [
                "이벤트 스토리 9화까지 읽으면 플레이할 수 있어요. 한 게임을 시작할 때 이벤트 퀘스트에서 모은 ",
                { icon: "entry" },
                { b: `${facts.entryName} ${facts.entryQuantity.toLocaleString("ko-KR")}개` },
                "가 필요해요.",
              ],
            },
            {
              kind: "p",
              text: [
                "처음에는 학생 ",
                { b: facts.strikerName },
                ` 한 명과 카드 ${deckCount}장(${deckText})으로 출발해요.`,
              ],
            },
          ],
        },
        {
          column: 1,
          title: "맵 진행과 전투",
          blocks: [
            {
              kind: "p",
              text: [
                "맵은 ",
                { b: `1단계부터 ${facts.floorCount}단계` },
                "까지 있고, 단계마다 ",
                { b: `${facts.stagesPerFloor}스테이지` },
                `를 이동해요. 각 단계 마지막 스테이지(${Array.from({ length: facts.floorCount }, (_, index) => `${index + 1}-${facts.stagesPerFloor}`).join(", ")})는 보스 전투이며, 길이 갈라지면 다음으로 이동할 스테이지를 하나 고를 수 있어요.`,
              ],
            },
            {
              kind: "ul",
              items: [
                [{ b: "전투:" }, " 이기면 카드 3장 중 1장을 골라 덱에 넣을 수 있어요."],
                [{ b: "사건:" }, " 학생 한 명이 무작위로 합류해요. 편성이 가득 찼다면 교체할지 고를 수 있어요."],
                [{ b: "휴식:" }, " 체력 회복, 퇴각한 학생 복귀, 덱에서 카드 빼기 중 하나를 고를 수 있어요."],
              ],
            },
            {
              kind: "p",
              text: [
                "전투는 매 턴 채워지는 ",
                { b: "코스트" },
                " 안에서 손패 카드를 내며 진행해요. 공격하거나 아군을 보호할 수 있고, 쓰지 않고 남긴 코스트는 다음 턴으로 넘어가지 않고 사라져요.",
              ],
            },
            {
              kind: "p",
              text: [
                "학생은 ",
                { b: "전열" },
                "과 ",
                { b: "후열" },
                "에 배치되며, 코스트 1을 소모하여 전열/후열 학생을 교환할 수 있어요. 단, 전열 학생이 EX 스킬을 쓰면 그 턴은 종료돼요.",
              ],
            },
            { kind: "p", text: ["체력은 전투가 끝나도 회복되지 않고 휴식 스테이지에서만 보충할 수 있어요."] },
          ],
        },
        {
          column: 2,
          title: "게임 종료와 보상",
          blocks: [
            { kind: "p", text: ["한 게임은 아래 조건으로 종료할 수 있어요."] },
            {
              kind: "ul",
              items: [["플레이 그만두기"], ["학생이 모두 쓰러짐"], [`${facts.lastStageLabel} 전투 보스까지 클리어`]],
            },
            {
              kind: "p",
              text: [
                "끝나면 해당 게임에서 클리어한 스테이지까지의 누적 보상을 한꺼번에 받아요. 클리어한 스테이지가 많을수록 보상이 늘어나며, ",
                { b: facts.perkCurrencyName },
                ...(facts.studentGrowthName ? [`과 성장 재료인 `, { b: facts.studentGrowthName }] : []),
                ...(facts.shopCurrencyName ? [", 이벤트 상점 재화인 ", { b: facts.shopCurrencyName }] : []),
                " 외에 크레딧·활동 보고서·성장 재료도 함께 획득할 수 있어요.",
              ],
            },
          ],
        },
        {
          column: 2,
          title: "특성과 소탕",
          blocks: [
            {
              kind: "p",
              text: [
                { icon: "perk" },
                { b: facts.perkCurrencyName },
                "으로 ",
                { b: "특성" },
                "을 해금할 수 있어요. 해금한 특성은 다음 게임에도 계속 유지돼요.",
              ],
            },
            {
              kind: "p",
              text: [
                `예: ${facts.strikerName}의 최대 체력 +1, 게임 시작 시 손패 카드 1장의 코스트 −1, 보상 선택 화면에서 다시 획득을 시도할 수 있는 횟수 +1`,
              ],
            },
            {
              kind: "p",
              text: [
                "특성은 모두 ",
                { b: `${facts.perkCount}개` },
                `이고 전부 여는 데 ${facts.perkCurrencyName} `,
                { b: `${facts.perkTotalCost.toLocaleString("ko-KR")}개` },
                "가 필요해요.",
              ],
            },
            {
              kind: "p",
              text: [
                { b: `${facts.lastStageLabel} 전투 보스를 처음 클리어하면 소탕이 열려요.` },
                ` 그 뒤로는 맵을 돌지 않고 ${facts.entryName} ${facts.entryQuantity.toLocaleString("ko-KR")}개로 ${facts.lastStageLabel} 보상을 바로 받을 수 있어요. 효율적으로 재화를 획득하고 싶다면 ${facts.lastStageLabel} 전투까지 빠르게 1회 클리어하고 이후로는 소탕하는 것을 추천해요.`,
              ],
            },
          ],
        },
      ];
    },
    pointer: [
      "아래 ",
      { b: "플레이 계획" },
      "에서 게임마다 도달할 스테이지를 입력하여, 목표 재화를 획득하기까지의 플레이 횟수와 예상 보상을 계산해보세요.",
    ] as CardGameRichText,
  },
  plan: {
    title: "플레이 계획",
    edit: "계획 수정",
    game: (n: number) => `게임 ${n}`,
    settled: "정산 완료",
    sweep: "소탕",
    sweepCount: (n: number) => `${n.toLocaleString("ko-KR")}회`,
    sweepsDone: (n: number) => `소탕 완료 ${n.toLocaleString("ko-KR")}회`,
    sweepLocked: "완주 후 열림",
    afterFullClear: "완주 후 정산 · 최대 보상",
    progress: {
      none: "클리어 없음",
      stage: (floor: number, stage: number) => `${floor}-${stage} 스테이지`,
      full: "완주 · 소탕 개방",
    },
    progressBarLabel: (progress: string) => `진행도 ${progress}`,
  },
  sheet: {
    title: "계획 수정",
    close: "닫기",
    gamesTitle: "첫 완주까지의 게임",
    afterTitle: "완주 후 정산·소탕",
    addGame: "게임 추가",
    removeGame: (n: number) => `게임 ${n} 삭제`,
    barLabel: (n: number) => `게임 ${n} 진행도`,
    decrease: (n: number) => `게임 ${n} 한 스테이지 빼기`,
    increase: (n: number) => `게임 ${n} 한 스테이지 더하기`,
    settledDescription: "보상은 보유 수량에 반영된 것으로 보고, 앞으로 받을 양에서 빼요",
    sweepCount: "소탕 횟수",
    sweepsDone: "그중 소탕 완료한 횟수",
    sweepLocked: "게임 하나를 완주로 설정하면 소탕 횟수를 입력할 수 있어요",
    runs: (n: number) => `정산·소탕 ${n.toLocaleString("ko-KR")}회`,
  },
  result: {
    title: "계산 결과",
    noMission: "미션 정보 없음",
    entryLabel: "필요 입장 재화 · 이벤트 전체",
    entryName: "입장 재화",
    shopCurrency: "상점 재화",
    shopLink: "상점 계산기에서 보기",
    short: (n: number) => `${n.toLocaleString("ko-KR")}개 부족`,
    enough: "충분",
    shopPending: "계산 중",
    shopFailed: "계산 실패",
    shopNoGoal: "목표 없음",
    shopTooltip: (required: number, held: number) =>
      `상점 계산기에서 고른 상품에 ${required.toLocaleString("ko-KR")}개 필요 · 보유 ${held.toLocaleString("ko-KR")}개`,
    goalsTitle: "달성하는 목표",
    noGoals: "이 계획으로 달성하는 목표가 없어요",
    rewardsTitle: "받는 보상 · 이벤트 전체",
    noRewards: "받는 보상이 없어요",
    axisEnd: (n: number) => `${n.toLocaleString("ko-KR")}회`,
    axisLabel: "정산·소탕 한 번이 한 칸",
    markerMission: (run: number, quantity: number) =>
      `${run}회 · 정산·소탕 ${run}회 미션 보상 ${quantity.toLocaleString("ko-KR")}개`,
    markerFirstClear: (run: number, quantity: number) =>
      `${run}회 · 최종 스테이지 초회 클리어 보상 ${quantity.toLocaleString("ko-KR")}개`,
    markerPerks: (run: number, count: number, total: number) =>
      `${run}회 · 특성 ${count}개 전부에 필요한 ${total.toLocaleString("ko-KR")}개를 채움`,
    markerShop: (run: number, required: number) =>
      `${run}회 · 상점 계산기에서 고른 상품에 필요한 상점 재화 ${required.toLocaleString("ko-KR")}개를 채움`,
    markerPerksText: "특성 전부",
    markerShopText: "상점",
  },
  stages: {
    title: "진행도별 정산 보상",
    note: "클리어한 스테이지까지의 보상을 모두 더한 값이에요. 단계 보상은 그 단계의 첫 스테이지를 클리어하면 정산 보상에 더해져요.",
    stageHeader: "스테이지",
    floor: (n: number) => `${n}단계`,
    floorBundle: (n: number) => `${n}단계 보상`,
    same: "위와 같음",
  },
  perks: {
    title: "특성",
    intro: "게임을 플레이해 얻은 재화로 특성을 활성화하면 새 게임을 진행할 때 다양한 추가 효과를 얻어요.",
    mission: "특성 활성화 미션:",
    cumulative: (n: number) => `누적 ${n.toLocaleString("ko-KR")}`,
    required: (names: string) => `선행 ${names}`,
    nodeLabel: (name: string, cost: number) => `${name} · ${cost.toLocaleString("ko-KR")}`,
  },
  save: {
    invalidInput: "계획 내용을 확인해 주세요.",
    loginRequired: "로그인이 필요해요.",
    unreadableInput: "요청 내용을 읽지 못했어요.",
    failed: "계획을 저장하지 못했어요.",
    guestFailed: "브라우저에 계획을 저장하지 못했어요.",
  },
  shopCell: {
    detailLink: "세부 설정",
    summary: (settlements: number, sweeps: number) =>
      sweeps > 0
        ? `정산 ${settlements.toLocaleString("ko-KR")}회 · 소탕 ${sweeps.toLocaleString("ko-KR")}회`
        : `정산 ${settlements.toLocaleString("ko-KR")}회`,
    doneNote: (settlementsDone: number, sweepsDone: number) =>
      [
        settlementsDone > 0 ? `정산 완료 ${settlementsDone.toLocaleString("ko-KR")}회` : null,
        sweepsDone > 0 ? `소탕 완료 ${sweepsDone.toLocaleString("ko-KR")}회` : null,
      ]
        .filter((part) => part != null)
        .join(" · "),
    noPlan: "계획을 세우지 않았어요",
    entryRequired: "필요 입장 재화",
    shopSupply: "받을 상점 재화",
  },
};

const formatCount = (value: number) => value.toLocaleString("ko-KR");

// The event location minigame (`event_location`): the game calls it 아르바이트. The numbers in the sentences come from
// the data the screen is given, never from the copy.
export const eventLocationLocale = {
  pageTitle: "아르바이트",
  menuTitle: "아르바이트",
  unavailable: "아르바이트 정보를 아직 사용할 수 없어요.",
  invalid: "아르바이트 설정을 확인하지 못했어요.",
  guide: {
    title: "게임 방법",
    eventPoints: "이벤트 포인트",
    selectPlace: "장소 선택",
    runDone: "1회 완료",
    repeatNote: "하루 횟수 제한 없이 같은 장소를 반복할 수 있어요.",
    student: "방문 학생",
    relationship: "인연",
    exp: (quantity: number) => `EXP +${formatCount(quantity)}`,
    // `chance` is the lowest and highest eleph chance in percent; the same number twice is one chance.
    rewardNote: (chance: { min: string; max: string } | null) =>
      chance
        ? `보유한 학생이 방문하면 인연 경험치를 받고, ${chance.min === chance.max ? chance.max : `${chance.min}~${chance.max}`}% 확률로 엘레프도 받아요.`
        : "보유한 학생이 방문하면 인연 경험치를 받아요.",
    runs: (runs: number) => `${formatCount(runs)}회`,
    visitorCycle: (runs: number) => `${formatCount(runs)}회마다 교체`,
    visitorNote: (runs: number) => `${formatCount(runs)}회마다 방문 학생이 바뀌어요.`,
  },
  plan: {
    title: "플레이 계획",
    targetRuns: "목표 횟수",
    doneRuns: "완료한 횟수",
    oparts: "모을 오파츠",
    rankShortcut: (rank: number) => `랭크 ${rank}`,
    allRewards: "누적 보상 전체",
    decrease: (label: string) => `${label} 줄이기`,
    increase: (label: string) => `${label} 늘리기`,
  },
  result: {
    title: "계산 결과",
    need: "필요 재화",
    eventPoints: "이벤트 포인트",
    ap: "AP",
    apPending: "계산 중",
    apFailed: "계산하지 못했어요",
    apUnobtainable: "이벤트 포인트를 얻는 퀘스트 정보가 없어요",
    apManual: "상점 계산기에 직접 입력한 이벤트 포인트를 써요",
    runs: "횟수",
    rank: "랭크",
    memory: "추억",
    memoryMark: "추억 열림",
    bars: (target: number, rank: number) => `총 ${formatCount(target)}회, 랭크 ${rank} 도달`,
    barTitle: (rank: number, runs: number | null, done: number, planned: number) =>
      runs === null
        ? `랭크 ${rank}: 완료 ${formatCount(done)}회, 예정 ${formatCount(planned)}회`
        : `랭크 ${rank}: ${formatCount(runs)}회 중 완료 ${formatCount(done)}회, 예정 ${formatCount(planned)}회`,
    missions: "미션 보상",
    noMission: "미션 정보 없음",
    average: "평균 보상",
    none: "없음",
  },
  total: {
    title: "누적 이벤트 포인트 보상",
    progress: (points: number, max: number) => `${formatCount(points)} / ${formatCount(max)}`,
    showAll: (count: number) => `${formatCount(count)}개 모두 보기`,
    collapse: "접기",
    reachedLabel: (points: number, reached: boolean) => `${formatCount(points)} 이벤트 포인트${reached ? " 달성" : ""}`,
  },
  save: {
    invalidInput: "계획 내용을 확인해 주세요.",
    loginRequired: "로그인이 필요해요.",
    unreadableInput: "요청 내용을 읽지 못했어요.",
    failed: "계획을 저장하지 못했어요.",
    guestFailed: "브라우저에 계획을 저장하지 못했어요.",
  },
  shopCell: {
    detailLink: "세부 설정",
    noPlan: "계획을 세우지 않았어요",
    summary: (target: number, done: number) =>
      done > 0 ? `${formatCount(target)}회 · 완료 ${formatCount(done)}회` : `${formatCount(target)}회`,
    pointsRequired: "필요 이벤트 포인트",
  },
};

// The minigame tag on the home event banner and the 미래시 timeline. Keyed by every BAQL minigame type, so a type added to
// `MinigameConfig["minigameType"]` fails typecheck until it is named here; null shows no tag.
export const minigameTypeLabels: Record<MinigameConfig["minigameType"], string | null> = {
  roguelike: null,
  prize_exchange: null,
  dice: null,
  defense: null,
  card_flip: "카드 뒤집기",
  fortune_gacha: null,
  box_gacha: null,
  clue_search: null,
  treasure_hunt: "보물찾기",
  road_puzzle: "철도 연결",
  janken: "무술대회",
  card_game: "카드 게임",
  event_location: "아르바이트",
};

export function minigameTypeLabel(minigameType: string): string | null {
  return Object.hasOwn(minigameTypeLabels, minigameType)
    ? minigameTypeLabels[minigameType as MinigameConfig["minigameType"]]
    : null;
}
