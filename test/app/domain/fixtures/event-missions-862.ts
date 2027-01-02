// The missions and event point rewards of event 862 (It's our Engine!) as BAQL answers the EventMissions query for the
// Korean and the English page, read on 2027-01-02 and cut to a part of each list.
export const eventMissionsKorean = {
  stages: [
    {
      uid: "8622301",
      stageType: "stage",
      stageNumber: "1",
    },
    {
      uid: "8622302",
      stageType: "stage",
      stageNumber: "2",
    },
    {
      uid: "8621301",
      stageType: "story",
      stageNumber: "1",
    },
    {
      uid: "8623301",
      stageType: "challenge",
      stageNumber: "1",
    },
  ],
  missions: [
    {
      uid: "862001",
      displayOrder: 1,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_academy_location_at_specific_rank",
        parameters: ["862"],
      },
      description: {
        template: "쁘리벳 워크 랭크 {{1}} 달성",
        parameters: [
          {
            id: 1,
            text: "2",
            emphasized: true,
          },
        ],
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
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_academy_location_at_specific_rank",
        parameters: ["862"],
      },
      description: {
        template: "쁘리벳 워크 랭크 {{1}} 달성",
        parameters: [
          {
            id: 1,
            text: "3",
            emphasized: true,
          },
        ],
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
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_academy_location_at_specific_rank",
        parameters: ["862"],
      },
      description: {
        template: "쁘리벳 워크 랭크 {{1}} 달성",
        parameters: [
          {
            id: 1,
            text: "4",
            emphasized: true,
          },
        ],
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
      uid: "862008",
      displayOrder: 8,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_complete_mission",
        parameters: ["862001", "862002", "862003", "862004", "862005", "862006", "862007"],
      },
      description: {
        template: "No.1 ~ No.7 미션 모두 완료",
        parameters: [],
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
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_complete_stage",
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
      description: {
        template: "Story, Quest, Challenge를 모두 클리어",
        parameters: [],
      },
      reward: {
        amount: 1,
        resource: {
          type: "emblem",
          uid: "3000862",
          name: "It’s our Engine! ~183호를 탈출하라!~",
          rarity: 3,
          imageUrl: "https://assets.baql.net/images/resources/emblems/3000862/background/ko.webp",
        },
      },
    },
    {
      uid: "862010",
      displayOrder: 10,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_clear_event_stage_time_limit_from_second",
        parameters: ["862", "8622301"],
      },
      description: {
        template: "{{2}} {{1}}를 {{3}}초 이내 클리어",
        parameters: [
          {
            id: 1,
            text: "1",
            emphasized: true,
          },
          {
            id: 2,
            text: "It’s our Engine! ~183호를 탈출하라!~",
            emphasized: true,
          },
          {
            id: 3,
            text: "75",
            emphasized: true,
          },
        ],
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
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_clear_event_stage_time_limit_from_second",
        parameters: ["862", "8622302"],
      },
      description: {
        template: "{{2}} {{1}}를 {{3}}초 이내 클리어",
        parameters: [
          {
            id: 1,
            text: "2",
            emphasized: true,
          },
          {
            id: 2,
            text: "It’s our Engine! ~183호를 탈출하라!~",
            emphasized: true,
          },
          {
            id: 3,
            text: "75",
            emphasized: true,
          },
        ],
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
      uid: "862022",
      displayOrder: 22,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_clear_event_stage_time_limit_from_second",
        parameters: ["862", "8623301"],
      },
      description: {
        template: "{{2}} {{1}}를 {{3}}초 이내 클리어",
        parameters: [
          {
            id: 1,
            text: "1",
            emphasized: true,
          },
          {
            id: 2,
            text: "It’s our Engine! ~183호를 탈출하라!~",
            emphasized: true,
          },
          {
            id: 3,
            text: "300",
            emphasized: true,
          },
        ],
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
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_complete_mission",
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
      description: {
        template: "이벤트 제한 시간 미션 {{1}}개 이상 클리어",
        parameters: [
          {
            id: 1,
            text: "14",
            emphasized: true,
          },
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
  ],
  stageTotalRewards: [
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
      requiredAmount: 15000,
      items: [
        {
          amount: 9,
          resource: {
            type: "item",
            uid: "13",
            name: "최상급 활동 보고서",
            rarity: 4,
          },
        },
      ],
    },
  ],
};

export const eventMissionsEnglish = {
  stages: [
    {
      uid: "8622301",
      stageType: "stage",
      stageNumber: "1",
    },
    {
      uid: "8622302",
      stageType: "stage",
      stageNumber: "2",
    },
    {
      uid: "8621301",
      stageType: "story",
      stageNumber: "1",
    },
    {
      uid: "8623301",
      stageType: "challenge",
      stageNumber: "1",
    },
  ],
  missions: [
    {
      uid: "862001",
      displayOrder: 1,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_academy_location_at_specific_rank",
        parameters: ["862"],
      },
      localizedDescription: {
        language: "ja",
        value: {
          template: "プリヴェートワークのランク{{1}}を達成",
          parameters: [
            {
              id: 1,
              text: "2",
              emphasized: true,
            },
          ],
        },
      },
      reward: {
        amount: 100000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          localizedName: {
            value: "Credit Points",
          },
          rarity: 1,
        },
      },
    },
    {
      uid: "862002",
      displayOrder: 2,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_academy_location_at_specific_rank",
        parameters: ["862"],
      },
      localizedDescription: {
        language: "ja",
        value: {
          template: "プリヴェートワークのランク{{1}}を達成",
          parameters: [
            {
              id: 1,
              text: "3",
              emphasized: true,
            },
          ],
        },
      },
      reward: {
        amount: 200000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          localizedName: {
            value: "Credit Points",
          },
          rarity: 1,
        },
      },
    },
    {
      uid: "862003",
      displayOrder: 3,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_academy_location_at_specific_rank",
        parameters: ["862"],
      },
      localizedDescription: {
        language: "ja",
        value: {
          template: "プリヴェートワークのランク{{1}}を達成",
          parameters: [
            {
              id: 1,
              text: "4",
              emphasized: true,
            },
          ],
        },
      },
      reward: {
        amount: 200000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          localizedName: {
            value: "Credit Points",
          },
          rarity: 1,
        },
      },
    },
    {
      uid: "862008",
      displayOrder: 8,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_complete_mission",
        parameters: ["862001", "862002", "862003", "862004", "862005", "862006", "862007"],
      },
      localizedDescription: {
        language: "ja",
        value: {
          template: "No.1〜No.7のミッションを全てクリア",
          parameters: [],
        },
      },
      reward: {
        amount: 1,
        resource: {
          type: "furniture",
          uid: "211319",
          name: "연구용역 게시판",
          localizedName: {
            value: "Research Commissions Board",
          },
          rarity: 4,
        },
      },
    },
    {
      uid: "862009",
      displayOrder: 9,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_complete_stage",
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
      localizedDescription: {
        language: "ja",
        value: {
          template: "Story、Quest、Challengeを全てクリア",
          parameters: [],
        },
      },
      reward: {
        amount: 1,
        resource: {
          type: "emblem",
          uid: "3000862",
          name: "It’s our Engine! ~183호를 탈출하라!~",
          localizedName: {
            value: "It’s our Engine!　～183号を脱出せよ！～",
          },
          rarity: 3,
          imageUrl: "https://assets.baql.net/images/resources/emblems/3000862/background/ko.webp",
        },
      },
    },
    {
      uid: "862010",
      displayOrder: 10,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_clear_event_stage_time_limit_from_second",
        parameters: ["862", "8622301"],
      },
      localizedDescription: {
        language: "ja",
        value: {
          template: "{{2}}の{{1}}を{{3}}秒以内にクリア",
          parameters: [
            {
              id: 1,
              text: "1",
              emphasized: true,
            },
            {
              id: 2,
              text: "It’s our Engine!　～183号を脱出せよ！～",
              emphasized: true,
            },
            {
              id: 3,
              text: "75",
              emphasized: true,
            },
          ],
        },
      },
      reward: {
        amount: 150000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          localizedName: {
            value: "Credit Points",
          },
          rarity: 1,
        },
      },
    },
    {
      uid: "862011",
      displayOrder: 11,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_clear_event_stage_time_limit_from_second",
        parameters: ["862", "8622302"],
      },
      localizedDescription: {
        language: "ja",
        value: {
          template: "{{2}}の{{1}}を{{3}}秒以内にクリア",
          parameters: [
            {
              id: 1,
              text: "2",
              emphasized: true,
            },
            {
              id: 2,
              text: "It’s our Engine!　～183号を脱出せよ！～",
              emphasized: true,
            },
            {
              id: 3,
              text: "75",
              emphasized: true,
            },
          ],
        },
      },
      reward: {
        amount: 150000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          localizedName: {
            value: "Credit Points",
          },
          rarity: 1,
        },
      },
    },
    {
      uid: "862022",
      displayOrder: 22,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_clear_event_stage_time_limit_from_second",
        parameters: ["862", "8623301"],
      },
      localizedDescription: {
        language: "ja",
        value: {
          template: "{{2}}の{{1}}を{{3}}秒以内にクリア",
          parameters: [
            {
              id: 1,
              text: "1",
              emphasized: true,
            },
            {
              id: 2,
              text: "It’s our Engine!　～183号を脱出せよ！～",
              emphasized: true,
            },
            {
              id: 3,
              text: "300",
              emphasized: true,
            },
          ],
        },
      },
      reward: {
        amount: 1000000,
        resource: {
          type: "currency",
          uid: "1",
          name: "크레딧 포인트",
          localizedName: {
            value: "Credit Points",
          },
          rarity: 1,
        },
      },
    },
    {
      uid: "862025",
      displayOrder: 25,
      category: "eventAchievement",
      resetType: "none",
      condition: {
        type: "reset_complete_mission",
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
      localizedDescription: {
        language: "ja",
        value: {
          template: "イベント制限時間ミッション{{1}}個以上クリア",
          parameters: [
            {
              id: 1,
              text: "14",
              emphasized: true,
            },
          ],
        },
      },
      reward: {
        amount: 1,
        resource: {
          type: "item",
          uid: "9999",
          name: "비의서",
          localizedName: {
            value: "Secret Tech Notes",
          },
          rarity: 4,
        },
      },
    },
  ],
  stageTotalRewards: [
    {
      requiredAmount: 10,
      items: [
        {
          amount: 40,
          resource: {
            type: "item",
            uid: "10",
            name: "초급 활동 보고서",
            localizedName: {
              value: "Novice Activity Report",
            },
            rarity: 1,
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
            localizedName: {
              value: "Lesser Enhancement Stone",
            },
            rarity: 1,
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
            localizedName: {
              value: "Superior Activity Report",
            },
            rarity: 4,
          },
        },
      ],
    },
  ],
};
