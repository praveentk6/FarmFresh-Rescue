import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, Image, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import PhotoPickerModal from '../components/PhotoPickerModal';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function RescueProductsManagerScreen({ route }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState('Vegetables');
  const [qty, setQty] = useState('');
  const [origPrice, setOrigPrice] = useState('');
  const [rescuePrice, setRescuePrice] = useState('');
  const [grade, setGrade] = useState('Grade A');
  const [district, setDistrict] = useState('Coimbatore');
  const [description, setDescription] = useState('');
  const [pickedUri, setPickedUri] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadProducts = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/farmer/rescue-products');
      setProducts(res.products || []);
    } catch (e) {
      Alert.alert('Load Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (route?.params?.autoOpenAdd) {
      openNew();
    }
  }, [route?.params?.autoOpenAdd]);

  function openNew() {
    setEditing(null);
    setProductName('');
    setCategory('Vegetables');
    setQty('');
    setOrigPrice('');
    setRescuePrice('');
    setGrade('Grade A');
    setDistrict('Coimbatore');
    setDescription('');
    setPickedUri('');
    setModalOpen(true);
  }

  function openEdit(p) {
    setEditing(p);
    setProductName(p.product_name || '');
    setCategory(p.category || 'Vegetables');
    setQty(String(p.quantity || ''));
    setOrigPrice(String(p.original_price || ''));
    setRescuePrice(String(p.rescue_price || ''));
    setGrade(p.quality_grade || 'Grade A');
    setDistrict(p.district || 'Coimbatore');
    setDescription(p.description || '');
    setPickedUri('');
    setModalOpen(true);
  }

  async function handleSave() {
    if (!productName.trim() || !qty || !rescuePrice) {
      Alert.alert('Missing Fields', 'Product name, quantity, and rescue price are required.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        product_name: productName.trim(),
        category: category.trim() || 'Vegetables',
        quantity: Number(qty),
        original_price: Number(origPrice || Math.round(Number(rescuePrice) * 1.4)),
        rescue_price: Number(rescuePrice),
        quality_grade: grade.trim() || 'Grade A',
        district: district.trim() || 'Coimbatore',
        description: description.trim(),
      };
      if (pickedUri) payload.image_base64 = pickedUri;

      if (editing) {
        await apiRequest(`/api/mobile/farmer/rescue-products/${editing.id}`, {
          method: 'PUT',
          body: payload,
        });
        Alert.alert('Updated', 'Rescue product updated.');
      } else {
        await apiRequest('/api/mobile/farmer/rescue-products', {
          method: 'POST',
          body: payload,
        });
        Alert.alert('Published!', 'Rescue product added to the Shared Rescue Market.');
      }
      setModalOpen(false);
      loadProducts();
    } catch (e) {
      Alert.alert('Save Error', e.message);
    } finally {
      setBusy(false);
    }
  }

  function handleDelete(p) {
    Alert.alert('Delete Rescue Product', `Remove "${p.product_name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/mobile/farmer/rescue-products/${p.id}`, { method: 'DELETE' });
            loadProducts();
          } catch (e) {
            Alert.alert('Delete Error', e.message);
          }
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>🛒 My Rescue Market Products</Text>
          <Text style={styles.sub}>Publish discounted direct-pickup lots for buyers to inspect &amp; meet.</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={openNew}>
          <Text style={styles.addBtnText}>+ Add</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadProducts(); }} />}
        >
          {products.length === 0 ? (
            <Text style={styles.empty}>No rescue market products yet. Tap "+ Add" to publish one!</Text>
          ) : (
            products.map((p) => (
              <View key={p.id} style={[styles.card, SHADOW]}>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Image source={{ uri: p.photo_url }} style={styles.thumb} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{p.product_name}</Text>
                      <StatusBadge status={p.status || 'Available'} />
                    </View>
                    <Text style={styles.meta}>
                      {p.quantity} kg &bull; Rescue ₹{p.rescue_price}/kg (MRP ₹{p.original_price})
                    </Text>
                    <Text style={styles.meta}>{p.quality_grade} &bull; {p.district}</Text>
                  </View>
                </View>
                <View style={styles.actions}>
                  <TouchableOpacity style={styles.btnBlue} onPress={() => openEdit(p)}>
                    <Text style={styles.btnText}>✏️ Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnRed} onPress={() => handleDelete(p)}>
                    <Text style={styles.btnText}>🗑️ Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}

      <Modal visible={modalOpen} transparent animationType="slide">
        <View style={styles.modalBg}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>{editing ? '✏️ Edit Rescue Product' : '🌱 Add Rescue Market Product'}</Text>
              <TextInput style={styles.input} placeholder="Product Name *" value={productName} onChangeText={setProductName} />
              <TextInput style={styles.input} placeholder="Category (Vegetables / Fruits)" value={category} onChangeText={setCategory} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput style={[styles.input, { flex: 1 }]} placeholder="Qty (kg) *" keyboardType="numeric" value={qty} onChangeText={setQty} />
                <TextInput style={[styles.input, { flex: 1 }]} placeholder="Rescue ₹/kg *" keyboardType="numeric" value={rescuePrice} onChangeText={setRescuePrice} />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput style={[styles.input, { flex: 1 }]} placeholder="Original ₹/kg" keyboardType="numeric" value={origPrice} onChangeText={setOrigPrice} />
                <TextInput style={[styles.input, { flex: 1 }]} placeholder="Grade (Grade A)" value={grade} onChangeText={setGrade} />
              </View>
              <TextInput style={styles.input} placeholder="District" value={district} onChangeText={setDistrict} />
              <TextInput style={styles.input} placeholder="Description" value={description} onChangeText={setDescription} />

              <TouchableOpacity style={styles.photoBtn} onPress={() => setPickerOpen(true)}>
                <Text style={styles.photoBtnText}>
                  {pickedUri ? '✅ New Photo Selected (Tap to Change)' : '📷 Upload Custom Produce Photo (Optional)'}
                </Text>
              </TouchableOpacity>

              <View style={styles.actions}>
                <TouchableOpacity style={[styles.btnGreen, { flex: 1, paddingVertical: 12 }]} onPress={handleSave} disabled={busy}>
                  <Text style={styles.btnText}>{busy ? 'Saving...' : 'Save Product'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.btnRed, { paddingVertical: 12 }]} onPress={() => setModalOpen(false)}>
                  <Text style={styles.btnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <PhotoPickerModal
        visible={pickerOpen}
        title="Rescue Product Photo"
        onClose={() => setPickerOpen(false)}
        onPicked={(uri) => setPickedUri(uri)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    backgroundColor: '#fff', padding: 16, borderBottomWidth: 1, borderColor: COLORS.border,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  title: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  addBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10 },
  addBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  thumb: { width: 68, height: 68, borderRadius: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, flex: 1, marginRight: 6 },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btnGreen: { backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnRed: { backgroundColor: COLORS.danger, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 16 },
  modalScroll: { flexGrow: 1, justifyContent: 'center' },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8,
  },
  photoBtn: {
    marginTop: 10, backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder,
    borderRadius: 10, paddingVertical: 11, alignItems: 'center',
  },
  photoBtnText: { color: COLORS.primaryDeep, fontSize: 12, fontWeight: '800' },
});
