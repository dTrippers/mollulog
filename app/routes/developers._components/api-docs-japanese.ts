import type { ApiGameValue, ApiGameValueKind } from "~/domain/mollulog-api-game-values";
import type { ApiRouteGroupId, ApiRouteId, ApiStudentStateNoteWords } from "~/domain/mollulog-api-guide";
import {
  API_GAME_DATA_UIDS_MAX,
  API_KEY_LIFETIME_MONTHS,
  API_READ_LIMIT_PER_MINUTE,
  API_STUDENT_PAGE_SIZE,
  API_STUDENT_PAGE_SIZE_MAX,
  API_STUDENT_QUERY_MAX_LENGTH,
  API_STUDENT_QUERY_MIN_LENGTH,
  API_WRITE_LIMIT_PER_MINUTE,
  type ApiPublicErrorCode,
  OAUTH_ACCESS_TOKEN_LIFETIME_MONTHS,
} from "~/domain/mollulog-api-spec";
import { gameTerms } from "~/locales";

// The Japanese text of the API documentation on the developer screens. The Korean text is in `~/domain`, which the
// documents served from the API host also use; those documents stay Korean, so their text is not repeated there.

const months = (value: number) => (value % 12 === 0 ? `${value / 12}年` : `${value}か月`);

const SCOPE_NORMALIZATION_RULE = "書き込み権限を選択すると、同じデータの読み取り権限も付与されます。";

export const API_GUIDE_JAPANESE = {
  pageTitle: "APIドキュメント",
  groups: {
    guide: "連携ガイド",
    oauth: "OAuth連携",
    api: "API一覧",
    common: "共通事項",
  },
  sections: {
    agent: "コーディングエージェントで連携する",
    connection: "接続と認証",
    scopes: "権限",
    oauth: "MolluLogアカウントでログイン",
    errors: "エラー",
    limits: "制限とルール",
    paging: "ページネーション",
  },
  toc: "目次",
  agentPromptLabel: "プロンプト例",
  agentPromptTemplate:
    "{llmsUrl} を読んで、ブルーアーカイブのデータ管理サービス「MolluLog」のAPIを把握してください。開発中のツールとどのように連携できるかを検討して、提案してください。",
  documentLinks: [
    { key: "llmsFull" as const, label: "全体ガイド（韓国語）", copyLabel: "llms-full.txtのURLをコピー" },
    { key: "llms" as const, label: "目次（韓国語）", copyLabel: "llms.txtのURLをコピー" },
    { key: "openApi" as const, label: "OpenAPI（韓国語）", copyLabel: "OpenAPIのURLをコピー" },
  ],
  connection: {
    baseUrl: "Base URL",
    authorization: "認証",
    baseUrlCopyLabel: "Base URLをコピー",
    authorizationCopyLabel: "認証ヘッダーをコピー",
  },
  scopeTable: { columns: ["権限ID", "名前", "使用するルートグループ"] },
  endpoint: {
    requiredScopes: "必要な権限",
    noScopes: "なし",
    scopeJoiner: "または",
    notes: "注意事項",
    parameters: "パラメータ",
    requestExample: "リクエスト例",
    response: "レスポンス",
    responseFields: "レスポンスのフィールド",
    expand: "開く",
    collapse: "閉じる",
    linkCopy: (method: string, path: string) => `${method} ${path}のリンクをコピー`,
    responseExampleContext: (method: string, path: string) => `${method} ${path}のレスポンス例`,
    requestExampleContext: (method: string, path: string) => `${method} ${path}のリクエスト例`,
  },
  parameterTable: {
    columns: ["名前", "場所", "型", "必須", "説明"],
    locations: { path: "パス", query: "クエリ", body: "ボディ" },
    required: "必須",
    optional: "任意",
  },
  fieldTable: {
    columns: ["フィールド", "型", "説明"],
    range: "範囲",
    values: (count: number) => `値${count}個`,
    children: (count: number) => `下位フィールド${count}個`,
  },
  errorTable: {
    columns: ["ステータス", "コード・意味"],
  },
  pageLimits: [
    { label: "読み取りの上限", value: `アカウントごとに1分あたり${API_READ_LIMIT_PER_MINUTE}回` },
    { label: "書き込みの上限", value: `アカウントごとに1分あたり${API_WRITE_LIMIT_PER_MINUTE}回` },
    { label: "キーの有効期間", value: `発行から${months(API_KEY_LIFETIME_MONTHS)}` },
  ],
  cursorAndLimit: [
    `一覧取得の\`limit\`のデフォルトは${API_STUDENT_PAGE_SIZE}、最大は${API_STUDENT_PAGE_SIZE_MAX}です。`,
    "次のページは、レスポンスの`nextCursor`の値を`cursor`として送って取得します。`nextCursor`がnullの場合は最後のページです。",
  ],
  errorExampleLabel: "エラーレスポンス例",
};

