"use client";

import { useState, useMemo, useCallback } from 'react';
import Image from 'next/image';
import { X, Plus } from 'lucide-react';
import type { EditorComponent, ComponentType } from '@/lib/editor-types';
import { EditorContext, type PreviewDevice } from '@/contexts/editor-context';
import EditorLayout from '@/components/editor/editor-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import EditorCarousel from '@/components/editor/editor-carousel';
import { useToast } from '@/hooks/use-toast';
import { generateWebsiteTemplateFromPrompt } from '@/ai/flows/generate-website-template-from-prompt';

const defaultProps: Record<ComponentType, Record<string, unknown>> = {
  Text: { text: 'Type something...' },
  Button: { text: 'Click me' },
  Image: { src: 'https://picsum.photos/seed/1/600/400' },
  Navbar: {},
  Footer: {},
  Section: {},
  RawHTML: { html: '<div>Your HTML here</div>' },
  Form: {},
  Carousel: {
    images: [
      { src: 'https://picsum.photos/seed/carousel1/600/400', alt: 'carousel image 1' },
      { src: 'https://picsum.photos/seed/carousel2/600/400', alt: 'carousel image 2' },
      { src: 'https://picsum.photos/seed/carousel3/600/400', alt: 'carousel image 3' },
    ],
  },
};

const tiles: Record<ComponentType, string> = {
  Text: 'T', Button: 'B', Section: 'S', Image: 'I', Navbar: 'N',
  Footer: 'F', Form: 'Fm', Carousel: 'C', RawHTML: '<>',
};

function renderComponent(component: EditorComponent) {
  switch (component.type) {
    case 'Text':
      return <p className="text-[14px] leading-[1.5] text-ink">{component.props.text}</p>;
    case 'Button':
      return <Button className="h-8 rounded-md px-3 text-[13px]">{component.props.text}</Button>;
    case 'Section':
      return <div className="min-h-[80px] rounded-md border border-dashed border-control p-3 text-[13px] text-subtle">Drop components here</div>;
    case 'RawHTML':
      return <div dangerouslySetInnerHTML={{ __html: component.props.html || '' }} />;
    case 'Image':
      return <Image src={component.props.src} alt="Canvas image" width={600} height={400} className="h-auto w-full rounded-md" />;
    case 'Navbar':
      return (
        <nav className="flex items-center justify-between">
          <span className="text-[13px] font-medium text-ink">My Site</span>
          <span className="flex gap-3 text-[12px] text-subtle"><a href="#">Home</a><a href="#">About</a><a href="#">Contact</a></span>
        </nav>
      );
    case 'Footer':
      return <p className="text-[12px] text-subtle">© {new Date().getFullYear()} My Site. All rights reserved.</p>;
    case 'Form':
      return (
        <form className="space-y-2" onSubmit={(event) => event.preventDefault()}>
          <div className="space-y-1"><Label className="text-[12px] text-subtle" htmlFor="name">Name</Label><Input id="name" placeholder="Your Name" className="h-8 text-[13px]" /></div>
          <div className="space-y-1"><Label className="text-[12px] text-subtle" htmlFor="email">Email</Label><Input id="email" type="email" placeholder="your@email.com" className="h-8 text-[13px]" /></div>
          <Button type="submit" className="h-8 text-[13px]">Submit</Button>
        </form>
      );
    case 'Carousel':
      return <EditorCarousel images={component.props.images} />;
    default:
      return null;
  }
}

