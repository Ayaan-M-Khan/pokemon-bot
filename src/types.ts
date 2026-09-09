export interface CardTarget {
  id: string;
  name: string;
  setName?: string;
  conditionKeywords: string[];
  excludedKeywords: string[];
  maxPrice: number;
  minSellerFeedbackPercent: number;
  minSellerFeedbackCount: number;
  enabled: boolean;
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
