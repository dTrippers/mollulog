import {
  ArrowsRightLeftIcon as ArrowsRightLeftIconOutline,
  BookOpenIcon as BookOpenIconOutline,
  CalculatorIcon as CalculatorIconOutline,
  CameraIcon as CameraIconOutline,
  ChatBubbleLeftRightIcon as ChatBubbleLeftRightIconOutline,
  CircleStackIcon as CircleStackIconOutline,
  CodeBracketIcon as CodeBracketIconOutline,
  Cog6ToothIcon as Cog6ToothIconOutline,
  EllipsisHorizontalCircleIcon as EllipsisHorizontalCircleIconOutline,
  EnvelopeIcon as EnvelopeIconOutline,
  FireIcon as FireIconOutline,
  HomeIcon as HomeIconOutline,
  IdentificationIcon as IdentificationIconOutline,
  LightBulbIcon as LightBulbIconOutline,
  ListBulletIcon as ListBulletIconOutline,
  MapIcon as MapIconOutline,
  MegaphoneIcon as MegaphoneIconOutline,
  QueueListIcon as QueueListIconOutline,
  RectangleGroupIcon as RectangleGroupIconOutline,
  ShoppingBagIcon as ShoppingBagIconOutline,
  SparklesIcon as SparklesIconOutline,
  TicketIcon as TicketIconOutline,
  UserCircleIcon as UserCircleIconOutline,
  UserIcon as UserIconOutline,
} from "@heroicons/react/24/outline";
import {
  ArrowsRightLeftIcon as ArrowsRightLeftIconSolid,
  BookOpenIcon as BookOpenIconSolid,
  CalculatorIcon as CalculatorIconSolid,
  CameraIcon as CameraIconSolid,
  ChatBubbleLeftRightIcon as ChatBubbleLeftRightIconSolid,
  CircleStackIcon as CircleStackIconSolid,
  CodeBracketIcon as CodeBracketIconSolid,
  Cog6ToothIcon as Cog6ToothIconSolid,
  EllipsisHorizontalCircleIcon as EllipsisHorizontalCircleIconSolid,
  EnvelopeIcon as EnvelopeIconSolid,
  FireIcon as FireIconSolid,
  HomeIcon as HomeIconSolid,
  LightBulbIcon as LightBulbIconSolid,
  ListBulletIcon as ListBulletIconSolid,
  MapIcon as MapIconSolid,
  MegaphoneIcon as MegaphoneIconSolid,
  QueueListIcon as QueueListIconSolid,
  RectangleGroupIcon as RectangleGroupIconSolid,
  ShoppingBagIcon as ShoppingBagIconSolid,
  SparklesIcon as SparklesIconSolid,
  TicketIcon as TicketIconSolid,
  UserCircleIcon as UserCircleIconSolid,
  UserIcon as UserIconSolid,
} from "@heroicons/react/24/solid";
import type { ComponentProps, ComponentType } from "react";
import { AronaMark } from "~/components/v2/features/ai/AronaMark";
import {
  DEFAULT_MOBILE_NAVIGATION_IDS,
  MOBILE_NAVIGATION_IDS,
  type MobileNavigationId,
  normalizeMobileNavigationIds,
} from "~/domain/mobile-navigation";
import {
  applyMenuBadgeOverride,
  type NavigationDot,
  type NavigationMenuId,
  type ResolvedMenuBadgeOverride,
  summarizeNavigationDots,
} from "~/domain/navigation-menu-badges";
import type { UtcIsoString } from "~/lib/date-time";
import { NAVIGATION_ICONS } from "./navigation-icons";

type IconComponent = ComponentType<ComponentProps<"svg">>;

export type NavigationSurface = "desktop" | "mobileBottom" | "more" | "search" | "account";
export type NavigationGroupId =
  | "home"
  | "game"
  | "planner"
  | "ai"
  | "personal"
  | "community"
  | "news"
  | "settings"
  | "account";

export type NavigationItem = {
  menuId?: NavigationMenuId;
  to: string;
  name: string;
  favoriteId?: string;
  legacyFavoriteIds?: string[];
  OutlineIcon: IconComponent;
  SolidIcon: IconComponent;
  isActive?: boolean;
  dot?: NavigationDot;
  badgeLabel?: string;
  disabled?: boolean;
  requiresSignIn?: boolean;
  requiresAdmin?: boolean;
  mobileNavigationId?: MobileNavigationId;
  mobileLabel?: string;
  // The short label under the icon of an item that sits on the desktop rail by itself, such as 가이드.
  railLabel?: string;
  group?: NavigationGroupId;
  surfaces?: readonly NavigationSurface[];
};

type NavigationCatalogItem = NavigationItem & {
  group: NavigationGroupId;
  surfaces: readonly NavigationSurface[];
};

export type UpcomingNavigationEvent = { uid: string; since: UtcIsoString; until: UtcIsoString } | null;

export type SearchableMenuItem = {
  id: string;
  name: string;
  to: string;
  requiresSignIn?: boolean;
  requiresAdmin?: boolean;
};

