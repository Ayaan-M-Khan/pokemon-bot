import React, { useState } from 'react';
import { BotConfig } from '../types';
import { Send, CheckCircle2, XCircle, AlertCircle, RefreshCw, BellRing } from 'lucide-react';

interface WebhookTesterProps {
  config: BotConfig;
}

export const WebhookTester: React.FC<WebhookTesterProps> = ({ config }) => {
  const [targetWebhook, setTargetWebhook] = useState(config.discordWebhookUrl || '');
  const [isSending, setIsSending] = useState(false);
  const [responseStatus, setResponseStatus] = useState<{ success: boolean; message: string } | null>(null);

  const testPayload = {
    username: 'PokeBot Restock Sniper',
    avatar_url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png',
    embeds: [
      {
        title: '⚡ [TEST ALERT] Pokémon Card Match: Charizard Base Set Holo 4/102',
        url: 'https://www.ebay.com',
        color: 0x57f287,
        description: '**Target Match Test:** Charizard (Threshold: $175.00)',
        fields: [
          { name: '💰 Price', value: '$140.00', inline: true },
          { name: '📦 Shipping', value: 'Free', inline: true },
          { name: '💳 Total', value: '**$140.00**', inline: true },
          { name: '🏪 Seller', value: 'TrustedPokeSeller (99.8%)', inline: true },
          { name: '🤖 Status', value: '`TIER_1_ALERT` → **TEST_PING**', inline: true },
        ],
        footer: { text: 'PokeBot Webhook Diagnostic Verification' },
        timestamp: new Date().toISOString(),
      },
    ],
  };

  const handleSendTestWebhook = async () => {
    if (!targetWebhook.trim()) {
      setResponseStatus({ success: false, message: 'Please provide a valid Discord Webhook URL.' });
      return;
    }

    setIsSending(true);
    setResponseStatus(null);

    try {
      const resp = await fetch(targetWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testPayload),
      });

      if (resp.ok || resp.status === 204) {
        setResponseStatus({
          success: true,
          message: 'Webhook test ping delivered successfully to Discord!',
        });
      } else {
        const text = await resp.text();
        setResponseStatus({
          success: false,
          message: `Discord rejected webhook with status ${resp.status}: ${text || 'Unknown Error'}`,
        });
      }
    } catch (err: any) {
      setResponseStatus({
        success: false,
        message: `Network error sending webhook: ${err.message || 'CORS or network timeout'}`,
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs max-w-2xl mx-auto">
      <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
        <BellRing className="w-5 h-5 text-indigo-700" />
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Live Discord Webhook Connectivity Tester</h3>
          <p className="text-xs text-slate-500">Dispatch an actual live verification ping to your Discord channel.</p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Discord Channel Webhook URL
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              id="webhook-test-url-input"
              value={targetWebhook}
              onChange={(e) => setTargetWebhook(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-emerald-600 font-mono"
            />
            <button
              onClick={handleSendTestWebhook}
              disabled={isSending}
              id="send-webhook-test-btn"
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {isSending ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{isSending ? 'Sending...' : 'Send Test Ping'}</span>
            </button>
          </div>
        </div>

        {responseStatus && (
          <div
            className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
              responseStatus.success
                ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                : 'bg-rose-50 text-rose-900 border border-rose-200'
            }`}
          >
            {responseStatus.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{responseStatus.message}</span>
          </div>
        )}

        {/* Payload Schema Inspection */}
        <div>
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
            Outgoing Test Payload Body
          </span>
          <pre className="p-3 bg-slate-900 text-slate-200 font-mono text-[11px] rounded-lg overflow-x-auto">
            {JSON.stringify(testPayload, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
};