export const API_OAUTH_GUIDE_JAPANESE = {
  flow: "Authorization Codeフローを使用します。ブラウザで認証URLを開き、Redirect URIに渡された`code`を、トークンURLでアクセストークンと交換します。",
  authorizeUrlLabel: "認証URL",
  tokenUrlLabel: "トークンURL",
  authorizeUrlCopyContext: "認証URL",
  tokenUrlCopyContext: "トークンURL",
  authorizationExampleLabel: "認証リクエスト例",
  tokenRequestExampleLabel: "トークンリクエスト例",
  tokenResponseExampleLabel: "トークンレスポンス",
  tokenResponseCopyContext: "トークンレスポンス例",
  rulesLabel: "ルール",
  rules: [
    "Redirect URIは、登録したアドレスと完全に一致する必要があります。",
    "`state`を送ると、同じ値がそのままRedirect URIに渡されます。",
    "`scope`を送る場合は、アプリケーションに登録した権限と同じである必要があります。",
    "PKCEは任意で、`S256`のみ対応しています。",
    SCOPE_NORMALIZATION_RULE,
    `アクセストークンの有効期間は発行から${months(OAUTH_ACCESS_TOKEN_LIFETIME_MONTHS)}です。リフレッシュトークンは発行しないため、期限が切れた後はもう一度認証する必要があります。`,
  ],
};

export const API_ROUTE_GROUP_TITLES_JAPANESE = {
  gameData: "ゲームデータ",
  account: "MolluLogアカウントデータ",
  goals: "育成目標",
} as const satisfies Record<ApiRouteGroupId, string>;

export const API_ROUTE_SUMMARIES_JAPANESE = {
  findStudents: "生徒の一覧・検索",
  listItems: "アイテムの一覧・照会",
  listEquipment: "装備の一覧・照会",
  listFurniture: "家具の一覧・照会",
  getMe: "自分のプロフィールを取得",
  listRecruitedStudents: "募集した生徒の一覧",
  getRecruitedStudent: "募集した生徒を取得",
  registerRecruitedStudent: "募集した生徒を登録",
  patchRecruitedStudent: "募集した生徒を更新",
  deleteRecruitedStudent: "募集した生徒を削除",
  listMyItems: "保有アイテムの一覧",
  updateMyItems: "保有アイテムを更新",
  listMyEquipment: "保有装備の一覧",
  updateMyEquipment: "保有装備を更新",
  listMyFurniture: "保有家具の一覧",
  updateMyFurniture: "保有家具を更新",
  listStudentGoals: "生徒の育成目標の一覧",
  updateStudentGoal: "生徒の育成目標を更新",
  deleteStudentGoal: "生徒の育成目標を削除",
  listGiftPlans: "贈り物計画の一覧",
  replaceGiftPlan: "生徒の贈り物計画を置き換え",
} as const satisfies Record<ApiRouteId, string>;

export const API_ROUTE_NOTES_JAPANESE = {
  getMe: [],
  findStudents: [],
  listItems: [],
  listEquipment: [],
  listFurniture: [],
  listRecruitedStudents: [],
  getRecruitedStudent: [],
  registerRecruitedStudent: ["studentUid、tier、weaponTierは必須です。"],
  patchRecruitedStudent: ["送ったフィールドのみ変更されます。"],
  deleteRecruitedStudent: [
    "募集の登録、現在の育成状況、絆ランクと経験値を削除します。",
    "育成目標、贈り物計画、プランナーは保持されます。",
  ],
  listMyItems: ["`/items`にないUIDが含まれることがあり、`/items?uids=`で照会すると`unknownUids`に入ります。"],
  updateMyItems: [
    "送ったアイテムのみ変更され、quantityが0の場合はそのアイテムを削除します。",
    "1つでも無効なものがあると、何も変更しません。",
  ],
  listMyEquipment: [
    "`/equipment`にないUIDが含まれることがあり、`/equipment?uids=`で照会すると`unknownUids`に入ります。",
  ],
  updateMyEquipment: [
    "送った装備のみ変更され、quantityが0の場合はその装備を削除します。",
    "1つでも無効なものがあると、何も変更しません。",
  ],
  listMyFurniture: [],
  updateMyFurniture: ["送った家具のみ変更されます。", "1つでも無効なものがあると、何も変更しません。"],
  listStudentGoals: [],
  updateStudentGoal: [
    "送ったフィールドのみ変更され、nullを送るとその目標を削除します。",
    "`bond`のみを送った場合、育成プランナーには追加されません。",
  ],
  deleteStudentGoal: ["育成目標と目標の絆ランクを削除します。", "現在の育成状況、絆ランク、贈り物計画は保持されます。"],
  listGiftPlans: [],
  replaceGiftPlan: ["その生徒の贈り物計画を、送ったリストに置き換えます。", "空のリストを送ると、すべて削除します。"],
} as const satisfies Record<ApiRouteId, readonly string[]>;

