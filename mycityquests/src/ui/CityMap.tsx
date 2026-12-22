import { useWindowDimensions } from 'react-native';
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { AREAS } from '@/core/catalogue';
import type { AreaId } from '@/core/types';
import { C, F } from './theme';

const SHAPES: Record<AreaId, { d: string; x: number; y: number; fill: string; light?: boolean }> = {
  moor: { d: 'M10,44 Q58,20 116,34 L120,128 Q66,142 10,130 Z', x: 64, y: 88, fill: '#7DB36A' },
  jesmond: { d: 'M124,34 Q180,22 236,42 L234,132 Q178,136 128,128 Z', x: 180, y: 86, fill: '#3E8A5B', light: true },
  centre: { d: 'M10,138 Q66,150 126,136 L136,212 Q74,216 10,238 Z', x: 70, y: 182, fill: '#D9A441' },
  ouseburn: { d: 'M134,136 Q180,144 234,140 L250,206 Q240,226 222,232 L216,212 Q180,206 144,211 Z', x: 188, y: 180, fill: '#E2725B' },
  quayside: { d: 'M10,246 Q74,223 140,219 Q180,214 208,219 L214,238 Q170,234 134,242 Q70,250 10,272 Z', x: 172, y: 233, fill: '#8FC3DA' },
  gateshead: { d: 'M10,318 Q74,292 138,284 Q196,280 246,268 Q286,252 300,240 L300,366 Q150,388 10,366 Z', x: 150, y: 334, fill: '#A98BC4' },
  coast: { d: 'M244,44 Q290,24 318,42 Q306,74 320,108 Q308,150 322,184 Q290,196 260,200 L242,138 Z', x: 280, y: 112, fill: '#F0C987' },
};

/** A drawn map, not to scale. Areas gain their colour after the first quest finished there. */
export function CityMap({ unlocked, onPress }: { unlocked: AreaId[]; onPress: (area: AreaId) => void }) {
  const width = Math.min(useWindowDimensions().width, 620);
  return (
    <Svg width={width} height={(width * 390) / 360} viewBox="0 0 360 390">
      <Rect width={360} height={390} fill="#F3F5F2" />
      <Path d="M326,0 Q308,40 322,76 Q314,108 326,140 Q316,176 330,200 L360,200 L360,0 Z" fill={C.river} />
      <Path d="M-10,296 Q70,270 136,263 Q200,258 246,242 Q300,222 316,204 Q336,186 370,180" stroke={C.river} strokeWidth={30} fill="none" />
      {(Object.keys(SHAPES) as AreaId[]).map((id) => {
        const { d, x, y, fill, light } = SHAPES[id];
        const open = unlocked.includes(id);
        const words = AREAS[id].name.split(' ');
        const lines = id === 'coast' ? words : [AREAS[id].name];
        return (
          <G key={id} onPress={() => onPress(id)} accessibilityLabel={`${AREAS[id].name}, ${open ? 'unlocked' : 'not unlocked yet'}`}>
            <Path d={d} fill={open ? fill : '#E1E6E3'} stroke={open ? fill : '#9DACA8'} strokeWidth={1.5} strokeDasharray={open ? undefined : '4 4'} />
            {lines.map((line, i) => (
              <SvgText key={line} x={x} y={y + i * 18} fontFamily={F.heavy} fontSize={id === 'quayside' ? 14 : 17} textAnchor="middle" fill={open ? (light ? '#fff' : C.ink) : C.soft}>{line}</SvgText>
            ))}
          </G>
        );
      })}
      {/* Bridges: three plain decks, the Tyne Bridge arch, and the tilted Millennium Bridge */}
      <G stroke={C.ink} strokeWidth={3} strokeLinecap="round">
        <Line x1={40} y1={258} x2={46} y2={308} />
        <Line x1={70} y1={250} x2={76} y2={298} />
        <Line x1={104} y1={244} x2={109} y2={290} />
      </G>
      <Line x1={140} y1={244} x2={143} y2={286} stroke={C.bridge} strokeWidth={5} />
      <Path d="M140,244 Q166,264 143,286" stroke={C.bridge} strokeWidth={3.5} fill="none" />
      <Path d="M204,240 Q222,258 208,280 M204,240 Q196,260 208,280" stroke={C.ground} strokeWidth={3} fill="none" />
      <SvgText x={342} y={92} fontFamily={F.head} fontSize={13} textAnchor="middle" fill="#fff" rotation={90} origin="342,92">North Sea</SvgText>
      <SvgText x={275} y={236} fontFamily={F.head} fontSize={13} textAnchor="middle" fill="#fff" rotation={-26} origin="275,236">Tyne</SvgText>
    </Svg>
  );
}
