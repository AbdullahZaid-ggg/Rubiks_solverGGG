import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  KeyRound,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  askGeminiCoach,
  getSavedApiKey,
  saveApiKey,
  type ChatMessage,
} from '../ai/geminiCoach';

interface AiCoachDrawerProps {
  open: boolean;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  'Analyze my current Timer session & tell me my biggest bottleneck',
  'Give me a 7-day plan to hit my Target Goal with look-ahead & TPS drills',
  'Teach me the best regripless fingertricks for G-Perms & T-Perm',
  'How do I plan an 8-move Cross + 1st F2L pair during 15s inspection?',
  'Which COLL and ZBLL subsets should I learn first?',
];

export const AiCoachDrawer: React.FC<AiCoachDrawerProps> = ({ open, onClose }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        "I'm **CayleyCube AI**, synced live with your 3D Cube, csTimer sessions, CFOP splits, and Algorithm Academy mastery.\n\nAsk me to analyze your solves, teach any F2L/OLL/PLL/COLL/ZBLL algorithm with exact grips & fingertricks, or build a custom training routine!",
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState(() => getSavedApiKey());

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  if (!open) return null;

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || isLoading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setIsLoading(true);

    try {
      const { reply, modelUsed } = await askGeminiCoach(nextHistory, text, apiKeyInput);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: reply,
          timestamp: Date.now(),
          modelUsed,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get AI response.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-800 bg-[#080d18] shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-[#0a1020] px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-emerald-500 text-slate-950 shadow-[0_0_12px_rgba(34,211,238,0.35)]">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-sm font-bold text-white">
              <span>CayleyCube AI Coach</span>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-300">
                LIVE SYNC
              </span>
            </div>
            <div className="text-[10px] text-slate-400">
              Trained on CFOP • F2L/OLL/PLL/COLL/ZBLL • Your Live Stats
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowKeyConfig((v) => !v)}
            title="Configure Gemini API Key"
            className={`rounded-md p-1.5 transition ${
              showKeyConfig
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <KeyRound className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setMessages(messages.slice(0, 1));
              setError(null);
            }}
            title="Clear chat"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Optional API Key Settings */}
      {showKeyConfig && (
        <div className="border-b border-slate-800 bg-slate-950/90 px-4 py-2.5 text-xs">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Gemini / Vertex Express API Key (saved locally in browser)
          </label>
          <div className="mt-1.5 flex items-center gap-1.5">
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Paste API key..."
              className="flex-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                saveApiKey(apiKeyInput);
                setShowKeyConfig(false);
              }}
              className="rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
            >
              Save
            </button>
          </div>
        </div>
      )}

      {/* Messages Feed */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[90%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'rounded-br-sm bg-cyan-500/20 text-cyan-50 ring-1 ring-cyan-400/40'
                  : 'rounded-bl-sm border border-slate-800 bg-slate-900/90 text-slate-200'
              }`}
            >
              {msg.text}
            </div>
            {msg.modelUsed && (
              <span className="mt-0.5 px-1 font-mono text-[9px] text-slate-500">
                {msg.modelUsed}
              </span>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-cyan-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Analyzing your cube state &amp; speedcubing telemetry...</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-slate-800/80 bg-slate-950/60 px-3 py-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={isLoading}
            onClick={() => void handleSend(q)}
            className="shrink-0 rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-[10px] font-medium text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-200 disabled:opacity-40"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="flex items-center gap-2 border-t border-slate-800 bg-[#0a1020] p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your solves, grips, OLL/PLL/ZBLL, look-ahead..."
          className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="flex items-center justify-center rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 p-2 text-slate-950 transition hover:brightness-110 disabled:opacity-40"
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </button>
      </form>
    </div>
  );
};

export const AiCoachTriggerButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-gradient-to-r from-cyan-500/20 to-emerald-500/20 px-2.5 py-1.5 text-xs font-bold text-cyan-200 shadow-[0_0_14px_rgba(34,211,238,0.2)] transition hover:brightness-125"
  >
    <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
    <span>AI Coach</span>
  </button>
);