export default function EditorPage() {
  const [components, setComponents] = useState<EditorComponent[]>([]);
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [isAiGeneratorOpen, setIsAiGeneratorOpen] = useState(false);
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const { toast } = useToast();

  const makeComponent = (type: ComponentType, offset = 0): EditorComponent => ({
    id: `${type}-${Date.now()}-${offset}`,
    type,
    props: defaultProps[type] || {},
    styles: { padding: '16px' },
  });

  const addComponent = (type: ComponentType) => {
    const component = makeComponent(type);
    setComponents((previous) => [...previous, component]);
    setSelectedComponentId(component.id);
  };

  const applyTemplate = (types: ComponentType[]) => {
    setComponents(types.map((type, index) => makeComponent(type, index)));
    setSelectedComponentId(null);
  };

  const updateComponent = useCallback((id: string, next: Partial<EditorComponent>) => {
    setComponents((previous) => previous.map((component) => (
      component.id === id
        ? { ...component, ...next, props: { ...component.props, ...next.props }, styles: { ...component.styles, ...next.styles } }
        : component
    )));
  }, []);

  const removeComponent = (id: string) => {
    setComponents((previous) => previous.filter((component) => component.id !== id));
    setSelectedComponentId(null);
  };

  const selectedComponent = useMemo(
    () => components.find((component) => component.id === selectedComponentId) || null,
    [selectedComponentId, components]
  );

  const generateWithAi = async (prompt: string) => {
    try {
      const result = await generateWebsiteTemplateFromPrompt({ prompt });
      setComponents([{
        id: `ai-gen-${Date.now()}`,
        type: 'RawHTML',
        props: { html: result.websiteStructure },
        styles: {},
      }]);
      setSelectedComponentId(null);
      toast({ title: 'Template generated', description: 'Your new template is on the canvas.' });
    } catch (error) {
      console.error('AI generation failed:', error);
      toast({ variant: 'destructive', title: 'Generation failed', description: 'Could not generate a template. Try again.' });
    }
  };

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const type = event.dataTransfer.getData('componentType') as ComponentType;
    if (type && type in defaultProps) addComponent(type);
  };

  const contextValue = {
    components, setComponents, addComponent, selectedComponent, setSelectedComponentId,
    updateComponent, isAiGeneratorOpen, setIsAiGeneratorOpen, generateWithAi, device, setDevice,
  };

  return (
    <EditorContext.Provider value={contextValue}>
      <EditorLayout>
        <div className="min-h-full px-4 py-5" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
          <div className="mx-auto w-full" style={{ maxWidth: device === 'desktop' ? undefined : device === 'tablet' ? 768 : 390 }}>
            <div className="mb-5 flex items-center justify-between">
              <span className="ui-mono text-[11px] text-subtle">canvas / page</span>
              <span className="ui-mono text-[11px] text-subtle num">{components.length} {components.length === 1 ? 'block' : 'blocks'} · 100%</span>
            </div>

            {components.length === 0 ? (
              <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-control bg-raised/60 px-6 text-center">
                <h2 className="text-[16px] font-medium text-ink">Your canvas is empty</h2>
                <p className="mt-2 max-w-[340px] text-[13px] leading-[1.5] text-subtle">
                  Add a block from Components, or generate a starting template.
                </p>
                <Button variant="outline" className="mt-5 h-8 rounded-md text-[13px]" onClick={() => setIsAiGeneratorOpen(true)}>
                  Generate with AI
                </Button>
                <div className="mt-6 w-full max-w-[420px] text-left">
                  <p className="text-[13px] font-medium text-ink">Start from a template</p>
                  <div className="mt-2 overflow-hidden rounded-lg border border-line bg-surface">
                    {([
                      ['Portfolio', ['Navbar', 'Text', 'Image', 'Footer']],
                      ['Landing page', ['Navbar', 'Text', 'Button', 'Image', 'Footer']],
                      ['Contact page', ['Navbar', 'Text', 'Form', 'Footer']],
                    ] as [string, ComponentType[]][]).map(([name, types], index) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => applyTemplate(types)}
                        className={`flex h-12 w-full items-center justify-between px-3 text-left hover:bg-raised ${index > 0 ? 'border-t border-rule' : ''}`}
                      >
                        <span className="text-[13px] text-ink">{name}</span>
                        <span className="num text-[11px] text-subtle">{types.length} blocks</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mx-auto w-full max-w-[338px]">
                {components.map((component, index) => {
                  const selected = selectedComponentId === component.id;
                  return (
                    <div key={component.id}>
                      {index > 0 && (
                        <div className="relative flex h-16 items-center justify-center">
                          <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-line" />
                          <button
                            type="button"
                            aria-label="Insert block below"
                            onClick={() => setSelectedComponentId(component.id)}
                            className="relative z-10 flex h-[38px] w-[38px] items-center justify-center rounded-full border border-line bg-surface text-subtle hover:text-ink"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedComponentId(component.id)}
                        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelectedComponentId(component.id); }}
                        style={component.styles}
                        className={`rounded-xl border bg-surface px-3 pb-3 pt-4 outline-none transition-colors ${
                          selected ? 'border-brand ring-2 ring-brand/25' : 'border-line hover:border-control'
                        }`}
                      >
                        <div className="mb-3 flex items-center gap-2">
                          <span className="ui-mono flex h-5 w-5 items-center justify-center rounded bg-raised text-[10px] text-subtle">{tiles[component.type]}</span>
                          <span className="text-[16px] font-medium text-ink">{component.type}</span>
                          {selected && (
                            <button
                              type="button"
                              aria-label={`Remove ${component.type}`}
                              onClick={(event) => { event.stopPropagation(); removeComponent(component.id); }}
                              className="ml-auto text-subtle hover:text-negative"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        <div className="rounded-md bg-raised p-3">{renderComponent(component)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </EditorLayout>
    </EditorContext.Provider>
  );
}
