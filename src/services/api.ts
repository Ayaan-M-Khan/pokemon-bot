/**
 * PokeBot REST API Client
 * Connects to the FastAPI backend running in Docker on OCI or local VPS.
 * Injects X-API-Key header on all authenticated endpoints.
 * Provides resilient fallback for standalone browser preview.
 */

import {
  BotStatusResponse,
  CardTarget,
  PurchaseRecord,
  ArbitrageEvaluation,
  ContainerHealthResponse,
  BotStatsResponse,
  PurchaseItem,
  RemoteConnectionConfig
} from '../types';

const STORAGE_KEY_API_URL = 'pokebot_remote_api_url';
const STORAGE_KEY_API_KEY = 'pokebot_remote_api_key';

const DEFAULT_URL = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:8000';
const DEFAULT_KEY = (import.meta as any).env?.VITE_BOT_API_KEY || 'pokebot_secret_key_change_me';

// In-memory mock fallback state
let mockStatus: BotStatusResponse = {
  status: 'ONLINE',
  uptimeSeconds: 7420,
  dailySpent: 168.50,
  dailyBudgetCap: 400.00,
  dailyPurchases: 1,
  maxDailyPurchases: 3,
  budgetUtilizationPercent: 42.1,
  activeTargetsCount: 3,
  lastPurchaseTime: new Date(Date.now() - 42 * 60 * 1000).toISOString(),
  cooldownActive: false,
  cooldownRemainingSeconds: 0,
  enableAutoBuy: true,
  buyDryRun: true,
  searchQuery: 'Pokemon Card Charizard Holo',
  killswitchEngaged: false,
  wsClientsCount: 1,
};

let mockHealth: ContainerHealthResponse = {
  status: 'healthy',
  uptimeSeconds: 7420,
  uptimeFormatted: '2h 3m 40s',
  memoryMb: {
    rss: 214.5,
    vms: 512.0,
    totalSystemMb: 1024.0,
    usagePercent: 20.9,
  },
  runnerStatus: 'running',
  timestamp: new Date().toISOString(),
  version: '2.1.0',
  pythonVersion: '3.11.9',
  host: 'oci-ampere-a1-container',
};

let mockStats: BotStatsResponse = {
  totalPurchases: 4,
  totalSpent: 624.50,
  dailySpendingCap: 400.00,
  remainingBudget: 231.50,
  budgetUtilizationPercent: 42.1,
  lastScanTime: new Date(Date.now() - 14 * 1000).toISOString(),
  isPaused: false,
  activeTargetsCount: 3,
};

let mockTargets: CardTarget[] = [
  {
    id: 'target-charizard-base',
    name: 'Charizard',
    set: 'Base Set',
    setName: 'Base Set',
    condition: 'NM',
    conditionKeywords: ['NM', 'Near Mint', 'PSA', 'Mint', 'PSA 8', 'PSA 9', 'PSA 10'],
    excludedKeywords: ['proxy', 'digital', 'damaged', 'replica', 'custom', 'reprint'],
    max_price: 175.0,
    maxPrice: 175.0,
    minSellerFeedbackPercent: 98.0,
    minSellerFeedbackCount: 30,
    minMarketDiscountPercent: 15.0,
    enabled: true,
    created_at: new Date(Date.now() - 86400000).toISOString(),
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'target-umbreon-vmax',
    name: 'Umbreon VMAX',
    set: 'Evolving Skies',
    setName: 'Evolving Skies',
    condition: 'Pack Fresh',
    conditionKeywords: ['NM', 'Near Mint', 'Pack Fresh', 'PSA 9', 'PSA 10', 'Alt Art'],
    excludedKeywords: ['oversized', 'jumbo', 'digital', 'fake'],
    max_price: 450.0,
    maxPrice: 450.0,
    minSellerFeedbackPercent: 99.0,
    minSellerFeedbackCount: 50,
    minMarketDiscountPercent: 12.0,
    enabled: true,
    created_at: new Date(Date.now() - 43200000).toISOString(),
    createdAt: new Date(Date.now() - 43200000).toISOString(),
  },
  {
    id: 'target-gengar-vmax',
    name: 'Gengar VMAX',
    set: 'Fusion Strike',
    setName: 'Fusion Strike',
    condition: 'NM',
    conditionKeywords: ['NM', 'Near Mint', 'Alt Art'],
    excludedKeywords: ['damaged', 'proxy', 'code'],
    max_price: 220.0,
    maxPrice: 220.0,
    minSellerFeedbackPercent: 98.5,
    minSellerFeedbackCount: 25,
    minMarketDiscountPercent: 15.0,
    enabled: true,
    created_at: new Date(Date.now() - 21600000).toISOString(),
    createdAt: new Date(Date.now() - 21600000).toISOString(),
  },
];

