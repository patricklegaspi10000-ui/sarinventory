import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as SecureStore from "expo-secure-store";
import NetInfo from "@react-native-community/netinfo";
import client from "../api/client";
import { C, money } from "../theme";
import LiveClock from "../components/LiveClock";

const ACTIONS = [
  { label: "Products", hint: "View and edit items", screen: "Products", icon: "cube-outline" },
  { label: "Restock", hint: "Receive new stock", screen: "Restock", icon: "add-circle-outline" },
  { label: "Stock history", hint: "Received and sold", screen: "StockHistory", icon: "swap-vertical-outline" },
  { label: "Alerts", hint: "Low stock and expiry", screen: "Alerts", icon: "notifications-outline" },
  { label: "Sales history", hint: "Past sales and totals", screen: "SalesHistory", icon: "receipt-outline" },
  { label: "Analytics", hint: "Best and least sold", screen: "Analytics", icon: "trending-up-outline", ownerOnly: true },
  { label: "Categories", hint: "Organize items", screen: "Categories", icon: "pricetags-outline" },
  { label: "Reports", hint: "Sales and stock summary", screen: "Reports", icon: "bar-chart-outline", ownerOnly: true },
  { label: "Staff", hint: "Helpers and code", screen: "Staff", icon: "people-outline", ownerOnly: true },
];

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function lastSevenDays(byDay) {
  const map = {};
  (byDay || []).forEach((d) => {
    map[d.date] = d.revenue;
  });
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push({
      key: ymd(d),
      letter: DAY_LETTERS[d.getDay()],
      revenue: map[ymd(d)] || 0,
      today: i === 0,
    });
  }
  return out;
}

function whenOf(iso) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (ymd(d) === ymd(new Date())) return time;
  return (
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ", " + time
  );
}

