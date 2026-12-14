import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl,
  ActivityIndicator, Modal, TextInput, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function SellerDashboardScreen() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('listings'); // listings | orders | meetings | reviews
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Add Listing Modal
  const [addModal, setAddModal] = useState(false);
  const [cropName, setCropName] = useState('');
  const [category, setCategory] = useState('Vegetables');
  const [qty, setQty] = useState('100');
  const [price, setPrice] = useState('25');
  const [district, setDistrict] = useState('Coimbatore');
  const [isUrgent, setIsUrgent] = useState(true);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/farmer/dashboard');
      setData(res);
    } catch (e) {
      Alert.alert('Load Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleAddListing() {
    if (!cropName.trim() || !qty || !price) {
      Alert.alert('Missing Fields', 'Enter crop name, quantity, and selling price.');
      return;
    }
    try {
      await apiRequest('/api/mobile/farmer/listings', {
        method: 'POST',
        body: {
          crop_name: cropName.trim(),
          category,
          quantity: Number(qty),
          price_per_unit: Number(price),
          district: district.trim() || 'Coimbatore',
          urgency_level: isUrgent ? 'Urgent Sale' : 'Normal',
        },
      });
      setAddModal(false);
      setCropName('');
      Alert.alert('🌱 Listed for Sale!', 'Your produce is now live on FarmFresh Rescue.');
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function respondReschedule(rescheduleId, action) {
    try {
      await apiRequest(`/api/meetings/reschedule/${rescheduleId}/respond`, {
        method: 'POST',
        body: { action },
      });
      Alert.alert('Updated', `Reschedule request ${action}ed.`);
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  const stats = data?.stats || {};
  const user = data?.user || {};
  const listings = data?.listings || [];
  const orders = data?.orders || [];
  const reschedules = data?.reschedules || [];
  const reviews = data?.reviews || [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.title}>👨‍🌾 Seller Dashboard</Text>
            <Text style={{ fontSize: 12, color: COLORS.primaryDark, fontWeight: '700' }}>
              {user.is_verified_seller ? '✓ Verified Seller' : `Verification: ${user.verification_status || 'Not Verified'}`}
            </Text>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={() => setAddModal(true)}>
            <Text style={styles.addBtnText}>+ Sell Produce</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpi}><Text style={styles.kpiVal}>{stats.active_listings ?? 0}</Text><Text style={styles.kpiLbl}>Active</Text></View>
          <View style={styles.kpi}><Text style={styles.kpiVal}>{stats.total_orders ?? 0}</Text><Text style={styles.kpiLbl}>Orders</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.primary }]}>₹{Number(stats.total_revenue || 0).toFixed(0)}</Text><Text style={styles.kpiLbl}>Sales</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.warning }]}>★ {Number(stats.avg_rating || 0).toFixed(1)}</Text><Text style={styles.kpiLbl}>Rating</Text></View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {[
            { key: 'listings', label: `🥕 Listings (${listings.length})` },
            { key: 'orders', label: `📦 Orders (${orders.length})` },
            { key: 'meetings', label: `🔄 Requests (${reschedules.length})` },
            { key: 'reviews', label: `⭐ Reviews (${reviews.length})` },
          ].map((t) => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabBtn, tab === t.key && styles.tabBtnActive]}
              onPress={() => setTab(t.key)}
            >
              <Text style={[styles.tabText, tab === t.key && { color: '#fff' }]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadDashboard(); }} />}
        >
          {tab === 'listings' && (
            listings.length === 0 ? <Text style={styles.empty}>No produce listed yet. Tap "+ Sell Produce" to post your first harvest!</Text> :
            listings.map((l) => (
              <View key={l.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{l.crop_name}</Text>
                  <StatusBadge status={l.status} />
                </View>
                <Text style={styles.meta}>
                  {l.quantity} {l.unit} • ₹{l.price_per_unit}/{l.unit} • {l.district}
                </Text>
              </View>
            ))
          )}

          {tab === 'orders' && (
            orders.length === 0 ? <Text style={styles.empty}>No incoming buyer orders yet.</Text> :
            orders.map((o) => (
              <View key={o.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>#{o.id} • {o.crop_name}</Text>
                  <StatusBadge status={o.status} />
                </View>
                <Text style={styles.meta}>Buyer: {o.buyer_name} ({o.buyer_phone})</Text>
                <Text style={styles.meta}>Qty: {o.requested_quantity} {o.unit} • ₹{Number(o.total_price || 0).toFixed(0)} • {o.payment_status}</Text>
              </View>
            ))
          )}

          {tab === 'meetings' && (
            reschedules.length === 0 ? <Text style={styles.empty}>No buyer meeting reschedule requests.</Text> :
            reschedules.map((r) => (
              <View key={r.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{r.product_name || `Meeting #${r.meeting_id}`}</Text>
                  <StatusBadge status={r.status} />
                </View>
                <Text style={styles.meta}>Proposed: {r.proposed_date} at {r.proposed_time}</Text>
                <Text style={styles.meta}>Reason: {r.reason}</Text>
                {r.status === 'Pending' && (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    <TouchableOpacity style={styles.btnGreen} onPress={() => respondReschedule(r.id, 'accept')}>
                      <Text style={styles.btnText}>✓ Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.btnRed} onPress={() => respondReschedule(r.id, 'reject')}>
                      <Text style={styles.btnText}>✕ Reject</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}

          {tab === 'reviews' && (
            reviews.length === 0 ? <Text style={styles.empty}>No buyer reviews received yet.</Text> :
            reviews.map((rev) => (
              <View key={rev.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{rev.product_name || 'Produce'} — {rev.buyer_name}</Text>
                  <Text style={{ color: COLORS.warning, fontWeight: '900' }}>★ {rev.rating}</Text>
                </View>
                <Text style={styles.meta}>{rev.comment}</Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* + Sell New Produce Modal */}
      <Modal visible={addModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🌱 List Fresh Produce for Sale</Text>
            <TextInput style={styles.input} placeholder="Crop / Product Name (e.g. Country Tomatoes)" value={cropName} onChangeText={setCropName} />
            <TextInput style={styles.input} placeholder="Category (Vegetables / Fruits / Grains)" value={category} onChangeText={setCategory} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Quantity (kg)" keyboardType="numeric" value={qty} onChangeText={setQty} />
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Price ₹/kg" keyboardType="numeric" value={price} onChangeText={setPrice} />
            </View>
            <TextInput style={styles.input} placeholder="District (e.g. Coimbatore)" value={district} onChangeText={setDistrict} />
            <TouchableOpacity
              style={[styles.urgentToggle, isUrgent && { backgroundColor: COLORS.urgentSoft, borderColor: COLORS.urgent }]}
              onPress={() => setIsUrgent(!isUrgent)}
            >
              <Text style={{ fontWeight: '800', fontSize: 12, color: isUrgent ? COLORS.urgent : COLORS.textSecondary }}>
                {isUrgent ? '⚡ Urgent Rescue Sale (Featured Priority)' : '🌱 Standard Fresh Listing (Tap for Urgent)'}
              </Text>
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity style={[styles.btnGreen, { flex: 1, paddingVertical: 12 }]} onPress={handleAddListing}>
                <Text style={styles.btnText}>Publish Produce</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnRed, { paddingVertical: 12 }]} onPress={() => setAddModal(false)}>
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  addBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10 },
  addBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  kpiRow: { flexDirection: 'row', gap: 8, marginVertical: 12 },
  kpi: { flex: 1, backgroundColor: '#f8fafc', borderRadius: 10, padding: 8, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  kpiVal: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  kpiLbl: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  tabBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f1f5f9' },
  tabBtnActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, flex: 1, marginRight: 8 },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
  btnGreen: { backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnRed: { backgroundColor: COLORS.danger, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8,
  },
  urgentToggle: {
    marginTop: 10, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border,
    backgroundColor: '#f8fafc', alignItems: 'center',
  },
});
