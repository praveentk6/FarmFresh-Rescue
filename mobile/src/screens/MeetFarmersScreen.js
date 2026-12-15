import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, Image,
  RefreshControl, ActivityIndicator, Modal, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, resolveImageUrl } from '../config/api';
import { COLORS, SHADOW } from '../theme/theme';

const DISTRICTS = ['All', 'Coimbatore', 'Krishnagiri', 'Dindigul', 'Madurai', 'Salem', 'Erode', 'Theni', 'Thanjavur'];

export default function MeetFarmersScreen({ navigation }) {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Schedule Meeting Modal
  const [selectedProd, setSelectedProd] = useState(null);
  const [qty, setQty] = useState('25');
  const [propDate, setPropDate] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [propTime, setPropTime] = useState('10:00 AM');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadSellers = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/rescue-products');
      setProducts(res.products || []);
    } catch (e) {
      Alert.alert('Load Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSellers();
  }, [loadSellers]);

  const filtered = products.filter((p) => {
    if (district !== 'All' && (p.district || '').toLowerCase() !== district.toLowerCase()) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (p.product_name || p.crop_name || '').toLowerCase().includes(q) ||
      (p.farmer_name || '').toLowerCase().includes(q) ||
      (p.district || '').toLowerCase().includes(q)
    );
  });

  function openSchedule(prod) {
    setSelectedProd(prod);
    setQty('25');
    setLocation(`${prod.farm_location || prod.district || 'Tamil Nadu'} Farm Gate`);
    setNotes('');
  }

  async function handleSchedule() {
    if (!propDate.trim() || !qty) {
      Alert.alert('Missing Details', 'Enter proposed date (YYYY-MM-DD) and quantity.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest('/api/mobile/meetings/schedule', {
        method: 'POST',
        body: {
          product_id: selectedProd.id,
          required_quantity: Number(qty),
          proposed_date: propDate.trim(),
          proposed_time: propTime.trim() || '10:00 AM',
          meeting_location: location.trim() || 'Farm Gate',
          buyer_notes: notes.trim(),
        },
      });
      setSelectedProd(null);
      Alert.alert('🤝 Meeting Requested!', res.message || 'Farmer has been notified of your farm visit request.');
    } catch (e) {
      Alert.alert('Schedule Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>🤝 Meet Farmers Directly</Text>
            <Text style={styles.sub}>Inspect fresh harvests at the farm gate &amp; schedule direct pickup meetings.</Text>
          </View>
          <TouchableOpacity
            style={styles.myMeetBtn}
            onPress={() => navigation?.navigate('DashboardTab')}
          >
            <Text style={styles.myMeetText}>My Visits</Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.search}
          placeholder="Search farmer, produce, or district..."
          value={search}
          onChangeText={setSearch}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {DISTRICTS.map((d) => (
            <TouchableOpacity
              key={d}
              style={[styles.chip, district === d && styles.chipActive]}
              onPress={() => setDistrict(d)}
            >
              <Text style={[styles.chipText, district === d && { color: '#fff' }]}>{d}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.buyerBlue} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadSellers(); }} />}
        >
          {filtered.length === 0 ? (
            <Text style={styles.empty}>No farms match your filter.</Text>
          ) : (
            filtered.map((p) => {
              const imgUri = resolveImageUrl(p.image_url || p.photo_url || p.photo);
              const phone = (p.farmer_phone || p.contact_phone || '').replace(/[^0-9]/g, '');
              return (
                <View key={p.id} style={[styles.card, SHADOW]}>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    {!!imgUri && <Image source={{ uri: imgUri }} style={styles.thumb} />}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.prodName} numberOfLines={2}>{p.product_name || p.crop_name}</Text>
                      <Text style={styles.meta}>
                        👨‍🌾 {p.farmer_name || 'Verified Farmer'}{' '}
                        {p.is_verified_seller ? '✓ Verified' : ''}
                      </Text>
                      <Text style={styles.meta}>📍 {p.farm_location || p.district} ({p.district})</Text>
                      <Text style={styles.price}>
                        ₹{Number(p.rescue_price || p.price_per_unit || 0).toFixed(0)}/{p.unit || 'kg'}{' '}
                        <Text style={{ fontSize: 11, color: COLORS.textMuted, fontWeight: '600' }}>
                          • Avail: {p.available_quantity || p.quantity || '--'} {p.unit || 'kg'}
                        </Text>
                      </Text>
                    </View>
                  </View>

                  <View style={styles.actions}>
                    <TouchableOpacity style={styles.btnGreen} onPress={() => openSchedule(p)}>
                      <Text style={styles.btnText}>🤝 Schedule Meeting</Text>
                    </TouchableOpacity>
                    {phone.length >= 10 && (
                      <TouchableOpacity style={styles.btnBlue} onPress={() => Linking.openURL(`tel:${phone}`)}>
                        <Text style={styles.btnText}>📞 Call</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Schedule Direct Meeting Modal */}
      <Modal visible={Boolean(selectedProd)} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🤝 Schedule Farm Visit</Text>
            <Text style={styles.meta}>
              {selectedProd?.product_name || selectedProd?.crop_name} • {selectedProd?.farmer_name}
            </Text>

            <TextInput style={styles.input} placeholder="Required Quantity (kg) *" keyboardType="numeric" value={qty} onChangeText={setQty} />
            <TextInput style={styles.input} placeholder="Visit Date (YYYY-MM-DD) *" value={propDate} onChangeText={setPropDate} />
            <TextInput style={styles.input} placeholder="Visit Time (e.g. 10:00 AM)" value={propTime} onChangeText={setPropTime} />
            <TextInput style={styles.input} placeholder="Meeting Location" value={location} onChangeText={setLocation} />
            <TextInput style={[styles.input, { height: 65 }]} multiline placeholder="Notes for farmer (optional)" value={notes} onChangeText={setNotes} />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.btnGreen, { flex: 1, paddingVertical: 12 }, submitting && { opacity: 0.7 }]}
                onPress={handleSchedule}
                disabled={submitting}
              >
                <Text style={styles.btnText}>{submitting ? 'Sending...' : 'Confirm Visit Request'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnRed, { paddingVertical: 12 }]}
                onPress={() => setSelectedProd(null)}
              >
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: '#fff', padding: 16, borderBottomWidth: 1, borderColor: COLORS.border },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  title: { fontSize: 19, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  myMeetBtn: { backgroundColor: COLORS.buyerSoft, borderWidth: 1, borderColor: COLORS.buyerBorder, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9 },
  myMeetText: { fontSize: 11, fontWeight: '800', color: '#0369a1' },
  search: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, marginBottom: 10,
  },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipActive: { backgroundColor: COLORS.buyerBlue },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  thumb: { width: 78, height: 78, borderRadius: 10, backgroundColor: '#f1f5f9' },
  prodName: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  price: { fontSize: 14, fontWeight: '900', color: COLORS.primaryDeep, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btnGreen: { flex: 1, backgroundColor: COLORS.primary, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center' },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 9, alignItems: 'center' },
  btnRed: { backgroundColor: COLORS.danger, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 9, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 4 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, marginTop: 8,
  },
});