export default function DashboardScreen({ navigation, route }) {
  const [summary, setSummary] = useState({
    salesToday: 0,
    salesCount: 0,
    productCount: 0,
    lowStock: [],
  });
  const [alerts, setAlerts] = useState(null);
  const [recent, setRecent] = useState([]);
  const [report, setReport] = useState(null);
  const [online, setOnline] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const user = route?.params?.user;
  const name = user?.name ?? user?.username;
  const role = user?.role;
  const isOwner = !role || role === "owner";

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setOnline(state.isConnected !== false && state.isInternetReachable !== false);
    });
    return unsubscribe;
  }, []);

  const load = useCallback(async () => {
    const [dash, al, sales, rep] = await Promise.allSettled([
      client.get("/dashboard"),
      client.get("/alerts"),
      client.get("/sales", { params: { period: "week" } }),
      isOwner
        ? client.get("/reports", { params: { period: "weekly" } })
        : Promise.resolve(null),
    ]);

    if (dash.status === "fulfilled") {
      setSummary(dash.value.data);
      setError("");
    } else {
      const status = dash.reason?.response?.status;
      setError(
        status
          ? `Request failed (${status}). ${dash.reason.response.data?.message ?? ""}`
          : "Can't reach the server. Pull down to try again."
      );
    }
    if (al.status === "fulfilled") setAlerts(al.value.data);
    if (sales.status === "fulfilled") setRecent(sales.value.data.sales.slice(0, 3));
    if (rep.status === "fulfilled" && rep.value) setReport(rep.value.data);
  }, [isOwner]);

  useEffect(() => {
    load().finally(() => setLoading(false));
    const unsubscribe = navigation.addListener("focus", load);
    return unsubscribe;
  }, [load, navigation]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const go = (screen) => {
    if (navigation.getState().routeNames.includes(screen)) {
      navigation.navigate(screen, { user });
    } else {
      Alert.alert("Not connected yet", `Add the ${screen} screen in App.js first.`);
    }
  };

  function confirmLogout() {
    Alert.alert("Log out", "Log out of SarInventory?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Log out",
        style: "destructive",
        onPress: async () => {
          await SecureStore.deleteItemAsync("token");
          await SecureStore.deleteItemAsync("role");
          navigation.replace("Login");
        },
      },
    ]);
  }

  const { salesToday, salesCount, productCount, lowStock } = summary;

  // comparison with yesterday (owner only, from the weekly report)
  let compare = null;
  if (report) {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const row = (report.byDay || []).find((d) => d.date === ymd(y));
    const yRev = row ? row.revenue : 0;
    const diff = salesToday - yRev;
    if (diff > 0) compare = { up: true, text: `${money(diff)} more than yesterday` };
    else if (diff < 0) compare = { up: false, text: `${money(-diff)} less than yesterday` };
    else if (yRev > 0) compare = { up: true, text: "Same as yesterday" };
  }

  // alert strip
  const lowList = alerts ? alerts.lowStock : lowStock;
  const expList = alerts ? alerts.expiring : [];
  const outCount = lowList.filter((p) => p.quantity === 0).length;
  const lowOnly = lowList.length - outCount;
  const hasExpired = expList.some((p) => p.expired);
  const issues = [];
  if (outCount) issues.push(`${outCount} out of stock`);
  if (lowOnly) issues.push(`${lowOnly} low on stock`);
  if (expList.length) issues.push(`${expList.length} near expiry`);
  const critical = outCount > 0 || hasExpired;

  // 7-day chart (owner only)
  const days = report ? lastSevenDays(report.byDay) : [];
  const maxRev = Math.max(1, ...days.map((d) => d.revenue));

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={C.green} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={styles.greeting}>{name ? `Hi, ${name}` : "Welcome"}</Text>
          {!!summary.storeName && <Text style={styles.store}>{summary.storeName}</Text>}
          <LiveClock style={styles.date} />
        </View>
        <TouchableOpacity style={styles.logout} onPress={confirmLogout}>
          <Ionicons name="log-out-outline" size={22} color={C.ink} />
        </TouchableOpacity>
      </View>

      <View style={styles.badgeRow}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{isOwner ? "Owner" : "Helper"}</Text>
        </View>
        <View style={[styles.pill, online ? styles.pillOn : styles.pillOff]}>
          <View style={[styles.dot, { backgroundColor: online ? C.green : "#8A8F8C" }]} />
          <Text style={[styles.pillText, { color: online ? C.green : "#5E6461" }]}>
            {online ? "Online" : "Offline"}
          </Text>
        </View>
      </View>

      {!!error && <Text style={styles.error}>{error}</Text>}

      <View style={styles.hero}>
        <Text style={styles.heroLabel}>Sales today</Text>
        <Text style={styles.heroValue}>{money(salesToday)}</Text>
        <Text style={styles.heroSub}>
          {salesCount} {salesCount === 1 ? "sale" : "sales"} recorded
        </Text>
        {compare && (
          <Text style={styles.heroCompare}>
            {compare.up ? "▲" : "▼"} {compare.text}
          </Text>
        )}
        <TouchableOpacity style={styles.cta} onPress={() => go("Sales")} activeOpacity={0.85}>
          <Ionicons name="cart-outline" size={20} color={C.green} />
          <Text style={styles.ctaText}>Record a sale</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => go("Alerts")}
        style={[
          styles.strip,
          issues.length === 0 && styles.stripOk,
          issues.length > 0 && !critical && styles.stripWarn,
          critical && styles.stripCritical,
        ]}
      >
        <Ionicons
          name={issues.length === 0 ? "checkmark-circle" : "warning"}
          size={22}
          color={issues.length === 0 ? C.green : critical ? C.red : C.warnText}
        />
        <Text
          style={[
            styles.stripText,
            { color: issues.length === 0 ? C.green : critical ? C.red : C.warnText },
          ]}
          numberOfLines={2}
        >
          {issues.length === 0 ? "All stocked and fresh" : issues.join(" · ")}
        </Text>
        <Ionicons
          name="chevron-forward"
          size={18}
          color={issues.length === 0 ? C.green : critical ? C.red : C.warnText}
        />
      </TouchableOpacity>

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{productCount}</Text>
          <Text style={styles.statLabel}>Products</Text>
        </View>
        {report && (
          <View style={styles.stat}>
            <Text style={styles.statValue}>{money(report.sales.revenue)}</Text>
            <Text style={styles.statLabel}>Last 7 days</Text>
          </View>
        )}
      </View>

      {isOwner && report && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Last 7 days</Text>
          <View style={styles.chart}>
            {days.map((d) => (
              <View key={d.key} style={styles.barCol}>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: Math.max(4, (d.revenue / maxRev) * 70),
                        backgroundColor: d.today ? C.green : "#9CC9BA",
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.barLabel, d.today && { color: C.green, fontWeight: "700" }]}>
                  {d.letter}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>Recent sales</Text>
          <TouchableOpacity onPress={() => go("SalesHistory")}>
            <Text style={styles.link}>See all</Text>
          </TouchableOpacity>
        </View>
        {recent.length === 0 ? (
          <Text style={styles.empty}>No sales yet. Tap "Record a sale" to start.</Text>
        ) : (
          recent.map((s, i) => (
            <View key={s._id} style={[styles.saleRow, i > 0 && styles.saleBorder]}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={styles.saleName} numberOfLines={1}>
                  {s.productName}
                </Text>
                <Text style={styles.saleSub}>
                  {s.quantity} × {money(s.unitPrice)} · {whenOf(s.createdAt)}
                </Text>
              </View>
              <Text style={styles.saleTotal}>{money(s.total)}</Text>
            </View>
          ))
        )}
      </View>

      <Text style={styles.section}>Quick actions</Text>
      <View style={styles.grid}>
        {ACTIONS.filter((a) => !a.ownerOnly || isOwner).map((a) => (
          <TouchableOpacity
            key={a.screen}
            style={styles.action}
            activeOpacity={0.7}
            onPress={() => go(a.screen)}
          >
            <View style={styles.iconWrap}>
              <Ionicons name={a.icon} size={22} color={C.green} />
            </View>
            <Text style={styles.actionLabel}>{a.label}</Text>
            <Text style={styles.actionHint}>{a.hint}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 20, paddingTop: 56, paddingBottom: 40 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg },
  top: { flexDirection: "row", alignItems: "flex-start" },
  greeting: { fontSize: 24, fontWeight: "700", color: C.ink },
  store: { fontSize: 15, color: C.green, fontWeight: "600", marginTop: 2 },
  date: { fontSize: 13, color: C.muted, marginTop: 2 },
  logout: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeRow: { flexDirection: "row", alignItems: "center", marginTop: 10, marginBottom: 16 },
  badge: {
    backgroundColor: C.greenSoft,
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 12,
    marginRight: 8,
  },
  badgeText: { color: C.green, fontSize: 13, fontWeight: "700" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  pillOn: { backgroundColor: C.greenSoft },
  pillOff: { backgroundColor: "#E6E8E7" },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  pillText: { fontSize: 13, fontWeight: "700" },
  error: {
    backgroundColor: C.redBg,
    color: C.red,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
    fontSize: 14,
  },
  hero: { backgroundColor: C.green, borderRadius: 20, padding: 22, marginBottom: 12 },
  heroLabel: { color: "#BFE3D8", fontSize: 15 },
  heroValue: { color: "#FFFFFF", fontSize: 38, fontWeight: "700", marginTop: 4 },
  heroSub: { color: "#BFE3D8", fontSize: 14, marginTop: 4 },
  heroCompare: { color: "#FFFFFF", fontSize: 14, fontWeight: "600", marginTop: 6 },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 18,
  },
  ctaText: { color: C.green, fontWeight: "700", fontSize: 16, marginLeft: 8 },
  strip: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  stripOk: { backgroundColor: C.greenSoft },
  stripWarn: { backgroundColor: C.warnBg },
  stripCritical: { backgroundColor: C.redBg },
  stripText: { flex: 1, fontSize: 15, fontWeight: "700", marginHorizontal: 10 },
  statsRow: { flexDirection: "row", marginBottom: 12 },
  stat: {
    flex: 1,
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 16,
    marginRight: 8,
  },
  statValue: { fontSize: 22, fontWeight: "700", color: C.ink },
  statLabel: { fontSize: 13, color: C.muted, marginTop: 2 },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16, marginBottom: 12 },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle: { fontSize: 16, fontWeight: "700", color: C.ink },
  link: { color: C.green, fontWeight: "700", fontSize: 14 },
  chart: { flexDirection: "row", justifyContent: "space-between", marginTop: 12 },
  barCol: { flex: 1, alignItems: "center" },
  barTrack: { height: 74, justifyContent: "flex-end" },
  bar: { width: 22, borderRadius: 6 },
  barLabel: { fontSize: 12, color: C.muted, marginTop: 6 },
  empty: { color: C.muted, fontSize: 14, paddingVertical: 14 },
  saleRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
  saleBorder: { borderTopWidth: 1, borderTopColor: C.line },
  saleName: { fontSize: 15, fontWeight: "600", color: C.ink },
  saleSub: { fontSize: 12, color: C.muted, marginTop: 2 },
  saleTotal: { fontSize: 15, fontWeight: "700", color: C.ink },
  section: { fontSize: 17, fontWeight: "700", color: C.ink, marginTop: 8, marginBottom: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  action: {
    width: "48%",
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: C.line,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.greenSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  actionLabel: { fontSize: 16, fontWeight: "700", color: C.ink },
  actionHint: { fontSize: 13, color: C.muted, marginTop: 4 },
});