export type NavigationCatalogOptions = {
  pathname: string;
  upcomingEvent: UpcomingNavigationEvent;
  hasOngoingRaid: boolean;
  hasUnconsumedCoupons: boolean;
  isSignedIn: boolean;
  isAdmin?: boolean;
  canUseChat?: boolean;
  currentUsername?: string | null;
  hasRecentNews?: boolean;
  hasUnreadFeedbackReplies?: boolean;
  menuBadgeOverrides?: Partial<Record<NavigationMenuId, ResolvedMenuBadgeOverride>>;
};

export type NavigationGroup = {
  id: Exclude<NavigationGroupId, "home" | "settings" | "account">;
  name: string;
  shortName: string;
  OutlineIcon: IconComponent;
  SolidIcon: IconComponent;
  // A mark before the group's title in the expanded sidebar. Only Arona Intelligence has one, its logo; the menu rows
  // and the rail keep their icons.
  TitleMark?: IconComponent;
};

export const NAVIGATION_GROUPS: readonly NavigationGroup[] = [
  {
    id: "game",
    name: "게임 정보",
    shortName: "게임 정보",
    OutlineIcon: RectangleGroupIconOutline,
    SolidIcon: RectangleGroupIconSolid,
  },
  {
    id: "planner",
    name: "플래너·계산기",
    shortName: "플래너",
    OutlineIcon: CalculatorIconOutline,
    SolidIcon: CalculatorIconSolid,
  },
  {
    id: "ai",
    name: "Arona Intelligence",
    shortName: "Arona",
    OutlineIcon: SparklesIconOutline,
    SolidIcon: SparklesIconSolid,
    TitleMark: AronaMark,
  },
  {
    id: "community",
    name: "커뮤니티",
    shortName: "커뮤니티",
    OutlineIcon: ChatBubbleLeftRightIconOutline,
    SolidIcon: ChatBubbleLeftRightIconSolid,
  },
  {
    id: "personal",
    name: "나의 데이터",
    shortName: "나의 데이터",
    OutlineIcon: CircleStackIconOutline,
    SolidIcon: CircleStackIconSolid,
  },
  {
    id: "news",
    name: "소식·도움말",
    shortName: "소식·도움말",
    OutlineIcon: MegaphoneIconOutline,
    SolidIcon: MegaphoneIconSolid,
  },
];

export const GUIDE_TITLE = "가이드";
export const GUIDE_DESCRIPTION = "게임 시스템을 이해하고, 필요한 몰루로그 기능을 바로 이용해 보세요";

const NAVIGATION_SEARCH_GROUP_ORDER: readonly NavigationGroupId[] = [
  "home",
  "game",
  "planner",
  "ai",
  "community",
  "personal",
  "news",
  "settings",
  "account",
];
const navigationSearchGroupRank = new Map(NAVIGATION_SEARCH_GROUP_ORDER.map((id, index) => [id, index]));

const MORE_GROUPS: readonly { id: NavigationGroupId; name: string }[] = [
  ...NAVIGATION_GROUPS.map(({ id, name }) => ({ id, name })),
  { id: "settings", name: "설정" },
];

export function isEventShopNavigationPath(pathname: string): boolean {
  return pathname === "/utils/event-shop" || /^\/events\/[^/]+\/shop(?:\/|$)/.test(pathname);
}

// The "화면 인식·데이터 연동" entry covers the screen scanner, the data import and export, and the change history.
export function isMyDataConnectionPath(pathname: string): boolean {
  const normalizedPathname = pathname.replace(/\/+$/, "") || "/";
  return ["/scanner", "/connect", "/data-history"].some(
    (root) => normalizedPathname === root || normalizedPathname.startsWith(`${root}/`),
  );
}

