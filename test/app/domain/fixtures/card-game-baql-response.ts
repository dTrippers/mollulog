// A card game response shaped like BAQL PR #210 (`eventContent.minigameConfigs.cardGame`) plus the event's missions, built
// from the prototype data (data.json: JP client 1.75.0, ccg_id 10848). Reward tiers are the differences of the prototype's
// cumulative per-progress rewards, so a screen built from them must reproduce the prototype's plan results.
export const cardGameBaqlSource = {
  entryCost: {
    quantity: 2000,
    resource: {
      __typename: "Item",
      type: "item",
      uid: "85430",
      name: "정의실현부 완장",
    },
  },
  perkCostResource: {
    __typename: "Item",
    type: "item",
    uid: "85434",
    name: "프라이빗 비치 팸플릿",
  },
  perks: [
    {
      uid: "perk-1",
      name: "전술 다양성 재고",
      description: "보상 선택 화면에서, 다시 획득을 시도할 수 있는 횟수가 1 증가한다",
      cost: 1,
      requiredPerkUids: [],
      shopOrder: 1,
    },
    {
      uid: "perk-2",
      name: "전투간 휴식 (1단계)",
      description:
        "게임 시작 시: 아군 스트라이커가 한 명만 있을 경우, 체력을 1 회복한다. (가장 높은 단계의 효과만 적용)",
      cost: 15,
      requiredPerkUids: ["perk-1"],
      shopOrder: 2,
    },
    {
      uid: "perk-3",
      name: "피해량 증가 (1단계)",
      description:
        "게임 시작 시: 아군 스트라이커가 한 명만 있을 경우, 이치카(수영복)의 EX스킬 위력이 1 증가한다. (가장 높은 단계의 효과만 적용)",
      cost: 15,
      requiredPerkUids: ["perk-1"],
      shopOrder: 3,
    },
    {
      uid: "perk-4",
      name: "체력 향상 (1단계)",
      description: "게임 시작 시: 이치카(수영복)의 최대 체력이 1 증가한다. (가장 높은 단계의 효과만 적용)",
      cost: 15,
      requiredPerkUids: ["perk-1"],
      shopOrder: 4,
    },
    {
      uid: "perk-5",
      name: "단단한 장갑 (1단계)",
      description: "게임 시작 시: 무작위 아군에게 보호막을 1 부여한다. (가장 높은 단계의 효과만 적용)",
      cost: 30,
      requiredPerkUids: ["perk-2"],
      shopOrder: 5,
    },
    {
      uid: "perk-6",
      name: "회복량 증가 (1단계)",
      description: "게임 시작 시: 이치카(수영복)의 서브스킬 위력이 1 증가한다. (가장 높은 단계의 효과만 적용)",
      cost: 30,
      requiredPerkUids: ["perk-3"],
      shopOrder: 6,
    },
    {
      uid: "perk-7",
      name: "신속한 행동 (1단계)",
      description: "게임 시작 시: 무작위 손패의 카드 1장의 코스트가 1 감소한다. (가장 높은 단계의 효과만 적용)",
      cost: 30,
      requiredPerkUids: ["perk-4"],
      shopOrder: 7,
    },
    {
      uid: "perk-8",
      name: "전술 다양성 재고",
      description: "보상 선택 화면에서, 다시 획득을 시도할 수 있는 횟수가 1 증가한다",
      cost: 50,
      requiredPerkUids: ["perk-5", "perk-6", "perk-7"],
      shopOrder: 8,
    },
    {
      uid: "perk-9",
      name: "전술 최적화",
      description: "카드 버리기 횟수가 1 증가한다",
      cost: 50,
      requiredPerkUids: ["perk-8"],
      shopOrder: 9,
    },
    {
      uid: "perk-10",
      name: "전투간 휴식 (2단계)",
      description: "게임 시작 시: 무작위 아군의 체력을 1 회복한다. (가장 높은 단계의 효과만 적용)",
      cost: 50,
      requiredPerkUids: ["perk-9"],
      shopOrder: 10,
    },
    {
      uid: "perk-11",
      name: "피해량 증가 (2단계)",
      description: "게임 시작 시: 이치카(수영복)의 EX스킬 위력이 1 증가한다. (가장 높은 단계의 효과만 적용)",
      cost: 50,
      requiredPerkUids: ["perk-9"],
      shopOrder: 11,
    },
    {
      uid: "perk-12",
      name: "체력 향상 (2단계)",
      description: "게임 시작 시: 이치카(수영복)의 최대 체력이 2 증가한다. (가장 높은 단계의 효과만 적용)",
      cost: 50,
      requiredPerkUids: ["perk-9"],
      shopOrder: 12,
    },
    {
      uid: "perk-13",
      name: "단단한 장갑 (2단계)",
      description: "게임 시작 시: 모든 아군에게 보호막을 1 부여한다. (가장 높은 단계의 효과만 적용)",
      cost: 75,
      requiredPerkUids: ["perk-10"],
      shopOrder: 13,
    },
    {
      uid: "perk-14",
      name: "회복량 증가 (2단계)",
      description:
        "게임 시작 시: 이치카(수영복)의 서브스킬 위력이 1 증가한다. 아군 스트라이커가 한 명만 있을 경우, 이치카(수영복)의 서브스킬 위력이 추가로 1 증가한다. (가장 높은 단계의 효과만 적용)",
      cost: 75,
      requiredPerkUids: ["perk-11"],
      shopOrder: 14,
    },
    {
      uid: "perk-15",
      name: "신속한 행동 (2단계)",
      description: "게임 시작 시: 손패의 모든 카드의 코스트가 1 감소한다. (가장 높은 단계의 효과만 적용)",
      cost: 75,
      requiredPerkUids: ["perk-12"],
      shopOrder: 15,
    },
    {
      uid: "perk-16",
      name: "전술 다양성 재고",
      description: "보상 선택 화면에서, 다시 획득을 시도할 수 있는 횟수가 1 증가한다",
      cost: 90,
      requiredPerkUids: ["perk-13", "perk-14", "perk-15"],
      shopOrder: 16,
    },
    {
      uid: "perk-17",
      name: "전투간 휴식 (3단계)",
      description: "게임 시작 시: 모든 아군의 체력을 1 회복한다. (가장 높은 단계의 효과만 적용)",
      cost: 100,
      requiredPerkUids: ["perk-16"],
      shopOrder: 17,
    },
    {
      uid: "perk-18",
      name: "피해량 증가 (3단계)",
      description: "게임 시작 시: 모든 아군 스트라이커의 EX스킬 위력이 1 증가한다. (가장 높은 단계의 효과만 적용)",
      cost: 100,
      requiredPerkUids: ["perk-16"],
      shopOrder: 18,
    },
    {
      uid: "perk-19",
      name: "체력 향상 (3단계)",
      description: "게임 시작 시: 이치카(수영복)의 최대 체력이 3 증가한다. (가장 높은 단계의 효과만 적용)",
      cost: 100,
      requiredPerkUids: ["perk-16"],
      shopOrder: 19,
    },
    {
      uid: "perk-20",
      name: "단단한 장갑 (3단계)",
      description: "게임 시작 시: 모든 아군에게 보호막을 2 부여한다. (가장 높은 단계의 효과만 적용)",
      cost: 100,
      requiredPerkUids: ["perk-17"],
      shopOrder: 20,
    },
    {
      uid: "perk-21",
      name: "회복량 증가 (3단계)",
      description: "게임 시작 시: 이치카(수영복)의 서브스킬 위력이 2 증가한다. (가장 높은 단계의 효과만 적용)",
      cost: 100,
      requiredPerkUids: ["perk-18"],
      shopOrder: 21,
    },
    {
      uid: "perk-22",
      name: "신속한 행동 (3단계)",
      description: "게임 시작 시: 손패의 모든 카드의 코스트가 2 감소한다. (가장 높은 단계의 효과만 적용)",
      cost: 100,
      requiredPerkUids: ["perk-19"],
      shopOrder: 22,
    },
    {
      uid: "perk-23",
      name: "전술 다양성 재고",
      description: "보상 선택 화면에서, 다시 획득을 시도할 수 있는 횟수가 1 증가한다",
      cost: 100,
      requiredPerkUids: ["perk-20", "perk-21", "perk-22"],
      shopOrder: 23,
    },
    {
      uid: "perk-24",
      name: "전술 최적화",
      description: "카드 버리기 횟수가 1 증가한다",
      cost: 110,
      requiredPerkUids: ["perk-23"],
      shopOrder: 24,
    },
    {
      uid: "perk-25",
      name: "전술 권한 개방: 속사",
      description: "게임 시작 시: 이치카(수영복)의 EX스킬 코스트가 1 감소한다.",
      cost: 150,
      requiredPerkUids: ["perk-24"],
      shopOrder: 25,
    },
    {
      uid: "perk-26",
      name: "전술 권한 개방: 증강",
      description: "내 Phase 시작 시: 코스트를 1 추가로 회복한다.",
      cost: 150,
      requiredPerkUids: ["perk-25"],
      shopOrder: 26,
    },
  ],
  startingStrikers: [
    {
      uid: "striker-ichika-swimsuit",
      name: "이치카(수영복)",
      maxHealth: 8,
      exCost: 2,
    },
  ],
  startingDeck: [
    {
      uid: "card-1",
      name: "전속 전진",
      cost: 1,
      copies: 2,
    },
    {
      uid: "card-2",
      name: "난공불락",
      cost: 1,
      copies: 2,
    },
    {
      uid: "card-3",
      name: "작열하는 더위",
      cost: 1,
      copies: 2,
    },
    {
      uid: "card-4",
      name: "백화요란식 제압술",
      cost: 1,
      copies: 2,
    },
    {
      uid: "card-5",
      name: "장전된 물총",
      cost: 1,
      copies: 2,
    },
  ],
  floors: [
    {
      floor: 1,
      mapCount: 1,
      nodesPerPath: 7,
    },
    {
      floor: 2,
      mapCount: 10,
      nodesPerPath: 7,
    },
    {
      floor: 3,
      mapCount: 10,
      nodesPerPath: 7,
    },
  ],
  rewardTiers: [
    {
      minPoint: 1,
      rewards: [
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 3.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "26015",
            name: "이치카(수영복)의 엘레프",
            rarity: 1,
            category: "secret_stone",
          },
        },
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85433",
            name: "산해경 다원의 명차",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 200000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 25.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
        {
          quantity: 100.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "110021",
            name: "만능 설계도 추첨 상자",
            rarity: 1,
            category: "consumable",
          },
        },
        {
          quantity: 3.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "200",
            name: "토템폴 조각",
            rarity: 1,
            category: "material",
          },
        },
        {
          quantity: 2.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "201",
            name: "파손된 토템폴",
            rarity: 2,
            category: "material",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "202",
            name: "수리된 토템폴",
            rarity: 3,
            category: "material",
          },
        },
        {
          quantity: 3.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "230",
            name: "머리가 자라는 인형 조각",
            rarity: 1,
            category: "material",
          },
        },
        {
          quantity: 2.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "231",
            name: "파손된 머리가 자라는 인형",
            rarity: 2,
            category: "material",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "232",
            name: "수리된 머리가 자라는 인형",
            rarity: 3,
            category: "material",
          },
        },
      ],
    },
    {
      minPoint: 2,
      rewards: [
        {
          quantity: 11.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 300000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
      ],
    },
    {
      minPoint: 3,
      rewards: [
        {
          quantity: 12.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 300000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "110021",
            name: "만능 설계도 추첨 상자",
            rarity: 1,
            category: "consumable",
          },
        },
      ],
    },
    {
      minPoint: 4,
      rewards: [
        {
          quantity: 13.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 300000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
      ],
    },
    {
      minPoint: 5,
      rewards: [
        {
          quantity: 14.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 200000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "110021",
            name: "만능 설계도 추첨 상자",
            rarity: 1,
            category: "consumable",
          },
        },
      ],
    },
    {
      minPoint: 6,
      rewards: [
        {
          quantity: 15.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 200000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "110021",
            name: "만능 설계도 추첨 상자",
            rarity: 1,
            category: "consumable",
          },
        },
      ],
    },
    {
      minPoint: 7,
      rewards: [
        {
          quantity: 16.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 200000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "110021",
            name: "만능 설계도 추첨 상자",
            rarity: 1,
            category: "consumable",
          },
        },
      ],
    },
    {
      minPoint: 8,
      rewards: [
        {
          quantity: 17.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "26015",
            name: "이치카(수영복)의 엘레프",
            rarity: 1,
            category: "secret_stone",
          },
        },
        {
          quantity: 100000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
      ],
    },
    {
      minPoint: 9,
      rewards: [
        {
          quantity: 18.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 100000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "110021",
            name: "만능 설계도 추첨 상자",
            rarity: 1,
            category: "consumable",
          },
        },
      ],
    },
    {
      minPoint: 10,
      rewards: [
        {
          quantity: 19.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 100000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
      ],
    },
    {
      minPoint: 11,
      rewards: [
        {
          quantity: 20.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 100000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
      ],
    },
    {
      minPoint: 12,
      rewards: [
        {
          quantity: 21.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 100000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "110021",
            name: "만능 설계도 추첨 상자",
            rarity: 1,
            category: "consumable",
          },
        },
      ],
    },
    {
      minPoint: 13,
      rewards: [
        {
          quantity: 22.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 100000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
      ],
    },
    {
      minPoint: 14,
      rewards: [
        {
          quantity: 23.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 100000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
      ],
    },
    {
      minPoint: 15,
      rewards: [
        {
          quantity: 24.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "26015",
            name: "이치카(수영복)의 엘레프",
            rarity: 1,
            category: "secret_stone",
          },
        },
        {
          quantity: 100000.0,
          resource: {
            __typename: "Currency",
            type: "currency",
            uid: "1",
            name: "크레딧",
            rarity: 1,
          },
        },
        {
          quantity: 2.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "12",
            name: "상급 활동 보고서",
            rarity: 1,
            category: "character_exp_growth",
          },
        },
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "110021",
            name: "만능 설계도 추첨 상자",
            rarity: 1,
            category: "consumable",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "200",
            name: "토템폴 조각",
            rarity: 1,
            category: "material",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "201",
            name: "파손된 토템폴",
            rarity: 2,
            category: "material",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "202",
            name: "수리된 토템폴",
            rarity: 3,
            category: "material",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "230",
            name: "머리가 자라는 인형 조각",
            rarity: 1,
            category: "material",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "231",
            name: "파손된 머리가 자라는 인형",
            rarity: 2,
            category: "material",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "232",
            name: "수리된 머리가 자라는 인형",
            rarity: 3,
            category: "material",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "203",
            name: "온전한 토템폴",
            rarity: 4,
            category: "material",
          },
        },
        {
          quantity: 1.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "233",
            name: "온전한 머리가 자라는 인형",
            rarity: 4,
            category: "material",
          },
        },
      ],
    },
    {
      minPoint: 16,
      rewards: [
        {
          quantity: 25.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
      ],
    },
    {
      minPoint: 17,
      rewards: [
        {
          quantity: 26.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "110021",
            name: "만능 설계도 추첨 상자",
            rarity: 1,
            category: "consumable",
          },
        },
      ],
    },
    {
      minPoint: 18,
      rewards: [
        {
          quantity: 27.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
      ],
    },
    {
      minPoint: 19,
      rewards: [
        {
          quantity: 28.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "110021",
            name: "만능 설계도 추첨 상자",
            rarity: 1,
            category: "consumable",
          },
        },
      ],
    },
    {
      minPoint: 20,
      rewards: [
        {
          quantity: 29.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
      ],
    },
    {
      minPoint: 21,
      rewards: [
        {
          quantity: 30.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "85434",
            name: "프라이빗 비치 팸플릿",
            rarity: 1,
            category: "coin",
          },
        },
        {
          quantity: 10.0,
          resource: {
            __typename: "Item",
            type: "item",
            uid: "110021",
            name: "만능 설계도 추첨 상자",
            rarity: 1,
            category: "consumable",
          },
        },
      ],
    },
  ],
} as const;