let mockPurchases: PurchaseItem[] = [
  {
    id: 1,
    timestamp: new Date(Date.now() - 42 * 60 * 1000).toISOString(),
    card_name: 'Charizard 4/102 Holo Base Set Rare Pokemon Card NM / Mint Authentic',
    price_paid: 168.50,
    seller_rating: 99.8,
    status: 'SIMULATED',
    listing_url: 'https://www.ebay.com/itm/295847291847',
    title: 'Charizard 4/102 Holo Base Set Rare Pokemon Card NM / Mint Authentic',
  },
  {
    id: 2,
    timestamp: new Date(Date.now() - 130 * 60 * 1000).toISOString(),
    card_name: 'Pokemon Umbreon VMAX Secret Rare Alt Art Evolving Skies 215/203',
    price_paid: 495.00,
    seller_rating: 98.2,
    status: 'SKIPPED_BUDGET',
    listing_url: 'https://www.ebay.com/itm/381928471920',
    title: 'Pokemon Umbreon VMAX Secret Rare Alt Art Evolving Skies 215/203',
  },
  {
    id: 3,
    timestamp: new Date(Date.now() - 240 * 60 * 1000).toISOString(),
    card_name: 'Gengar VMAX Alternate Art Secret Fusion Strike 271/264 NM',
    price_paid: 195.00,
    seller_rating: 100.0,
    status: 'SUCCESS',
    listing_url: 'https://www.ebay.com/itm/195829104821',
    title: 'Gengar VMAX Alternate Art Secret Fusion Strike 271/264 NM',
  }
];

class BotApiClient {
  private apiUrl: string;
  private apiKey: string;
  private isConnectedToLive = false;
  private lastError: string | null = null;

  constructor() {
    this.apiUrl = this.loadStoredUrl();
    this.apiKey = this.loadStoredKey();
  }

  private loadStoredUrl(): string {
    try {
      return localStorage.getItem(STORAGE_KEY_API_URL) || DEFAULT_URL;
    } catch {
      return DEFAULT_URL;
    }
  }

  private loadStoredKey(): string {
    try {
      return localStorage.getItem(STORAGE_KEY_API_KEY) || DEFAULT_KEY;
    } catch {
      return DEFAULT_KEY;
    }
  }

  public getConnectionConfig(): RemoteConnectionConfig {
    return {
      apiUrl: this.apiUrl,
      apiKey: this.apiKey,
    };
  }

  public saveConnectionConfig(config: RemoteConnectionConfig): void {
    this.apiUrl = config.apiUrl.trim().replace(/\/+$/, '');
    this.apiKey = config.apiKey.trim();
    try {
      localStorage.setItem(STORAGE_KEY_API_URL, this.apiUrl);
      localStorage.setItem(STORAGE_KEY_API_KEY, this.apiKey);
    } catch (e) {
      console.warn('LocalStorage not available for saving bot connection config:', e);
    }
  }

