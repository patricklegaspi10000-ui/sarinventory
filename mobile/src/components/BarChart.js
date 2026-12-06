import { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { C } from "../theme";

export default function BarChart({
  data,
  color = C.green,
  height = 130,
  formatValue = String,
  labelEvery = 1,
}) {
  const [picked, setPicked] = useState(null);
  const top = Math.max(0, ...data.map((d) => d.value));
  const max = Math.max(1, top);
  const item = picked !== null && data[picked] ? data[picked] : null;

  return (
    <View>
      <View style={styles.info}>
        {item ? (
          <Text style={styles.infoText}>
            {item.title}: <Text style={styles.infoValue}>{formatValue(item.value)}</Text>
          </Text>
        ) : (
          <Text style={styles.infoHint}>
            Highest: {formatValue(top)} · tap a bar for details
          </Text>
        )}
      </View>

      <View style={[styles.chart, { height }]}>
        {data.map((d, i) => {
          const h = d.value > 0 ? Math.max(4, (d.value / max) * height) : 2;
          const active = picked === i;
          return (
            <TouchableOpacity
              key={d.key}
              style={styles.col}
              activeOpacity={0.7}
              onPress={() => setPicked(active ? null : i)}
            >
              <View
                style={{
                  height: h,
                  width: "70%",
                  borderRadius: 4,
                  backgroundColor: d.value > 0 ? color : C.line,
                  opacity: picked === null || active ? 1 : 0.4,
                }}
              />
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.labels}>
        {data.map((d, i) => (
          <View key={d.key} style={styles.labelCol}>
            <Text style={styles.label} numberOfLines={1}>
              {i % labelEvery === 0 || i === data.length - 1 ? d.label : ""}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  info: { minHeight: 22, marginBottom: 8 },
  infoText: { fontSize: 14, color: C.ink },
  infoValue: { fontWeight: "700" },
  infoHint: { fontSize: 13, color: C.muted },
  chart: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  col: { flex: 1, height: "100%", justifyContent: "flex-end", alignItems: "center" },
  labels: { flexDirection: "row", marginTop: 6 },
  labelCol: { flex: 1, alignItems: "center" },
  label: { fontSize: 11, color: C.muted, width: 34, textAlign: "center" },
});