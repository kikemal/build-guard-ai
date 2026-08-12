import { View, Text, StyleSheet } from "react-native";
import Svg, { Rect } from "react-native-svg";

export interface MobileZone {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Simplified SVG floor overlay highlighting hot zones.
 */
export function HotZoneMap({
  zones,
  hotZoneIds,
}: {
  zones: MobileZone[];
  hotZoneIds: string[];
}) {
  const hot = new Set(hotZoneIds);
  return (
    <View style={styles.wrap}>
      <Svg width="100%" height="240" viewBox="0 0 100 100">
        <Rect x="0" y="0" width="100" height="100" fill="#111318" />
        {zones.map((zone) => (
          <Rect
            key={zone.id}
            x={zone.x}
            y={zone.y}
            width={zone.width}
            height={zone.height}
            fill={hot.has(zone.id) ? "rgba(251,191,36,0.45)" : "rgba(100,100,100,0.25)"}
            stroke={hot.has(zone.id) ? "#fbbf24" : "#64748b"}
            strokeWidth="0.6"
          />
        ))}
      </Svg>
      <Text style={styles.caption}>{zones.length} zones · {hotZoneIds.length} hot</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 8,
    overflow: "hidden",
    borderColor: "#252830",
    borderWidth: 1,
    backgroundColor: "#161920",
  },
  caption: {
    color: "#64748b",
    fontSize: 11,
    padding: 8,
    fontFamily: "monospace",
  },
});
