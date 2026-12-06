import { useId } from 'react';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { BODY, buildAvatar, HEAD, type El, type Fill, type Grad } from '@/lib/world/avatar';
import type { AvatarConfig } from '@/lib/world/types';

/**
 * A polished, illustrated profile portrait drawn from an AvatarConfig and any equipped shop items.
 * All of the geometry lives in lib/world/avatar-art (buildAvatar); this component only maps the
 * resulting shape descriptors onto react-native-svg, which renders natively and on the web.
 *
 * Ids (gradients and clip paths) are namespaced per instance so many avatars can share a screen
 * (list rows, leaderboards) without their SVG defs colliding.
 */
export function Avatar({ config, size = 96, ring }: { config: AvatarConfig; size?: number; ring?: string }) {
  const pfx = `a${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { defs, els } = buildAvatar(config);
  const ref = (id: string) => `url(#${pfx}${id})`;
  const paint = (f: Fill | undefined): string | undefined =>
    f === undefined ? undefined : typeof f === 'string' ? f : ref(f.g);

  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Defs>
        <ClipPath id={`${pfx}clip`}>
          <Circle cx={60} cy={60} r={60} />
        </ClipPath>
        <ClipPath id={`${pfx}body`}>
          <Path d={BODY} />
        </ClipPath>
        <ClipPath id={`${pfx}head`}>
          <Path d={HEAD} />
        </ClipPath>
        {defs.map((d) => renderGrad(d, pfx))}
      </Defs>
      <G clipPath={`url(#${pfx}clip)`}>{els.map((el, i) => renderEl(el, i, pfx, ref, paint))}</G>
      {ring ? <Circle cx={60} cy={60} r={58.5} stroke={ring} strokeWidth={3} fill="none" /> : null}
    </Svg>
  );
}

function renderGrad(d: Grad, pfx: string) {
  const stops = d.stops.map((s, i) => <Stop key={i} offset={s.o} stopColor={s.c} stopOpacity={s.op ?? 1} />);
  if (d.kind === 'radial')
    return (
      <RadialGradient key={d.id} id={`${pfx}${d.id}`} cx={d.cx} cy={d.cy} r={d.r} fx={d.fx} fy={d.fy} gradientUnits="userSpaceOnUse">
        {stops}
      </RadialGradient>
    );
  return (
    <LinearGradient key={d.id} id={`${pfx}${d.id}`} x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} gradientUnits="userSpaceOnUse">
      {stops}
    </LinearGradient>
  );
}

function renderEl(
  el: El,
  key: number,
  pfx: string,
  ref: (id: string) => string,
  paint: (f: Fill | undefined) => string | undefined,
): React.ReactNode {
  const clip = 'clip' in el && el.clip ? { clipPath: ref(el.clip) } : null;
  type Shape = Exclude<El, { t: 'text' } | { t: 'g' }>;
  const common = (e: Shape) => ({
    fill: paint(e.fill) ?? 'none',
    stroke: paint(e.stroke),
    strokeWidth: e.sw,
    opacity: e.op,
    ...clip,
  });
  switch (el.t) {
    case 'rect':
      return <Rect key={key} x={el.x} y={el.y} width={el.w} height={el.h} rx={el.rx} ry={el.rx} {...common(el)} />;
    case 'circle':
      return <Circle key={key} cx={el.cx} cy={el.cy} r={el.r} {...common(el)} />;
    case 'ellipse':
      return <Ellipse key={key} cx={el.cx} cy={el.cy} rx={el.rx} ry={el.ry} {...common(el)} />;
    case 'path':
      return (
        <Path
          key={key}
          d={el.d}
          strokeLinecap={el.cap ?? 'round'}
          strokeLinejoin={el.join ?? 'round'}
          {...common(el)}
        />
      );
    case 'text':
      return (
        <SvgText
          key={key}
          x={el.x}
          y={el.y}
          fontSize={el.size}
          fill={el.fill}
          fontWeight={el.weight}
          textAnchor={el.anchor ?? 'middle'}
          opacity={el.op}>
          {el.value}
        </SvgText>
      );
    case 'g':
      return (
        <G key={key} opacity={el.op} {...(el.clip ? { clipPath: ref(el.clip) } : null)}>
          {el.children.map((child, i) => renderEl(child, i, pfx, ref, paint))}
        </G>
      );
  }
}
