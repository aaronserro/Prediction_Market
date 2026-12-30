import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { FIXTURE_DATA_ENABLED } from "../constants/config";
import {
  CATEGORIES, COMMENTS, dstr, FundRequest, INIT_POS, INIT_REQS, initialPrices, isBin, Market, MarketComment,
  ME, MK, mkTrade, NEWS, NewsItem, Notif, NOTIFS, Position, Prices,
  RankKey,
  RANKS,
  REASONS, RESOLVED,
  ResolvedPosition, rng, Trade, Transaction, TX, UserProfile, USERS,
} from "../data/pryzm";
import { getCurrentUser, logout } from "../features/auth/authService";
import { ApiError, apiErrorMessage } from "../services/api/client";
import { MarketPriceMap, mergePage } from "../services/api/mobileData";
import { marketService } from "../services/api/marketService";
import { newsService } from "../services/api/newsService";
import { portfolioService } from "../services/api/portfolioService";
import { rankService } from "../services/api/rankService";
import { tradeService } from "../services/api/tradeService";
import { walletService } from "../services/api/walletService";
import { Palette, palettes, ThemeName } from "../theme";
import type {
  FundRequestCreateRequest,
  FundRequestResponse,
  LeaderboardEntryResponse,
  MarketCategory,
  MarketAwardResponse,
  MarketResponse,
  MarketStatus,
  MeResponse,
  NewsArticle,
  PageLoadState,
  PositionResponse,
  PositionSummaryResponse,
  RankResponse,
  TradeRequest,
  TradeResponse,
  TransactionResponse,
  WalletResponse,
  WithdrawRequest,
} from "../types/api";

export type Side = "BUY" | "SELL";
export type Sheet = { mid: string; oi: number; side: Side };
export type Fill = { shares: number; price: number; cost: number; payout: number };
export type MyComment = { mid: string; user: string; ago: string; text: string; oi: number };
export type ApiTradeSheet = { marketId: string; outcomeId: string; side: Side };

type PageState = {
  page: number;
  size: number;
  totalElements: number;
  hasNext: boolean;
  state: PageLoadState;
  error: string | null;
};

export type MarketQueryKey = "all" | `status:${MarketStatus}` | `category:${MarketCategory}`;

type MarketQueryState = PageState & {
  items: MarketResponse[];
};

const TRADE_FEED_MAX_AGE_MS = 60_000;

const EMPTY_PAGE: PageState = {
  page: 0,
  size: 20,
  totalElements: 0,
  hasNext: false,
  state: "idle",
  error: null,
};

const EMPTY_MARKET_QUERY: MarketQueryState = {
  ...EMPTY_PAGE,
  items: [],
};

export type Prefs = Record<"email" | "push" | "alerts" | "tourn" | "winloss" | "twofa" | "pub" | "stats" | "confirm", boolean>;

function initFeed() {
  const r = rng(91), px = initialPrices();
  return Array.from({ length: 18 }, (_, k) => mkTrade(r, px, Date.now() - (k * 47 + 8) * 1000));
}

const ACTIVE_MARKETS: Market[] = FIXTURE_DATA_ENABLED ? MK : [];
const ACTIVE_CATEGORIES = FIXTURE_DATA_ENABLED ? CATEGORIES : [];
const ACTIVE_RESOLVED: ResolvedPosition[] = FIXTURE_DATA_ENABLED ? RESOLVED : [];
const ACTIVE_TRANSACTIONS: Transaction[] = FIXTURE_DATA_ENABLED ? TX : [];
const ACTIVE_NEWS: NewsItem[] = FIXTURE_DATA_ENABLED ? NEWS : [];
const ACTIVE_COMMENTS: MarketComment[] = FIXTURE_DATA_ENABLED ? COMMENTS : [];
const ACTIVE_LEADERBOARD_USERS = FIXTURE_DATA_ENABLED ? USERS : [];
const ACTIVE_FUNDING_REASONS = FIXTURE_DATA_ENABLED ? REASONS : [];