function itemIsActive(menuId: NavigationMenuId, pathname: string, currentUsername: string | null): boolean {
  const normalizedPathname = pathname.replace(/\/+$/, "") || "/";
  switch (menuId) {
    case "home":
      return pathname === "/";
    case "guide":
      return normalizedPathname === "/guide" || normalizedPathname.startsWith("/guide/");
    case "futures":
      return pathname.startsWith("/futures");
    case "events":
      return pathname.startsWith("/events") && !isEventShopNavigationPath(pathname);
    case "raids":
      return pathname.startsWith("/raids");
    case "students":
      return pathname.startsWith("/students");
    case "main-story":
      return pathname === "/story" || pathname.startsWith("/story/");
    case "furniture-catalog":
      return pathname === "/furniture" || pathname.startsWith("/furniture/");
    case "products":
      return pathname === "/products" || pathname.startsWith("/products/");
    case "coupons":
      return pathname.startsWith("/coupons");
    case "recruit-recommendation":
      return normalizedPathname === "/ai" || normalizedPathname.startsWith("/ai/recruit");
    case "ai-question":
      return pathname === "/chat" || pathname.startsWith("/chat/");
    case "integrated-planner":
      return pathname.startsWith("/planner");
    case "pyroxene-planner":
      return pathname.startsWith("/utils/pyroxene");
    case "ap-planner":
      return pathname.startsWith("/utils/ap");
    case "student-growth-planner":
      return pathname === "/utils/growth" || pathname.startsWith("/utils/growth/students");
    case "resource-planner":
      return pathname.startsWith("/utils/resources/inventory");
    case "farming-calculator":
      return normalizedPathname === "/utils/resources/farming";
    case "event-shop-calculator":
      return isEventShopNavigationPath(pathname);
    case "relationship-calculator":
      return pathname.startsWith("/utils/relationship");
    case "raid-score-calculator":
      return pathname.startsWith("/utils/raidscore");
    case "my-students":
      return Boolean(currentUsername && pathname.startsWith(`/@${currentUsername}/students`));
    case "pickup-history":
      return Boolean(currentUsername && pathname.startsWith(`/@${currentUsername}/pickups`));
    case "raid-records":
      return Boolean(currentUsername && pathname.startsWith(`/@${currentUsername}/raids`));
    case "screen-scanner":
      return isMyDataConnectionPath(pathname);
    case "mollulog-api":
      return pathname === "/developers" || pathname.startsWith("/developers/");
    case "profile":
      return Boolean(
        currentUsername &&
          (normalizedPathname === `/@${currentUsername}` ||
            normalizedPathname.startsWith(`/@${currentUsername}/friends`)),
      );
    case "community-feed":
      return pathname.startsWith("/community");
    case "community-timelines":
      return pathname === "/timelines" || pathname.startsWith("/timelines/");
    case "news":
      return pathname.startsWith("/news");
    case "contact":
      return pathname.startsWith("/contact");
  }
}

function accountIsActive(pathname: string, currentUsername: string | null): boolean {
  const normalizedPathname = pathname.replace(/\/+$/, "") || "/";
  return Boolean(
    currentUsername && (normalizedPathname.startsWith("/edit") || normalizedPathname.startsWith("/notifications")),
  );
}