export const cardGameBaqlMissions = [
  {
    uid: "108480001",
    displayOrder: 1,
    condition: {
      type: "reset_ccg_result_count",
      count: 1,
    },
    reward: {
      amount: 30,
      resource: {
        type: "currency",
        uid: "3",
        name: "청휘석",
      },
    },
  },
  {
    uid: "108480002",
    displayOrder: 2,
    condition: {
      type: "reset_ccg_result_count",
      count: 3,
    },
    reward: {
      amount: 30,
      resource: {
        type: "currency",
        uid: "3",
        name: "청휘석",
      },
    },
  },
  {
    uid: "108480003",
    displayOrder: 3,
    condition: {
      type: "reset_ccg_result_count",
      count: 5,
    },
    reward: {
      amount: 30,
      resource: {
        type: "currency",
        uid: "3",
        name: "청휘석",
      },
    },
  },
  {
    uid: "108480004",
    displayOrder: 4,
    condition: {
      type: "reset_ccg_result_count",
      count: 7,
    },
    reward: {
      amount: 30,
      resource: {
        type: "currency",
        uid: "3",
        name: "청휘석",
      },
    },
  },
  {
    uid: "108480005",
    displayOrder: 5,
    condition: {
      type: "reset_ccg_result_count",
      count: 10,
    },
    reward: {
      amount: 30,
      resource: {
        type: "currency",
        uid: "3",
        name: "청휘석",
      },
    },
  },
  {
    uid: "108480006",
    displayOrder: 6,
    condition: {
      type: "reset_ccg_activate_perk_count",
      count: 1,
    },
    reward: {
      amount: 2000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
      },
    },
  },
  {
    uid: "108480007",
    displayOrder: 7,
    condition: {
      type: "reset_ccg_activate_perk_count",
      count: 3,
    },
    reward: {
      amount: 2000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
      },
    },
  },
  {
    uid: "108480008",
    displayOrder: 8,
    condition: {
      type: "reset_ccg_activate_perk_count",
      count: 5,
    },
    reward: {
      amount: 2000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
      },
    },
  },
  {
    uid: "108480009",
    displayOrder: 9,
    condition: {
      type: "reset_ccg_activate_perk_count",
      count: 7,
    },
    reward: {
      amount: 2000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
      },
    },
  },
  {
    uid: "108480010",
    displayOrder: 10,
    condition: {
      type: "reset_ccg_activate_perk_count",
      count: 10,
    },
    reward: {
      amount: 4000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
      },
    },
  },
  {
    uid: "108480011",
    displayOrder: 11,
    condition: {
      type: "reset_ccg_activate_perk_count",
      count: 13,
    },
    reward: {
      amount: 4000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
      },
    },
  },
  {
    uid: "108480012",
    displayOrder: 12,
    condition: {
      type: "reset_ccg_activate_perk_count",
      count: 16,
    },
    reward: {
      amount: 4000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
      },
    },
  },
  {
    uid: "108480013",
    displayOrder: 13,
    condition: {
      type: "reset_ccg_activate_perk_count",
      count: 19,
    },
    reward: {
      amount: 4000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
      },
    },
  },
  {
    uid: "108480014",
    displayOrder: 14,
    condition: {
      type: "reset_ccg_activate_perk_count",
      count: 22,
    },
    reward: {
      amount: 6000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
      },
    },
  },
  {
    uid: "108480015",
    displayOrder: 15,
    condition: {
      type: "reset_ccg_activate_perk_count",
      count: 26,
    },
    reward: {
      amount: 1,
      resource: {
        type: "item",
        uid: "150051",
        name: "티파티 앨범 수납장 교환 티켓",
      },
    },
  },
  {
    uid: "108480016",
    displayOrder: 16,
    condition: {
      type: "reset_ccg_complete_count",
      count: 1,
    },
    reward: {
      amount: 20,
      resource: {
        type: "item",
        uid: "26015",
        name: "이치카(수영복)의 엘레프",
      },
    },
  },
  {
    uid: "108480099",
    displayOrder: 99,
    condition: {
      type: "reset_stage_clear_count",
      count: 1,
    },
    reward: {
      amount: 1,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
      },
    },
  },
] as const;

