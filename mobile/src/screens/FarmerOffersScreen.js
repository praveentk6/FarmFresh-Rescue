import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function FarmerOffersScreen({ navigation }) {
  const [tab, setTab] = useState('requirements'); // requirements | my_offers
  const [requirements, setRequirements] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedReq, setSelectedReq] = useState(null);
  const [qty, setQty] = useState('');
  const [price, setPrice] = useState('');
  const [qualityDesc, setQualityDesc] = useState('Fresh Grade A Farm Harvest');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [reqRes, offRes] = await Promise.all([
        apiRequest('/api/mobile/farmer/requirements'),
        apiRequest('/api/mobile/farmer/offers'),
      ]);
      setRequirements(reqRes.requirements || []);
      setOffers(offRes.offers || []);
    } catch (e) {
      Alert.alert('Offers Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openOfferModal(req) {
    setSelectedReq(req);
    setQty(String(req.required_quantity || 50));
    setPrice(String(req.target_price || 25));
    setNotes('');
  }

  async function handleSubmitOffer() {
    if (!qty || !price) {
      Alert.alert('Missing Fields', 'Enter quantity and price per kg.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest('/api/offers/submit', {
        method: 'POST',
        body: {
          buyer_id: selectedReq.buyer_id,
          requirement_id: selectedReq.id,
          crop_name: selectedReq.crop_name,
          quantity: Number(qty),
          price_per_kg: Number(price),
          quality_description: qualityDesc.trim(),
          notes: notes.trim(),
        },
      });
      setSelectedReq(null);
      Alert.alert('Offer Submitted!', res.message || 'Buyer has been notified.');
      setTab('my_offers');
      loadData();
    } catch (e) {
      Alert.alert('Submit Error', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCounterRespond(offerId, action) {
    try {
      const res = await apiRequest(`/farmer/offer/counter-respond/${offerId}`, {
        method: 'POST',
        body: { action },
      });
      Alert.alert('Updated', res.message || `Counter offer ${action}ed.`);
      loadData();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.header}>
        <Text style={styles.title}>💼 Buyer Requirements &amp; Offers</Text>
        <Text style={styles.sub}>Send direct quotes to bulk buyers or respond to counter-offers.</Text>
        <View style={styles.tabs}>
          <TouchableOpacity style={[styles.tabBtn, tab === 'requirements' && styles.tabActive]} onPress={() => setTab('requirements')}>
            <Text style={[styles.tabText, tab === 'requirements' && { color: '#fff' }]}>
              📋 Buyer Needs ({requirements.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.tabBtn, tab === 'my_offers' && styles.tabActive]} onPress={() => setTab('my_offers')}>
            <Text style={[styles.tabText, tab === 'my_offers' && { color: '#fff' }]}>
              📤 My Offers ({offers.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />}
        >
          {tab === 'requirements' ? (
            requirements.length === 0 ? (
              <Text style={styles.empty}>No active buyer requirements right now.</Text>
            ) : (
              requirements.map((r) => (
                <View key={r.id} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{r.crop_name} ({r.required_quantity} {r.unit})</Text>
                    {r.target_price != null && <Text style={styles.price}>Target ₹{r.target_price}/{r.unit}</Text>}
                  </View>
                  <Text style={styles.meta}>🛒 {r.buyer_name} ({r.business_type})</Text>
                  <Text style={styles.meta}>📍 {r.village_town || r.district}, {r.district}</Text>
                  {!!r.notes && <Text style={styles.meta}>📝 {r.notes}</Text>}
                  <TouchableOpacity style={styles.btnGreen} onPress={() => openOfferModal(r)}>
                    <Text style={styles.btnText}>📤 Send Offer Quote</Text>
                  </TouchableOpacity>
                </View>
              ))
            )
          ) : (
            offers.length === 0 ? (
              <Text style={styles.empty}>You have not sent any offers yet.</Text>
            ) : (
              offers.map((o) => (
                <View key={o.id} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{o.crop_name} • #{o.offer_code}</Text>
                    <StatusBadge status={o.status} />
                  </View>
                  <Text style={styles.meta}>Buyer: {o.buyer_name}</Text>
                  <Text style={styles.meta}>Your Quote: {o.quantity} kg @ ₹{o.price_per_kg}/kg</Text>
                  {o.status === 'Countered' && (
                    <View style={styles.counterBox}>
                      <Text style={{ fontWeight: '800', color: COLORS.buyerBlue, fontSize: 12 }}>
                        Buyer Counter Offer: {o.counter_quantity} kg @ ₹{o.counter_price}/kg
                      </Text>
                      {!!o.counter_notes && <Text style={styles.meta}>{o.counter_notes}</Text>}
                      <View style={styles.actions}>
                        <TouchableOpacity style={styles.btnGreen} onPress={() => handleCounterRespond(o.id, 'accept')}>
                          <Text style={styles.btnText}>✓ Accept Counter</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.btnRed} onPress={() => handleCounterRespond(o.id, 'reject')}>
                          <Text style={styles.btnText}>✕ Decline</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                  {o.order_id && (
                    <TouchableOpacity
                      style={[styles.btnBlue, { marginTop: 8 }]}
                      onPress={() => navigation.navigate('OrderTracking', { orderId: o.order_id })}
                    >
                      <Text style={styles.btnText}>🚚 Track Order #{o.order_id}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))
            )
          )}
        </ScrollView>
      )}

      <Modal visible={Boolean(selectedReq)} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>📤 Send Offer for {selectedReq?.crop_name}</Text>
            <Text style={styles.meta}>Buyer: {selectedReq?.buyer_name} ({selectedReq?.district})</Text>
            <TextInput style={styles.input} placeholder="Quantity (kg)" keyboardType="numeric" value={qty} onChangeText={setQty} />
            <TextInput style={styles.input} placeholder="Your Price (₹/kg)" keyboardType="numeric" value={price} onChangeText={setPrice} />
            <TextInput style={styles.input} placeholder="Quality Description" value={qualityDesc} onChangeText={setQualityDesc} />
            <TextInput style={styles.input} placeholder="Notes for Buyer (optional)" value={notes} onChangeText={setNotes} />
            <View style={styles.actions}>
              <TouchableOpacity style={[styles.btnGreen, { flex: 1 }]} onPress={handleSubmitOffer} disabled={busy}>
                <Text style={styles.btnText}>{busy ? 'Sending...' : 'Submit Offer'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnRed} onPress={() => setSelectedReq(null)}>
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
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2, marginBottom: 10 },
  tabs: { flexDirection: 'row', gap: 8 },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: '#f1f5f9', alignItems: 'center' },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, flex: 1, marginRight: 8 },
  price: { fontSize: 13, fontWeight: '900', color: COLORS.primaryDeep },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  counterBox: {
    marginTop: 8, backgroundColor: COLORS.buyerSoft, borderWidth: 1,
    borderColor: COLORS.buyerBorder, borderRadius: 10, padding: 10,
  },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btnGreen: { backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 9, alignItems: 'center', marginTop: 8 },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  btnRed: { backgroundColor: COLORS.danger, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 9, alignItems: 'center', marginTop: 8 },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 6 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8,
  },
});