  public getIsConnected(): boolean {
    return this.isConnectedToLive;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  private async fetchWithTimeout(endpoint: string, options: RequestInit = {}, timeoutMs = 3500): Promise<Response> {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    // Inject X-API-Key header if configured
    if (this.apiKey) {
      headers['X-API-Key'] = this.apiKey;
    }

    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${this.apiUrl}${cleanEndpoint}`;

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers,
      });
      clearTimeout(id);
      return response;
    } catch (err: any) {
      clearTimeout(id);
      throw err;
    }
  }

  // --- 1. Test Remote Connection ---

  async testConnection(url?: string, key?: string): Promise<{ success: boolean; message: string; latencyMs: number }> {
    const targetUrl = (url || this.apiUrl).replace(/\/+$/, '');
    const targetKey = key !== undefined ? key : this.apiKey;
    const start = performance.now();

    try {
      const res = await fetch(`${targetUrl}/api/health`, {
        headers: {
          'Content-Type': 'application/json',
          ...(targetKey ? { 'X-API-Key': targetKey } : {}),
        },
      });

      const latencyMs = Math.round(performance.now() - start);

      if (res.ok) {
        this.isConnectedToLive = true;
        this.lastError = null;
        return {
          success: true,
          message: `Connected successfully to OCI Compute container (${latencyMs}ms latency).`,
          latencyMs,
        };
      } else if (res.status === 401) {
        return {
          success: false,
          message: 'Server reachable but Authentication failed: Invalid or missing X-API-Key.',
          latencyMs,
        };
      } else {
        return {
          success: false,
          message: `Server returned HTTP status ${res.status}: ${res.statusText}`,
          latencyMs,
        };
      }
    } catch (err: any) {
      const latencyMs = Math.round(performance.now() - start);
      return {
        success: false,
        message: err.name === 'AbortError' ? 'Connection timed out.' : `Network error: ${err.message || 'Cannot reach host'}`,
        latencyMs,
      };
    }
  }

  // --- 2. Container Health & Memory Telemetry ---

  async getHealth(): Promise<{ data: ContainerHealthResponse; isLive: boolean }> {
    try {
      const res = await this.fetchWithTimeout('/api/health');
      if (res.ok) {
        const data: ContainerHealthResponse = await res.json();
        this.isConnectedToLive = true;
        this.lastError = null;
        return { data, isLive: true };
      } else if (res.status === 401) {
        this.lastError = 'X-API-Key authentication failed.';
      }
    } catch (err: any) {
      this.isConnectedToLive = false;
      this.lastError = err.message || 'Host unreachable';
    }
    return { data: mockHealth, isLive: false };
  }

  // --- 3. Live Bot Statistics & Budget ---

  async getStats(): Promise<{ data: BotStatsResponse; isLive: boolean }> {
    try {
      const res = await this.fetchWithTimeout('/api/stats');
      if (res.ok) {
        const raw = await res.json();
        this.isConnectedToLive = true;
        this.lastError = null;
        const stats: BotStatsResponse = {
          totalPurchases: raw.totalPurchases ?? raw.total_purchases ?? 0,
          totalSpent: raw.totalSpent ?? raw.total_spent ?? 0,
          dailySpendingCap: raw.dailySpendingCap ?? raw.daily_spending_cap ?? 300,
          remainingBudget: raw.remainingBudget ?? raw.remaining_budget ?? 0,
          budgetUtilizationPercent: raw.budgetUtilizationPercent ?? raw.budget_utilization_percent ?? 0,
          lastScanTime: raw.lastScanTime ?? raw.last_scan_time ?? null,
          isPaused: raw.isPaused ?? raw.is_paused ?? false,
          activeTargetsCount: raw.activeTargetsCount ?? raw.active_targets_count ?? 0,
        };
        return { data: stats, isLive: true };
      }
    } catch {
      this.isConnectedToLive = false;
    }
    return { data: mockStats, isLive: false };
  }

  // --- 4. Immediate Bot State Toggle ---

  async toggleBot(): Promise<{ status: string; isPaused: boolean; isLive: boolean; message: string }> {
    try {
      const res = await this.fetchWithTimeout('/api/bot/toggle', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        return {
          status: data.status,
          isPaused: data.is_paused ?? data.isPaused,
          isLive: true,
          message: data.message || `Bot state toggled to ${data.status}.`,
        };
      }
    } catch {}

    // Fallback simulation
    mockStats.isPaused = !mockStats.isPaused;
    mockHealth.runnerStatus = mockStats.isPaused ? 'paused' : 'running';
    mockStatus.status = mockStats.isPaused ? 'PAUSED' : 'ONLINE';
    return {
      status: mockStats.isPaused ? 'paused' : 'running',
      isPaused: mockStats.isPaused,
      isLive: false,
      message: `Bot state toggled to ${mockStats.isPaused ? 'paused' : 'running'} (simulated).`,
    };
  }

  // --- 5. Target Watchlist CRUD ---

  async getTargets(): Promise<{ data: CardTarget[]; isLive: boolean }> {
    try {
      const res = await this.fetchWithTimeout('/api/targets');
      if (res.ok) {
        const raw = await res.json();
        this.isConnectedToLive = true;
        const normalized: CardTarget[] = raw.map((t: any) => ({
          id: t.id,
          name: t.name,
          set: t.set || t.setName,
          setName: t.setName || t.set,
          condition: t.condition || (t.conditionKeywords?.[0] ?? 'NM'),
          conditionKeywords: t.conditionKeywords || (t.condition ? [t.condition] : ['NM']),
          excludedKeywords: t.excludedKeywords || [],
          max_price: t.max_price ?? t.maxPrice ?? 0,
          maxPrice: t.maxPrice ?? t.max_price ?? 0,
          minSellerFeedbackPercent: t.minSellerFeedbackPercent ?? 98.0,
          minSellerFeedbackCount: t.minSellerFeedbackCount ?? 25,
          minMarketDiscountPercent: t.minMarketDiscountPercent ?? 15.0,
          enabled: t.enabled ?? true,
          created_at: t.created_at || t.createdAt,
          createdAt: t.createdAt || t.created_at,
          updatedAt: t.updatedAt,
        }));
        return { data: normalized, isLive: true };
      }
    } catch {
      this.isConnectedToLive = false;
    }
    return { data: mockTargets, isLive: false };
  }

  async createTarget(target: Partial<CardTarget>): Promise<{ data: CardTarget; isLive: boolean }> {
    const payload = {
      name: target.name,
      set: target.set || target.setName,
      setName: target.setName || target.set,
      condition: target.condition || target.conditionKeywords?.[0] || 'NM',
      conditionKeywords: target.conditionKeywords || [target.condition || 'NM'],
      excludedKeywords: target.excludedKeywords || [],
      max_price: target.max_price ?? target.maxPrice,
      maxPrice: target.maxPrice ?? target.max_price,
      minSellerFeedbackPercent: target.minSellerFeedbackPercent ?? 98.0,
      minSellerFeedbackCount: target.minSellerFeedbackCount ?? 25,
      minMarketDiscountPercent: target.minMarketDiscountPercent ?? 15.0,
      enabled: target.enabled ?? true,
    };

    try {
      const res = await this.fetchWithTimeout('/api/targets', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const created = await res.json();
        return { data: created, isLive: true };
      }
    } catch {}

    // Mock fallback
    const newTarget: CardTarget = {
      id: `target-${Date.now()}`,
      name: target.name || 'Pokemon Card',
      set: target.set || target.setName || 'Modern',
      setName: target.setName || target.set || 'Modern',
      condition: target.condition || 'NM',
      conditionKeywords: target.conditionKeywords || ['NM'],
      excludedKeywords: target.excludedKeywords || [],
      max_price: target.max_price ?? target.maxPrice ?? 100,
      maxPrice: target.maxPrice ?? target.max_price ?? 100,
      minSellerFeedbackPercent: target.minSellerFeedbackPercent ?? 98.0,
      minSellerFeedbackCount: target.minSellerFeedbackCount ?? 25,
      minMarketDiscountPercent: target.minMarketDiscountPercent ?? 15.0,
      enabled: true,
      created_at: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    mockTargets = [newTarget, ...mockTargets];
    return { data: newTarget, isLive: false };
  }

  async updateTarget(targetId: string, updates: Partial<CardTarget>): Promise<{ data: CardTarget; isLive: boolean }> {
    const payload: Record<string, any> = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.set !== undefined) payload.set = updates.set;
    if (updates.setName !== undefined) payload.setName = updates.setName;
    if (updates.condition !== undefined) payload.condition = updates.condition;
    if (updates.conditionKeywords !== undefined) payload.conditionKeywords = updates.conditionKeywords;
    if (updates.excludedKeywords !== undefined) payload.excludedKeywords = updates.excludedKeywords;
    if (updates.max_price !== undefined) payload.max_price = updates.max_price;
    if (updates.maxPrice !== undefined) payload.maxPrice = updates.maxPrice;
    if (updates.enabled !== undefined) payload.enabled = updates.enabled;

    try {
      const res = await this.fetchWithTimeout(`/api/targets/${targetId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        return { data, isLive: true };
      }
    } catch {}

    // Mock update
    mockTargets = mockTargets.map((t) => {
      if (t.id === targetId) {
        return {
          ...t,
          ...updates,
          max_price: updates.max_price ?? updates.maxPrice ?? t.max_price ?? t.maxPrice,
          maxPrice: updates.maxPrice ?? updates.max_price ?? t.maxPrice,
        };
      }
      return t;
    });
    const updated = mockTargets.find((t) => t.id === targetId) || mockTargets[0];
    return { data: updated, isLive: false };
  }