export const API_PAGE_FIELD_RULES_JAPANESE = ["反映後の状態がルールに合わない場合は、リクエスト全体を拒否します。"];

export const API_ERRORS_JAPANESE = {
  invalid_request: {
    title: "不正なリクエスト",
    description:
      "リクエストの形式や値の誤り、またはパスが対応していないHTTPメソッド・問題のあるフィールドは`fields`に含まれます",
  },
  unauthorized: {
    title: "認証失敗",
    description: "APIキーまたはアクセストークンがない、値が誤っている、期限切れ、または削除済み",
  },
  forbidden: {
    title: "権限なし",
    description: "トークンに必要な権限がない、またはアカウントが無効",
  },
  not_found: {
    title: "見つかりません",
    description: "存在しないAPIパスまたは生徒UID",
  },
  student_not_recruited: {
    title: "未登録の生徒",
    description: "先にPOST /me/studentsで登録する必要があります",
  },
  student_already_recruited: {
    title: "登録済みの生徒",
    description: "値の変更はPATCH /me/students/:studentUidでリクエストしてください",
  },
  rate_limited: {
    title: "リクエスト上限の超過",
    description: "Retry-Afterヘッダーの秒数だけ待ってから、再度リクエストしてください",
  },
  internal_error: {
    title: "サーバーエラー",
    description: "処理されたかどうかは不明・GETで現在の状態を確認し、必要に応じて再度リクエストしてください",
  },
  unavailable: {
    title: "一時的に利用できません",
    description: "リクエストは処理されていません・しばらくしてから再度リクエストしてください",
  },
} as const satisfies Record<ApiPublicErrorCode, { title: string; description: string }>;

/** By the Korean condition of `getApiRouteErrorConditions`. */
export const API_ERROR_CONDITIONS_JAPANESE: Readonly<Record<string, string>> = {
  "학생 목록에 없는 학생 UID를 경로에 넣은 경우": "生徒一覧にない生徒UIDをパスに指定した場合",
  "학생 목록에 없거나 한국 서버에 출시되지 않은 학생의 UID로 등록 요청한 경우":
    "生徒一覧にないか、グローバル版で未実装の生徒のUIDで登録をリクエストした場合",
  "등록하지 않은 학생 UID로 요청한 경우": "登録していない生徒のUIDでリクエストした場合",
  "이미 등록한 학생 UID로 요청한 경우": "登録済みの生徒のUIDでリクエストした場合",
};

export const API_PARAMETER_DESCRIPTIONS_JAPANESE = {
  limit: `デフォルト${API_STUDENT_PAGE_SIZE}・最大${API_STUDENT_PAGE_SIZE_MAX}`,
  cursor: "前のレスポンスで受け取ったnextCursor",
  // A search matches only the Korean names of students, besides their UIDs.
  query: `生徒UIDまたは韓国語の名前で検索（${API_STUDENT_QUERY_MIN_LENGTH}〜${API_STUDENT_QUERY_MAX_LENGTH}文字）・グローバル版で実装済みの生徒のみ検索されます・省略すると全件の一覧`,
  studentUid: "生徒検索で取得した生徒UID",
  uids: (resource: "item" | "equipment" | "furniture") => {
    const names = { item: "アイテム", equipment: "装備", furniture: "家具" };
    return `カンマ区切りの${names[resource]}UID（最大${API_GAME_DATA_UIDS_MAX}個）・\`limit\`・\`cursor\`と一緒には送れません`;
  },
};