export function getNavigationCatalog({
  pathname,
  upcomingEvent,
  hasOngoingRaid,
  hasUnconsumedCoupons,
  canUseChat = false,
  currentUsername = null,
  hasRecentNews = false,
  hasUnreadFeedbackReplies = false,
  menuBadgeOverrides,
}: NavigationCatalogOptions): NavigationCatalogItem[] {
  void upcomingEvent;
  const items: NavigationCatalogItem[] = [
    {
      menuId: "home",
      group: "home",
      surfaces: ["desktop", "mobileBottom", "search"],
      to: "/",
      name: "홈",
      OutlineIcon: HomeIconOutline,
      SolidIcon: HomeIconSolid,
      isActive: itemIsActive("home", pathname, currentUsername),
    },
    {
      // 가이드 sits right below 홈 on the desktop sidebar and rail, and as a card on /more.
      menuId: "guide",
      group: "home",
      surfaces: ["desktop", "search"],
      to: "/guide",
      name: "가이드",
      OutlineIcon: LightBulbIconOutline,
      SolidIcon: LightBulbIconSolid,
      isActive: itemIsActive("guide", pathname, currentUsername),
    },
    {
      // A topic of 가이드. Search is its only menu surface; the guide itself links to it.
      group: "home",
      surfaces: ["search"],
      to: "/guide/recruitment",
      name: "모집 가이드",
      OutlineIcon: LightBulbIconOutline,
      SolidIcon: LightBulbIconSolid,
      isActive: false,
    },
    {
      menuId: "recruit-recommendation",
      group: "ai",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/ai/recruit",
      name: "모집 추천 (β)",
      mobileNavigationId: "recruit-recommendation",
      favoriteId: "recruit-recommendation",
      OutlineIcon: SparklesIconOutline,
      SolidIcon: SparklesIconSolid,
      isActive: itemIsActive("recruit-recommendation", pathname, currentUsername),
    },
    {
      menuId: "ai-question",
      group: "ai",
      // Only admins and selected accounts can open the chatbot yet. Everyone else sees the entry as coming soon, and search leaves it out.
      surfaces: canUseChat ? ["desktop", "more", "search"] : ["desktop", "more"],
      to: "/chat",
      name: "AI 챗봇",
      disabled: !canUseChat,
      badgeLabel: canUseChat ? undefined : "준비중",
      OutlineIcon: ChatBubbleLeftRightIconOutline,
      SolidIcon: ChatBubbleLeftRightIconSolid,
      isActive: itemIsActive("ai-question", pathname, currentUsername),
    },
    {
      menuId: "community-feed",
      group: "community",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/community",
      name: "피드",
      mobileNavigationId: "feed",
      OutlineIcon: ChatBubbleLeftRightIconOutline,
      SolidIcon: ChatBubbleLeftRightIconSolid,
      isActive: itemIsActive("community-feed", pathname, currentUsername),
    },
    {
      menuId: "futures",
      group: "game",
      surfaces: ["desktop", "mobileBottom", "search"],
      to: "/futures",
      name: "미래시",
      favoriteId: "futures",
      mobileNavigationId: undefined,
      OutlineIcon: NAVIGATION_ICONS.futures.OutlineIcon,
      SolidIcon: NAVIGATION_ICONS.futures.SolidIcon,
      isActive: itemIsActive("futures", pathname, currentUsername),
    },
    {
      menuId: "events",
      group: "game",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/events",
      name: "이벤트",
      mobileNavigationId: "events",
      favoriteId: "events",
      OutlineIcon: ListBulletIconOutline,
      SolidIcon: ListBulletIconSolid,
      isActive: itemIsActive("events", pathname, currentUsername),
    },
    {
      menuId: "raids",
      group: "game",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/raids",
      name: "총력전 / 대결전",
      mobileNavigationId: "raids",
      mobileLabel: "총력전",
      favoriteId: "raids",
      badgeLabel: hasOngoingRaid ? "진행중" : undefined,
      OutlineIcon: FireIconOutline,
      SolidIcon: FireIconSolid,
      isActive: itemIsActive("raids", pathname, currentUsername),
    },
    {
      menuId: "students",
      group: "game",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/students",
      name: "학생부",
      mobileNavigationId: "students",
      favoriteId: "students",
      OutlineIcon: NAVIGATION_ICONS.students.OutlineIcon,
      SolidIcon: NAVIGATION_ICONS.students.SolidIcon,
      isActive: itemIsActive("students", pathname, currentUsername),
    },
    {
      menuId: "main-story",
      group: "game",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/story/main",
      name: "스토리",
      mobileNavigationId: "main-story",
      favoriteId: "main-story",
      OutlineIcon: BookOpenIconOutline,
      SolidIcon: BookOpenIconSolid,
      isActive: itemIsActive("main-story", pathname, currentUsername),
    },
    {
      menuId: "furniture-catalog",
      group: "game",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/furniture",
      name: "가구 도감",
      mobileNavigationId: "furniture-catalog",
      favoriteId: "furniture-catalog",
      OutlineIcon: NAVIGATION_ICONS["furniture-catalog"].OutlineIcon,
      SolidIcon: NAVIGATION_ICONS["furniture-catalog"].SolidIcon,
      isActive: itemIsActive("furniture-catalog", pathname, currentUsername),
    },
    {
      menuId: "products",
      group: "game",
      surfaces: ["desktop", "more", "search"],
      to: "/products/recruit-tickets",
      name: "상품 / 패키지",
      favoriteId: "products",
      OutlineIcon: ShoppingBagIconOutline,
      SolidIcon: ShoppingBagIconSolid,
      isActive: itemIsActive("products", pathname, currentUsername),
    },
    {
      menuId: "coupons",
      group: "game",
      surfaces: ["desktop", "more", "search"],
      to: "/coupons",
      name: "쿠폰",
      favoriteId: "coupons",
      OutlineIcon: TicketIconOutline,
      SolidIcon: TicketIconSolid,
      isActive: itemIsActive("coupons", pathname, currentUsername),
      dot: hasUnconsumedCoupons ? "account" : undefined,
    },
    {
      menuId: "integrated-planner",
      group: "planner",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/planner",
      name: "통합 플래너",
      mobileNavigationId: "integrated-planner",
      mobileLabel: "통합 플래너",
      favoriteId: "integrated-planner",
      OutlineIcon: NAVIGATION_ICONS["integrated-planner"].OutlineIcon,
      SolidIcon: NAVIGATION_ICONS["integrated-planner"].SolidIcon,
      isActive: itemIsActive("integrated-planner", pathname, currentUsername),
    },
    {
      menuId: "pyroxene-planner",
      group: "planner",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/utils/pyroxene",
      name: "청휘석 플래너",
      mobileNavigationId: "pyroxene-planner",
      favoriteId: "pyroxene-planner",
      OutlineIcon: NAVIGATION_ICONS["pyroxene-planner"].OutlineIcon,
      SolidIcon: NAVIGATION_ICONS["pyroxene-planner"].SolidIcon,
      isActive: itemIsActive("pyroxene-planner", pathname, currentUsername),
    },
    {
      menuId: "ap-planner",
      group: "planner",
      surfaces: ["desktop", "more", "search"],
      to: "/utils/ap",
      name: "AP 플래너",
      favoriteId: "ap-planner",
      OutlineIcon: NAVIGATION_ICONS["ap-planner"].OutlineIcon,
      SolidIcon: NAVIGATION_ICONS["ap-planner"].SolidIcon,
      isActive: itemIsActive("ap-planner", pathname, currentUsername),
    },
    {
      menuId: "student-growth-planner",
      group: "planner",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/utils/growth/students",
      name: "학생 성장 플래너",
      mobileNavigationId: "student-growth-planner",
      mobileLabel: "성장 플래너",
      favoriteId: "student-growth-planner",
      OutlineIcon: NAVIGATION_ICONS["student-growth-planner"].OutlineIcon,
      SolidIcon: NAVIGATION_ICONS["student-growth-planner"].SolidIcon,
      isActive: itemIsActive("student-growth-planner", pathname, currentUsername),
    },
    {
      menuId: "resource-planner",
      group: "planner",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/utils/resources/inventory",
      name: "재화 플래너",
      mobileNavigationId: "resource-planner",
      mobileLabel: "재화 플래너",
      favoriteId: "resource-planner",
      OutlineIcon: NAVIGATION_ICONS["resource-planner"].OutlineIcon,
      SolidIcon: NAVIGATION_ICONS["resource-planner"].SolidIcon,
      isActive: itemIsActive("resource-planner", pathname, currentUsername),
    },
    {
      menuId: "farming-calculator",
      group: "planner",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/utils/resources/farming",
      name: "파밍 계산기",
      mobileNavigationId: "farming-calculator",
      mobileLabel: "파밍 계산기",
      favoriteId: "farming-calculator",
      OutlineIcon: MapIconOutline,
      SolidIcon: MapIconSolid,
      isActive: itemIsActive("farming-calculator", pathname, currentUsername),
    },
    {
      menuId: "event-shop-calculator",
      group: "planner",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/utils/event-shop",
      name: "이벤트 상점 계산기",
      mobileNavigationId: "event-shop-calculator",
      mobileLabel: "상점 계산기",
      favoriteId: "event-shop-calculator",
      OutlineIcon: NAVIGATION_ICONS["event-shop-calculator"].OutlineIcon,
      SolidIcon: NAVIGATION_ICONS["event-shop-calculator"].SolidIcon,
      isActive: itemIsActive("event-shop-calculator", pathname, currentUsername),
    },
    {
      menuId: "relationship-calculator",
      group: "planner",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/utils/relationship",
      name: "인연 랭크 계산기",
      mobileNavigationId: "relationship-calculator",
      mobileLabel: "인연 계산기",
      favoriteId: "relationship-calculator",
      OutlineIcon: NAVIGATION_ICONS["relationship-calculator"].OutlineIcon,
      SolidIcon: NAVIGATION_ICONS["relationship-calculator"].SolidIcon,
      isActive: itemIsActive("relationship-calculator", pathname, currentUsername),
    },
    {
      menuId: "raid-score-calculator",
      group: "planner",
      surfaces: ["desktop", "mobileBottom", "more", "search"],
      to: "/utils/raidscore",
      name: "총력전 점수 계산기",
      mobileNavigationId: "raid-score-calculator",
      mobileLabel: "점수 계산기",
      favoriteId: "raid-score-calculator",
      OutlineIcon: NAVIGATION_ICONS["raid-score-calculator"].OutlineIcon,
      SolidIcon: NAVIGATION_ICONS["raid-score-calculator"].SolidIcon,
      isActive: itemIsActive("raid-score-calculator", pathname, currentUsername),
    },
    {
      menuId: "profile",
      group: "personal",
      surfaces: ["desktop", "more", "search"],
      to: currentUsername ? `/@${currentUsername}` : "/unauthorized",
      name: "프로필",
      favoriteId: "profile",
      requiresSignIn: true,
      OutlineIcon: UserCircleIconOutline,
      SolidIcon: UserCircleIconSolid,
      isActive: itemIsActive("profile", pathname, currentUsername),
    },
    {
      menuId: "my-students",
      group: "personal",
      surfaces: ["desktop", "more", "search"],
      to: currentUsername ? `/@${currentUsername}/students` : "/unauthorized",
      name: "모집한 학생",
      requiresSignIn: true,
      OutlineIcon: UserIconOutline,
      SolidIcon: UserIconSolid,
      isActive: itemIsActive("my-students", pathname, currentUsername),
    },
    {
      menuId: "pickup-history",
      group: "personal",
      surfaces: ["desktop", "more", "search"],
      to: currentUsername ? `/@${currentUsername}/pickups` : "/unauthorized",
      name: "모집 기록",
      requiresSignIn: true,
      OutlineIcon: NAVIGATION_ICONS["pickup-history"].OutlineIcon,
      SolidIcon: NAVIGATION_ICONS["pickup-history"].SolidIcon,
      isActive: itemIsActive("pickup-history", pathname, currentUsername),
    },
    {
      menuId: "raid-records",
      group: "personal",
      surfaces: ["desktop", "more", "search"],
      to: currentUsername ? `/@${currentUsername}/raids` : "/unauthorized",
      name: "총력전·대결전 기록",
      requiresSignIn: true,
      OutlineIcon: NAVIGATION_ICONS["raid-records"].OutlineIcon,
      SolidIcon: NAVIGATION_ICONS["raid-records"].SolidIcon,
      isActive: itemIsActive("raid-records", pathname, currentUsername),
    },
    {
      menuId: "screen-scanner",
      group: "personal",
      surfaces: ["desktop", "more", "search"],
      to: "/scanner",
      name: "화면 인식·데이터 연동",
      // Saved favorites of the former scanner and data import entries keep resolving to this one entry.
      favoriteId: "scanner-resource",
      legacyFavoriteIds: ["connect-import"],
      requiresSignIn: true,
      OutlineIcon: CameraIconOutline,
      SolidIcon: CameraIconSolid,
      isActive: itemIsActive("screen-scanner", pathname, currentUsername),
    },
    {
      // The one personal entry a signed-out visitor also sees: the API documentation is public, and keys and
      // applications ask for sign-in on their own screens.
      menuId: "mollulog-api",
      group: "personal",
      surfaces: ["desktop", "more", "search"],
      to: "/developers",
      name: "개발자 센터",
      OutlineIcon: CodeBracketIconOutline,
      SolidIcon: CodeBracketIconSolid,
      isActive: itemIsActive("mollulog-api", pathname, currentUsername),
    },
    {
      menuId: "community-timelines",
      group: "community",
      surfaces: ["desktop", "more", "search"],
      to: "/timelines",
      name: "공략/택틱 영상",
      mobileNavigationId: "strategy-timeline",
      mobileLabel: "공략",
      favoriteId: "strategy-timeline",
      OutlineIcon: QueueListIconOutline,
      SolidIcon: QueueListIconSolid,
      isActive: itemIsActive("community-timelines", pathname, currentUsername),
    },
    {
      menuId: "news",
      group: "news",
      surfaces: ["desktop", "more", "search"],
      to: "/news",
      name: "업데이트 소식",
      favoriteId: "news",
      OutlineIcon: MegaphoneIconOutline,
      SolidIcon: MegaphoneIconSolid,
      dot: hasRecentNews ? "attention" : undefined,
      isActive: itemIsActive("news", pathname, currentUsername),
    },
    {
      menuId: "contact",
      group: "news",
      surfaces: ["desktop", "more", "search"],
      to: "/contact",
      name: "제안/문의",
      favoriteId: "contact",
      OutlineIcon: EnvelopeIconOutline,
      SolidIcon: EnvelopeIconSolid,
      dot: hasUnreadFeedbackReplies ? "account" : undefined,
      isActive: itemIsActive("contact", pathname, currentUsername),
    },
    {
      group: "account",
      surfaces: ["account"],
      to: currentUsername ? `/@${currentUsername}` : "/",
      name: "내 프로필 보기",
      OutlineIcon: IdentificationIconOutline,
      SolidIcon: IdentificationIconOutline,
      isActive: accountIsActive(pathname, currentUsername),
      requiresSignIn: true,
    },
    {
      group: "settings",
      surfaces: ["account", "more"],
      to: "/edit",
      name: "프로필 편집",
      OutlineIcon: UserCircleIconOutline,
      SolidIcon: UserCircleIconSolid,
      isActive: pathname.startsWith("/edit"),
      requiresSignIn: true,
    },
    {
      group: "settings",
      surfaces: ["account", "more", "search"],
      to: "/notifications",
      name: "알림 설정",
      favoriteId: "notifications",
      OutlineIcon: Cog6ToothIconOutline,
      SolidIcon: Cog6ToothIconSolid,
      isActive: pathname.startsWith("/notifications"),
      requiresSignIn: true,
    },
    {
      group: "account",
      surfaces: ["account"],
      to: "/signout",
      name: "로그아웃",
      OutlineIcon: ArrowsRightLeftIconOutline,
      SolidIcon: ArrowsRightLeftIconSolid,
      requiresSignIn: true,
    },
    {
      group: "account",
      surfaces: ["mobileBottom"],
      to: "/more",
      name: "더보기",
      OutlineIcon: EllipsisHorizontalCircleIconOutline,
      SolidIcon: EllipsisHorizontalCircleIconSolid,
      isActive: pathname === "/more" || pathname.startsWith("/more/"),
    },
  ];

  return items.map((item) => {
    if (!item.menuId) return item;
    const badge = applyMenuBadgeOverride(
      item.menuId,
      { label: item.badgeLabel, dot: item.dot },
      menuBadgeOverrides?.[item.menuId],
    );
    return { ...item, badgeLabel: badge.label, dot: badge.dot };
  });
}

