import React, { useState } from 'react';
import { botApi } from '../services/api';
import { RemoteConnectionConfig } from '../types';
import { Server, Key, CheckCircle2, AlertCircle, RefreshCw, X, Shield, ExternalLink, HelpCircle } from 'lucide-react';

interface OciConnectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnected: () => void;
}

export const OciConnectionModal: React.FC<OciConnectionModalProps> = ({
  isOpen,
  onClose,
  onConnected,
}) => {
  const currentConfig = botApi.getConnectionConfig();
  const [apiUrl, setApiUrl] = useState(currentConfig.apiUrl);
  const [apiKey, setApiKey] = useState(currentConfig.apiKey);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

  if (!isOpen) return null;

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await botApi.testConnection(apiUrl, apiKey);
      setTestResult(result);
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'Failed to reach host.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    botApi.saveConnectionConfig({
      apiUrl,
      apiKey,
    });
    onConnected();
    onClose();
  };

  const handleUseLocalDemo = () => {
    setApiUrl('http://localhost:8000');
    setApiKey('pokebot_secret_key_change_me');
    botApi.saveConnectionConfig({
      apiUrl: 'http://localhost:8000',
      apiKey: 'pokebot_secret_key_change_me',
    });
    onConnected();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center shadow-xs">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Connect to Oracle Cloud (OCI) Instance
              </h3>
              <p className="text-xs text-slate-500">
                Enter your OCI Compute Public IP and secret BOT_API_KEY.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="py-4 space-y-4">
          {/* OCI Compute Host URL */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              OCI Compute Instance API Host (Port 8000)
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Server className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                placeholder="http://129.146.x.x:8000"
                className="w-full pl-9 pr-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:bg-white text-slate-900"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Ensure Port 8000 is open in your OCI VCN Ingress Rules &amp; Linux <code className="font-mono text-slate-700">iptables</code>.
            </p>
          </div>

          {/* Secret API Key */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Secret BOT_API_KEY (X-API-Key Header)
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Key className="w-4 h-4" />
              </div>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="pokebot_secret_key_change_me"
                className="w-full pl-9 pr-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:bg-white text-slate-900"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Passed via the <code className="font-mono text-slate-700">X-API-Key</code> header to authenticate all target modifications and bot controls.
            </p>
          </div>

          {/* Test Feedback Notice */}
          {testResult && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                testResult.success
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <div className="font-semibold">
                  {testResult.success ? 'Connection Verified' : 'Connection Failed'}
                  {testResult.latencyMs !== undefined && (
                    <span className="font-mono text-[11px] ml-2 px-1.5 py-0.5 rounded bg-emerald-200/60 text-emerald-800">
                      {testResult.latencyMs}ms
                    </span>
                  )}
                </div>
                <p className="text-[11px] mt-0.5 leading-relaxed">{testResult.message}</p>
              </div>
            </div>
          )}

          {/* OCI Firewall Quick Reminder Box */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <Shield className="w-3.5 h-3.5 text-emerald-600" />
              <span>Cannot connect? Check OCI Firewall:</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              1. <strong>OCI Console:</strong> In Networking &gt; VCN &gt; Security Lists, add Ingress Rule: CIDR <code className="font-mono bg-white px-1 border rounded">0.0.0.0/0</code>, TCP Port <code className="font-mono bg-white px-1 border rounded">8000</code>.
            </p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              2. <strong>OCI Ubuntu Host:</strong> Run <code className="font-mono bg-white px-1 border rounded">sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 8000 -j ACCEPT &amp;&amp; sudo netfilter-persistent save</code>.
            </p>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-100">
          <button
            onClick={handleUseLocalDemo}
            className="text-xs text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
          >
            Reset to Local / Demo Defaults
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={handleTest}
              disabled={testing}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
              <span>{testing ? 'Pinging Host...' : 'Test Connection'}</span>
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              Save &amp; Connect
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