export const API_STATE_NOTE_WORDS_JAPANESE: ApiStudentStateNoteWords = {
  noWeapon: (weaponTier) => `${weaponTier}は固有武器なし`,
  tierNeedsMax: (weaponTier, tier) => `反映後の\`weaponTier\`が${weaponTier}以上の場合は、${tier}のみ指定できます`,
  weaponTierNeedsMax: (weaponTier, tier) => `${weaponTier}以上は、反映後の\`tier\`が${tier}の場合のみ指定できます`,
  weaponLevels: (weaponTiers, maximums) => `固有武器の★${weaponTiers.join("・")}でそれぞれ${maximums.join("・")}`,
  weaponLevelMax: (weaponLevels) => `最大値は反映後の値で決まります：${weaponLevels}`,
  abilityNeedsWeapon: (level, weaponTier) =>
    `${level}以上は、反映後の固有武器の★が${weaponTier}以上の場合のみ指定できます`,
  bondExpOnRegistration: "反映後の絆ランクと合わない場合はnullで保存",
  bondExpOnPatch: "反映後の絆ランクと合わない場合はnullで保存・省略しても、`bond`の変更で合わなくなる場合はnullで保存",
  goalTierPair: (pair) => `\`${pair}\`と一緒に送信・片方だけがnullの場合は拒否・両方nullの場合は★の目標を削除`,
  goalWeaponTierNeedsMax: (weaponTier, tier) => `${weaponTier}以上は、\`tier\`が${tier}の場合のみ指定できます`,
  goalBasis: "★の目標がない場合は現在の固有武器の★が基準、現在の状態もない場合は0が基準",
  goalWeaponLevelMax: (weaponLevels, basis) =>
    `最大値は目標の値で決まります（保存済みの目標を含む）：${weaponLevels}・${basis}`,
  goalAbilityNeedsWeapon: (level, weaponTier, basis) =>
    `${level}以上は、目標の固有武器の★が${weaponTier}以上の場合のみ指定できます（保存済みの目標を含む）・${basis}`,
  goalTiersTogether: (pair) => `\`${pair}\`とともに両方null、または両方整数`,
  goalDelete: "nullを送るとその目標を削除",
  nullOnRegistration: "省略すると保存済みの値を維持し、保存済みの値がなければnull・nullを送るとnullで保存",
  nullOnPatch: "nullを送ると値を空にします",
  goalUnset: () => "設定していない目標はnull",
  unset: "入力していない値はnull",
};

