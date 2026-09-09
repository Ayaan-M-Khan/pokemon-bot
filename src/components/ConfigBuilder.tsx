import React, { useState } from 'react';
import { CardTarget, BotConfig } from '../types';
import { Plus, Trash2, ShieldAlert, Sliders, DollarSign, Bell, Bot, Copy, Check, Download, AlertTriangle } from 'lucide-react';

interface ConfigBuilderProps {
  config: BotConfig;
  onChange: (updated: BotConfig) => void;
}

export const ConfigBuilder: React.FC<ConfigBuilderProps> = ({ config, onChange }) => {
  const [copiedEnv, setCopiedEnv] = useState(false);

  const updateField = <K extends keyof BotConfig>(key: K, value: BotConfig[K]) => {
    onChange({
      ...config,
      [key]: value
    });
  };

  const handleAddTarget = () => {
    const newTarget: CardTarget = {
      id: Date.now().toString(),
      name: 'Pikachu Illustrator',
      setName: 'Promo',
      conditionKeywords: ['NM', 'Near Mint', 'PSA 9', 'PSA 10'],
      excludedKeywords: ['proxy', 'replica', 'digital', 'custom'],
      maxPrice: 200.0,
      minSellerFeedbackPercent: 99.0,
      minSellerFeedbackCount: 50,
      enabled: true,
    };
    onChange({
      ...config,
      targets: [...config.targets, newTarget]
    });
  };

  const handleUpdateTarget = (index: number, updatedTarget: CardTarget) => {
    const nextTargets = [...config.targets];
    nextTargets[index] = updatedTarget;
    onChange({
      ...config,
      targets: nextTargets
    });
  };

  const handleDeleteTarget = (index: number) => {
    const nextTargets = config.targets.filter((_, i) => i !== index);
    onChange({
      ...config,
      targets: nextTargets
    });
  };

  const generateEnvString = () => {
    const rawTargetsJson = JSON.stringify(
      config.targets.map(t => ({
        name: t.name,
        set_name: t.setName || null,
        condition_keywords: t.conditionKeywords,
        excluded_keywords: t.excludedKeywords,
        max_price: t.maxPrice,
        min_seller_feedback_percent: t.minSellerFeedbackPercent,
        min_seller_feedback_count: t.minSellerFeedbackCount,
        enabled: t.enabled
      })),
      null,
      2
    );

    return `# ==============================================================================
# POKEBOT: 24/7 POKÉMON INVENTORY MONITOR & AUTOMATED PURCHASER (.env)
# ==============================================================================
SEARCH_QUERY="${config.searchQuery}"
POLL_INTERVAL_MIN=${config.pollIntervalMin}
POLL_INTERVAL_MAX=${config.pollIntervalMax}
REQUEST_TIMEOUT=${config.requestTimeout}
MAX_RETRIES=${config.maxRetries}

# Purchase & Action Execution
ENABLE_AUTO_BUY=${config.enableAutoBuy}
BUY_DRY_RUN=${config.buyDryRun}
MAX_DAILY_PURCHASES=${config.maxDailyPurchases}
TOTAL_BUDGET_CAP_USD=${config.totalBudgetCapUsd.toFixed(2)}

# Webhook Alerting
DISCORD_WEBHOOK_URL="${config.discordWebhookUrl}"
TELEGRAM_BOT_TOKEN="${config.telegramBotToken}"
TELEGRAM_CHAT_ID="${config.telegramChatId}"

# Browser Profile & Headless Settings
BROWSER_USER_DATA_DIR="${config.browserUserDataDir}"
HEADLESS_BROWSER=${config.headlessBrowser}
BROWSER_SLOW_MO=${config.browserSlowMo}
${config.proxyServer ? `PROXY_SERVER="${config.proxyServer}"` : '# PROXY_SERVER="http://user:pass@proxy-gate.com:8000"'}

# Storage & Logging
SQLITE_DB_PATH="${config.sqliteDbPath}"
LOG_LEVEL="${config.logLevel}"
LOG_FILE_PATH="./logs/bot.log"

# Active Card Filtering Criteria
RAW_TARGET_CARDS='${rawTargetsJson.replace(/'/g, "\\'")}'
`;
  };

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(generateEnvString());
      setCopiedEnv(true);
      setTimeout(() => setCopiedEnv(false), 2000);
    } catch (err) {
      console.error('Failed to copy .env', err);
    }
  };

  const handleDownloadEnv = () => {
    const blob = new Blob([generateEnvString()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '.env';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Target Rules & Circuit Breakers (7 cols) */}
      <div className="lg:col-span-7 flex flex-col gap-6">
        {/* Safety Banner */}
        <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 leading-relaxed">
            <span className="font-semibold block mb-0.5">Safety Circuit Breakers & Anti-Bot Guardrails</span>
            By default, <strong>ENABLE_AUTO_BUY=false</strong> keeps the bot in alert-only notification mode.
            When armed, keep <strong>BUY_DRY_RUN=true</strong> so Playwright navigates and verifies checkout up to the final button and captures a screenshot proof without charging funds.
          </div>
        </div>

        {/* Global Search & Timing Controls */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
            <Sliders className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">Polling & Search Controls</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Global Scraper Search Query
              </label>
              <input
                type="text"
                id="search-query-input"
                value={config.searchQuery}
                onChange={(e) => updateField('searchQuery', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-emerald-600 focus:border-emerald-600 bg-white"
                placeholder="e.g., Pokemon Card Charizard Holo"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Poll Interval Min (Seconds): {config.pollIntervalMin}s
              </label>
              <input
                type="range"
                id="poll-min-slider"
                min="5"
                max="45"
                step="1"
                value={config.pollIntervalMin}
                onChange={(e) => updateField('pollIntervalMin', Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
              <span className="text-[11px] text-slate-400">Baseline sleep delay</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Poll Interval Max (Jitter): {config.pollIntervalMax}s
              </label>
              <input
                type="range"
                id="poll-max-slider"
                min="10"
                max="60"
                step="1"
                value={config.pollIntervalMax}
                onChange={(e) => updateField('pollIntervalMax', Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
              <span className="text-[11px] text-slate-400">Prevents cyclic scraping detection</span>
            </div>
          </div>
        </div>

        {/* Card Target Rules List */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-slate-900">Card Target Filter Rules ({config.targets.length})</h3>
            </div>
            <button
              onClick={handleAddTarget}
              id="add-card-target-btn"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors shadow-2xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Card Target</span>
            </button>
          </div>

          <div className="space-y-4">
            {config.targets.map((target, idx) => (
              <div
                key={target.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:border-slate-300 transition-all flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id={`target-enabled-${idx}`}
                      checked={target.enabled}
                      onChange={(e) =>
                        handleUpdateTarget(idx, { ...target, enabled: e.target.checked })
                      }
                      className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={target.name}
                      onChange={(e) =>
                        handleUpdateTarget(idx, { ...target, name: e.target.value })
                      }
                      className="font-semibold text-xs text-slate-900 bg-transparent border-b border-dashed border-slate-300 focus:border-emerald-600 focus:outline-none px-1"
                      placeholder="Card Name (e.g. Charizard 4/102)"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                      Max: ${target.maxPrice.toFixed(2)}
                    </span>
                    <button
                      onClick={() => handleDeleteTarget(idx)}
                      id={`delete-target-btn-${idx}`}
                      className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                      title="Delete target rule"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Target Inputs Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Set Name (Optional)</label>
                    <input
                      type="text"
                      value={target.setName || ''}
                      onChange={(e) =>
                        handleUpdateTarget(idx, { ...target, setName: e.target.value })
                      }
                      placeholder="e.g. Base Set"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Max Total Price ($ USD)</label>
                    <input
                      type="number"
                      step="5"
                      value={target.maxPrice}
                      onChange={(e) =>
                        handleUpdateTarget(idx, { ...target, maxPrice: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Min Feedback % & Count</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        step="0.5"
                        min="90"
                        max="100"
                        value={target.minSellerFeedbackPercent}
                        onChange={(e) =>
                          handleUpdateTarget(idx, {
                            ...target,
                            minSellerFeedbackPercent: Number(e.target.value)
                          })
                        }
                        className="w-1/2 px-2 py-1.5 border border-slate-300 rounded-md bg-white text-xs font-mono"
                        title="Min Seller Feedback %"
                      />
                      <input
                        type="number"
                        min="5"
                        step="10"
                        value={target.minSellerFeedbackCount}
                        onChange={(e) =>
                          handleUpdateTarget(idx, {
                            ...target,
                            minSellerFeedbackCount: Number(e.target.value)
                          })
                        }
                        className="w-1/2 px-2 py-1.5 border border-slate-300 rounded-md bg-white text-xs font-mono"
                        title="Min Ratings Count"
                      />
                    </div>
                  </div>
                </div>

                {/* Keywords breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-200/60 text-xs">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Allowed Conditions (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={target.conditionKeywords.join(', ')}
                      onChange={(e) =>
                        handleUpdateTarget(idx, {
                          ...target,
                          conditionKeywords: e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                        })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                      placeholder="NM, Near Mint, PSA 9, PSA 10"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Disqualified Keywords (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={target.excludedKeywords.join(', ')}
                      onChange={(e) =>
                        handleUpdateTarget(idx, {
                          ...target,
                          excludedKeywords: e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                        })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                      placeholder="proxy, digital, damaged, replica"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Execution & Circuit Breaker Switches */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
            <Bot className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">Automated Purchasing & Safety Controls</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-slate-800 block">ENABLE_AUTO_BUY</span>
                <span className="text-[11px] text-slate-500">Master checkout switch</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  id="enable-auto-buy-toggle"
                  checked={config.enableAutoBuy}
                  onChange={(e) => updateField('enableAutoBuy', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
              </label>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-slate-800 block">BUY_DRY_RUN</span>
                <span className="text-[11px] text-slate-500">Stop before final confirm button</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  id="buy-dry-run-toggle"
                  checked={config.buyDryRun}
                  onChange={(e) => updateField('buyDryRun', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Max Daily Purchases (Count)
              </label>
              <input
                type="number"
                min="1"
                max="10"
                id="max-daily-purchases-input"
                value={config.maxDailyPurchases}
                onChange={(e) => updateField('maxDailyPurchases', Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Daily Budget Cap ($ USD)
              </label>
              <input
                type="number"
                step="25"
                id="daily-budget-cap-input"
                value={config.totalBudgetCapUsd}
                onChange={(e) => updateField('totalBudgetCapUsd', Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Webhook Settings & Live .env Generator (5 cols) */}
      <div className="lg:col-span-5 flex flex-col gap-6">
        {/* Notification Webhooks */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
            <Bell className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">Alert Webhook Endpoints</h3>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Discord Webhook URL
              </label>
              <input
                type="text"
                id="discord-webhook-input"
                value={config.discordWebhookUrl}
                onChange={(e) => updateField('discordWebhookUrl', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-emerald-600 focus:border-emerald-600 bg-white font-mono"
                placeholder="https://discord.com/api/webhooks/..."
              />
              <span className="text-[11px] text-slate-400">Sends rich embeds with item thumbnail & instant link</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Telegram Bot Token
              </label>
              <input
                type="text"
                id="telegram-token-input"
                value={config.telegramBotToken}
                onChange={(e) => updateField('telegramBotToken', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Telegram Chat ID
              </label>
              <input
                type="text"
                id="telegram-chat-id-input"
                value={config.telegramChatId}
                onChange={(e) => updateField('telegramChatId', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                placeholder="-1001234567890"
              />
            </div>
          </div>
        </div>

        {/* Live Generated .env Output */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs flex flex-col flex-1">
          <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-indigo-700" />
              <span className="text-xs font-semibold text-slate-900 font-mono">Generated .env</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={handleCopyEnv}
                id="copy-env-button"
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {copiedEnv ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{copiedEnv ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                onClick={handleDownloadEnv}
                id="download-env-button"
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Save</span>
              </button>
            </div>
          </div>

          <div className="p-3 bg-slate-900 text-slate-200 font-mono text-[11px] leading-relaxed overflow-auto max-h-[380px] select-text">
            <pre className="whitespace-pre-wrap">{generateEnvString()}</pre>
          </div>
        </div>
      </div>
    </div>
  );
};
