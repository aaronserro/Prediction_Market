export type ApiPage<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
};

export type ApiErrorBody = {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  code: string;
};

export type MeResponse = {
  userId: number | null;
  username: string | null;
  roles: string[];
  email?: string | null;
  emailVerified?: boolean;
};

export type AuthResponse = {
  username: string;
  tokenType?: "Bearer";
  accessToken?: string;
  expiresIn?: number;
};

export type LoginRequest = {
  username: string;
  password: string;
  mfaCode?: string;
};

export type MarketCategory =
  | "SPORTS"
  | "POLITICS"
  | "FINANCE"
  | "ENTERTAINMENT"
  | "TECHNOLOGY"
  | "OTHER";

export type MarketStatus = "UPCOMING" | "ACTIVE" | "CLOSED" | "RESOLVED";

export type OutcomeResponse = {
  id: string;
  label: string;
};

export type MarketResponse = {
  id: string;
  title: string;
  description: string | null;
  category: MarketCategory;
  outcomes: OutcomeResponse[];
  startDate: string;
  endDate: string;
  resolutionSource: string;
  status: MarketStatus;
  createdAt: string | null;
  winningOutcomeId: string | null;
};

export type MarketQuery = {
  page?: number;
  size?: number;
  status?: MarketStatus;
  category?: MarketCategory;
};

export type MarketCreateRequest = {
  title: string;
  description?: string;
  category: MarketCategory;
  outcomes: string[];
  startDate: string;
  endDate: string;
  resolutionSource: string;
};

export type UpdateMarketRequest = {
  title?: string;
  description?: string;
  category?: MarketCategory;
  status?: MarketStatus;
  endDate?: string;
  resolutionSource?: string;
};

export type TradeSide = "BUY" | "SELL";

export type TradeRequest = {
  marketId: string;
  outcomeId: string;
  quantity: number;
  side: TradeSide;
};

export type TradeResponse = {
  id: number;
  marketId: string;
  marketTitle: string;
  outcomeId: string;
  outcomeName: string;
  user: string;
  quantity: number;
  pricePerShare: number;
  totalAmount: number;
  side: TradeSide;
  createdAt: string;
  walletBalanceAfterTrade: number;
};

export type PositionResponse = {
  marketId: string;
  outcomeId: string;
  outcomeName: string;
  marketTitle: string;
  quantity: number;
  costBasisCents: number;
  avgBuyPriceCents: number;
  currentPriceCents: number;
  marketValueCents: number;
  unrealizedPnlCents: number;
  realizedPnlCents: number;
};

export type PositionSummaryResponse = {
  walletBalanceCents: number;
  openCostBasisCents: number;
  openPositionValueCents: number;
  unrealizedPnlCents: number;
  realizedPnlCents: number;
  totalPnlCents: number;
  netWorthCents: number;
};

/** The summary covers every position, not just the ones on this page. */
export type PositionPageResponse = ApiPage<PositionResponse> & { summary: PositionSummaryResponse };

export type WalletResponse = {
  walletId: number;
  balanceCents: number;
  updatedAt: string;
};

export type TransactionResponse = {
  transactionId: number;
  walletId: number;
  type: string;
  amountCents: number;
  status: string;
  idempotencyKey: string;
  refId: string | null;
  balanceAfterCents: number;
  createdAt: string;
};

export type TransactionPage = {
  items: TransactionResponse[];
  page: number;
  size: number;
  totalElements: number;
  hasNext: boolean;
};

export type WithdrawRequest = {
  amountCents: number;
  refId?: string;
};

export type WalletMutationRequest = WithdrawRequest;

export type TransferMutationRequest = WalletMutationRequest & {
  toUserId: number;
};

export type DepositRequest = WithdrawRequest;

export type TransferRequest = {
  fromWalletId?: number;
  toWalletId?: number;
  amountCents: number;
  refId?: string;
};

export type TransferPartyResponse = {
  userId: number;
  transactionId: string;
  balanceAfterCents: number;
};

export type TransferResponse = {
  transferId: string;
  from: TransferPartyResponse;
  to: TransferPartyResponse;
  amountCents: number;
  idempotencyKey: string;
  refId: string | null;
  createdAt: string;
};

export type FundRequestStatus = "PENDING" | "APPROVED" | "REJECTED";

export type FundRequestCreateRequest = {
  amountCents: number;
  reason: string;
};

export type FundRequestResponse = {
  id: number;
  walletId: number;
  userId: number;
  username: string;
  amountCents: number;
  reason: string;
  status: FundRequestStatus;
  createdAt: string;
  processedAt: string | null;
};

export type UserRole = "ROLE_USER" | "ROLE_ADMIN";

export type UserCreateRequest = {
  username: string;
  password: string;
  email: string;
  roles?: UserRole[];
  mfaCode?: string;
};

export type UserResponse = {
  id: number;
  username: string;
  email: string;
  roles: UserRole[];
  accountEnabled: boolean;
  deactivatedAt: string | null;
};

export type NewsSource = {
  name: string;
};

export type NewsArticle = {
  title: string;
  description: string | null;
  url: string;
  urlToImage: string | null;
  publishedAt: string;
  source: NewsSource;
};

export type NewsResponse = {
  status: string;
  totalResults: number;
  articles: NewsArticle[];
};

export type PageLoadState = "idle" | "loading" | "ready" | "error";

export type RankResponse = {
  userId: number;
  username: string;
  overallPoints: number;
  resolvedMarketsCount: number;
  updatedAt: string | null;
};

export type LeaderboardEntryResponse = {
  position: number;
  userId: number;
  username: string;
  overallPoints: number;
  resolvedMarketsCount: number;
};

export type MarketAwardResponse = {
  marketId: string;
  marketTitle: string;
  userId: number;
  username: string;
  points: number;
  rawLogScore: number;
  formulaVersion: string;
  createdAt: string;
};