export type DesktopNavigationSection = {
  id: NavigationGroupId;
  name: string;
  TitleMark?: IconComponent;
  // Every menu of the group in desktop order. The first `primaryCount` stand in one column with their icons; the rest
  // follow in two columns without icons. The rail flyouts list all of them in one column in this order.
  items: NavigationItem[];
  primaryCount: number;
};

export type DesktopNavigation = {
  homeItem: NavigationItem;
  guideItem: NavigationItem;
  groups: DesktopNavigationSection[];
};

// The desktop sidebar and its rail flyouts order the groups like this. /more, search and the mobile tabs keep
// NAVIGATION_GROUPS' order. A group missing here follows the listed ones.
export const DESKTOP_NAVIGATION_GROUP_ORDER: readonly NavigationGroup["id"][] = [
  "game",
  "planner",
  "personal",
  "ai",
  "community",
  "news",
];

// A group with this many available menus or fewer stands in one column.
export const DESKTOP_SINGLE_COLUMN_MAX_MENUS = 6;
// A larger group keeps at most this many main menus in one column. The rest go to two columns.
export const DESKTOP_PRIMARY_MENU_LIMIT = 5;

type DesktopMenuPlacement = { primary: readonly NavigationMenuId[]; secondary: readonly NavigationMenuId[] };

