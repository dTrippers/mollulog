// An event location response shaped like BAQL's `eventContent.minigameConfigs.eventLocation`, the event's missions and its
// `stageTotalRewards`, built from the JP client tables (1.75.0) of event 862 (It’s our Engine!, 쁘리벳 워크), the way
// BAQL's contract builds them. Resource names, rarities and categories are BAQL's of 2026-12-23. Not for production use.

export const eventLocationBaqlSource = {
  name: "쁘리벳 워크",
  runCost: {
    quantity: 500,
    resource: {
      type: "item",
      uid: "80880",
      name: "이벤트 포인트",
      rarity: 1,
    },
  },
  runsPerVisitorChange: 5,
  collectionUnlockRanks: [2, 4, 5, 8],
  zones: [
    {
      uid: "9000",
      name: "단종 부품 복제",
      rank: 1,
      rankUpPoints: 500,
      studentVisitProbabilities: ["1.0"],
      rewardTiers: [
        {
          minRank: 1,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.002",
          rewards: [
            {
              quantity: 550000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.1",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 2,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.004",
          rewards: [
            {
              quantity: 575000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.11",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.7",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 4,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.006",
          rewards: [
            {
              quantity: 600000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.13",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 7,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 6,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.008",
          rewards: [
            {
              quantity: 625000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.15",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 4,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.9",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "112",
                name: "마모된 파에스토스 원반",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 8,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.01",
          rewards: [
            {
              quantity: 650000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.17",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "112",
                name: "마모된 파에스토스 원반",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
      ],
    },
    {
      uid: "9001",
      name: "수리 요청",
      rank: 2,
      rankUpPoints: 1000,
      studentVisitProbabilities: ["1.0", "0.75"],
      rewardTiers: [
        {
          minRank: 1,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.002",
          rewards: [
            {
              quantity: 550000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.1",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 2,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.004",
          rewards: [
            {
              quantity: 575000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.11",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.7",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 4,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.006",
          rewards: [
            {
              quantity: 600000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.13",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 7,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 6,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.008",
          rewards: [
            {
              quantity: 625000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.15",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 4,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.9",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "262",
                name: "수리된 로마 12면체",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 8,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.01",
          rewards: [
            {
              quantity: 650000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.17",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "262",
                name: "수리된 로마 12면체",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
      ],
    },
    {
      uid: "9002",
      name: "기술 자문",
      rank: 3,
      rankUpPoints: 1500,
      studentVisitProbabilities: ["1.0", "0.75", "0.75"],
      rewardTiers: [
        {
          minRank: 1,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.002",
          rewards: [
            {
              quantity: 550000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.1",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 2,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.004",
          rewards: [
            {
              quantity: 575000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.11",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.7",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 4,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.006",
          rewards: [
            {
              quantity: 600000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.13",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 7,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 6,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.008",
          rewards: [
            {
              quantity: 625000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.15",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 4,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.9",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "112",
                name: "마모된 파에스토스 원반",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 8,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.01",
          rewards: [
            {
              quantity: 650000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.17",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "112",
                name: "마모된 파에스토스 원반",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
      ],
    },
    {
      uid: "9003",
      name: "설계도 제작",
      rank: 4,
      rankUpPoints: 2000,
      studentVisitProbabilities: ["1.0", "0.75"],
      rewardTiers: [
        {
          minRank: 1,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.002",
          rewards: [
            {
              quantity: 550000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.1",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 2,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.004",
          rewards: [
            {
              quantity: 575000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.11",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.7",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 4,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.006",
          rewards: [
            {
              quantity: 600000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.13",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 7,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 6,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.008",
          rewards: [
            {
              quantity: 625000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.15",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 4,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.9",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "262",
                name: "수리된 로마 12면체",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 8,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.01",
          rewards: [
            {
              quantity: 650000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.17",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "262",
                name: "수리된 로마 12면체",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
      ],
    },
    {
      uid: "9004",
      name: "화학약품 제조",
      rank: 5,
      rankUpPoints: 2500,
      studentVisitProbabilities: ["1.0", "0.75", "0.75"],
      rewardTiers: [
        {
          minRank: 1,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.002",
          rewards: [
            {
              quantity: 550000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.1",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 2,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.004",
          rewards: [
            {
              quantity: 575000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.11",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.7",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 4,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.006",
          rewards: [
            {
              quantity: 600000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.13",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 7,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 6,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.008",
          rewards: [
            {
              quantity: 625000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.15",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 4,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.9",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "112",
                name: "마모된 파에스토스 원반",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 8,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.01",
          rewards: [
            {
              quantity: 650000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.17",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "112",
                name: "마모된 파에스토스 원반",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
      ],
    },
    {
      uid: "9005",
      name: "리버스 프로그래밍",
      rank: 6,
      rankUpPoints: 3000,
      studentVisitProbabilities: ["1.0"],
      rewardTiers: [
        {
          minRank: 1,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.002",
          rewards: [
            {
              quantity: 550000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.1",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 2,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.004",
          rewards: [
            {
              quantity: 575000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.11",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.7",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 4,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.006",
          rewards: [
            {
              quantity: 600000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.13",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 7,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 6,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.008",
          rewards: [
            {
              quantity: 625000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.15",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 4,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.9",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "262",
                name: "수리된 로마 12면체",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 8,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.01",
          rewards: [
            {
              quantity: 650000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.17",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "262",
                name: "수리된 로마 12면체",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
      ],
    },
    {
      uid: "9006",
      name: "인형 눈알 붙이기",
      rank: 7,
      rankUpPoints: 3500,
      studentVisitProbabilities: ["1.0", "0.75", "0.75"],
      rewardTiers: [
        {
          minRank: 1,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.002",
          rewards: [
            {
              quantity: 550000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.1",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 2,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.004",
          rewards: [
            {
              quantity: 575000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.11",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.7",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 4,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.006",
          rewards: [
            {
              quantity: 600000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.13",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 7,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 6,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.008",
          rewards: [
            {
              quantity: 625000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.15",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 4,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.9",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "112",
                name: "마모된 파에스토스 원반",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 8,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.01",
          rewards: [
            {
              quantity: 650000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.17",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "110",
                name: "파에스토스 원반 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "111",
                name: "파손된 파에스토스 원반",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "112",
                name: "마모된 파에스토스 원반",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
      ],
    },
    {
      uid: "9007",
      name: "교통량 조사",
      rank: 8,
      rankUpPoints: null,
      studentVisitProbabilities: ["1.0"],
      rewardTiers: [
        {
          minRank: 1,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.002",
          rewards: [
            {
              quantity: 550000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.1",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 2,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.004",
          rewards: [
            {
              quantity: 575000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.11",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.7",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 4,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.006",
          rewards: [
            {
              quantity: 600000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.13",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 7,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "10",
                name: "초급 활동 보고서",
                rarity: 1,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 6,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.008",
          rewards: [
            {
              quantity: 625000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.15",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 8,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 3,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 4,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.9",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "262",
                name: "수리된 로마 12면체",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
        {
          minRank: 8,
          relationshipExp: 25,
          elephQuantity: 1,
          elephProbability: "0.01",
          rewards: [
            {
              quantity: 650000,
              probability: "1.0",
              resource: {
                type: "currency",
                uid: "1",
                name: "크레딧 포인트",
                rarity: 1,
              },
            },
            {
              quantity: 1,
              probability: "0.17",
              resource: {
                type: "item",
                uid: "23",
                name: "엘리그마",
                rarity: 1,
                category: "coin",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "11",
                name: "일반 활동 보고서",
                rarity: 2,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 6,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 1,
              probability: "0.3",
              resource: {
                type: "item",
                uid: "12",
                name: "상급 활동 보고서",
                rarity: 3,
                category: "character_exp_growth",
              },
            },
            {
              quantity: 5,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "260",
                name: "로마 12면체 조각",
                rarity: 1,
                category: "material",
              },
            },
            {
              quantity: 2,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "0.5",
              resource: {
                type: "item",
                uid: "261",
                name: "파손된 로마 12면체",
                rarity: 2,
                category: "material",
              },
            },
            {
              quantity: 1,
              probability: "1.0",
              resource: {
                type: "item",
                uid: "262",
                name: "수리된 로마 12면체",
                rarity: 3,
                category: "material",
              },
            },
          ],
        },
      ],
    },
  ],
} as const;

export const eventLocationMissionsSource = [
  {
    uid: "862001",
    displayOrder: 1,
    condition: {
      type: "reset_academy_location_at_specific_rank",
      count: 2,
      parameters: ["862"],
    },
    reward: {
      amount: 100000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862002",
    displayOrder: 2,
    condition: {
      type: "reset_academy_location_at_specific_rank",
      count: 3,
      parameters: ["862"],
    },
    reward: {
      amount: 200000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862003",
    displayOrder: 3,
    condition: {
      type: "reset_academy_location_at_specific_rank",
      count: 4,
      parameters: ["862"],
    },
    reward: {
      amount: 200000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862004",
    displayOrder: 4,
    condition: {
      type: "reset_academy_location_at_specific_rank",
      count: 5,
      parameters: ["862"],
    },
    reward: {
      amount: 300000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862005",
    displayOrder: 5,
    condition: {
      type: "reset_academy_location_at_specific_rank",
      count: 6,
      parameters: ["862"],
    },
    reward: {
      amount: 300000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862006",
    displayOrder: 6,
    condition: {
      type: "reset_academy_location_at_specific_rank",
      count: 7,
      parameters: ["862"],
    },
    reward: {
      amount: 400000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862007",
    displayOrder: 7,
    condition: {
      type: "reset_academy_location_at_specific_rank",
      count: 8,
      parameters: ["862"],
    },
    reward: {
      amount: 500000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862008",
    displayOrder: 8,
    condition: {
      type: "reset_complete_mission",
      count: 7,
      parameters: ["862001", "862002", "862003", "862004", "862005", "862006", "862007"],
    },
    reward: {
      amount: 1,
      resource: {
        type: "furniture",
        uid: "211319",
        name: "연구용역 게시판",
        rarity: 4,
      },
    },
  },
  {
    uid: "862009",
    displayOrder: 9,
    condition: {
      type: "reset_complete_stage",
      count: 27,
      parameters: [
        "8621301",
        "8621302",
        "8621303",
        "8621304",
        "8621305",
        "8621306",
        "8621307",
        "8621308",
        "8621309",
        "8621310",
        "8621311",
        "8621312",
        "8622301",
        "8622302",
        "8622303",
        "8622304",
        "8622305",
        "8622306",
        "8622307",
        "8622308",
        "8622309",
        "8622310",
        "8622311",
        "8622312",
        "8623301",
        "8623302",
        "8623303",
      ],
    },
    reward: {
      amount: 1,
      resource: {
        type: "emblem",
        uid: "3000862",
        name: "It’s our Engine! ~183호를 탈출하라!~",
        rarity: 3,
      },
    },
  },
  {
    uid: "862010",
    displayOrder: 10,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622301"],
    },
    reward: {
      amount: 150000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862011",
    displayOrder: 11,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622302"],
    },
    reward: {
      amount: 150000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862012",
    displayOrder: 12,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622303"],
    },
    reward: {
      amount: 150000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862013",
    displayOrder: 13,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622304"],
    },
    reward: {
      amount: 150000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862014",
    displayOrder: 14,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622305"],
    },
    reward: {
      amount: 250000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862015",
    displayOrder: 15,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622306"],
    },
    reward: {
      amount: 250000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862016",
    displayOrder: 16,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622307"],
    },
    reward: {
      amount: 250000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862017",
    displayOrder: 17,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622308"],
    },
    reward: {
      amount: 250000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862018",
    displayOrder: 18,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622309"],
    },
    reward: {
      amount: 350000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862019",
    displayOrder: 19,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622310"],
    },
    reward: {
      amount: 350000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862020",
    displayOrder: 20,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622311"],
    },
    reward: {
      amount: 350000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862021",
    displayOrder: 21,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 75,
      parameters: ["862", "8622312"],
    },
    reward: {
      amount: 350000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862022",
    displayOrder: 22,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 300,
      parameters: ["862", "8623301"],
    },
    reward: {
      amount: 1000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862023",
    displayOrder: 23,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 120,
      parameters: ["862", "8623302"],
    },
    reward: {
      amount: 1000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862024",
    displayOrder: 24,
    condition: {
      type: "reset_clear_event_stage_time_limit_from_second",
      count: 120,
      parameters: ["862", "8623303"],
    },
    reward: {
      amount: 1000000,
      resource: {
        type: "currency",
        uid: "1",
        name: "크레딧 포인트",
        rarity: 1,
      },
    },
  },
  {
    uid: "862025",
    displayOrder: 25,
    condition: {
      type: "reset_complete_mission",
      count: 14,
      parameters: [
        "862010",
        "862011",
        "862012",
        "862013",
        "862014",
        "862015",
        "862016",
        "862017",
        "862018",
        "862019",
        "862020",
        "862021",
        "862022",
        "862023",
        "862024",
      ],
    },
    reward: {
      amount: 1,
      resource: {
        type: "item",
        uid: "9999",
        name: "비의서",
        rarity: 4,
      },
    },
  },
] as const;

export const eventLocationStageTotalRewardsSource = [
  {
    requiredAmount: 10,
    items: [
      {
        amount: 40,
        resource: {
          type: "item",
          uid: "10",
          name: "초급 활동 보고서",
          rarity: 1,
          category: "character_exp_growth",
        },
      },
    ],
  },
  {
    requiredAmount: 50,
    items: [
      {
        amount: 50,
        resource: {
          type: "equipment",
          uid: "1",
          name: "하급 강화석",
          rarity: 1,
        },
      },
    ],
  },
  {
    requiredAmount: 100,
    items: [
      {
        amount: 12,
        resource: {
          type: "item",
          uid: "4010",
          name: "기초 기술 노트\n(붉은겨울)",
          rarity: 1,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 200,
    items: [
      {
        amount: 4,
        resource: {
          type: "item",
          uid: "3010",
          name: "기초 전술 교육 BD\n(붉은겨울)",
          rarity: 1,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 300,
    items: [
      {
        amount: 4,
        resource: {
          type: "item",
          uid: "3011",
          name: "일반 전술 교육 BD\n(붉은겨울)",
          rarity: 2,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 400,
    items: [
      {
        amount: 40,
        resource: {
          type: "item",
          uid: "10",
          name: "초급 활동 보고서",
          rarity: 1,
          category: "character_exp_growth",
        },
      },
    ],
  },
  {
    requiredAmount: 500,
    items: [
      {
        amount: 50,
        resource: {
          type: "equipment",
          uid: "1",
          name: "하급 강화석",
          rarity: 1,
        },
      },
    ],
  },
  {
    requiredAmount: 600,
    items: [
      {
        amount: 12,
        resource: {
          type: "item",
          uid: "4010",
          name: "기초 기술 노트\n(붉은겨울)",
          rarity: 1,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 700,
    items: [
      {
        amount: 4,
        resource: {
          type: "item",
          uid: "3010",
          name: "기초 전술 교육 BD\n(붉은겨울)",
          rarity: 1,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 800,
    items: [
      {
        amount: 30,
        resource: {
          type: "item",
          uid: "11",
          name: "일반 활동 보고서",
          rarity: 2,
          category: "character_exp_growth",
        },
      },
    ],
  },
  {
    requiredAmount: 900,
    items: [
      {
        amount: 25,
        resource: {
          type: "equipment",
          uid: "2",
          name: "일반 강화석",
          rarity: 2,
        },
      },
    ],
  },
  {
    requiredAmount: 1000,
    items: [
      {
        amount: 1500000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          rarity: 1,
        },
      },
    ],
  },
  {
    requiredAmount: 1200,
    items: [
      {
        amount: 10,
        resource: {
          type: "item",
          uid: "4011",
          name: "일반 기술 노트\n(붉은겨울)",
          rarity: 2,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 1400,
    items: [
      {
        amount: 35,
        resource: {
          type: "item",
          uid: "11",
          name: "일반 활동 보고서",
          rarity: 2,
          category: "character_exp_growth",
        },
      },
    ],
  },
  {
    requiredAmount: 1600,
    items: [
      {
        amount: 4,
        resource: {
          type: "item",
          uid: "3010",
          name: "기초 전술 교육 BD\n(붉은겨울)",
          rarity: 1,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 1800,
    items: [
      {
        amount: 10,
        resource: {
          type: "item",
          uid: "4011",
          name: "일반 기술 노트\n(붉은겨울)",
          rarity: 2,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 2000,
    items: [
      {
        amount: 2000000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          rarity: 1,
        },
      },
    ],
  },
  {
    requiredAmount: 2200,
    items: [
      {
        amount: 5,
        resource: {
          type: "item",
          uid: "23",
          name: "엘리그마",
          rarity: 1,
          category: "coin",
        },
      },
    ],
  },
  {
    requiredAmount: 2400,
    items: [
      {
        amount: 7,
        resource: {
          type: "item",
          uid: "12",
          name: "상급 활동 보고서",
          rarity: 3,
          category: "character_exp_growth",
        },
      },
    ],
  },
  {
    requiredAmount: 2600,
    items: [
      {
        amount: 5,
        resource: {
          type: "equipment",
          uid: "3",
          name: "상급 강화석",
          rarity: 3,
        },
      },
    ],
  },
  {
    requiredAmount: 2800,
    items: [
      {
        amount: 2000000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          rarity: 1,
        },
      },
    ],
  },
  {
    requiredAmount: 3000,
    items: [
      {
        amount: 4,
        resource: {
          type: "item",
          uid: "3011",
          name: "일반 전술 교육 BD\n(붉은겨울)",
          rarity: 2,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 3200,
    items: [
      {
        amount: 5,
        resource: {
          type: "equipment",
          uid: "3",
          name: "상급 강화석",
          rarity: 3,
        },
      },
    ],
  },
  {
    requiredAmount: 3400,
    items: [
      {
        amount: 8,
        resource: {
          type: "item",
          uid: "12",
          name: "상급 활동 보고서",
          rarity: 3,
          category: "character_exp_growth",
        },
      },
    ],
  },
  {
    requiredAmount: 3600,
    items: [
      {
        amount: 2500000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          rarity: 1,
        },
      },
    ],
  },
  {
    requiredAmount: 3800,
    items: [
      {
        amount: 5,
        resource: {
          type: "equipment",
          uid: "3",
          name: "상급 강화석",
          rarity: 3,
        },
      },
    ],
  },
  {
    requiredAmount: 4000,
    items: [
      {
        amount: 10,
        resource: {
          type: "item",
          uid: "23",
          name: "엘리그마",
          rarity: 1,
          category: "coin",
        },
      },
    ],
  },
  {
    requiredAmount: 4200,
    items: [
      {
        amount: 3,
        resource: {
          type: "item",
          uid: "4012",
          name: "상급 기술 노트\n(붉은겨울)",
          rarity: 3,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 4400,
    items: [
      {
        amount: 10,
        resource: {
          type: "item",
          uid: "12",
          name: "상급 활동 보고서",
          rarity: 3,
          category: "character_exp_growth",
        },
      },
    ],
  },
  {
    requiredAmount: 4600,
    items: [
      {
        amount: 2500000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          rarity: 1,
        },
      },
    ],
  },
  {
    requiredAmount: 4800,
    items: [
      {
        amount: 3,
        resource: {
          type: "item",
          uid: "12",
          name: "상급 활동 보고서",
          rarity: 3,
          category: "character_exp_growth",
        },
      },
    ],
  },
  {
    requiredAmount: 5000,
    items: [
      {
        amount: 3,
        resource: {
          type: "item",
          uid: "4012",
          name: "상급 기술 노트\n(붉은겨울)",
          rarity: 3,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 5500,
    items: [
      {
        amount: 8,
        resource: {
          type: "item",
          uid: "12",
          name: "상급 활동 보고서",
          rarity: 3,
          category: "character_exp_growth",
        },
      },
    ],
  },
  {
    requiredAmount: 6000,
    items: [
      {
        amount: 4,
        resource: {
          type: "item",
          uid: "4012",
          name: "상급 기술 노트\n(붉은겨울)",
          rarity: 3,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 6500,
    items: [
      {
        amount: 3000000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          rarity: 1,
        },
      },
    ],
  },
  {
    requiredAmount: 7000,
    items: [
      {
        amount: 3,
        resource: {
          type: "item",
          uid: "3012",
          name: "상급 전술 교육 BD\n(붉은겨울)",
          rarity: 3,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 7500,
    items: [
      {
        amount: 9,
        resource: {
          type: "item",
          uid: "12",
          name: "상급 활동 보고서",
          rarity: 3,
          category: "character_exp_growth",
        },
      },
    ],
  },
  {
    requiredAmount: 8000,
    items: [
      {
        amount: 15,
        resource: {
          type: "item",
          uid: "23",
          name: "엘리그마",
          rarity: 1,
          category: "coin",
        },
      },
    ],
  },
  {
    requiredAmount: 9000,
    items: [
      {
        amount: 3500000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          rarity: 1,
        },
      },
    ],
  },
  {
    requiredAmount: 10000,
    items: [
      {
        amount: 20,
        resource: {
          type: "item",
          uid: "23",
          name: "엘리그마",
          rarity: 1,
          category: "coin",
        },
      },
    ],
  },
  {
    requiredAmount: 11000,
    items: [
      {
        amount: 4,
        resource: {
          type: "item",
          uid: "4013",
          name: "최상급 기술 노트\n(붉은겨울)",
          rarity: 4,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 12000,
    items: [
      {
        amount: 8,
        resource: {
          type: "item",
          uid: "13",
          name: "최상급 활동 보고서",
          rarity: 4,
          category: "character_exp_growth",
        },
      },
    ],
  },
  {
    requiredAmount: 13000,
    items: [
      {
        amount: 2,
        resource: {
          type: "item",
          uid: "3013",
          name: "최상급 전술 교육 BD\n(붉은겨울)",
          rarity: 4,
          category: "material",
        },
      },
    ],
  },
  {
    requiredAmount: 14000,
    items: [
      {
        amount: 9,
        resource: {
          type: "equipment",
          uid: "4",
          name: "최상급 강화석",
          rarity: 4,
        },
      },
    ],
  },
  {
    requiredAmount: 15000,
    items: [
      {
        amount: 9,
        resource: {
          type: "item",
          uid: "13",
          name: "최상급 활동 보고서",
          rarity: 4,
          category: "character_exp_growth",
        },
      },
    ],
  },
] as const;
