import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import client from "../api/client";
import { C, money, errorText } from "../theme";

const EMPTY = {
  name: "",
  price: "",
  quantity: "",
  categoryText: "",
  barcode: "",
  lowStockLevel: "",
  expiryDate: "",
};

const catIdOf = (p) =>
  p.categoryId && typeof p.categoryId === "object" ? p.categoryId._id : p.categoryId || "";

const catNameOf = (p) =>
  p.categoryId && typeof p.categoryId === "object" ? p.categoryId.name : "";

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function ProductsScreen({ navigation, route }) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [listError, setListError] = useState("");

  // form = null (list is showing) or { id: null | "<productId>", values: {...} }
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const loadProducts = useCallback(async () => {
    try {
      const res = await client.get("/products", {
        params: { search: search.trim() || undefined },
      });
      setProducts(res.data);
      setListError("");
    } catch (err) {
      setListError(errorText(err));
    }
  }, [search]);

  const loadCategories = useCallback(async () => {
    try {
      const res = await client.get("/categories");
      setCategories(res.data);
    } catch (err) {
      // the list still works without categories
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => loadProducts().finally(() => setLoading(false)), 300);
    return () => clearTimeout(t);
  }, [loadProducts]);

  useFocusEffect(
    useCallback(() => {
      loadCategories();
    }, [loadCategories])
  );

  // a code came back from the Scanner screen
  useEffect(() => {
    const code = route.params?.scannedCode;
    if (!code || !form) return;
    (async () => {
      try {
        const res = await client.get(`/products/barcode/${encodeURIComponent(code)}`);
        const other = res.data;
        if (other._id !== form.id) {
          setFormError(`This code is already used by ${other.name}`);
          return;
        }
        setField("barcode", code);
        setFormError("");
      } catch (err) {
        if (err.response && err.response.status === 404) {
          setField("barcode", code);
          setFormError("");
        } else {
          setFormError(errorText(err));
        }
      }
    })();
  }, [route.params?.scannedAt]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadProducts(), loadCategories()]);
    setRefreshing(false);
  };

  function setField(key, value) {
    setForm((f) => (f ? { ...f, values: { ...f.values, [key]: value } } : f));
  }

  function openAdd() {
    setFormError("");
    setForm({ id: null, values: { ...EMPTY } });
  }

  function openEdit(p) {
    setFormError("");
    setForm({
      id: p._id,
      values: {
        name: p.name,
        price: String(p.price),
        quantity: String(p.quantity),
        categoryText: catNameOf(p),
        barcode: p.barcode || "",
        lowStockLevel:
          p.lowStockLevel === undefined || p.lowStockLevel === null ? "" : String(p.lowStockLevel),
        expiryDate: p.expiryDate ? String(p.expiryDate).slice(0, 10) : "",
      },
    });
  }

  // returns the id of the typed/picked category, creating it if it is new
  async function resolveCategory(text) {
    const name = text.trim();
    if (!name) return "";
    const existing = categories.find((c) => same(c.name, name));
    if (existing) return existing._id;
    try {
      const res = await client.post("/categories", { name });
      setCategories((prev) =>
        [...prev, res.data].sort((a, b) => a.name.localeCompare(b.name))
      );
      return res.data._id;
    } catch (err) {
      if (err.response && err.response.status === 409) {
        const all = await client.get("/categories");
        setCategories(all.data);
        const again = all.data.find((c) => same(c.name, name));
        if (again) return again._id;
      }
      throw err;
    }
  }

  async function save() {
    const v = form.values;
    setFormError("");

    const name = v.name.trim();
    if (!name) return setFormError("Product name is required");

    const price = Number(v.price);
    if (v.price.trim() === "" || isNaN(price) || price < 0) {
      return setFormError("Enter a valid price");
    }

    const qty = v.quantity.trim() === "" ? 0 : Number(v.quantity);
    if (!Number.isInteger(qty) || qty < 0) return setFormError("Enter a valid quantity");

    const low = v.lowStockLevel.trim();
    if (low !== "" && (!Number.isInteger(Number(low)) || Number(low) < 0)) {
      return setFormError("Enter a valid low stock level");
    }

    const exp = v.expiryDate.trim();
    if (exp !== "" && (!/^\d{4}-\d{2}-\d{2}$/.test(exp) || isNaN(new Date(exp).getTime()))) {
      return setFormError("Expiry date must look like 2026-12-31");
    }

    try {
      setSaving(true);
      const categoryId = await resolveCategory(v.categoryText);
      const body = {
        name,
        price,
        quantity: qty,
        categoryId,
        barcode: v.barcode.trim(),
        lowStockLevel: low,
        expiryDate: exp,
      };
      if (form.id) await client.put(`/products/${form.id}`, body);
      else await client.post("/products", body);
      setForm(null);
      await loadProducts();
    } catch (err) {
      setFormError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    Alert.alert("Delete product", `Delete ${form.values.name}? This can't be undone.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await client.delete(`/products/${form.id}`);
            setForm(null);
            await loadProducts();
          } catch (err) {
            setFormError(errorText(err));
          }
        },
      },
    ]);
  }

  // ---------- Add / Edit form ----------
  if (form) {
    const v = form.values;
    const typed = v.categoryText.trim();
    const isNew = typed !== "" && !categories.some((c) => same(c.name, typed));

    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.formContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.formTitle}>{form.id ? "Edit product" : "Add product"}</Text>

        {!!formError && <Text style={styles.formError}>{formError}</Text>}

        <Text style={styles.label}>Name</Text>
        <TextInput
          style={styles.input}
          value={v.name}
          onChangeText={(t) => setField("name", t)}
        />

        <Text style={styles.label}>Price</Text>
        <TextInput
          style={styles.input}
          value={v.price}
          onChangeText={(t) => setField("price", t)}
          keyboardType="decimal-pad"
        />

        <Text style={styles.label}>Quantity in stock</Text>
        <TextInput
          style={styles.input}
          value={v.quantity}
          onChangeText={(t) => setField("quantity", t)}
          keyboardType="number-pad"
        />

        <Text style={styles.label}>Category (optional)</Text>
        <TextInput
          style={[styles.input, { marginBottom: 10 }]}
          value={v.categoryText}
          onChangeText={(t) => setField("categoryText", t)}
          placeholder="Type a category or pick one below"
        />
        {categories.length > 0 && (
          <View style={styles.chips}>
            {categories.map((c) => {
              const active = same(c.name, v.categoryText);
              return (
                <TouchableOpacity
                  key={c._id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setField("categoryText", active ? "" : c.name)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        {isNew ? (
          <Text style={styles.hintNew}>
            New category "{typed}" will be created when you save.
          </Text>
        ) : (
          <View style={{ height: 8 }} />
        )}

        <Text style={styles.label}>Barcode (optional)</Text>
        <View style={styles.barcodeRow}>
          <TextInput
            style={[styles.input, { flex: 1, marginBottom: 0 }]}
            value={v.barcode}
            onChangeText={(t) => setField("barcode", t)}
            autoCapitalize="none"
          />
          <TouchableOpacity
            style={styles.scanBtn}
            onPress={() => navigation.navigate("Scanner", { returnTo: "Products" })}
          >
            <Ionicons name="barcode-outline" size={26} color="#fff" />
          </TouchableOpacity>
        </View>

        <Text style={[styles.label, { marginTop: 16 }]}>Low stock level (optional)</Text>
        <TextInput
          style={styles.input}
          value={v.lowStockLevel}
          onChangeText={(t) => setField("lowStockLevel", t)}
          placeholder="Uses the store default if empty"
          keyboardType="number-pad"
        />

        <Text style={styles.label}>Expiry date (optional)</Text>
        <TextInput
          style={styles.input}
          value={v.expiryDate}
          onChangeText={(t) => setField("expiryDate", t)}
          placeholder="YYYY-MM-DD"
          keyboardType="numbers-and-punctuation"
        />

        <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving}>
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveText}>Save product</Text>
          )}
        </TouchableOpacity>

        {form.id && (
          <TouchableOpacity onPress={confirmDelete}>
            <Text style={styles.deleteText}>Delete product</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity onPress={() => setForm(null)}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // ---------- Product list ----------
  const shown = filterCat ? products.filter((p) => catIdOf(p) === filterCat) : products;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Products</Text>
        <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
          <Text style={styles.addText}>Add product</Text>
        </TouchableOpacity>
      </View>

      <TextInput
        style={styles.search}
        placeholder="Search products"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
      />

      {categories.length > 0 && (
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            <TouchableOpacity
              style={[styles.chip, filterCat === "" && styles.chipActive]}
              onPress={() => setFilterCat("")}
            >
              <Text style={[styles.chipText, filterCat === "" && styles.chipTextActive]}>All</Text>
            </TouchableOpacity>
            {categories.map((c) => (
              <TouchableOpacity
                key={c._id}
                style={[styles.chip, filterCat === c._id && styles.chipActive]}
                onPress={() => setFilterCat(c._id)}
              >
                <Text style={[styles.chipText, filterCat === c._id && styles.chipTextActive]}>
                  {c.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {!!listError && <Text style={styles.listError}>{listError}</Text>}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={C.green} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(p) => p._id}
          contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.empty}>
              {search || filterCat ? "No products match." : "No products yet. Tap Add product."}
            </Text>
          }
          renderItem={({ item }) => {
            const out = item.quantity === 0;
            return (
              <TouchableOpacity style={styles.row} onPress={() => openEdit(item)}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {catNameOf(item) || "No category"} · {money(item.price)}
                  </Text>
                </View>
                <Text style={[styles.stock, out && { color: C.red }]}>
                  {out ? "Out of stock" : `${item.quantity} left`}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      )}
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
  title: { fontSize: 20, fontWeight: "700", color: C.ink },
  addBtn: {
    backgroundColor: C.green,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  addText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  search: {
    backgroundColor: C.card,
    borderRadius: 12,
    marginHorizontal: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: C.line,
  },
  filterRow: { paddingHorizontal: 20, paddingTop: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap" },
  chip: {
    borderWidth: 1,
    borderColor: C.green,
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 8,
    backgroundColor: C.card,
  },
  chipActive: { backgroundColor: C.green },
  chipText: { color: C.green, fontWeight: "600" },
  chipTextActive: { color: "#fff" },
  listError: {
    backgroundColor: C.redBg,
    color: C.red,
    marginHorizontal: 20,
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    fontSize: 14,
  },
  empty: { textAlign: "center", color: C.muted, marginTop: 40, fontSize: 15 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
  },
  name: { fontSize: 16, fontWeight: "700", color: C.ink },
  meta: { fontSize: 13, color: C.muted, marginTop: 2 },
  stock: { fontSize: 14, fontWeight: "600", color: C.muted, marginLeft: 12 },

  formContent: { padding: 20, paddingTop: 56, paddingBottom: 60 },
  formTitle: { fontSize: 26, fontWeight: "700", color: C.ink, marginBottom: 16 },
  formError: {
    backgroundColor: C.redBg,
    color: C.red,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
    fontSize: 14,
  },
  label: { fontSize: 14, color: C.muted, marginBottom: 6 },
  input: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: C.ink,
    marginBottom: 16,
  },
  hintNew: { color: C.green, fontSize: 13, marginBottom: 12 },
  barcodeRow: { flexDirection: "row", alignItems: "center" },
  scanBtn: {
    width: 50,
    height: 50,
    borderRadius: 12,
    backgroundColor: C.green,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },
  saveBtn: {
    backgroundColor: C.green,
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    marginTop: 8,
  },
  saveText: { color: "#fff", fontWeight: "700", fontSize: 17 },
  deleteText: {
    color: C.red,
    fontWeight: "700",
    fontSize: 16,
    textAlign: "center",
    marginTop: 24,
  },
  cancelText: { color: C.muted, fontSize: 16, textAlign: "center", marginTop: 22 },
});