// `primary` is the main menus in one column, `secondary` the others for two columns, each in reading order (left to
// right, then down). A group of six or fewer available menus lists primary, then secondary, in one column. A menu that is
// in neither list still shows: after the others in a one-column group, and at the end of the two columns in a larger one.
const DESKTOP_MENU_PLACEMENT: Partial<Record<NavigationGroup["id"], DesktopMenuPlacement>> = {
  game: {
    primary: ["futures", "raids", "students", "events"],
    secondary: ["products", "coupons", "main-story", "furniture-catalog"],
  },
  planner: {
    primary: [
      "pyroxene-planner",
      "resource-planner",
      "student-growth-planner",
      "event-shop-calculator",
      "relationship-calculator",
    ],
    secondary: ["integrated-planner", "ap-planner", "farming-calculator", "raid-score-calculator"],
  },
  personal: {
    primary: ["profile", "my-students", "pickup-history", "raid-records", "screen-scanner", "mollulog-api"],
    secondary: [],
  },
  ai: { primary: ["recruit-recommendation", "ai-question"], secondary: [] },
  community: { primary: ["community-timelines", "community-feed"], secondary: [] },
  news: { primary: ["news", "contact"], secondary: [] },
};

export function arrangeDesktopGroupItems(
  groupId: NavigationGroup["id"],
  items: readonly NavigationItem[],
): { items: NavigationItem[]; primaryCount: number } {
  const placement = DESKTOP_MENU_PLACEMENT[groupId] ?? { primary: [], secondary: [] };
  const byMenuId = new Map(items.flatMap((item) => (item.menuId ? [[item.menuId, item] as const] : [])));
  const pick = (ids: readonly NavigationMenuId[]) => ids.flatMap((id) => byMenuId.get(id) ?? []);
  const primary = pick(placement.primary);
  const secondary = pick(placement.secondary);
  const placed = new Set<NavigationItem>([...primary, ...secondary]);
  const unplaced = items.filter((item) => !placed.has(item));

  if (items.length <= DESKTOP_SINGLE_COLUMN_MAX_MENUS) {
    const all = [...primary, ...secondary, ...unplaced];
    return { items: all, primaryCount: all.length };
  }
  const oneColumn = primary.slice(0, DESKTOP_PRIMARY_MENU_LIMIT);
  const twoColumns = [...primary.slice(DESKTOP_PRIMARY_MENU_LIMIT), ...secondary, ...unplaced];
  return { items: [...oneColumn, ...twoColumns], primaryCount: oneColumn.length };
}

