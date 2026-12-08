"use client";

import { useContext, useState } from 'react';
import { Palette, Send, Sparkles, Wand2 } from 'lucide-react';
import { EditorContext } from '@/contexts/editor-context';
import { generateBrandKit, generateSvgVisualDataUrl, runLocalAiCopilot } from '@/lib/ai-architect';
import { Button } from '@/components/ui/button';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const quickPrompts = [
  'Add a pricing section with 3 plans',
  'Switch to Obsidian Dark theme',
  'Add scroll reveal animations to this page',
  'Build a website for Artisan Bakery',
];

export default function AiCopilotPanel() {
  const context = useContext(EditorContext);
  const [input, setInput] = useState('');
  const [brandName, setBrandName] = useState('');
  const [industry, setIndustry] = useState('');
  const [visualPrompt, setVisualPrompt] = useState('');
  const [generatedPreview, setGeneratedPreview] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Local AI (rule-based): describe a section, theme preset, or starter site to apply deterministic updates directly to your canvas without external API calls.',
    },
  ]);

  if (!context) return null;
  const { project, updateProject, selectMediaUrl } = context;

  const sendPrompt = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const res = runLocalAiCopilot(project, clean);
    updateProject(() => res.project);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: clean },
      { id: `a-${Date.now() + 1}`, role: 'assistant', text: res.reply },
    ]);
    setInput('');
  };

  const applyBrandKit = () => {
    const kit = generateBrandKit(brandName || project.name, industry || 'modern business');
    updateProject((curr) => ({
      ...curr,
      name: brandName.trim() || curr.name,
      theme: { ...curr.theme, ...kit.theme },
    }));
    setMessages((prev) => [
      ...prev,
      { id: `kit-${Date.now()}`, role: 'assistant', text: `Applied Brand Kit & SVG logo mark for "${brandName || project.name}".` },
    ]);
  };

  const generateVisual = () => {
    const label = visualPrompt.trim() || project.name;
    const url = generateSvgVisualDataUrl(label, project.theme.primary);
    setGeneratedPreview(url);
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 space-y-3 overflow-auto p-3">
        <div className="rounded-lg border border-line bg-raised p-2.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-ink">
            <Sparkles className="h-3.5 w-3.5 text-brand" /> Local AI Quick Prompts
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => sendPrompt(qp)}
                className="rounded-md border border-line bg-surface px-2 py-1 text-left text-[11px] text-ink hover:bg-soft"
              >
                {qp}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-lg px-2.5 py-2 text-[12px] leading-[1.45] ${
                m.role === 'user'
                  ? 'ml-4 bg-brand text-white'
                  : 'mr-2 border border-line bg-raised text-ink'
              }`}
            >
              {m.text}
            </div>
          ))}
        </div>

        <div className="space-y-2 rounded-lg border border-line bg-raised p-2.5">
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
            <Palette className="h-3.5 w-3.5 text-brand" /> Local Brand Kit &amp; SVG Mark
          </div>
          <input
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            placeholder="Business name"
            className="h-7 w-full rounded border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand"
          />
          <input
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            placeholder="Industry (e.g. SaaS, Bakery, Studio)"
            className="h-7 w-full rounded border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand"
          />
          <Button size="sm" variant="outline" onClick={applyBrandKit} className="h-7 w-full text-[11px]">
            Generate Brand Kit &amp; SVG Logo
          </Button>
        </div>

        <div className="space-y-2 rounded-lg border border-line bg-raised p-2.5">
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
            <Wand2 className="h-3.5 w-3.5 text-brand" /> Local SVG Visual Generator
          </div>
          <input
            value={visualPrompt}
            onChange={(e) => setVisualPrompt(e.target.value)}
            placeholder="Visual headline or concept"
            className="h-7 w-full rounded border border-line bg-surface px-2 text-[12px] outline-none focus:border-brand"
          />
          <Button size="sm" variant="outline" onClick={generateVisual} className="h-7 w-full text-[11px]">
            Generate Hero Artwork
          </Button>
          {generatedPreview && (
            <div className="space-y-1.5">
              <img src={generatedPreview} alt="Generated artwork" className="w-full rounded border border-line" />
              <Button
                size="sm"
                onClick={() => {
                  const hero = project.pages
                    .find((p) => p.id === project.activePageId)
                    ?.blocks.find((b) => b.type === 'Hero');
                  if (hero) {
                    context.updateBlock(hero.id, { props: { image: generatedPreview } });
                  } else {
                    context.addBlock('Image');
                    selectMediaUrl(generatedPreview);
                  }
                }}
                className="h-7 w-full bg-brand text-[11px] text-white"
              >
                Apply to Hero Image
              </Button>
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="flex shrink-0 gap-1.5 border-t border-rule p-2.5"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask AI Copilot..."
          aria-label="Ask AI Copilot"
          className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-2.5 text-[12px] outline-none focus:border-brand"
        />
        <Button type="submit" size="icon" className="h-8 w-8 shrink-0 bg-brand text-white" aria-label="Send prompt">
          <Send className="h-3.5 w-3.5" />
        </Button>
      </form>
    </div>
  );
}