// What the prototype computed for each plan (data.json `plans`), by resource name.
export const cardGamePrototypePlans = [
  {
    id: "A",
    games: [
      {
        progress: 5,
        done: false,
      },
      {
        progress: 11,
        done: false,
      },
      {
        progress: 21,
        done: false,
      },
    ],
    sweeps: 7,
    sweepsDone: 0,
    heldTea: 0,
    missionDataAvailable: true,
    rewards: {
      "산해경 다원의 명차": 100,
      "이치카(수영복)의 엘레프": 67,
      "프라이빗 비치 팸플릿": 3585,
      크레딧: 23400000,
      "만능 설계도 추첨 상자": 1870,
      "상급 활동 보고서": 384,
      청휘석: 150,
    },
    growthMaterials: {
      "토템폴 조각": 38,
      "파손된 토템폴": 28,
      "수리된 토템폴": 18,
      "온전한 토템폴": 8,
      "머리가 자라는 인형 조각": 38,
      "파손된 머리가 자라는 인형": 28,
      "수리된 머리가 자라는 인형": 18,
      "온전한 머리가 자라는 인형": 8,
    },
    armbands: 20000,
    shopTeaShort: 86,
    milestones: {
      missionPyroxeneAt: [1, 3, 5, 7, 10],
      firstClearElephAt: 3,
      allPerksAt: 6,
      shopFilledAt: null,
    },
  },
  {
    id: "B",
    games: [
      {
        progress: 21,
        done: false,
      },
    ],
    sweeps: 18,
    sweepsDone: 0,
    heldTea: 0,
    missionDataAvailable: true,
    rewards: {
      "산해경 다원의 명차": 190,
      "이치카(수영복)의 엘레프": 115,
      "프라이빗 비치 팸플릿": 7980,
      크레딧: 47500000,
      "만능 설계도 추첨 상자": 3800,
      "상급 활동 보고서": 760,
      청휘석: 150,
    },
    growthMaterials: {
      "토템폴 조각": 76,
      "파손된 토템폴": 57,
      "수리된 토템폴": 38,
      "온전한 토템폴": 19,
      "머리가 자라는 인형 조각": 76,
      "파손된 머리가 자라는 인형": 57,
      "수리된 머리가 자라는 인형": 38,
      "온전한 머리가 자라는 인형": 19,
    },
    armbands: 38000,
    shopTeaShort: 0,
    milestones: {
      missionPyroxeneAt: [1, 3, 5, 7, 10],
      firstClearElephAt: 1,
      allPerksAt: 5,
      shopFilledAt: 19,
    },
  },
  {
    id: "C",
    games: [
      {
        progress: 21,
        done: false,
      },
    ],
    sweeps: 4,
    sweepsDone: 0,
    heldTea: 0,
    missionDataAvailable: true,
    rewards: {
      "산해경 다원의 명차": 50,
      "이치카(수영복)의 엘레프": 45,
      "프라이빗 비치 팸플릿": 2100,
      크레딧: 12500000,
      "만능 설계도 추첨 상자": 1000,
      "상급 활동 보고서": 200,
      청휘석: 90,
    },
    growthMaterials: {
      "토템폴 조각": 20,
      "파손된 토템폴": 15,
      "수리된 토템폴": 10,
      "온전한 토템폴": 5,
      "머리가 자라는 인형 조각": 20,
      "파손된 머리가 자라는 인형": 15,
      "수리된 머리가 자라는 인형": 10,
      "온전한 머리가 자라는 인형": 5,
    },
    armbands: 10000,
    shopTeaShort: 136,
    milestones: {
      missionPyroxeneAt: [1, 3, 5],
      firstClearElephAt: 1,
      allPerksAt: 5,
      shopFilledAt: null,
    },
  },
  {
    id: "D",
    games: [
      {
        progress: 10,
        done: false,
      },
      {
        progress: 16,
        done: false,
      },
    ],
    sweeps: null,
    sweepsDone: 0,
    heldTea: 0,
    missionDataAvailable: true,
    rewards: {
      "산해경 다원의 명차": 20,
      "이치카(수영복)의 엘레프": 9,
      "프라이빗 비치 팸플릿": 425,
      크레딧: 4500000,
      "만능 설계도 추첨 상자": 320,
      "상급 활동 보고서": 74,
      청휘석: 30,
    },
    growthMaterials: {
      "토템폴 조각": 7,
      "파손된 토템폴": 5,
      "수리된 토템폴": 3,
      "온전한 토템폴": 1,
      "머리가 자라는 인형 조각": 7,
      "파손된 머리가 자라는 인형": 5,
      "수리된 머리가 자라는 인형": 3,
      "온전한 머리가 자라는 인형": 1,
    },
    armbands: 4000,
    shopTeaShort: 166,
    milestones: {
      missionPyroxeneAt: [1],
      firstClearElephAt: null,
      allPerksAt: null,
      shopFilledAt: null,
    },
  },
  {
    id: "min",
    games: [
      {
        progress: 0,
        done: false,
      },
    ],
    sweeps: null,
    sweepsDone: 0,
    heldTea: 0,
    missionDataAvailable: true,
    rewards: {
      "산해경 다원의 명차": 0,
      "이치카(수영복)의 엘레프": 0,
      "프라이빗 비치 팸플릿": 0,
      크레딧: 0,
      "만능 설계도 추첨 상자": 0,
      "상급 활동 보고서": 0,
      청휘석: 30,
    },
    growthMaterials: {
      "토템폴 조각": 0,
      "파손된 토템폴": 0,
      "수리된 토템폴": 0,
      "온전한 토템폴": 0,
      "머리가 자라는 인형 조각": 0,
      "파손된 머리가 자라는 인형": 0,
      "수리된 머리가 자라는 인형": 0,
      "온전한 머리가 자라는 인형": 0,
    },
    armbands: 2000,
    shopTeaShort: 186,
    milestones: {
      missionPyroxeneAt: [1],
      firstClearElephAt: null,
      allPerksAt: null,
      shopFilledAt: null,
    },
  },
  {
    id: "max",
    games: [
      {
        progress: 3,
        done: false,
      },
      {
        progress: 7,
        done: false,
      },
      {
        progress: 12,
        done: false,
      },
      {
        progress: 18,
        done: false,
      },
      {
        progress: 21,
        done: false,
      },
    ],
    sweeps: 30,
    sweepsDone: 0,
    heldTea: 0,
    missionDataAvailable: true,
    rewards: {
      "산해경 다원의 명차": 350,
      "이치카(수영복)의 엘레프": 190,
      "프라이빗 비치 팸플릿": 13663,
      크레딧: 84700000,
      "만능 설계도 추첨 상자": 6790,
      "상급 활동 보고서": 1374,
      청휘석: 150,
    },
    growthMaterials: {
      "토템폴 조각": 137,
      "파손된 토템폴": 102,
      "수리된 토템폴": 67,
      "온전한 토템폴": 32,
      "머리가 자라는 인형 조각": 137,
      "파손된 머리가 자라는 인형": 102,
      "수리된 머리가 자라는 인형": 67,
      "온전한 머리가 자라는 인형": 32,
    },
    armbands: 70000,
    shopTeaShort: 0,
    milestones: {
      missionPyroxeneAt: [1, 3, 5, 7, 10],
      firstClearElephAt: 5,
      allPerksAt: 7,
      shopFilledAt: 19,
    },
  },
  {
    id: "A-done",
    games: [
      {
        progress: 5,
        done: true,
      },
      {
        progress: 11,
        done: false,
      },
      {
        progress: 21,
        done: false,
      },
    ],
    sweeps: 7,
    sweepsDone: 0,
    heldTea: 10,
    missionDataAvailable: true,
    rewards: {
      "산해경 다원의 명차": 100,
      "이치카(수영복)의 엘레프": 67,
      "프라이빗 비치 팸플릿": 3585,
      크레딧: 23400000,
      "만능 설계도 추첨 상자": 1870,
      "상급 활동 보고서": 384,
      청휘석: 150,
    },
    growthMaterials: {
      "토템폴 조각": 38,
      "파손된 토템폴": 28,
      "수리된 토템폴": 18,
      "온전한 토템폴": 8,
      "머리가 자라는 인형 조각": 38,
      "파손된 머리가 자라는 인형": 28,
      "수리된 머리가 자라는 인형": 18,
      "온전한 머리가 자라는 인형": 8,
    },
    armbands: 20000,
    shopTeaShort: 86,
    milestones: {
      missionPyroxeneAt: [1, 3, 5, 7, 10],
      firstClearElephAt: 3,
      allPerksAt: 6,
      shopFilledAt: null,
    },
  },
  {
    id: "A-nomission",
    games: [
      {
        progress: 5,
        done: false,
      },
      {
        progress: 11,
        done: false,
      },
      {
        progress: 21,
        done: false,
      },
    ],
    sweeps: 7,
    sweepsDone: 0,
    heldTea: 0,
    missionDataAvailable: false,
    rewards: {
      "산해경 다원의 명차": 100,
      "이치카(수영복)의 엘레프": 47,
      "프라이빗 비치 팸플릿": 3585,
      크레딧: 23400000,
      "만능 설계도 추첨 상자": 1870,
      "상급 활동 보고서": 384,
    },
    growthMaterials: {
      "토템폴 조각": 38,
      "파손된 토템폴": 28,
      "수리된 토템폴": 18,
      "온전한 토템폴": 8,
      "머리가 자라는 인형 조각": 38,
      "파손된 머리가 자라는 인형": 28,
      "수리된 머리가 자라는 인형": 18,
      "온전한 머리가 자라는 인형": 8,
    },
    armbands: 20000,
    shopTeaShort: 86,
    milestones: {
      missionPyroxeneAt: null,
      firstClearElephAt: null,
      allPerksAt: 6,
      shopFilledAt: null,
    },
  },
] as const;

export const CARD_GAME_PROTOTYPE_SHOP_TEA_NEED = 186;
