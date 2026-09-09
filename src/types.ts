export interface CardTarget {
  id: string;
  name: string;
  setName?: string;
  set?: string;
  conditionKeywords: string[];
  condition?: string;
  excludedKeywords: string[];
  maxPrice: number;
  max_price?: number;
  minSellerFeedbackPercent: number;
  minSellerFeedbackCount: number;
  minMarketDiscountPercent?: number;
  enabled: boolean;
  createdAt?: string;
  created_at?: string;
  updatedAt?: string;
}

export interface ContainerHealthResponse {
  status: 'healthy' | 'online' | 'paused' | 'error' | string;
  uptimeSeconds: number;
  uptimeFormatted: string;
  memoryMb: {
    rss: number;
    vms?: number;
    totalSystemMb?: number;
    usagePercent?: number;
  };
  runnerStatus: 'running' | 'paused' | 'stopped' | 'killswitch' | 'error';
  timestamp: string;
  version?: string;
  pythonVersion?: string;
  host?: string;
}

export interface BotStatsResponse {
  totalPurchases: number;
  totalSpent: number;
  dailySpendingCap: number;
  remainingBudget: number;
  budgetUtilizationPercent: number;
  lastScanTime: string | null;
  isPaused: boolean;
  activeTargetsCount: number;
}

export interface PurchaseItem {
  id: number | string;
  timestamp: string;
  card_name: string;
  price_paid: number;
  seller_rating: number | string;
  status: 'SUCCESS' | 'SIMULATED' | 'FAILED' | 'SKIPPED_BUDGET' | 'SKIPPED_COOLDOWN' | 'SKIPPED_MAX_PURCHASES' | string;
  listing_url?: string;
  title?: string;
}

export interface RemoteConnectionConfig {
  apiUrl: string;
  apiKey: string;
}

export interface BotStatusResponse {
  status: 'ONLINE' | 'PAUSED' | 'IN_CHECKOUT' | 'KILLSWITCH_ENGAGED' | 'RATE_LIMITED' | 'STOPPED' | 'DISCONNECTED';
  uptimeSeconds: number;
  dailySpent: number;
  dailyBudgetCap: number;
  dailyPurchases: number;
  maxDailyPurchases: number;
  budgetUtilizationPercent: number;
  activeTargetsCount: number;
  lastPurchaseTime: string | null;
  cooldownActive: boolean;
  cooldownRemainingSeconds: number;
  enableAutoBuy: boolean;
  buyDryRun: boolean;
  searchQuery: string;
  killswitchEngaged: boolean;
  wsClientsCount: number;
}

export interface TelemetryEvent {
  id: number;
  eventType: string;
  stage: 'POLLER' | 'DEDUPLICATION' | 'EVALUATION' | 'ARBITRAGE' | 'TIER_1_ALERT' | 'TIER_2_BUY';
  status: 'info' | 'success' | 'warning' | 'error';
  message: string;
  data?: Record<string, any>;
  timestamp: string;
}

export interface PurchaseRecord {
  id: number;
  listingId: string;
  title: string;
  price: number;
  shipping: number;
  totalPrice: number;
  sellerName: string;
  platform: string;
  targetName: string;
  marketPrice?: number | null;
  discountPercent?: number | null;
  status: 'SUCCESS' | 'SIMULATED' | 'FAILED' | 'SKIPPED_BUDGET_CAP' | 'SKIPPED_COOLDOWN' | 'SKIPPED_MAX_PURCHASES';
  orderId?: string | null;
  screenshotPath?: string | null;
  errorMessage?: string | null;
  createdAt: string;
}

export interface ArbitrageEvaluation {
  marketPrice: number;
  totalPrice: number;
  discountPercent: number;
  profitMarginUsd: number;
  isBelowMarket: boolean;
  arbitrageRating: 'STRONG_SNIPE' | 'GOOD_DEAL' | 'FAIR_MARKET' | 'OVERPRICED';
  thresholdRequired: number;
}

export interface BotConfig {
  searchQuery: string;
  pollIntervalMin: number;
  pollIntervalMax: number;
  requestTimeout: number;
  maxRetries: number;
  enableAutoBuy: boolean;
  buyDryRun: boolean;
  maxDailyPurchases: number;
  totalBudgetCapUsd: number;
  discordWebhookUrl: string;
  telegramBotToken: string;
  telegramChatId: string;
  browserUserDataDir: string;
  headlessBrowser: boolean;
  browserSlowMo: number;
  proxyServer: string;
  sqliteDbPath: string;
  logLevel: string;
  cooldownSeconds?: number;
  targets: CardTarget[];
}

export interface ScrapedListing {
  id: string;
  platform: 'ebay' | 'tcgplayer';
  title: string;
  price: number;
  shipping: number;
  totalPrice: number;
  sellerName: string;
  sellerFeedbackPercent: number;
  sellerFeedbackCount: number;
  url: string;
  imageUrl: string;
  conditionText: string;
  timestamp: string;
  marketPrice?: number;
  discountPercent?: number;
}

export interface SimulationStep {
  id: number;
  timestamp: string;
  stage: 'POLLER' | 'DEDUPLICATION' | 'EVALUATION' | 'TIER_1_ALERT' | 'TIER_2_PLAYWRIGHT';
  status: 'info' | 'success' | 'warning' | 'error';
  message: string;
  metadata?: Record<string, any>;
}

export interface BotSourceFile {
  name: string;
  path: string;
  language: 'python' | 'dockerfile' | 'yaml' | 'markdown' | 'plaintext' | 'shell';
  description: string;
  content: string;
}
