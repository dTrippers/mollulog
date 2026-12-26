// Written by scripts/build-messages.mjs from "staticQuestions" in messages/*/guide.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    typesIntro: "모집은 크게 픽업이 끝난 뒤 픽업 학생을 어디에서 모집할 수 있는지에 따라 통상, 한정, 페스로 나뉩니다. 통상과 한정은 커뮤니티에서 많이 쓰는 이름이고, 게임에서는 픽업 모집과 특별 픽업 모집이라고 합니다.",
    types: {
      standard: {
        term: "통상",
        gameTerm: "픽업 모집",
        description: "픽업이 끝난 뒤에도 다른 모집에서 낮은 확률로 나옵니다.",
      },
      limited: {
        term: "한정",
        gameTerm: "특별 픽업 모집",
        description: "해당 학생의 픽업 기간에만 나옵니다. 기간이 끝나면 복각을 기다려야 합니다.",
      },
      fest: {
        term: "페스",
        gameTerm: "페스 모집",
        description: "페스 모집에서만 나옵니다.",
      },
    },
    choiceHeading: "학생을 골라서 모집하는 경우",
    choiceIntro: "목록에서 원하는 학생 한 명을 골라 픽업으로 지정합니다.",
    choices: {
      archive: {
        term: "아카이브",
        description: "대상 학생은 이후 다른 모집에 나오지 않습니다. 스택 대신 아카이브 포인트가 쌓이고, 포인트는 사라지지 않습니다.",
      },
      recollect: {
        term: "리콜렉트",
        description: "지난 페스 학생이 대상입니다. 이후 페스 모집에는 나오지 않습니다. 특별 스택이 쌓입니다.",
      },
      encore: {
        term: "앙코르",
        description: "지난 한정 학생이 대상입니다. 이후 별도의 한정 픽업이 열리지 않습니다. 특별 스택이 쌓입니다.",
      },
    },
    specialStackNote: "리콜렉트와 앙코르의 특별 스택은 일본 서버를 기준으로 한 예상입니다. 한국 서버의 공식 안내는 아직 없습니다.",
    stackMileageIntro: "스택은 픽업 학생이 나오지 않을 때마다, 마일리지는 모집할 때마다 1씩 쌓입니다. 쓰임과 사라지는 때도 다릅니다.",
    stack: "스택",
    stackRules: ({ pickup, star3 }: { pickup: string | number; star3: string | number }) => `픽업 학생을 확정으로 얻기 위한 값입니다. ${star3}이 되면 ★3 학생이 확정되고, 그 학생이 픽업 학생일 확률은 50%입니다. ${pickup}이 되면 픽업 학생이 확정됩니다. 흔히 ${pickup} 스택을 천장이라고 부릅니다.`,
    stackReset: "픽업 학생이 나오면 0으로 돌아갑니다. 모집 기간이 끝나도 사라지지 않고 같은 종류의 다음 모집으로 이어집니다.",
    mileage: "마일리지",
    mileageRewards: "모집한 횟수에 따라 보상을 받는 값입니다. 10이 되면 첫 보상을 받고, 그 뒤로 20이 쌓일 때마다 엘리그마, 선물 상자, 상급 기술 노트 선택 상자, 10회 모집 티켓 등을 받습니다.",
    mileageTickets: ({ thresholds }: { thresholds: string | number }) => `10회 모집 티켓은 마일리지가 ${thresholds}이 될 때 1장씩 받습니다.`,
    mileageReset: "픽업 학생이 나와도 계속 쌓입니다. 모집 기간이 끝나면 사라집니다.",
    stackMileageExample: "예를 들어 60번째 모집에서 픽업 학생이 처음 나오면 스택은 0이 되지만, 마일리지는 60 그대로입니다.",
    carryOverIntroBefore: "스택은 통상끼리, 한정끼리 함께 쌓이고, 같은 스택을 쓰는 다음 모집으로 이어집니다. ",
    carryOverIntroAfter: "에 시작한 모집을 예로 들면 다음과 같습니다.",
    currentColumn: "이번 모집",
    stackColumn: "쌓인 스택",
    nextColumn: "이어지는 모집",
    pulls: ({ pulls }: { pulls: string | number }) => `${pulls}회`,
    carryOverNote: "픽업 학생이 나오지 않은 모집 횟수를 예로 들었습니다. 두 스택은 서로 합쳐지지 않습니다. 다음 모집의 학생은 미래시의 예상 일정이고, 리콜렉트·앙코르 모집의 특별 스택은 일본 서버를 기준으로 한 예상입니다.",
    nameUnavailable: "이름 확인 불가",
  },
  en: {
    typesIntro: "Recruitment mainly splits into Standard, Limited and Fest, depending on where you can get the Pick-Up student after the Pick-Up ends. Standard and Limited are community names; the game calls them Pick-Up Recruitment and Unique Pick-Up Recruitment.",
    types: {
      standard: {
        term: "Standard",
        gameTerm: "Pick-Up Recruitment",
        description: "After the Pick-Up ends, the student still appears at a low rate in other recruitments.",
      },
      limited: {
        term: "Limited",
        gameTerm: "Unique Pick-Up Recruitment",
        description: "The student appears only during their own Pick-Up. Once it ends, you have to wait for a rerun.",
      },
      fest: {
        term: "Fest",
        gameTerm: "Fest Recruitment",
        description: "Appears only in Fest Recruitment.",
      },
    },
    choiceHeading: "When you choose the student",
    choiceIntro: "You pick one student from a list as your Pick-Up.",
    choices: {
      archive: {
        term: "Archive",
        description: "Eligible students no longer appear in other recruitments. You earn Archive Points instead of Recruitment Charges, and the points never expire.",
      },
      recollect: {
        term: "Recollection",
        description: "For past Fest students, who no longer appear in later Fest Recruitments. You earn Unique Recruitment Charges.",
      },
      encore: {
        term: "Encore",
        description: "For past Limited students, who get no separate Limited Pick-Up afterward. You earn Unique Recruitment Charges.",
      },
    },
    specialStackNote: "That Recollection and Encore give Unique Recruitment Charges is an expectation based on the Japanese server. The Korean server has no official notice yet.",
    stackMileageIntro: "Your Recruitment Charge goes up by 1 each time you miss the Pick-Up student, and your Recruitment Mileage goes up by 1 with every pull. They also differ in what they give and when they expire.",
    stack: "Recruitment Charge",
    stackRules: ({ pickup, star3 }: { pickup: string | number; star3: string | number }) => `Recruitment Charge leads to a guaranteed Pick-Up student. At ${star3}, you are guaranteed a ★3 student, with a 50% chance that it is the Pick-Up student. At ${pickup}, the Pick-Up student is guaranteed. Players often call ${pickup} Charges "pity".`,
    stackReset: "It returns to 0 when you get the Pick-Up student. It does not expire when a recruitment period ends; it carries over to the next recruitment of the same kind.",
    mileage: "Recruitment Mileage",
    mileageRewards: "Mileage gives rewards for the number of pulls. You get the first reward at 10 and another every 20 after that, including Eligma, Gift Boxes, Advanced Tech Notes Choice Boxes and 10-Recruitment Tickets.",
    mileageTickets: ({ thresholds }: { thresholds: string | number }) => `You get one 10-Recruitment Ticket each time your Mileage reaches ${thresholds}.`,
    mileageReset: "It keeps growing after you get the Pick-Up student, and expires when the recruitment period ends.",
    stackMileageExample: "For example, if you first get the Pick-Up student on your 60th pull, your Recruitment Charge drops to 0, but your Mileage stays at 60.",
    carryOverIntroBefore: "Standard recruitments share one Charge count and Limited recruitments share another, and each carries over to the next recruitment that uses it. Here is an example with the recruitments that started on ",
    carryOverIntroAfter: ".",
    currentColumn: "This Recruitment",
    stackColumn: "Saved Charges",
    nextColumn: "Carries Over To",
    pulls: ({ pulls }: { pulls: string | number }) => `×${pulls}`,
    carryOverNote: "The counts are example pulls without getting the Pick-Up student. The two Charge counts are never combined. Students in the next recruitment come from the Content Forecast, and the Unique Recruitment Charges from Recollection and Encore Recruitment are an expectation based on the Japanese server.",
    nameUnavailable: "Name unavailable",
  },
});
