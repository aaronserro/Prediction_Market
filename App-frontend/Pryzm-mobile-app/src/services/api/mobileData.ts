import type {
  ApiPage,
  FundRequestResponse,
  MarketCategory,
  MarketResponse,
  NewsArticle,
  PositionResponse,
  TransactionResponse,
} from "../../types/api";

export type OutcomePriceMap = Record<string, number>;
export type MarketPriceMap = Record<string, OutcomePriceMap>;

export type MarketView = {
  id: string;
  title: string;
  description: string | null;
  category: MarketCategory;
  categoryLabel: string;
  status: MarketResponse["status"];
  startDate: string;
  endDate: string;
  resolutionSource: string;
  winningOutcomeId: string | null;
  outcomes: {
    id: string;
    label: string;
    price: number | null;
  }[];
};

export function categoryLabel(category: MarketCategory): string {
  return category.charAt(0) + category.slice(1).toLowerCase();
}

export function formatPzc(cents: number): string {
  return (cents / 100).toLocaleString("en-CA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function pzcInputToCents(value: string): number | null {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;

  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const cents = Math.round(amount * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

export function formatApiDate(value: string | null): string {
  if (!value) return "Unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-CA", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function entityKey(value: unknown, index: number): string {
  if (!value || typeof value !== "object") return `${typeof value}:${String(value)}:${index}`;
  const entity = value as Record<string, unknown>;
  if (entity.id !== undefined) return `id:${String(entity.id)}`;
  if (entity.transactionId !== undefined) return `transaction:${String(entity.transactionId)}`;
  if (entity.marketId !== undefined && entity.outcomeId !== undefined) {
    return `position:${String(entity.marketId)}:${String(entity.outcomeId)}`;
  }
  if (entity.position !== undefined && entity.userId !== undefined) {
    return `rank:${String(entity.position)}:${String(entity.userId)}`;
  }
  if (entity.marketId !== undefined && entity.userId !== undefined) {
    return `rank-award:${String(entity.marketId)}:${String(entity.userId)}`;
  }
  return `json:${JSON.stringify(value)}`;
}

export function mergePage<T>(current: T[], page: ApiPage<T>): T[] {
  if (page.page === 0) return page.items;

  const merged = [...current, ...page.items];
  const seen = new Set<string>();
  return merged.filter((item, index) => {
    const key = entityKey(item, index);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function positionValue(position: PositionResponse) {
  return {
    costBasis: formatPzc(position.costBasisCents),
    averagePrice: formatPzc(position.avgBuyPriceCents),
    currentPrice: formatPzc(position.currentPriceCents),
    marketValue: formatPzc(position.marketValueCents),
    unrealizedPnl: formatPzc(position.unrealizedPnlCents),
    realizedPnl: formatPzc(position.realizedPnlCents),
  };
}

export function transactionLabel(transaction: TransactionResponse) {
  const normalizedType = transaction.type.replaceAll("_", " ").toLowerCase();
  return {
    title: normalizedType.charAt(0).toUpperCase() + normalizedType.slice(1),
    amount: formatPzc(transaction.amountCents),
    balanceAfter: formatPzc(transaction.balanceAfterCents),
    date: formatApiDate(transaction.createdAt),
    status: transaction.status,
  };
}

export function fundRequestLabel(request: FundRequestResponse) {
  return {
    amount: formatPzc(request.amountCents),
    createdAt: formatApiDate(request.createdAt),
    processedAt: formatApiDate(request.processedAt),
    reason: request.reason,
    status: request.status,
  };
}

export function newsArticleView(article: NewsArticle) {
  let url: string | null = null;
  try {
    const parsed = new URL(article.url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") url = parsed.toString();
  } catch {
    url = null;
  }

  return {
    title: article.title,
    description: article.description,
    source: article.source.name,
    imageUrl: article.urlToImage,
    publishedAt: formatApiDate(article.publishedAt),
    url,
  };
}

export function marketView(
  market: MarketResponse,
  prices: OutcomePriceMap | undefined,
): MarketView {
  return {
    id: market.id,
    title: market.title,
    description: market.description,
    category: market.category,
    categoryLabel: categoryLabel(market.category),
    status: market.status,
    startDate: market.startDate,
    endDate: market.endDate,
    resolutionSource: market.resolutionSource,
    winningOutcomeId: market.winningOutcomeId,
    outcomes: market.outcomes.map((outcome) => ({
      id: outcome.id,
      label: outcome.label,
      price: prices?.[outcome.id] ?? null,
    })),
  };
}
