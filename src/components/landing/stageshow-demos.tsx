"use client";

import { Bar, Collapse, Connector, Follow, Roll, Stage, Text, Window, type Act } from '@/components/stageshow';
import './stageshow-demos.css';

type HeroState = {
  selected: 'text' | 'button';
  fontSize: number;
  accentOn: boolean;
  linked: boolean;
};

const HERO_INITIAL: HeroState = {
  selected: 'text',
  fontSize: 18,
  accentOn: false,
  linked: false,
};

const HERO_POSTER: HeroState = {
  selected: 'button',
  fontSize: 22,
  accentOn: true,
  linked: true,
};

async function heroScript(a: Act<HeroState>) {
  await a.wait(650);

  // 1. Scale up the Text block size from Styles inspector
  await a.move('size-row');
  await a.wait(220);
  await a.click();
  await a.set({ fontSize: 22 });
  await a.wait(650);

  // 2. Select the Button block on the untitled canvas
  await a.move({ at: 'row-button', x: 0.78, y: 0.55 });
  await a.wait(200);
  await a.click();
  await a.set({ selected: 'button' });
  await a.wait(500);

  // 3. Pick the brand teal swatch in the Styles inspector
  await a.move('swatch-brand');
  await a.wait(200);
  await a.click();
  await a.set({ accentOn: true, linked: true });
  await a.move('rest');
  await a.wait(2400);

  // 4. Clean reset for loop
  await a.key('cmd+z');
  await a.set(HERO_INITIAL);
  await a.wait(700);
}

const HERO_TOOLS = [
  { tile: 'T', label: 'Text' },
  { tile: 'B', label: 'Button' },
  { tile: 'I', label: 'Image' },
  { tile: 'G', label: 'Grid' },
  { tile: 'Pr', label: 'Pricing' },
];

export function HeroCanvasStage() {
  return (
    <div className="cc-stage-hero w-full">
      <Stage
        width={680}
        height={430}
        compact={{ below: 520, width: 358, height: 390 }}
        fill
        initial={HERO_INITIAL}
        poster={HERO_POSTER}
        script={heroScript}
        cursor={{ at: { wide: { x: 430, y: 375 }, compact: { x: 300, y: 350 } } }}
      >
        {(s, rect, layout) => {
          const swatch = rect('swatch-brand');
          const previewBtn = rect('preview-btn');
          return (
            <>
              <Window url="canvascraft.app/editor" urlShape="pill" className="cc-hero-win">
                <div className="cc-hero-shell">
                  <aside className="cc-hero-rail" aria-hidden="true">
                    <div className="cc-hero-rail-title">Blocks</div>
                    {HERO_TOOLS.map((tool) => {
                      const active =
                        (tool.label === 'Text' && s.selected === 'text') ||
                        (tool.label === 'Button' && s.selected === 'button');
                      return (
                        <div key={tool.label} className="cc-hero-tool" data-active={active}>
                          <span className="cc-hero-tool-tile">{tool.tile}</span>
                          <span>{tool.label}</span>
                        </div>
                      );
                    })}
                    <div className="mt-2 flex flex-col gap-2 px-1">
                      <Bar w={72} h={7} tone={2} />
                      <Bar w={56} h={7} tone={1} />
                    </div>
                  </aside>

                  <div className="cc-hero-canvas">
                    <div className="cc-hero-canvas-card">
                      <div className="cc-hero-canvas-head">
                        <span className="cc-hero-canvas-path">untitled site / canvas</span>
                        <span className="cc-hero-canvas-count">2 blocks</span>
                      </div>
                      <div className="cc-hero-block-list">
                        <Follow
                          target={s.selected === 'text' ? 'row-text' : 'row-button'}
                          pad={1}
                          radius={7}
                          color="rgba(27, 108, 128, 0.55)"
                        />
                        <div
                          className="cc-hero-row"
                          data-target="row-text"
                          data-cursor="pointer"
                          data-selected={s.selected === 'text'}
                        >
                          <span className="cc-hero-row-tile">T</span>
                          <span className="cc-hero-row-type">Text</span>
                          <span className="cc-hero-row-val">Type something...</span>
                        </div>
                        <div
                          className="cc-hero-row"
                          data-target="row-button"
                          data-cursor="pointer"
                          data-selected={s.selected === 'button'}
                        >
                          <span className="cc-hero-row-tile">B</span>
                          <span className="cc-hero-row-type">Button</span>
                          <span className="cc-hero-row-val">Click me</span>
                        </div>
                      </div>
                    </div>

                    <div className="cc-hero-preview">
                      <div className="cc-hero-preview-h" style={{ fontSize: s.fontSize }}>
                        Type something...
                      </div>
                      <span
                        className="cc-hero-preview-btn"
                        data-target="preview-btn"
                        data-accent={s.accentOn}
                      >
                        Click me
                      </span>
                    </div>
                  </div>
                </div>
              </Window>

              <aside className="cc-hero-inspector" data-target="inspector">
                <div className="cc-insp-head">
                  <Text className="cc-insp-title">Styles</Text>
                  <span className="cc-insp-badge">
                    <Roll>{s.selected === 'text' ? 'Text' : 'Button'}</Roll>
                  </span>
                </div>

                <div className="cc-insp-row">
                  <span className="cc-insp-label">Padding</span>
                  <span className="cc-insp-val">16px</span>
                </div>
                <div className="cc-insp-row" data-target="size-row" data-cursor="pointer">
                  <span className="cc-insp-label">Font size</span>
                  <span className="cc-insp-val">
                    <Roll>{`${s.fontSize}px`}</Roll>
                  </span>
                </div>
                {layout !== 'compact' && (
                  <div className="cc-insp-row">
                    <span className="cc-insp-label">Line height</span>
                    <span className="cc-insp-val">1.5</span>
                  </div>
                )}
                <div className="cc-insp-row">
                  <span className="cc-insp-label">Colour</span>
                  <span className="cc-insp-val">
                    <Roll>{s.accentOn ? '#1b6c80' : '#131416'}</Roll>
                  </span>
                </div>

                <div className="cc-insp-swatches">
                  <span
                    className="cc-insp-swatch"
                    style={{ background: '#f2f5f7' }}
                    data-active={!s.accentOn && s.selected === 'text'}
                  />
                  <span
                    className="cc-insp-swatch"
                    data-target="swatch-brand"
                    data-cursor="pointer"
                    style={{ background: '#1b6c80' }}
                    data-active={s.accentOn}
                  />
                  <span
                    className="cc-insp-swatch"
                    style={{ background: '#131416' }}
                    data-active={!s.accentOn && s.selected === 'button'}
                  />
                </div>
              </aside>

              {layout !== 'compact' && swatch.width > 0 && previewBtn.width > 0 && (
                <Connector
                  show={s.linked}
                  color="#1b6c80"
                  from={{ x: swatch.x + swatch.width / 2, y: swatch.y + swatch.height + 6 }}
                  to={{ x: previewBtn.x + previewBtn.width + 8, y: previewBtn.y + previewBtn.height / 2 }}
                  route="v"
                />
              )}

              <span
                data-target="rest"
                style={{
                  position: 'absolute',
                  left: layout === 'compact' ? 300 : 430,
                  top: layout === 'compact' ? 350 : 375,
                }}
              />
            </>
          );
        }}
      </Stage>
    </div>
  );
}