/** By the Korean description of a request or response field, as the schemas of `~/domain` write it. */
export const API_FIELD_DESCRIPTIONS_JAPANESE: Readonly<Record<string, string>> = {
  "대표 학생 UID": "代表生徒のUID",
  "학생 찾기로 조회한 학생 UID": "生徒検索で取得した生徒UID",
  "다음 페이지 조회에 쓰는 cursor 값 · 마지막 페이지이면 null": "次のページの取得に使うcursorの値・最後のページはnull",
  "보유 수량": "保有数",
  "전체 반영 또는 전체 미반영": "すべて反映されるか、何も反映されないかのどちらか",
  "0이면 삭제": "0の場合は削除",
  "uids로 조회했지만 찾지 못한 UID": "uidsで照会して見つからなかったUID",
  "아이템 목록": "アイテム一覧",
  "장비 목록": "装備一覧",
  "가구 목록": "家具一覧",
  "학생 목록": "生徒一覧",
  // Names come from the Korean server's text.
  "학생 이름": "生徒名（韓国語）",
  "한국 서버 출시 여부": "グローバル版で実装されているかどうか",
  "동아리 이름 · 동아리가 없으면 null": "部活名（韓国語）・部活がない場合はnull",
  "초기 성급": "初期レアリティ",
  "지형 적성": "地形適性",
  "장비 1·2·3 슬롯": "装備スロット1・2・3",
  "애용품 유무": "愛用品の有無",
  "몰루로그가 발급한 아이템 UID": "MolluLogが発行したアイテムUID",
  "몰루로그가 발급한 장비 UID": "MolluLogが発行した装備UID",
  "몰루로그가 발급한 가구 UID": "MolluLogが発行した家具UID",
  "아이템 이름": "アイテム名（韓国語）",
  "장비 이름": "装備名（韓国語）",
  "가구 이름": "家具名（韓国語）",
  "테마 이름 · 테마가 없으면 null": "テーマ名（韓国語）・テーマがない場合はnull",
  "이 가구와 상호작용하는 학생 UID": "この家具でモーションがある生徒のUID",
  "API 키에서는 계정별로, OAuth에서는 애플리케이션 연결별로 부여되는 사용자 ID":
    "APIキーではアカウントごと、OAuthではアプリケーションの連携ごとに付与されるユーザーID",
  닉네임: "ユーザー名",
  "프로필 학생 · 설정하지 않았으면 null": "プロフィール生徒・未設定の場合はnull",
  "모집 학생 목록": "募集した生徒の一覧",
  "삭제 완료 · 항상 true": "削除完了・常にtrue",
  "학생 UID": "生徒UID",
  "목표 인연 랭크": "目標の絆ランク",
  "학생 육성 목표 목록": "生徒の育成目標の一覧",
  "/items의 선물 아이템 UID": "/itemsの贈り物アイテムのUID",
  "선물 수량": "贈り物の数",
  "선물 계획 목록": "贈り物計画の一覧",
  "/items의 UID": "/itemsのUID",
  "/equipment의 UID": "/equipmentのUID",
  "/furniture의 UID": "/furnitureのUID",
  "해당 학생의 선물 계획 전체 · 빈 배열이면 모두 삭제": "その生徒の贈り物計画の全体・空の配列の場合はすべて削除",
  "해당 학생의 선물 계획 전체": "その生徒の贈り物計画の全体",
  "/items의 UID · /items에 없으면 /items?uids= 조회 시 unknownUids에 포함":
    "/itemsのUID・/itemsにない場合は、/items?uids=で照会するとunknownUidsに含まれます",
  "/equipment의 UID · /equipment에 없으면 /equipment?uids= 조회 시 unknownUids에 포함":
    "/equipmentのUID・/equipmentにない場合は、/equipment?uids=で照会するとunknownUidsに含まれます",
  "보유 아이템 목록": "保有アイテム一覧",
  "보유 장비 목록": "保有装備一覧",
  "보유 가구 목록": "保有家具一覧",
  "학생 성급": "生徒のレアリティ",
  "고유무기 성급": "固有武器の★",
  "학생 Lv": "生徒Lv",
  "학생별 EX 스킬 상한 적용 · 상한이 6인 학생만 6 입력 가능":
    "生徒ごとのEXスキルの上限を適用・6を指定できるのは上限が6の生徒のみ",
  "기본 스킬": "ノーマルスキル",
  "강화 스킬": "パッシブスキル",
  "서브 스킬": "サブスキル",
  "장비 1 티어": "装備1のTier",
  "장비 2 티어": "装備2のTier",
  "장비 3 티어": "装備3のTier",
  "장비 1 레벨": "装備1のレベル",
  "장비 2 레벨": "装備2のレベル",
  "장비 3 레벨": "装備3のレベル",
  애용품: "愛用品",
  "고유무기 Lv": "固有武器Lv",
  "능력 해방 (HP)": "能力解放（最大HP）",
  "능력 해방 (공격력)": "能力解放（攻撃力）",
  "능력 해방 (치유력)": "能力解放（治癒力）",
  "인연 랭크": "絆ランク",
  "인연 누적 경험치": "絆の累計経験値",
  // The names of the game value fields.
  학교: "学園",
  "공격 타입": "攻撃タイプ",
  "방어 타입": "防御タイプ",
  스트라이커·스페셜: "ストライカー・スペシャル",
  포지션: "ポジション",
  역할: "役割",
  "무기 종류": "武器種",
  시가지: "市街地",
  야외: "屋外",
  실내: "屋内",
  "장비 슬롯": "装備スロット",
  희귀도: "レア度",
  "아이템 분류": "アイテム分類",
  "장비 분류": "装備分類",
  "가구 분류": "家具分類",
  "가구 하위 분류": "家具の小分類",
};

const terms = gameTerms.ja;
const UNKNOWN = "未分類の値";

