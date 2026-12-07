import { Text, View } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';

import type { MarkStatus } from '@/api/country-marks';
import { useColors } from '@/lib/theme';
import { fitView, WORLD } from '@/lib/world-map';

// Countries coloured by the user's marks, on web and phones. Wishlist is striped, so it does not rely on colour alone.
export function WorldMap({ marks, className = 'min-h-64 flex-1' }: { marks: Map<string, MarkStatus>; className?: string }) {
  const c = useColors(); // SVG fills need real colour strings, not the className CSS variables
  const visited = [...marks.values()].filter((s) => s === 'visited').length;
  return (
    <View className={`gap-2 ${className}`}>
      <View
        className="flex-1 overflow-hidden rounded-2xl bg-sky"
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Map: ${visited} countries visited, ${marks.size - visited} on wishlist`}>
        <Svg width="100%" height="100%" viewBox={fitView(marks).join(' ')} preserveAspectRatio="xMidYMid meet">
          <Defs>
            <Pattern id="wishlist-stripes" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <Rect width={6} height={6} fill={c.lime} />
              <Rect width={2.5} height={6} fill={c['base-100']} />
            </Pattern>
          </Defs>
          {WORLD.map(([code, path]) => {
            const status = marks.get(code);
            const fill = status === 'visited' ? c.accent : status === 'wishlist' ? 'url(#wishlist-stripes)' : c['base-100'];
            return <Path key={code} d={path} fill={fill} stroke={c.sky} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />;
          })}
        </Svg>
      </View>
      <View className="flex-row flex-wrap justify-center gap-4">
        <Legend className="bg-lime" label="Wishlist (striped)" />
        <Legend className="bg-accent" label="Visited" />
        <Legend className="border border-base-300 bg-base-100" label="Not visited" />
      </View>
    </View>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View className={`h-3 w-3 rounded-full ${className}`} />
      <Text className="text-sm text-base-content opacity-70">{label}</Text>
    </View>
  );
}
