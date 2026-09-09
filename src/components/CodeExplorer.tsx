import React, { useState } from 'react';
import { BotSourceFile } from '../types';
import { BOT_SOURCE_FILES } from '../data/botSourceFiles';
import { Copy, Check, Download, FileCode, FolderArchive, Terminal, ShieldCheck, FileText } from 'lucide-react';
import JSZip from 'jszip';

export const CodeExplorer: React.FC = () => {
  const [activeFile, setActiveFile] = useState<BotSourceFile>(BOT_SOURCE_FILES[0]);
  const [copied, setCopied] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const handleDownloadFile = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeFile.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    try {
      setDownloadingZip(true);
      const zip = new JSZip();
      
      BOT_SOURCE_FILES.forEach(file => {
        zip.file(file.name, file.content);
      });

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'pokebot-inventory-sniper.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to generate zip', err);
    } finally {
      setDownloadingZip(false);
    }
  };

  const getFileIcon = (file: BotSourceFile) => {
    if (file.name.endsWith('.py')) return <FileCode className="w-4 h-4 text-emerald-600" />;
    if (file.name === 'Dockerfile') return <Terminal className="w-4 h-4 text-cyan-600" />;
    if (file.name.endsWith('.yml') || file.name.endsWith('.yaml')) return <FileText className="w-4 h-4 text-amber-600" />;
    if (file.name.endsWith('.env.example')) return <ShieldCheck className="w-4 h-4 text-indigo-600" />;
    return <FileText className="w-4 h-4 text-slate-500" />;
  };

  const lines = activeFile.content.split('\n');

  return (
    <div className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-slate-50 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-emerald-100/80 text-emerald-800 rounded-lg">
            <FileCode className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold text-slate-900">{activeFile.name}</span>
              <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-slate-200 text-slate-700 capitalize">
                {activeFile.language}
              </span>
            </div>
            <p className="text-xs text-slate-500 line-clamp-1">{activeFile.description}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleCopy}
            id="copy-code-button"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied to Clipboard' : 'Copy Code'}</span>
          </button>

          <button
            onClick={handleDownloadFile}
            id="download-file-button"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>

          <button
            onClick={handleDownloadZip}
            id="download-zip-button"
            disabled={downloadingZip}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors shadow-2xs cursor-pointer disabled:opacity-60"
          >
            <FolderArchive className="w-3.5 h-3.5" />
            <span>{downloadingZip ? 'Packaging ZIP...' : 'Download Bot Bundle (.zip)'}</span>
          </button>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="flex flex-1 min-h-[520px] overflow-hidden">
        {/* Left Sidebar: File List */}
        <div className="w-64 border-r border-slate-200 bg-slate-50/50 p-2 overflow-y-auto shrink-0 flex flex-col gap-1">
          <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Deliverable Files ({BOT_SOURCE_FILES.length})
          </div>
          {BOT_SOURCE_FILES.map(file => {
            const isSelected = file.name === activeFile.name;
            return (
              <button
                key={file.name}
                onClick={() => setActiveFile(file)}
                id={`file-nav-${file.name.replace('.', '-')}`}
                className={`flex items-center gap-2.5 w-full text-left px-3 py-2 rounded-lg text-xs font-mono transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50 text-emerald-950 font-semibold border border-emerald-200 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border border-transparent'
                }`}
              >
                {getFileIcon(file)}
                <span className="truncate">{file.name}</span>
              </button>
            );
          })}

          <div className="mt-auto pt-4 p-2 bg-emerald-50/60 rounded-lg border border-emerald-100 m-1">
            <div className="text-xs font-medium text-emerald-900 mb-1">Production Ready</div>
            <p className="text-[11px] text-emerald-700 leading-relaxed">
              Files are physically generated in the <code className="bg-emerald-100 px-1 py-0.5 rounded font-mono">/bot/</code> directory.
            </p>
          </div>
        </div>

        {/* Right Code Display with Line Numbers */}
        <div className="flex-1 bg-slate-900 text-slate-200 overflow-auto font-mono text-xs leading-relaxed p-4 select-text">
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx} className="hover:bg-slate-800/60 transition-colors">
                  <td className="w-12 pr-4 text-right select-none text-slate-500 font-mono text-[11px] border-r border-slate-800">
                    {idx + 1}
                  </td>
                  <td className="pl-4 whitespace-pre font-mono text-slate-200 break-normal">
                    {line || ' '}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