  async deleteTarget(targetId: string): Promise<{ success: boolean; isLive: boolean }> {
    try {
      const res = await this.fetchWithTimeout(`/api/targets/${targetId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        return { success: true, isLive: true };
      }
    } catch {}

    mockTargets = mockTargets.filter((t) => t.id !== targetId);
    return { success: true, isLive: false };
  }

  // --- 6. Purchases & History ---

  async getPurchases(limit = 50): Promise<{ data: PurchaseItem[]; isLive: boolean }> {
    try {
      const res = await this.fetchWithTimeout(`/api/purchases?limit=${limit}`);
      if (res.ok) {
        const raw = await res.json();
        this.isConnectedToLive = true;
        const normalized: PurchaseItem[] = raw.map((p: any) => ({
          id: p.id,
          timestamp: p.timestamp || p.createdAt,
          card_name: p.card_name || p.title || p.cardName || 'Pokemon Card',
          price_paid: p.price_paid ?? p.total_price ?? p.price ?? 0,
          seller_rating: p.seller_rating ?? p.sellerFeedbackPercent ?? 99.0,
          status: p.status || 'SUCCESS',
          listing_url: p.listing_url || p.url,
          title: p.title || p.card_name,
        }));
        return { data: normalized, isLive: true };
      }
    } catch {
      this.isConnectedToLive = false;
    }
    return { data: mockPurchases, isLive: false };
  }

  // --- Backward-Compatible Methods ---

  async getStatus(): Promise<{ data: BotStatusResponse; isLive: boolean }> {
    try {
      const res = await this.fetchWithTimeout('/api/status');
      if (res.ok) {
        const data = await res.json();
        this.isConnectedToLive = true;
        return { data, isLive: true };
      }
    } catch {
      this.isConnectedToLive = false;
    }
    return { data: mockStatus, isLive: false };
  }

  async pause(): Promise<{ status: string; message: string }> {
    return this.toggleBot().then((r) => ({ status: r.status, message: r.message }));
  }

  async resume(): Promise<{ status: string; message: string }> {
    return this.toggleBot().then((r) => ({ status: r.status, message: r.message }));
  }

  async emergencyKill(): Promise<{ status: string; message: string }> {
    try {
      const res = await this.fetchWithTimeout('/api/control/kill', { method: 'POST' });
      if (res.ok) return await res.json();
    } catch {}
    mockStatus.status = 'KILLSWITCH_ENGAGED';
    mockStatus.killswitchEngaged = true;
    mockHealth.runnerStatus = 'killswitch';
    return { status: 'KILLSWITCH_ENGAGED', message: 'Emergency Killswitch Engaged!' };
  }

  async resetKillswitch(): Promise<{ status: string; message: string }> {
    try {
      const res = await this.fetchWithTimeout('/api/control/reset-killswitch', { method: 'POST' });
      if (res.ok) return await res.json();
    } catch {}
    mockStatus.status = 'ONLINE';
    mockStatus.killswitchEngaged = false;
    mockHealth.runnerStatus = 'running';
    return { status: 'ONLINE', message: 'Killswitch reset successfully.' };
  }

  async triggerPoll(): Promise<{ message: string }> {
    try {
      const res = await this.fetchWithTimeout('/api/control/trigger-poll', { method: 'POST' });
      if (res.ok) return await res.json();
    } catch {}
    return { message: 'Poll cycle triggered (simulated).' };
  }

  async toggleTarget(targetId: string): Promise<CardTarget> {
    const existing = mockTargets.find((t) => t.id === targetId);
    const newEnabled = existing ? !existing.enabled : true;
    const res = await this.updateTarget(targetId, { enabled: newEnabled });
    return res.data;
  }

  async getPurchaseLogs(limit = 50): Promise<PurchaseRecord[]> {
    const res = await this.getPurchases(limit);
    return res.data.map((p) => ({
      id: Number(p.id) || 1,
      listingId: String(p.id),
      title: p.card_name,
      price: p.price_paid,
      shipping: 0,
      totalPrice: p.price_paid,
      sellerName: 'eBay Seller',
      platform: 'ebay',
      targetName: p.card_name,
      status: p.status as any,
      orderId: `ORD-${p.id}`,
      screenshotPath: null,
      errorMessage: null,
      createdAt: p.timestamp,
    }));
  }

  async evaluateArbitrage(
    title: string,
    price: number,
    shipping = 0,
    setName?: string,
    minDiscount = 15.0
  ): Promise<ArbitrageEvaluation> {
    try {
      const res = await this.fetchWithTimeout('/api/pricing/evaluate', {
        method: 'POST',
        body: JSON.stringify({ title, price, shipping, setName, minDiscount }),
      });
      if (res.ok) return await res.json();
    } catch {}

    // Simulated valuation calculation
    const total = price + shipping;
    const marketPrice = Math.round(total * 1.32 * 100) / 100;
    const discount = Math.round(((marketPrice - total) / marketPrice) * 1000) / 10;
    const profitMargin = Math.round((marketPrice - total) * 100) / 100;
    const rating: 'STRONG_SNIPE' | 'GOOD_DEAL' | 'FAIR_MARKET' | 'OVERPRICED' =
      discount >= 30 ? 'STRONG_SNIPE' : discount >= minDiscount ? 'GOOD_DEAL' : discount > 0 ? 'FAIR_MARKET' : 'OVERPRICED';

    return {
      marketPrice,
      totalPrice: total,
      discountPercent: discount,
      profitMarginUsd: profitMargin,
      isBelowMarket: discount >= minDiscount,
      arbitrageRating: rating,
      thresholdRequired: minDiscount,
    };
  }

  async getSettings(): Promise<Record<string, string>> {
    try {
      const res = await this.fetchWithTimeout('/api/settings');
      if (res.ok) return await res.json();
    } catch {}
    return {
      enable_auto_buy: 'true',
      buy_dry_run: 'true',
      max_daily_purchases: '3',
      total_budget_cap_usd: '400.0',
      cooldown_seconds: '120',
      search_query: 'Pokemon Card Charizard Holo',
    };
  }

  async updateSettings(settingsData: any): Promise<Record<string, string>> {
    try {
      const res = await this.fetchWithTimeout('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(settingsData),
      });
      if (res.ok) return await res.json();
    } catch {}
    return { success: 'true' };
  }
}

export const botApi = new BotApiClient();