export function getDesktopNavigation(options: NavigationCatalogOptions): DesktopNavigation {
  const catalog = getNavigationCatalog(options).filter(
    (item) =>
      item.surfaces.includes("desktop") &&
      (!item.requiresSignIn || options.isSignedIn) &&
      (!item.requiresAdmin || options.isAdmin),
  );
  const homeItem = catalog.find((item) => item.menuId === "home");
  if (!homeItem) throw new Error("Navigation catalog is missing the home item");
  const guideItem = catalog.find((item) => item.menuId === "guide");
  if (!guideItem) throw new Error("Navigation catalog is missing the guide item");

  const desktopRank = new Map(DESKTOP_NAVIGATION_GROUP_ORDER.map((id, index) => [id, index]));
  const orderedGroups = [...NAVIGATION_GROUPS].sort(
    (left, right) =>
      (desktopRank.get(left.id) ?? Number.POSITIVE_INFINITY) - (desktopRank.get(right.id) ?? Number.POSITIVE_INFINITY),
  );

  return {
    homeItem,
    guideItem,
    groups: orderedGroups.flatMap((group) => {
      const groupItems = catalog.filter((item) => item.group === group.id);
      if (groupItems.length === 0) return [];
      const arranged = arrangeDesktopGroupItems(group.id, groupItems);
      return [
        {
          id: group.id,
          name: group.name,
          ...(group.TitleMark ? { TitleMark: group.TitleMark } : {}),
          items: arranged.items,
          primaryCount: arranged.primaryCount,
        },
      ];
    }),
  };
}

export function getNavigationFavoriteItems(options: NavigationCatalogOptions): NavigationItem[] {
  return getNavigationCatalog(options).filter(
    (item) =>
      item.favoriteId && (!item.requiresSignIn || options.isSignedIn) && (!item.requiresAdmin || options.isAdmin),
  );
}

export function isAccountNavigationActive(pathname: string, currentUsername: string | null): boolean {
  return accountIsActive(pathname, currentUsername);
}