type BlocksState = { dropped: boolean };
const BLOCKS_INITIAL: BlocksState = { dropped: false };
const BLOCKS_POSTER: BlocksState = { dropped: true };

async function blocksScript(a: Act<BlocksState>) {
  await a.wait(600);
  await a.move('pick-pricing');
  await a.wait(220);
  await a.click();
  await a.set({ dropped: true });
  await a.wait(1600);
}

export function BlocksLibraryStage() {
  return (
    <div className="cc-stage-blocks w-full">
      <Stage
        width={540}
        height={240}
        compact={{ below: 420, width: 320, height: 220 }}
        fill
        play="once"
        initial={BLOCKS_INITIAL}
        poster={BLOCKS_POSTER}
        script={blocksScript}
        cursor={{ at: { wide: { x: 460, y: 190 }, compact: { x: 260, y: 180 } } }}
      >
        {(s) => (
          <Window url="blocks / library" chrome="hairline" className="cc-blocks-win">
            <div className="cc-blocks-body">
              <div className="cc-blocks-sidebar">
                <div className="cc-blocks-group">Conversion</div>
                <div className="cc-blocks-item">
                  <span className="cc-hero-tool-tile">H</span>
                  <span>Hero</span>
                </div>
                <div
                  className="cc-blocks-item"
                  data-target="pick-pricing"
                  data-cursor="pointer"
                  data-active={s.dropped}
                >
                  <span className="cc-hero-tool-tile">Pr</span>
                  <span>Pricing</span>
                </div>
                <div className="cc-blocks-item">
                  <span className="cc-hero-tool-tile">Fm</span>
                  <span>Form</span>
                </div>
                <div className="cc-blocks-item">
                  <span className="cc-hero-tool-tile">Fq</span>
                  <span>FAQ</span>
                </div>
              </div>

              <div className="cc-blocks-canvas">
                <div className="cc-blocks-drop">
                  <Bar w={92} h={9} tone={4} />
                  <Bar w={164} h={6} tone={2} style={{ marginTop: 7 }} />
                </div>
                <Collapse open={s.dropped}>
                  <div className="cc-blocks-pricing">
                    <div>
                      <div className="text-[12px] font-semibold text-ink">Studio Tier</div>
                      <div className="text-[10.5px] text-subtle">Editable pricing block</div>
                    </div>
                    <span className="rounded bg-soft px-2 py-1 text-[11px] font-semibold text-brand">
                      Select
                    </span>
                  </div>
                </Collapse>
                <div className="cc-blocks-drop">
                  <Bar w={118} h={7} tone={2} />
                </div>
              </div>
            </div>
          </Window>
        )}
      </Stage>
    </div>
  );
}