function useStoreValue() {
  const [themeOverride, setTheme] = useState<ThemeName | null>(null);
  const theme: ThemeName = themeOverride ?? "dark";
  const c: Palette = palettes[theme];

  const fixtureDataEnabled = FIXTURE_DATA_ENABLED;
  const markets = ACTIVE_MARKETS;
  const categories = ACTIVE_CATEGORIES;
  const user: UserProfile | null = fixtureDataEnabled ? ME : null;
  const resolved = ACTIVE_RESOLVED;
  const transactions = ACTIVE_TRANSACTIONS;
  const news = ACTIVE_NEWS;
  const comments = ACTIVE_COMMENTS;
  const leaderboardUsers = ACTIVE_LEADERBOARD_USERS;
  const fundingReasons = ACTIVE_FUNDING_REASONS;
  const ranks: RankKey[] = RANKS;

  const [px, setPx] = useState<Prices>(() => fixtureDataEnabled ? initialPrices() : {});
  const [feed, setFeed] = useState<Trade[]>(() => fixtureDataEnabled ? initFeed() : []);
  const [bal, setBal] = useState(fixtureDataEnabled ? 12480 : 0);
  const [pos, setPos] = useState<Position[]>(() => fixtureDataEnabled ? INIT_POS.map((x) => ({ ...x })) : []);
  const [watch, setWatch] = useState<string[]>(fixtureDataEnabled ? ["boc", "stanley", "fed"] : []);
  const [reqs, setReqs] = useState<FundRequest[]>(() => fixtureDataEnabled ? INIT_REQS.slice() : []);
  const [notifs, setNotifs] = useState<Notif[]>(() => fixtureDataEnabled ? NOTIFS.map((x) => ({ ...x })) : []);
  const [prefs, setPrefs] = useState<Prefs>({ email: true, push: true, alerts: true, tourn: false, winloss: true, twofa: false, pub: true, stats: true, confirm: true });
  const [limit, setLimit] = useState("No limit");
  const [tourNotify, setTourNotify] = useState(false);
  const [interests, setInterests] = useState<string[]>(fixtureDataEnabled ? ["Finance", "Sports"] : []);
  const [myComments, setMyComments] = useState<MyComment[]>([]);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [apiSheet, setApiSheet] = useState<ApiTradeSheet | null>(null);
  const [toast, setToast] = useState("");
  const liveTicker = fixtureDataEnabled;

  const [session, setSession] = useState<MeResponse | null>(
    fixtureDataEnabled ? { userId: null, username: ME.name, roles: ["ROLE_USER"] } : null,
  );
  const sessionRef = useRef<MeResponse | null>(session);
  const [sessionState, setSessionState] = useState<PageLoadState>("idle");
  const [apiMarkets, setApiMarkets] = useState<MarketResponse[]>([]);
  const [apiPrices, setApiPrices] = useState<MarketPriceMap>({});
  const [apiPositions, setApiPositions] = useState<PositionResponse[]>([]);
  const [positionsSummary, setPositionsSummary] = useState<PositionSummaryResponse | null>(null);
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [apiTransactions, setApiTransactions] = useState<TransactionResponse[]>([]);
  const [fundRequests, setFundRequests] = useState<FundRequestResponse[]>([]);
  const [myRank, setMyRank] = useState<RankResponse | null>(null);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntryResponse[]>([]);
  const [userAwards, setUserAwards] = useState<MarketAwardResponse[]>([]);
  const [tradesByMarket, setTradesByMarket] = useState<Record<string, TradeResponse[]>>({});
  const [newsByCategory, setNewsByCategory] = useState<Partial<Record<MarketCategory, NewsArticle[]>>>({});
  const [marketQueries, setMarketQueries] = useState<Partial<Record<MarketQueryKey, MarketQueryState>>>({});
  const [marketPriceStates, setMarketPriceStates] = useState<Record<string, { state: PageLoadState; error: string | null }>>({});
  const [marketsPage, setMarketsPage] = useState<PageState>(EMPTY_PAGE);
  const [positionsPage, setPositionsPage] = useState<PageState>(EMPTY_PAGE);
  const [transactionsPage, setTransactionsPage] = useState<PageState>(EMPTY_PAGE);
  const [fundRequestsPage, setFundRequestsPage] = useState<PageState>(EMPTY_PAGE);
  const [rankState, setRankState] = useState<{ state: PageLoadState; error: string | null }>({ state: "idle", error: null });
  const [leaderboardPage, setLeaderboardPage] = useState<PageState>({ ...EMPTY_PAGE, size: 50 });
  const [userAwardsPage, setUserAwardsPage] = useState<PageState>(EMPTY_PAGE);
  const [tradePages, setTradePages] = useState<Record<string, PageState>>({});
  const [newsStates, setNewsStates] = useState<Partial<Record<MarketCategory, PageLoadState>>>({});
  const [tradeFeedState, setTradeFeedState] = useState<PageLoadState>("idle");
  const [loadError, setLoadError] = useState<string | null>(null);

  const storeSession = useCallback((next: MeResponse | null) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  const marketById = useCallback((id: string) => markets.find((market) => market.id === id), [markets]);

  // Live ticker: nudge one binary market and append a synthetic trade every 3s.
  const r = useRef<() => number>(rng(91337));
  const pxRef = useRef(px);
  useEffect(() => {
    pxRef.current = px;
  }, [px]);
  useEffect(() => {
    if (!liveTicker) return;
    const iv = setInterval(() => {
      const rand = r.current;
      const next = { ...pxRef.current };
      const bins = markets.filter((m) => isBin(m) && !m.up);
      if (!bins.length) return;
      const m = bins[Math.floor(rand() * bins.length)];
      const y = Math.max(3, Math.min(97, next[m.id][0] + (rand() < 0.5 ? -1 : 1)));
      next[m.id] = [y, 100 - y];
      const tr = mkTrade(rand, next, Date.now());
      setPx(next);
      setFeed((f) => [tr, ...f].slice(0, 40));
    }, 3000);
    return () => clearInterval(iv);
  }, [liveTicker, markets]);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flash = useCallback((t: string) => {
    setToast(t);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }, []);

  const restoreSession = useCallback(async (): Promise<MeResponse | null> => {
    if (fixtureDataEnabled) {
      const fixtureSession = { userId: null, username: ME.name, roles: ["ROLE_USER"] };
      storeSession(fixtureSession);
      setSessionState("ready");
      return fixtureSession;
    }

    setSessionState("loading");
    setLoadError(null);
    try {
      const current = await getCurrentUser();
      const next = current.userId === null ? null : current;
      storeSession(next);
      setSessionState("ready");
      return next;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        storeSession(null);
        setSessionState("ready");
        return null;
      }
      const message = apiErrorMessage(error);
      setLoadError(message);
      setSessionState("error");
      throw error;
    }
  }, [fixtureDataEnabled, storeSession]);

  const requireUserId = useCallback((): number => {
    const userId = sessionRef.current?.userId;
    if (userId === null || userId === undefined) {
      throw new ApiError(401, "Authentication is required", "AUTHENTICATION_REQUIRED");
    }
    return userId;
  }, []);

  const refreshAccountData = useCallback(async (): Promise<void> => {
    if (fixtureDataEnabled) return;
    const userId = requireUserId();
    setPositionsPage((current) => ({ ...current, state: "loading", error: null }));
    setTransactionsPage((current) => ({ ...current, state: "loading", error: null }));
    setFundRequestsPage((current) => ({ ...current, state: "loading", error: null }));
    setLoadError(null);

    try {
      const [walletResult, positionsResult, transactionsResult, requestsResult] = await Promise.all([
        walletService.get(userId),
        portfolioService.mine(0, 20),
        walletService.transactions(userId, 0, 20),
        walletService.fundRequests(userId, 0, 20),
      ]);
      setWallet(walletResult);
      setApiPositions(positionsResult.items);
      setPositionsSummary(positionsResult.summary);
      setApiTransactions(transactionsResult.items);
      setFundRequests(requestsResult.items);
      setPositionsPage({ page: positionsResult.page, size: positionsResult.size, totalElements: positionsResult.totalElements, hasNext: positionsResult.hasNext, state: "ready", error: null });
      setTransactionsPage({ page: transactionsResult.page, size: transactionsResult.size, totalElements: transactionsResult.totalElements, hasNext: transactionsResult.hasNext, state: "ready", error: null });
      setFundRequestsPage({ page: requestsResult.page, size: requestsResult.size, totalElements: requestsResult.totalElements, hasNext: requestsResult.hasNext, state: "ready", error: null });
    } catch (error) {
      const message = apiErrorMessage(error);
      setLoadError(message);
      setPositionsPage((current) => ({ ...current, state: "error", error: message }));
      setTransactionsPage((current) => ({ ...current, state: "error", error: message }));
      setFundRequestsPage((current) => ({ ...current, state: "error", error: message }));
      throw error;
    }
  }, [fixtureDataEnabled, requireUserId]);

  const loadMyRank = useCallback(async (): Promise<RankResponse | null> => {
    if (fixtureDataEnabled) return null;
    setRankState({ state: "loading", error: null });
    try {
      const result = await rankService.me();
      setMyRank(result);
      setRankState({ state: "ready", error: null });
      return result;
    } catch (error) {
      const message = apiErrorMessage(error);
      setRankState({ state: "error", error: message });
      throw error;
    }
  }, [fixtureDataEnabled]);

  const loadLeaderboard = useCallback(async (pageNumber = 0): Promise<LeaderboardEntryResponse[]> => {
    if (fixtureDataEnabled) return [];
    setLeaderboardPage((current) => ({ ...current, state: "loading", error: null }));
    try {
      const page = await rankService.leaderboard(pageNumber, 50);
      setLeaderboardEntries((current) => mergePage(current, page));
      setLeaderboardPage({ page: page.page, size: page.size, totalElements: page.totalElements, hasNext: page.hasNext, state: "ready", error: null });
      return page.items;
    } catch (error) {
      const message = apiErrorMessage(error);
      setLeaderboardPage((current) => ({ ...current, state: "error", error: message }));
      throw error;
    }
  }, [fixtureDataEnabled]);

  const loadNextLeaderboard = useCallback(async (): Promise<void> => {
    if (!leaderboardPage.hasNext || leaderboardPage.state === "loading") return;
    await loadLeaderboard(leaderboardPage.page + 1);
  }, [leaderboardPage, loadLeaderboard]);

  const loadUserAwards = useCallback(async (userId: number, pageNumber = 0): Promise<MarketAwardResponse[]> => {
    if (fixtureDataEnabled) return [];
    setUserAwardsPage((current) => ({ ...current, state: "loading", error: null }));
    try {
      const page = await rankService.userAwards(userId, pageNumber, 20);
      setUserAwards((current) => mergePage(current, page));
      setUserAwardsPage({ page: page.page, size: page.size, totalElements: page.totalElements, hasNext: page.hasNext, state: "ready", error: null });
      return page.items;
    } catch (error) {
      const message = apiErrorMessage(error);
      setUserAwardsPage((current) => ({ ...current, state: "error", error: message }));
      throw error;
    }
  }, [fixtureDataEnabled]);

  const loadNextUserAwards = useCallback(async (): Promise<void> => {
    if (!userAwardsPage.hasNext || userAwardsPage.state === "loading") return;
    await loadUserAwards(requireUserId(), userAwardsPage.page + 1);
  }, [loadUserAwards, requireUserId, userAwardsPage]);

  const loadMarketPage = useCallback(async (
    key: MarketQueryKey,
    pageNumber: number,
    loader: () => ReturnType<typeof marketService.list>,
  ): Promise<MarketResponse[]> => {
    setMarketsPage((current) => ({ ...current, state: "loading", error: null }));
    setMarketQueries((current) => ({
      ...current,
      [key]: { ...(current[key] ?? EMPTY_MARKET_QUERY), state: "loading", error: null },
    }));
    try {
      const page = await loader();
      setApiMarkets((current) => {
        const byId = new Map(current.map((market) => [market.id, market]));
        page.items.forEach((market) => byId.set(market.id, market));
        return [...byId.values()];
      });
      setMarketQueries((current) => ({
        ...current,
        [key]: {
          page: page.page,
          size: page.size,
          totalElements: page.totalElements,
          hasNext: page.hasNext,
          state: "ready",
          error: null,
          items: pageNumber === 0
            ? page.items
            : mergePage(current[key]?.items ?? [], page),
        },
      }));
      setMarketsPage({ page: page.page, size: page.size, totalElements: page.totalElements, hasNext: page.hasNext, state: "ready", error: null });
      return page.items;
    } catch (error) {
      const message = apiErrorMessage(error);
      setMarketsPage((current) => ({ ...current, state: "error", error: message }));
      setMarketQueries((current) => ({
        ...current,
        [key]: { ...(current[key] ?? EMPTY_MARKET_QUERY), state: "error", error: message },
      }));
      throw error;
    }
  }, []);

  const loadAllMarkets = useCallback(
    (page = 0) => loadMarketPage("all", page, () => marketService.list({ page, size: 100 })),
    [loadMarketPage],
  );

  const loadMarketsByStatus = useCallback(
    (status: MarketStatus, page = 0) => loadMarketPage(`status:${status}`, page, () => marketService.byStatus(status, page, 20)),
    [loadMarketPage],
  );

  const loadMarketsByCategory = useCallback(
    (category: MarketCategory, page = 0) => loadMarketPage(`category:${category}`, page, () => marketService.byCategory(category, page, 20)),
    [loadMarketPage],
  );

  const loadNextMarketQuery = useCallback(async (key: MarketQueryKey): Promise<void> => {
    const query = marketQueries[key];
    if (!query?.hasNext || query.state === "loading") return;
    const nextPage = query.page + 1;
    if (key === "all") {
      await loadAllMarkets(nextPage);
    } else if (key.startsWith("status:")) {
      await loadMarketsByStatus(key.slice("status:".length) as MarketStatus, nextPage);
    } else {
      await loadMarketsByCategory(key.slice("category:".length) as MarketCategory, nextPage);
    }
  }, [loadAllMarkets, loadMarketsByCategory, loadMarketsByStatus, marketQueries]);

  const loadMarket = useCallback(async (marketId: string): Promise<MarketResponse> => {
    const market = await marketService.get(marketId);
    setApiMarkets((current) => [market, ...current.filter((item) => item.id !== market.id)]);
    return market;
  }, []);

  const pricesInFlight = useRef(new Set<string>());
  const loadMarketPrices = useCallback(async (market: MarketResponse, outcomes = market.outcomes): Promise<void> => {
    const missing = outcomes.filter((outcome) =>
      apiPrices[market.id]?.[outcome.id] === undefined && !pricesInFlight.current.has(outcome.id));
    if (missing.length === 0) return;
    missing.forEach((outcome) => pricesInFlight.current.add(outcome.id));

    setMarketPriceStates((current) => ({ ...current, [market.id]: { state: "loading", error: null } }));
    const loaded: Record<string, number> = {};
    try {
      for (let index = 0; index < missing.length; index += 4) {
        const chunk = missing.slice(index, index + 4);
        const values = await Promise.all(chunk.map(async (outcome) => ({
          outcomeId: outcome.id,
          price: await marketService.price(market.id, outcome.id),
        })));
        values.forEach(({ outcomeId, price }) => { loaded[outcomeId] = price; });
      }
      setApiPrices((current) => ({
        ...current,
        [market.id]: { ...current[market.id], ...loaded },
      }));
      setMarketPriceStates((current) => ({ ...current, [market.id]: { state: "ready", error: null } }));
    } catch (error) {
      const message = apiErrorMessage(error);
      setMarketPriceStates((current) => ({ ...current, [market.id]: { state: "error", error: message } }));
      throw error;
    } finally {
      missing.forEach((outcome) => pricesInFlight.current.delete(outcome.id));
    }
  }, [apiPrices]);

  /** Re-fetch every price for a market; loadMarketPrices only fills in missing ones. */
  const refreshMarketPrices = useCallback(async (market: MarketResponse): Promise<void> => {
    const prices = await Promise.all(market.outcomes.map(async (outcome) =>
      [outcome.id, await marketService.price(market.id, outcome.id)] as const));
    setApiPrices((current) => ({ ...current, [market.id]: Object.fromEntries(prices) }));
  }, []);

  const loadQuote = useCallback(
    (marketId: string, outcomeId: string, quantity: number) =>
      marketService.quote(marketId, outcomeId, quantity),
    [],
  );

  const loadMarketTrades = useCallback(async (marketId: string, page = 0): Promise<TradeResponse[]> => {
    setTradePages((current) => ({
      ...current,
      [marketId]: { ...(current[marketId] ?? EMPTY_PAGE), state: "loading", error: null },
    }));
    try {
      const result = await tradeService.byMarket(marketId, page, 100);
      setTradesByMarket((current) => ({
        ...current,
        [marketId]: mergePage(current[marketId] ?? [], result),
      }));
      setTradePages((current) => ({
        ...current,
        [marketId]: { page: result.page, size: result.size, totalElements: result.totalElements, hasNext: result.hasNext, state: "ready", error: null },
      }));
      return result.items;
    } catch (error) {
      const message = apiErrorMessage(error);
      setTradePages((current) => ({
        ...current,
        [marketId]: { ...(current[marketId] ?? EMPTY_PAGE), state: "error", error: message },
      }));
      throw error;
    }
  }, []);

  /**
   * Loads every market and its newest trades. Trades are only served per market,
   * so both the all-markets history and the trending order are built from these.
   * Reuses a recent load unless forced; markets that failed are always retried.
   */
  const tradeFeed = useRef<{ run: Promise<void> | null; at: number; loaded: Set<string> }>({ run: null, at: 0, loaded: new Set() });
  const loadTradeFeed = useCallback((force = false): Promise<void> => {
    const feedRef = tradeFeed.current;
    if (feedRef.run) return feedRef.run;
    if (force || Date.now() - feedRef.at > TRADE_FEED_MAX_AGE_MS) feedRef.loaded = new Set();

    const load = async () => {
      setTradeFeedState("loading");
      let failed = false;
      try {
        const found: MarketResponse[] = [];
        for (let page = 0; ; page += 1) {
          const items = await loadAllMarkets(page);
          found.push(...items);
          if (items.length < 100) break;
        }
        const queue = found.filter((market) => market.status !== "UPCOMING" && !feedRef.loaded.has(market.id));
        const worker = async () => {
          for (let market = queue.shift(); market; market = queue.shift()) {
            try {
              await loadMarketTrades(market.id, 0);
              feedRef.loaded.add(market.id);
            } catch (error) {
              failed = true;
              // Signed out or over the request limit: the rest would fail too.
              if (error instanceof ApiError && (error.status === 401 || error.status === 429)) queue.length = 0;
            }
          }
        };
        await Promise.all(Array.from({ length: 6 }, worker));
        feedRef.at = Date.now();
      } catch {
        failed = true;
      }
      setTradeFeedState(failed ? "error" : "ready");
    };
    feedRef.run = load().finally(() => { feedRef.run = null; });
    return feedRef.run;
  }, [loadAllMarkets, loadMarketTrades]);

  const loadNews = useCallback(async (category: MarketCategory): Promise<NewsArticle[]> => {
    setNewsStates((current) => ({ ...current, [category]: "loading" }));
    try {
      const response = await newsService.byCategory(category);
      setNewsByCategory((current) => ({ ...current, [category]: response.articles }));
      setNewsStates((current) => ({ ...current, [category]: "ready" }));
      return response.articles;
    } catch (error) {
      setNewsStates((current) => ({ ...current, [category]: "error" }));
      throw error;
    }
  }, []);

  const loadNextPositions = useCallback(async (): Promise<void> => {
    if (!positionsPage.hasNext || positionsPage.state === "loading") return;
    const result = await portfolioService.mine(positionsPage.page + 1, positionsPage.size);
    setApiPositions((current) => mergePage(current, result));
    setPositionsPage({ page: result.page, size: result.size, totalElements: result.totalElements, hasNext: result.hasNext, state: "ready", error: null });
  }, [positionsPage]);

  const loadNextTransactions = useCallback(async (): Promise<void> => {
    if (!transactionsPage.hasNext || transactionsPage.state === "loading") return;
    const result = await walletService.transactions(requireUserId(), transactionsPage.page + 1, transactionsPage.size);
    setApiTransactions((current) => mergePage(current, { ...result, totalPages: 0 }));
    setTransactionsPage({ page: result.page, size: result.size, totalElements: result.totalElements, hasNext: result.hasNext, state: "ready", error: null });
  }, [requireUserId, transactionsPage]);

  const loadNextFundRequests = useCallback(async (): Promise<void> => {
    if (!fundRequestsPage.hasNext || fundRequestsPage.state === "loading") return;
    const result = await walletService.fundRequests(requireUserId(), fundRequestsPage.page + 1, fundRequestsPage.size);
    setFundRequests((current) => mergePage(current, result));
    setFundRequestsPage({ page: result.page, size: result.size, totalElements: result.totalElements, hasNext: result.hasNext, state: "ready", error: null });
  }, [fundRequestsPage, requireUserId]);

  const submitTrade = useCallback(async (request: TradeRequest, key: string): Promise<TradeResponse> => {
    const response = request.side === "BUY"
      ? await tradeService.buy(request, key)
      : await tradeService.sell(request, key);
    // The order has filled by now, so a failed refresh must not be reported as a failed trade.
    await Promise.allSettled([
      refreshAccountData(),
      loadMarketTrades(request.marketId, 0),
      loadMarket(request.marketId).then(refreshMarketPrices),
    ]);
    return response;
  }, [loadMarket, refreshMarketPrices, loadMarketTrades, refreshAccountData]);

  const submitWithdrawal = useCallback(async (body: WithdrawRequest, key: string): Promise<TransactionResponse> => {
    const response = await walletService.withdraw(requireUserId(), body, key);
    await refreshAccountData();
    return response;
  }, [refreshAccountData, requireUserId]);

  const submitTransfer = useCallback(async (toUserId: number, body: WithdrawRequest, key: string) => {
    const response = await walletService.transfer(requireUserId(), toUserId, body, key);
    await refreshAccountData();
    return response;
  }, [refreshAccountData, requireUserId]);

  const submitFundRequest = useCallback(async (body: FundRequestCreateRequest, key: string): Promise<FundRequestResponse> => {
    const response = await walletService.createFundRequest(requireUserId(), body, key);
    await refreshAccountData();
    return response;
  }, [refreshAccountData, requireUserId]);

  const openSheet = useCallback((mid: string, oi: number, side: Side) => {
    if (!fixtureDataEnabled) { flash("Real trading is not configured yet"); return; }
    const m = marketById(mid);
    if (!m) return;
    if (m.up) { flash("Trading opens " + dstr(m.up - 36)); return; }
    setSheet({ mid, oi, side });
  }, [fixtureDataEnabled, flash, marketById]);

  const toggleWatch = useCallback((id: string) => {
    const on = watch.includes(id);
    setWatch(on ? watch.filter((x) => x !== id) : [...watch, id]);
    flash(on ? "Removed from session watchlist" : "Saved to session watchlist");
  }, [watch, flash]);

  const confirmTrade = useCallback((sh: Sheet, calc: Fill) => {
    if (!fixtureDataEnabled || !user) return;
    if (sh.side === "BUY") {
      setBal((b) => b - calc.cost);
      setPos((prev) => {
        const next = prev.map((x) => ({ ...x }));
        const t = next.find((x) => x.mid === sh.mid && x.oi === sh.oi);
        if (t) { t.avg = Math.round((t.avg * t.qty + calc.cost) / (t.qty + calc.shares)); t.qty += calc.shares; }
        else next.push({ mid: sh.mid, oi: sh.oi, qty: calc.shares, avg: calc.price });
        return next;
      });
    } else {
      setBal((b) => b + calc.cost);
      setPos((prev) => prev.map((x) => (x.mid === sh.mid && x.oi === sh.oi ? { ...x, qty: x.qty - calc.shares } : x)).filter((x) => x.qty > 0));
    }
    const tr: Trade = { id: "me" + Date.now(), user: user.name + " (you)", mid: sh.mid, oi: sh.oi, side: sh.side, qty: calc.shares, price: calc.price, at: Date.now() };
    setFeed((f) => [tr, ...f].slice(0, 40));
  }, [fixtureDataEnabled, user]);

  const submitRequest = useCallback((amt: number, reason: string) => {
    if (!fixtureDataEnabled) return;
    setReqs((rs) => [{ id: Date.now(), amt, reason, status: "PENDING", date: "Today" }, ...rs]);
  }, [fixtureDataEnabled]);

  const signOut = useCallback(async (): Promise<void> => {
    try {
      await logout();
    } finally {
      storeSession(null);
      setSessionState("ready");
      setApiMarkets([]);
      setApiPrices({});
      setApiPositions([]);
      setPositionsSummary(null);
      setTradeFeedState("idle");
      tradeFeed.current.loaded = new Set();
      tradeFeed.current.at = 0;
      setWallet(null);
      setApiTransactions([]);
      setFundRequests([]);
      setMyRank(null);
      setLeaderboardEntries([]);
      setUserAwards([]);
      setTradesByMarket({});
      setNewsByCategory({});
      setMarketQueries({});
      setMarketPriceStates({});
      setRankState({ state: "idle", error: null });
      setLeaderboardPage({ ...EMPTY_PAGE, size: 50 });
      setUserAwardsPage(EMPTY_PAGE);
      setLoadError(null);
      setSheet(null);
      setApiSheet(null);
    }
  }, [storeSession]);

  const posValue = pos.reduce((a, x) => a + x.qty * (px[x.mid]?.[x.oi] ?? 0), 0);
  const posCost = pos.reduce((a, x) => a + x.qty * x.avg, 0);

  return {
    fixtureDataEnabled, realDataUnavailable: !fixtureDataEnabled,
    markets, categories, user, resolved, transactions, news, comments, leaderboardUsers, fundingReasons, ranks, marketById,
    theme, c, setTheme, px, feed, bal, pos, watch, reqs, notifs, setNotifs, prefs, setPrefs, limit, setLimit,
    tourNotify, setTourNotify, interests, setInterests, myComments, setMyComments, sheet, setSheet, toast, flash,
    openSheet, toggleWatch, confirmTrade, submitRequest, signOut,
    session, sessionState, restoreSession, refreshAccountData,
    apiMarkets, apiPrices, apiPositions, positionsSummary, wallet, apiTransactions, fundRequests,
    myRank, rankState, leaderboardEntries, leaderboardPage, userAwards, userAwardsPage,
    marketQueries, marketPriceStates,
    tradesByMarket, newsByCategory, marketsPage, positionsPage, transactionsPage,
    fundRequestsPage, tradePages, newsStates, loadError,
    loadAllMarkets, loadMarketsByStatus, loadMarketsByCategory, loadNextMarketQuery, loadMarket,
    loadMarketPrices, loadQuote, loadMarketTrades, tradeFeedState, loadTradeFeed, loadNews,
    loadNextPositions, loadNextTransactions, loadNextFundRequests,
    loadMyRank, loadLeaderboard, loadNextLeaderboard, loadUserAwards, loadNextUserAwards,
    submitTrade, submitWithdrawal, submitTransfer, submitFundRequest,
    apiSheet, setApiSheet,
    posValue, pl: posValue - posCost, total: bal + posValue, unread: notifs.filter((n) => n.unread).length,
  };
}

export type Store = ReturnType<typeof useStoreValue>;
const Ctx = createContext<Store | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const value = useStoreValue();
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore must be used inside AppStoreProvider");
  return v;
}

export const useColors = () => useStore().c;

// Memoised palette-aware StyleSheet factory.
export function useStyles<T>(factory: (c: Palette) => T): T {
  const c = useColors();
  return useMemo(() => factory(c), [c, factory]);
}
