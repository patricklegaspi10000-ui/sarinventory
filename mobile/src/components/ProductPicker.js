import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import client from "../api/client";
import { C } from "../theme";

export default function ProductPicker({
  value,
  onChange,
  allowAll = false,
  label,
  placeholder = "Choose a product",
  style,
}) {
  const [open, setOpen] = useState(false);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await client.get("/products", {
          params: { search: search.trim() || undefined },
        });
        setProducts(res.data);
        setError("");
      } catch (err) {
        setError("Can't load products. Check your connection.");
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [open, search]);

  function choose(p) {
    onChange(p);
    setOpen(false);
    setSearch("");
  }

  return (
    <View style={style}>
      {!!label && <Text style={styles.label}>{label}</Text>}

      <TouchableOpacity style={styles.field} onPress={() => setOpen(true)} activeOpacity={0.7}>
        <Text
          style={[styles.fieldText, !value && !allowAll && styles.placeholder]}
          numberOfLines={1}
        >
          {value ? value.name : allowAll ? "All products" : placeholder}
        </Text>
        <Ionicons name="chevron-down" size={20} color={C.muted} />
      </TouchableOpacity>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Choose a product</Text>
              <TouchableOpacity onPress={() => setOpen(false)}>
                <Ionicons name="close" size={24} color={C.ink} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.search}
              placeholder="Search products"
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
            />

            {allowAll && !search && (
              <TouchableOpacity
                style={[styles.row, !value && styles.rowActive]}
                onPress={() => choose(null)}
              >
                <Text style={[styles.name, { flex: 1 }]}>All products</Text>
                {!value && <Ionicons name="checkmark" size={20} color={C.green} />}
              </TouchableOpacity>
            )}

            {!!error && <Text style={styles.error}>{error}</Text>}

            {loading && products.length === 0 ? (
              <ActivityIndicator style={{ marginTop: 24 }} color={C.green} />
            ) : (
              <FlatList
                data={products}
                keyExtractor={(p) => p._id}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={<Text style={styles.empty}>No products found.</Text>}
                renderItem={({ item }) => {
                  const active = value && value._id === item._id;
                  return (
                    <TouchableOpacity
                      style={[styles.row, active && styles.rowActive]}
                      onPress={() => choose(item)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{item.name}</Text>
                        <Text style={styles.sub}>{item.quantity} in stock</Text>
                      </View>
                      {active && <Ionicons name="checkmark" size={20} color={C.green} />}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, color: C.muted, marginBottom: 6 },
  field: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
  },
  fieldText: { flex: 1, fontSize: 16, color: C.ink, marginRight: 8 },
  placeholder: { color: C.muted },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  sheet: {
    height: "75%",
    backgroundColor: C.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  sheetHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 18, fontWeight: "700", color: C.ink },
  search: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  error: { color: C.red, marginBottom: 8, fontSize: 14 },
  empty: { textAlign: "center", color: C.muted, marginTop: 24 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 2,
    borderColor: "transparent",
  },
  rowActive: { borderColor: C.green },
  name: { fontSize: 16, fontWeight: "600", color: C.ink },
  sub: { fontSize: 13, color: C.muted, marginTop: 2 },
});