export function getMobileNavigationItems({
  pathname,
  upcomingEvent,
  currentUsername = null,
  mobileNavigationIds = DEFAULT_MOBILE_NAVIGATION_IDS,
  menuBadgeOverrides,
}: {
  pathname: string;
  upcomingEvent: UpcomingNavigationEvent;
  currentUsername?: string | null;
  mobileNavigationIds?: unknown;
  menuBadgeOverrides?: Partial<Record<NavigationMenuId, ResolvedMenuBadgeOverride>>;
}): NavigationItem[] {
  const catalog = getNavigationCatalog({
    pathname,
    upcomingEvent,
    hasOngoingRaid: false,
    hasUnconsumedCoupons: false,
    isSignedIn: currentUsername !== null,
    currentUsername,
    menuBadgeOverrides,
  });
  const normalizedIds = normalizeMobileNavigationIds(mobileNavigationIds);
  const candidatesById = new Map(
    catalog
      .filter((item): item is NavigationCatalogItem & { mobileNavigationId: MobileNavigationId } =>
        Boolean(item.mobileNavigationId),
      )
      .map((item) => [item.mobileNavigationId, item]),
  );
  const selectedItems = normalizedIds.flatMap((id) => {
    const item = candidatesById.get(id);
    return item ? [{ ...item, name: item.mobileLabel ?? item.name }] : [];
  });
  const homeItem = catalog.find((item) => item.menuId === "home");
  const futuresItem = catalog.find((item) => item.menuId === "futures");
  const moreItem = catalog.find((item) => item.to === "/more");
  return [homeItem, futuresItem, ...selectedItems, moreItem].filter((item): item is NavigationCatalogItem =>
    Boolean(item),
  );
}

export function getMobileNavigationOptions(options: NavigationCatalogOptions): NavigationItem[] {
  const catalog = getNavigationCatalog(options);
  const order = new Map<MobileNavigationId, number>(MOBILE_NAVIGATION_IDS.map((id, index) => [id, index]));
  return catalog
    .filter((item): item is NavigationCatalogItem & { mobileNavigationId: MobileNavigationId } =>
      Boolean(item.mobileNavigationId),
    )
    .sort(
      (a, b) =>
        (order.get(a.mobileNavigationId) ?? Number.POSITIVE_INFINITY) -
        (order.get(b.mobileNavigationId) ?? Number.POSITIVE_INFINITY),
    )
    .map((item) => ({ ...item, name: item.mobileLabel ?? item.name }));
}

export function getMoreNavigationItems(options: NavigationCatalogOptions): NavigationItem[] {
  return getNavigationCatalog(options).filter(
    (item) =>
      item.surfaces.includes("more") &&
      (!item.requiresSignIn || options.isSignedIn) &&
      (!item.requiresAdmin || options.isAdmin),
  );
}

export type MoreNavigationSection = {
  id: NavigationGroupId;
  name: string;
  items: NavigationItem[];
};

export function getMoreNavigationSections(options: NavigationCatalogOptions): MoreNavigationSection[] {
  const items = getMoreNavigationItems(options);
  return MORE_GROUPS.map((group) => ({
    id: group.id,
    name: group.name,
    items: items.filter((item) => item.group === group.id),
  })).filter((section) => section.items.length > 0 || section.id === "settings");
}

export function getSearchableMenuItems({
  currentUsername = null,
  isSignedIn = currentUsername !== null,
  isAdmin = false,
  canUseChat = false,
  menuBadgeOverrides,
}: {
  currentUsername?: string | null;
  isSignedIn?: boolean;
  isAdmin?: boolean;
  canUseChat?: boolean;
  menuBadgeOverrides?: Partial<Record<NavigationMenuId, ResolvedMenuBadgeOverride>>;
} = {}): SearchableMenuItem[] {
  return getNavigationCatalog({
    pathname: "",
    upcomingEvent: null,
    hasOngoingRaid: false,
    hasUnconsumedCoupons: false,
    isSignedIn,
    isAdmin,
    canUseChat,
    currentUsername,
    menuBadgeOverrides,
  })
    .filter(
      (item) =>
        item.surfaces.includes("search") && (isSignedIn || !item.requiresSignIn) && (isAdmin || !item.requiresAdmin),
    )
    .sort(
      (left, right) =>
        (navigationSearchGroupRank.get(left.group) ?? Number.POSITIVE_INFINITY) -
        (navigationSearchGroupRank.get(right.group) ?? Number.POSITIVE_INFINITY),
    )
    .map((item) => ({
      id: item.menuId ?? item.favoriteId ?? item.to,
      name: item.name,
      to: item.to,
      requiresSignIn: item.requiresSignIn,
      requiresAdmin: item.requiresAdmin,
    }));
}

export function getAccountNavigationActions(options: NavigationCatalogOptions): NavigationItem[] {
  return getNavigationCatalog(options).filter(
    (item) =>
      item.surfaces.includes("account") &&
      (!item.requiresSignIn || options.isSignedIn) &&
      (!item.requiresAdmin || options.isAdmin),
  );
}

export function getNavigationGroupBadgeSummary(items: readonly NavigationItem[]): NavigationDot | undefined {
  return summarizeNavigationDots(items.map((item) => item.dot));
}
