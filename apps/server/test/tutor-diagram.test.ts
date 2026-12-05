import { describe, expect, it, vi } from 'vitest';

import { InvalidSvgError, sanitizeSvg } from '../src/services/svg-sanitize.js';

// The text model is faked: answerDiagram's job is to ask for an SVG and sanitise it.
const fake = vi.hoisted(() => ({ text: '' }));

vi.mock('../src/services/ai.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/services/ai.js')>();
  return {
    ...real,
    openaiClient: () => ({
      responses: { create: async () => ({ output_text: fake.text, usage: { input_tokens: 1, output_tokens: 1 } }) },
    }),
    logUsage: async () => {},
  };
});

const { answerDiagram } = await import('../src/services/tutor-ai.js');
const answer = { subject: 'Geography', summary: 'The water cycle moves water between the sea, sky and land.' } as never;

const wrap = (inner: string, attrs = 'viewBox="0 0 800 600"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inner}</svg>`;
const RECT = '<rect x="10" y="10" width="40" height="40" fill="#09f"/>';

describe('sanitizeSvg', () => {
  it('strips <script> but keeps the valid drawing', () => {
    const out = sanitizeSvg(wrap(`<script>alert(1)</script>${RECT}`));
    expect(out).not.toMatch(/script/i);
    expect(out).not.toContain('alert');
    expect(out).toContain('<rect');
    expect(out).toMatch(/viewBox="0 0 800 600"/);
  });

  it('removes event-handler attributes and keeps safe ones', () => {
    const out = sanitizeSvg(wrap('<rect x="1" y="1" width="5" height="5" onload="hack()" fill="red"/>'));
    expect(out).not.toMatch(/onload/i);
    expect(out).not.toContain('hack');
    expect(out).toContain('fill="red"');
  });

  it('drops disallowed/active elements (foreignObject, use, image, iframe) and external refs', () => {
    const out = sanitizeSvg(
      wrap(
        `<foreignObject><body>x</body></foreignObject><use href="http://evil"/><image href="http://evil/x.png"/><iframe src="http://evil"></iframe>${RECT}`,
      ),
    );
    expect(out).not.toMatch(/foreignobject|<use\b|<image\b|<iframe/i);
    expect(out).not.toContain('evil');
    expect(out).not.toMatch(/href/i);
    expect(out).toContain('<rect');
  });

  it('drops javascript: and data: attribute values', () => {
    const out = sanitizeSvg(wrap('<rect x="1" y="1" width="5" height="5" fill="url(javascript:alert(1))"/><circle cx="5" cy="5" r="3"/>'));
    expect(out).not.toMatch(/javascript:|url\(/i);
    expect(out).toContain('<circle');
  });

  it('ensures a viewBox, xmlns and a white background rect', () => {
    const out = sanitizeSvg('<svg width="100" height="80"><circle cx="5" cy="5" r="3"/></svg>');
    expect(out).toMatch(/viewBox=/);
    expect(out).toMatch(/xmlns=/);
    expect(out).toMatch(/fill="#ffffff"/);
  });

  it('throws when there is no <svg>', () => {
    expect(() => sanitizeSvg('here is your diagram: a circle')).toThrow(InvalidSvgError);
  });

  it('throws when nothing drawable survives (e.g. a script-only svg)', () => {
    expect(() => sanitizeSvg('<svg viewBox="0 0 10 10"><script>alert(1)</script></svg>')).toThrow(InvalidSvgError);
  });

  it('strips comments, DOCTYPE and entity declarations', () => {
    const out = sanitizeSvg(`<!DOCTYPE svg><svg viewBox="0 0 10 10"><!-- c -->${RECT}</svg>`);
    expect(out).not.toMatch(/<!doctype|<!--/i);
    expect(out).toContain('<rect');
  });
});

describe('answerDiagram', () => {
  it('returns a sanitised SVG for a clean model response', async () => {
    fake.text = '```svg\n' + wrap(`${RECT}<text x="20" y="20" font-family="sans-serif">Sea</text>`) + '\n```';
    const buf = await answerDiagram('u1', answer, 'Explain the water cycle');
    const svg = buf.toString('utf8');
    expect(svg).toMatch(/^<svg/);
    expect(svg).toContain('<rect');
    expect(svg).toContain('Sea');
  });

  it('rejects a response whose only content is a script (route then refunds the credit)', async () => {
    fake.text = '<svg viewBox="0 0 10 10"><script>steal()</script></svg>';
    await expect(answerDiagram('u1', answer, 'q')).rejects.toBeInstanceOf(InvalidSvgError);
  });

  it('rejects a non-SVG response', async () => {
    fake.text = 'I cannot draw that, sorry.';
    await expect(answerDiagram('u1', answer, 'q')).rejects.toThrow();
  });
});
