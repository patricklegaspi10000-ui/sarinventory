import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import client from "../api/client";
import { C, money } from "../theme";
import BarChart from "../components/BarChart";

const PERIODS = [
  { label: "7 days", value: "week" },
  { label: "30 days", value: "month" },
  { label: "All time", value: "all" },
];

const METRICS = [
  { label: "Sales (₱)", value: "revenue" },
  { label: "Pieces sold", value: "units" },
];

const parse = (key) => new Date(key + "T00:00:00");
const fullDate = (key) =>
  parse(key).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
const shortDate = (key) =>
  parse(key).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

export default function SalesAnalyticsScreen({ navigation }) {
  const [period, setPeriod] = useState("week");
  const [metric, setMetric] = useState("revenue");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await client.get("/analytics/sales", { params: { period } });
      setData(res.data);
      setError("");
    } catch (err) {
      const status = err.response?.status;
      setError(
        status === 403
          ? "Only the store owner can view analytics."
          : status
          ? `Request failed (${status}). ${err.response.data?.message ?? ""}`
          : "Can't reach the server. Pull down to try again."
      );
    }
  }, [period]);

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

  let salesChart = [];
  let receivedChart = [];
  let weekly = true;
  if (data) {
    weekly = data.series.length <= 7;
    const label = (key) =>
      weekly
        ? parse(key).toLocaleDateString("en-US", { weekday: "short" })
        : String(parse(key).getDate());
    salesChart = data.series.map((s) => ({
      key: s.date,
      label: label(s.date),
      title: fullDate(s.date),
      value: metric === "revenue" ? s.revenue : s.units,
    }));
    receivedChart = data.receivedSeries.map((s) => ({
      key: s.date,
      label: label(s.date),
      title: fullDate(s.date),
      value: s.pieces,
    }));
  }

  const maxUnits = data ? Math.max(1, ...data.bestSellers.map((b) => b.units)) : 1;
  const sameDay = data && data.bestDay && data.worstDay && data.bestDay.date === data.worstDay.date;

  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={22} color={C.ink} />
        </TouchableOpacity>
        <Text style={styles.title}>Sales analytics</Text>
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

      {!!error && <Text style={styles.error}>{error}</Text>}

      {loading ? (
        <ActivityIndicator size="large" color={C.green} style={{ marginTop: 40 }} />
      ) : (
        data && (
          <ScrollView
            contentContainerStyle={{ paddingBottom: 40 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          >
            <View style={styles.hero}>
              <Text style={styles.heroLabel}>Total sales</Text>
              <Text style={styles.heroValue}>{money(data.summary.revenue)}</Text>
              <Text style={styles.heroSub}>
                {data.summary.count} {data.summary.count === 1 ? "sale" : "sales"} ·{" "}
                {data.summary.units} pcs sold
              </Text>
              <Text style={styles.heroSub}>
                About {money(data.summary.averagePerDay)} per day
              </Text>
            </View>

            <Text style={styles.section}>Sales per day</Text>
            <View style={styles.card}>
              <View style={styles.chips}>
                {METRICS.map((m) => (
                  <TouchableOpacity
                    key={m.value}
                    style={[styles.chip, metric === m.value && styles.chipActive]}
                    onPress={() => setMetric(m.value)}
                  >
                    <Text style={[styles.chipText, metric === m.value && styles.chipTextActive]}>
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <BarChart
                data={salesChart}
                labelEvery={weekly ? 1 : 5}
                formatValue={metric === "revenue" ? money : (v) => `${v} pcs`}
              />
              {data.period === "all" && data.summary.days > 31 && (
                <Text style={styles.note}>The graph shows the last 31 days.</Text>
              )}
            </View>

            <View style={styles.dayRow}>
              <View style={[styles.dayCard, styles.bestCard, { marginRight: 6 }]}>
                <Text style={styles.dayTag}>Best day</Text>
                {data.bestDay ? (
                  <>
                    <Text style={styles.dayDate}>{shortDate(data.bestDay.date)}</Text>
                    <Text style={styles.dayValue}>{money(data.bestDay.revenue)}</Text>
                    <Text style={styles.daySub}>
                      {data.bestDay.count} {data.bestDay.count === 1 ? "sale" : "sales"} ·{" "}
                      {data.bestDay.units} pcs
                    </Text>
                  </>
                ) : (
                  <Text style={styles.daySub}>No sales yet</Text>
                )}
              </View>
              <View style={[styles.dayCard, styles.slowCard, { marginLeft: 6 }]}>
                <Text style={[styles.dayTag, { color: C.warnText }]}>Slowest day</Text>
                {data.worstDay && !sameDay ? (
                  <>
                    <Text style={styles.dayDate}>{shortDate(data.worstDay.date)}</Text>
                    <Text style={[styles.dayValue, { color: C.warnText }]}>
                      {money(data.worstDay.revenue)}
                    </Text>
                    <Text style={styles.daySub}>
                      {data.worstDay.count} {data.worstDay.count === 1 ? "sale" : "sales"} ·{" "}
                      {data.worstDay.units} pcs
                    </Text>
                  </>
                ) : (
                  <Text style={styles.daySub}>
                    {sameDay ? "Only one day has sales so far" : "No sales yet"}
                  </Text>
                )}
              </View>
            </View>
            <Text style={styles.note}>
              {data.summary.daysWithoutSales} of {data.summary.days}{" "}
              {data.summary.days === 1 ? "day" : "days"} had no sales. The slowest day only counts
              days that had at least one sale.
            </Text>

            <Text style={styles.section}>Best sellers</Text>
            <View style={styles.card}>
              {data.bestSellers.length === 0 ? (
                <Text style={styles.muted}>No sales in this period.</Text>
              ) : (
                data.bestSellers.map((b, i) => (
                  <View key={b.id} style={[styles.item, i > 0 && styles.itemBorder]}>
                    <View style={styles.itemHead}>
                      <Text style={styles.rank}>{i + 1}</Text>
                      <Text style={styles.name} numberOfLines={1}>
                        {b.name}
                      </Text>
                      <Text style={styles.amount}>{b.units} sold</Text>
                    </View>
                    <View style={styles.track}>
                      <View
                        style={[
                          styles.fill,
                          { width: `${Math.max(4, (b.units / maxUnits) * 100)}%` },
                        ]}
                      />
                    </View>
                    <Text style={styles.sub}>{money(b.revenue)} in sales</Text>
                  </View>
                ))
              )}
            </View>

            <Text style={styles.section}>Least sold</Text>
            <View style={styles.card}>
              {data.leastSold.length === 0 ? (
                <Text style={styles.muted}>No products yet.</Text>
              ) : (
                data.leastSold.map((p, i) => (
                  <View key={p.id} style={[styles.simpleRow, i > 0 && styles.itemBorder]}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.name} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text style={styles.sub}>{p.stock} in stock</Text>
                    </View>
                    <Text style={[styles.amount, p.units === 0 && { color: C.warnText }]}>
                      {p.units === 0 ? "No sales" : `${p.units} sold`}
                    </Text>
                  </View>
                ))
              )}
            </View>

            <Text style={styles.section}>Stock received</Text>
            <View style={styles.card}>
              <Text style={styles.receivedValue}>{data.received.pieces} pcs</Text>
              <Text style={styles.receivedSub}>
                from {data.received.count} {data.received.count === 1 ? "restock" : "restocks"}
                {data.period === "all" ? " in total" : ""}
              </Text>
              <View style={{ height: 14 }} />
              <BarChart
                data={receivedChart}
                color="#2F6F9F"
                height={90}
                labelEvery={weekly ? 1 : 5}
                formatValue={(v) => `${v} pcs`}
              />
              <TouchableOpacity onPress={() => navigation.navigate("StockHistory")}>
                <Text style={styles.link}>View stock history</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        )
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
  chips: { flexDirection: "row", flexWrap: "wrap", marginBottom: 12 },
  chip: {
    borderWidth: 1,
    borderColor: C.green,
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 6,
    backgroundColor: C.card,
  },
  chipActive: { backgroundColor: C.green },
  chipText: { color: C.green, fontWeight: "600" },
  chipTextActive: { color: "#fff" },
  error: {
    backgroundColor: C.redBg,
    color: C.red,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
    fontSize: 14,
  },
  hero: { backgroundColor: C.green, borderRadius: 20, padding: 22 },
  heroLabel: { color: "#BFE3D8", fontSize: 15 },
  heroValue: { color: "#FFFFFF", fontSize: 34, fontWeight: "700", marginTop: 4 },
  heroSub: { color: "#BFE3D8", fontSize: 14, marginTop: 4 },
  section: { fontSize: 17, fontWeight: "700", color: C.ink, marginTop: 22, marginBottom: 10 },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16 },
  note: { fontSize: 12, color: C.muted, marginTop: 10 },
  dayRow: { flexDirection: "row", marginTop: 12 },
  dayCard: { flex: 1, borderRadius: 16, padding: 14 },
  bestCard: { backgroundColor: C.greenSoft },
  slowCard: { backgroundColor: C.warnBg },
  dayTag: { fontSize: 13, fontWeight: "700", color: C.green },
  dayDate: { fontSize: 15, fontWeight: "700", color: C.ink, marginTop: 6 },
  dayValue: { fontSize: 22, fontWeight: "700", color: C.green, marginTop: 2 },
  daySub: { fontSize: 12, color: C.muted, marginTop: 4 },
  muted: { color: C.muted, fontSize: 15, paddingVertical: 12 },
  item: { paddingVertical: 12 },
  itemBorder: { borderTopWidth: 1, borderTopColor: C.line },
  itemHead: { flexDirection: "row", alignItems: "center" },
  rank: { width: 24, fontSize: 16, fontWeight: "700", color: C.green },
  name: { flex: 1, fontSize: 15, fontWeight: "600", color: C.ink },
  amount: { fontSize: 14, fontWeight: "700", color: C.ink },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: C.greenSoft,
    marginTop: 8,
    marginLeft: 24,
  },
  fill: { height: 8, borderRadius: 4, backgroundColor: C.green },
  sub: { fontSize: 12, color: C.muted, marginTop: 4 },
  simpleRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
  receivedValue: { fontSize: 26, fontWeight: "700", color: C.ink },
  receivedSub: { fontSize: 14, color: C.muted, marginTop: 2 },
  link: { color: C.green, fontWeight: "700", marginTop: 14, fontSize: 14 },
});