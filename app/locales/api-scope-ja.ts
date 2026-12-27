import type { ApiScope, ApiScopeResource } from "~/domain/mollulog-api-spec";

// The Japanese of the permissions; the Korean text is in `~/domain`. Each says what its scope allows.

export const SCOPE_NAMES_JA: Record<ApiScope, string> = {
  profile: "プロフィール",
  "account:read": "MolluLogアカウントデータの読み取り",
  "account:write": "MolluLogアカウントデータの書き込み",
  "goals:read": "育成目標の読み取り",
  "goals:write": "育成目標の書き込み",
  "students:read": "生徒の読み取り",
  "students:write": "生徒の書き込み",
};

// What a user is told an app may do, on the screens of connected apps and the change history.
export const USER_SCOPE_LABELS_JA: Record<ApiScope, string> = {
  profile: "プロフィールの閲覧",
  "account:read": "MolluLogアカウントデータの閲覧",
  "account:write": "MolluLogアカウントデータの閲覧・変更",
  "goals:read": "育成目標の閲覧",
  "goals:write": "育成目標の閲覧・変更",
  "students:read": "募集した生徒の閲覧",
  "students:write": "募集した生徒の閲覧・変更",
};

// What each scope covers, on the page where a user allows an app.
export const USER_SCOPE_DESCRIPTIONS_JA: Record<ApiScope, string> = {
  profile: "ユーザー名・プロフィール生徒",
  "account:read": "募集した生徒、保有アイテム・家具",
  "account:write": "募集の登録・解除、育成状況、絆ランク、保有アイテム・家具",
  "goals:read": "生徒の育成目標、絆ランク目標、贈り物計画",
  "goals:write": "生徒の育成目標、絆ランク目標、贈り物計画",
  "students:read": "募集の有無、育成状況、絆ランク",
  "students:write": "募集の登録・解除、育成状況、絆ランク",
};

export const SCOPE_RESOURCES_JA: Record<
  ApiScopeResource["resource"],
  { label: string; description: string; readWrite: string | null }
> = {
  profile: { label: "プロフィール", description: "ユーザー名・プロフィール生徒", readWrite: null },
  account: {
    label: "MolluLogアカウントデータ",
    description: "募集した生徒、保有アイテム・家具",
    readWrite: "MolluLogアカウントデータの読み取り・書き込み",
  },
  goals: {
    label: "育成目標",
    description: "生徒の育成目標、絆ランク目標、贈り物計画",
    readWrite: "育成目標の読み取り・書き込み",
  },
  students: {
    label: "生徒",
    description: "募集の有無、育成状況、絆ランク",
    readWrite: "生徒の読み取り・書き込み",
  },
};
