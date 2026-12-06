import { useCallback, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import client from "../api/client";
import { C, money } from "../theme";
import ProductPicker from "../components/ProductPicker";

const TYPES = [
  { label: "All", value: "all" },
  { label: "Received", value: "in" },
  { label: "Sold", value: "out" },
];

const PERIODS = [
  { label: "Today", value: "today" },
  { label: "7 days", value: "week" },
  { label: "30 days", value: "month" },
  { label: "All time", value: "all" },
];

function plural(unit, n) {
  if (n === 1 || unit === "pcs") return unit;
  return /[sx]$/.test(unit) ? unit + "es" : unit + "s";
}

function formatWhen(iso) {
  const d = new Date(iso);
  return (
    d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
    " · " +
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
  );
}

export default function StockHistoryScreen({ navigation }) {
  const [product, setProduct] = useState(null);
  const [type, setType] = useState("all");
  const [period, setPeriod] = useState("week");
  const [data, setData] = useState({ items: [], totals: { received: 0, sold: 0 } });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await client.get("/stock-history", {
        params: {
          productId: product ? product._id : undefined,
          type: type === "all" ? undefined : type,
          period: period === "all" ? undefined : period,
        },
      });
      setData(res.data);
      setError("");
    } catch (err) {
      const status = err.response?.status;
      setError(
        status
          ? `Request failed (${status}). ${err.response.data?.message ?? ""}`
          : "Can't reach the server. Pull down to try again."
      );
    }
  }, [product, type, period]);

  useFocusEffect(
    useCallback(() => {
      load().finally(() => setLoading(false));
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={22} color={C.ink} />
        </TouchableOpacity>
        <Text style={styles.title}>Stock history</Text>
      </View>

      <ProductPicker value={product} onChange={setProduct} allowAll />

      <View style={styles.chips}>
        {TYPES.map((t) => (
          <TouchableOpacity
            key={t.value}
            style={[styles.chip, type === t.value && styles.chipActive]}
            onPress={() => setType(t.value)}
          >
            <Text style={[styles.chipText, type === t.value && styles.chipTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.chips}>
        {PERIODS.map((p) => (
          <TouchableOpacity
            key={p.value}
            style={[styles.chip, period === p.value && styles.chipActive]}
            onPress={() => setPeriod(p.value)}
          >
            <Text style={[styles.chipText, period === p.value && styles.chipTextActive]}>
              {p.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.tiles}>
        <View style={[styles.tile, { marginRight: 6 }]}>
          <Text style={[styles.tileValue, { color: C.green }]}>+{data.totals.received}</Text>
          <Text style={styles.tileLabel}>pcs received</Text>
        </View>
        <View style={[styles.tile, { marginLeft: 6 }]}>
          <Text style={[styles.tileValue, { color: C.red }]}>-{data.totals.sold}</Text>
          <Text style={styles.tileLabel}>pcs sold</Text>
        </View>
      </View>

      {!!error && <Text style={styles.error}>{error}</Text>}

      {loading ? (
        <ActivityIndicator size="large" color={C.green} style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={data.items}
          keyExtractor={(i) => `${i.type}-${i.id}`}
          contentContainerStyle={{ paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={<Text style={styles.empty}>No stock movements found.</Text>}
          renderItem={({ item }) => {
            const received = item.type === "in";
            return (
              <View style={styles.row}>
                <View style={[styles.iconWrap, { backgroundColor: received ? C.greenSoft : C.redBg }]}>
                  <Ionicons
                    name={received ? "arrow-down" : "arrow-up"}
                    size={18}
                    color={received ? C.green : C.red}
                  />
                </View>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.productName}
                  </Text>
                  <Text style={styles.sub}>
                    {received
                      ? item.unit !== "pcs"
                        ? `Received ${item.quantity} ${plural(item.unit, item.quantity)} × ${item.unitsPerPack} pcs`
                        : "Received"
                      : `Sold · ${money(item.total || 0)}`}
                  </Text>
                  <Text style={styles.sub}>
                    {formatWhen(item.at)}
                    {item.by ? ` · ${item.by}` : ""}
                  </Text>
                </View>
                <Text style={[styles.amount, { color: received ? C.green : C.red }]}>
                  {received ? "+" : "-"}
                  {item.pieces} pcs
                </Text>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 20, paddingTop: 56 },
  top: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  title: { fontSize: 24, fontWeight: "700", color: C.ink },
  chips: { flexDirection: "row", flexWrap: "wrap", marginTop: 12 },
  chip: {
    borderWidth: 1,
    borderColor: C.green,
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginRight: 8,
    backgroundColor: C.card,
  },
  chipActive: { backgroundColor: C.green },
  chipText: { color: C.green, fontWeight: "600" },
  chipTextActive: { color: "#fff" },
  tiles: { flexDirection: "row", marginVertical: 14 },
  tile: { flex: 1, backgroundColor: C.card, borderRadius: 14, padding: 14 },
  tileValue: { fontSize: 24, fontWeight: "700" },
  tileLabel: { fontSize: 13, color: C.muted, marginTop: 2 },
  error: {
    backgroundColor: C.redBg,
    color: C.red,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
    fontSize: 14,
  },
  empty: { textAlign: "center", color: C.muted, marginTop: 40, fontSize: 15 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  name: { fontSize: 15, fontWeight: "700", color: C.ink },
  sub: { fontSize: 12, color: C.muted, marginTop: 2 },
  amount: { fontSize: 15, fontWeight: "700" },
});