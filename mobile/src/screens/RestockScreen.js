import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import client from "../api/client";
import { C, errorText } from "../theme";
import ProductPicker from "../components/ProductPicker";

const UNITS = ["pcs", "pack", "box", "case"];

function plural(unit, n) {
  if (n === 1 || unit === "pcs") return unit;
  return /[sx]$/.test(unit) ? unit + "es" : unit + "s";
}

export default function RestockScreen({ navigation, route }) {
  const [product, setProduct] = useState(null);
  const [qtyText, setQtyText] = useState("1");
  const [unit, setUnit] = useState("pcs");
  const [perPackText, setPerPackText] = useState("12");
  const [expiry, setExpiry] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  // a code came back from the Scanner screen
  useEffect(() => {
    const code = route.params?.scannedCode;
    if (!code) return;
    (async () => {
      try {
        const res = await client.get(`/products/barcode/${encodeURIComponent(code)}`);
        setProduct(res.data);
        setMessage(null);
      } catch (err) {
        if (err.response && err.response.status === 404) {
          setMessage({ type: "error", text: "Product not found" });
        } else {
          setMessage({ type: "error", text: errorText(err) });
        }
      }
    })();
  }, [route.params?.scannedAt]);

  const qty = parseInt(qtyText, 10) || 0;
  const perPack = unit === "pcs" ? 1 : parseInt(perPackText, 10) || 0;
  const pieces = qty * perPack;

  function step(delta) {
    setQtyText(String(Math.max(1, qty + delta)));
  }

  async function save() {
    setMessage(null);
    if (!product) return setMessage({ type: "error", text: "Choose a product" });
    if (qty < 1) return setMessage({ type: "error", text: "Enter a valid quantity" });
    if (unit !== "pcs" && perPack < 1) {
      return setMessage({ type: "error", text: `Enter how many pieces are in each ${unit}` });
    }
    const exp = expiry.trim();
    if (exp !== "" && (!/^\d{4}-\d{2}-\d{2}$/.test(exp) || isNaN(new Date(exp).getTime()))) {
      return setMessage({ type: "error", text: "Expiry date must look like 2026-12-31" });
    }

    try {
      setSubmitting(true);
      const res = await client.post("/restocks", {
        productId: product._id,
        quantity: qty,
        unit,
        unitsPerPack: perPack,
        newExpiryDate: exp || undefined,
      });
      setMessage({
        type: "ok",
        text: `Received ${qty} ${plural(unit, qty)}${
          unit !== "pcs" ? ` (${pieces} pcs)` : ""
        } of ${product.name}. Stock is now ${res.data.quantity}.`,
      });
      setProduct(null);
      setQtyText("1");
      setExpiry("");
    } catch (err) {
      setMessage({ type: "error", text: errorText(err) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Restock</Text>
        <TouchableOpacity onPress={() => navigation.navigate("StockHistory")}>
          <Text style={styles.history}>History</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {message && (
          <Text style={[styles.banner, message.type === "ok" ? styles.bannerOk : styles.bannerError]}>
            {message.text}
          </Text>
        )}

        <View style={styles.pickRow}>
          <ProductPicker
            label="Product"
            value={product}
            onChange={setProduct}
            style={{ flex: 1 }}
          />
          <TouchableOpacity
            style={styles.scanBtn}
            onPress={() => navigation.navigate("Scanner", { returnTo: "Restock" })}
          >
            <Ionicons name="barcode-outline" size={26} color="#fff" />
          </TouchableOpacity>
        </View>

        {product && (
          <Text style={styles.current}>Current stock: {product.quantity} pcs</Text>
        )}

        <Text style={styles.label}>Received as</Text>
        <View style={styles.chips}>
          {UNITS.map((u) => (
            <TouchableOpacity
              key={u}
              style={[styles.chip, unit === u && styles.chipActive]}
              onPress={() => setUnit(u)}
            >
              <Text style={[styles.chipText, unit === u && styles.chipTextActive]}>{u}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>How many {plural(unit, 2)} received</Text>
        <View style={styles.stepRow}>
          <TouchableOpacity style={styles.stepBtn} onPress={() => step(-1)}>
            <Text style={styles.stepText}>-</Text>
          </TouchableOpacity>
          <TextInput
            style={styles.qtyInput}
            value={qtyText}
            onChangeText={setQtyText}
            keyboardType="number-pad"
          />
          <TouchableOpacity style={styles.stepBtn} onPress={() => step(1)}>
            <Text style={styles.stepText}>+</Text>
          </TouchableOpacity>
        </View>

        {unit !== "pcs" && (
          <>
            <Text style={styles.label}>Pieces in each {unit}</Text>
            <TextInput
              style={styles.input}
              value={perPackText}
              onChangeText={setPerPackText}
              keyboardType="number-pad"
            />
          </>
        )}

        <View style={styles.preview}>
          <Text style={styles.previewMain}>
            {pieces > 0 ? `= ${pieces} pcs will be added` : "Enter the amounts above"}
          </Text>
          {pieces > 0 && product && (
            <Text style={styles.previewSub}>
              Stock goes from {product.quantity} to {product.quantity + pieces} pcs
            </Text>
          )}
        </View>

        <Text style={styles.label}>New expiry date (optional)</Text>
        <TextInput
          style={styles.input}
          value={expiry}
          onChangeText={setExpiry}
          placeholder="YYYY-MM-DD"
          keyboardType="numbers-and-punctuation"
        />

        <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={submitting}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveText}>Save restock</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 12,
  },
  back: { color: C.green, fontSize: 16, fontWeight: "600", width: 60 },
  history: { color: C.green, fontSize: 16, fontWeight: "600", width: 60, textAlign: "right" },
  title: { fontSize: 20, fontWeight: "700", color: C.ink },
  content: { padding: 20, paddingBottom: 60 },
  banner: { padding: 12, borderRadius: 10, fontSize: 14, marginBottom: 14 },
  bannerOk: { backgroundColor: "#DDF1E8", color: C.green },
  bannerError: { backgroundColor: C.redBg, color: C.red },
  pickRow: { flexDirection: "row", alignItems: "flex-end" },
  scanBtn: {
    width: 50,
    height: 50,
    borderRadius: 12,
    backgroundColor: C.green,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },
  current: { color: C.muted, fontSize: 13, marginTop: 8 },
  label: { fontSize: 14, color: C.muted, marginBottom: 6, marginTop: 18 },
  chips: { flexDirection: "row", flexWrap: "wrap" },
  chip: {
    borderWidth: 1,
    borderColor: C.green,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 18,
    marginRight: 8,
    marginBottom: 8,
    backgroundColor: C.card,
  },
  chipActive: { backgroundColor: C.green },
  chipText: { color: C.green, fontWeight: "600" },
  chipTextActive: { color: "#fff" },
  stepRow: { flexDirection: "row", alignItems: "center" },
  stepBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: "center",
    justifyContent: "center",
  },
  stepText: { fontSize: 22, fontWeight: "700", color: C.ink },
  qtyInput: {
    width: 90,
    height: 48,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    marginHorizontal: 10,
  },
  input: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: C.ink,
  },
  preview: {
    backgroundColor: C.greenSoft,
    borderRadius: 14,
    padding: 14,
    marginTop: 18,
  },
  previewMain: { color: C.green, fontSize: 17, fontWeight: "700" },
  previewSub: { color: C.green, fontSize: 13, marginTop: 4 },
  saveBtn: {
    backgroundColor: C.green,
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    marginTop: 24,
  },
  saveText: { color: "#fff", fontWeight: "700", fontSize: 17 },
});