/** What each value of the game data fields means. Game terms are the site's own and the Japanese client's item names. */
export const API_GAME_VALUES_JAPANESE: { readonly [Kind in ApiGameValueKind]: Record<ApiGameValue<Kind>, string> } = {
  school: {
    abydos: terms.schoolShort.abydos,
    shanhaijing: terms.schoolShort.shanhaijing,
    hyakkiyako: terms.schoolShort.hyakkiyako,
    millennium: terms.schoolShort.millennium,
    srt: terms.schoolShort.srt,
    arius: terms.schoolShort.arius,
    trinity: terms.schoolShort.trinity,
    gehenna: terms.schoolShort.gehenna,
    valkyrie: terms.schoolShort.valkyrie,
    red_winter: terms.schoolShort.redwinter,
    sakugawa: terms.schoolShort.sakugawa,
    tokiwadai: terms.schoolShort.tokiwadai,
    highlander: terms.schoolShort.highlander,
    wild_hunt: terms.schoolShort.wildhunt,
    odyssey: terms.schoolShort.odyssey,
    other: terms.schoolShort.others,
    unknown: UNKNOWN,
  },
  attackType: {
    explosive: terms.attackType.explosive,
    piercing: terms.attackType.piercing,
    mystic: terms.attackType.mystic,
    sonic: terms.attackType.sonic,
    unknown: UNKNOWN,
  },
  defenseType: {
    light: terms.defenseType.light,
    heavy: terms.defenseType.heavy,
    special: terms.defenseType.special,
    elastic: terms.defenseType.elastic,
    composite: terms.defenseType.composite,
    unknown: UNKNOWN,
  },
  role: { striker: terms.role.striker, special: terms.role.special, unknown: UNKNOWN },
  position: {
    front: terms.position.front,
    middle: terms.position.middle,
    back: terms.position.back,
    unknown: UNKNOWN,
  },
  tacticRole: {
    attacker: terms.tacticRole.attacker,
    tank: terms.tacticRole.tank,
    healer: terms.tacticRole.healer,
    support: terms.tacticRole.support,
    tactical_support: terms.tacticRole.tactical_support,
    unknown: UNKNOWN,
  },
  weaponType: {
    SG: "SG",
    SMG: "SMG",
    AR: "AR",
    GL: "GL",
    HG: "HG",
    RL: "RL",
    SR: "SR",
    RG: "RG",
    MG: "MG",
    MT: "MT",
    FT: "FT",
    unknown: UNKNOWN,
  },
  terrainRank: { SS: "SS", S: "S", A: "A", B: "B", C: "C", D: "D", unknown: UNKNOWN },
  equipmentSlot: {
    hat: terms.equipmentType.hat,
    gloves: terms.equipmentType.gloves,
    shoes: terms.equipmentType.shoes,
    bag: terms.equipmentType.bag,
    badge: terms.equipmentType.badge,
    hairpin: terms.equipmentType.hairpin,
    charm: terms.equipmentType.charm,
    watch: terms.equipmentType.watch,
    necklace: terms.equipmentType.necklace,
    unknown: UNKNOWN,
  },
  rarity: { N: "N", R: "R", SR: "SR", SSR: "SSR", unknown: UNKNOWN },
  itemCategory: {
    material: "素材・キーストーン、オーパーツ、戦術教育BD、技術ノートなど",
    eleph: "神名文字",
    gift: "贈り物",
    activity_report: "レポート",
    coin: "コイン・コンテンツのショップのコイン、神名のカケラ、イベント財貨など",
    consumable: "消耗品・ボックス、セレクトチケット、AP回復アイテムなど",
    collectible: "収集品",
    recruit_point: "呼び出しポイント",
    unknown: UNKNOWN,
  },
  equipmentCategory: {
    hat: terms.equipmentType.hat,
    gloves: terms.equipmentType.gloves,
    shoes: terms.equipmentType.shoes,
    bag: terms.equipmentType.bag,
    badge: terms.equipmentType.badge,
    hairpin: terms.equipmentType.hairpin,
    charm: terms.equipmentType.charm,
    watch: terms.equipmentType.watch,
    necklace: terms.equipmentType.necklace,
    enhancement_stone: "強化珠",
    spring: "スプリング・固有武器の育成素材",
    hammer: "ハンマー・固有武器の育成素材",
    barrel: "銃身・固有武器の育成素材",
    firing_pin: "撃針・固有武器の育成素材",
    unknown: UNKNOWN,
  },
  furnitureCategory: {
    furniture: "家具",
    decoration: "装飾",
    interior: "インテリア",
    unknown: UNKNOWN,
  },
  furnitureSubCategory: {
    floor: "床",
    wallpaper: "壁紙",
    background: "背景",
    table: "テーブル",
    chair: "椅子",
    bed: "ベッド",
    closet: "収納",
    prop: "小物",
    trophy: "トロフィー",
    floor_decoration: "床の装飾",
    wall_decoration: "壁の装飾",
    home_appliance: "家電",
    other: "その他",
    unknown: UNKNOWN,
  },
};
