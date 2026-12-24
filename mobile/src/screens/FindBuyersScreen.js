import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Linking, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

const DISTRICTS = ['All', 'Coimbatore', 'Chennai', 'Madurai', 'Erode', 'Salem', 'Tiruppur', 'Tiruchirappalli', 'Thanjavur', 'Dindigul', 'Krishnagiri'];
const BUYER_TYPES = [
  'All',
  'Vegetable Shops',
  'Supermarkets',
  'Hotels and Restaurants',
  'Wholesalers',
  'Food Processing Companies',
  'Individual Consumers',
];

export default function FindBuyersScreen({ navigation }) {
  const { user } = useAuth();
  const { tr } = useLanguage();
  const [viewMode, setViewMode] = useState('requirements'); // requirements | directory
  const [buyers, setBuyers] = useState([]);
  const [requirements, setRequirements] = useState([]);
  const [totalReqs, setTotalReqs] = useState(0);
  const [typeCounts, setTypeCounts] = useState({});

  // Full Filter State (matching Web Smart Buyer Matching)
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState('All');
  const [buyerType, setBuyerType] = useState('All');
  const [minQty, setMinQty] = useState('');
  const [maxQty, setMaxQty] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [showRanges, setShowRanges] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Send Direct Offer Modal (for farmers)
  const [offerBuyer, setOfferBuyer] = useState(null);
  const [cropName, setCropName] = useState('');
  const [qty, setQty] = useState('100');
  const [price, setPrice] = useState('25');
  const [qualityDesc, setQualityDesc] = useState('Fresh Grade A Farm Harvest');
  const [notes, setNotes] = useState('');
  const [sendingOffer, setSendingOffer] = useState(false);

  const loadBuyers = useCallback(async (overrides = {}) => {
    try {
      const fQ = overrides.q !== undefined ? overrides.q : q;
      const fDist = overrides.district !== undefined ? overrides.district : district;
      const fType = overrides.buyerType !== undefined ? overrides.buyerType : buyerType;
      const fMinQ = overrides.minQty !== undefined ? overrides.minQty : minQty;
      const fMaxQ = overrides.maxQty !== undefined ? overrides.maxQty : maxQty;
      const fMinP = overrides.minPrice !== undefined ? overrides.minPrice : minPrice;
      const fMaxP = overrides.maxPrice !== undefined ? overrides.maxPrice : maxPrice;

      const params = new URLSearchParams();
      if (fQ.trim()) params.append('q', fQ.trim());
      if (fDist !== 'All') params.append('district', fDist);
      if (fType !== 'All') params.append('buyer_type', fType);
      if (fMinQ.trim()) params.append('min_qty', fMinQ.trim());
      if (fMaxQ.trim()) params.append('max_qty', fMaxQ.trim());
      if (fMinP.trim()) params.append('min_price', fMinP.trim());
      if (fMaxP.trim()) params.append('max_price', fMaxP.trim());

      const res = await apiRequest(`/api/mobile/buyers-directory?${params.toString()}`);
      setBuyers(res.buyers || []);
      setRequirements(res.requirements || []);
      setTotalReqs(res.total_requirements ?? (res.requirements || []).length);
      setTypeCounts(res.type_counts || {});
    } catch (e) {
      Alert.alert('Directory Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [q, district, buyerType, minQty, maxQty, minPrice, maxPrice]);

  useEffect(() => {
    loadBuyers();
  }, [district, buyerType]);

  function resetAllFilters() {
    setQ('');
    setDistrict('All');
    setBuyerType('All');
    setMinQty('');
    setMaxQty('');
    setMinPrice('');
    setMaxPrice('');
    loadBuyers({ q: '', district: 'All', buyerType: 'All', minQty: '', maxQty: '', minPrice: '', maxPrice: '' });
  }

  async function handleSendDirectOffer() {
    if (!cropName.trim() || !qty || !price) {
      Alert.alert('Missing Fields', 'Enter crop name, quantity, and price.');
      return;
    }
    setSendingOffer(true);
    try {
      const res = await apiRequest('/api/offers/submit', {
        method: 'POST',
        body: {
          buyer_id: offerBuyer.id,
          crop_name: cropName.trim(),
          quantity: Number(qty),
          price_per_kg: Number(price),
          quality_description: qualityDesc.trim(),
          notes: notes.trim(),
        },
      });
      setOfferBuyer(null);
      Alert.alert('📤 Offer Sent!', res.message || `Offer sent to ${offerBuyer.name}.`);
    } catch (e) {
      Alert.alert('Offer Error', e.message);
    } finally {
      setSendingOffer(false);
    }
  }

  const hasRangeFilter = Boolean(minQty.trim() || maxQty.trim() || minPrice.trim() || maxPrice.trim());

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>🤝 {tr('Smart Buyer Matching', 'வாங்குபவர்கள் தேடல்')}</Text>
            <Text style={styles.sub}>Filter by crop, district, business type, quantity &amp; target price.</Text>
          </View>
          <TouchableOpacity
            style={[styles.rangeToggle, (showRanges || hasRangeFilter) && { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary }]}
            onPress={() => setShowRanges(!showRanges)}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep }}>
              🎛️ {hasRangeFilter ? 'Ranges ●' : 'Qty / ₹'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
          <TextInput
            style={[styles.search, { flex: 1, marginBottom: 0 }]}
            placeholder="Search crop (Tomato, Onion) or buyer..."
            value={q}
            onChangeText={setQ}
            returnKeyType="search"
            onSubmitEditing={() => loadBuyers()}
          />
          <TouchableOpacity style={styles.applySmallBtn} onPress={() => loadBuyers()}>
            <Text style={styles.btnText}>Apply</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.resetSmallBtn} onPress={resetAllFilters}>
            <Text style={{ fontSize: 11.5, fontWeight: '800', color: COLORS.textSecondary }}>Reset</Text>
          </TouchableOpacity>
        </View>

        {showRanges && (
          <View style={styles.rangeBox}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TextInput style={styles.rangeInput} placeholder="Min Qty (kg)" keyboardType="numeric" value={minQty} onChangeText={setMinQty} />
              <TextInput style={styles.rangeInput} placeholder="Max Qty (kg)" keyboardType="numeric" value={maxQty} onChangeText={setMaxQty} />
            </View>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
              <TextInput style={styles.rangeInput} placeholder="Min Price (₹/kg)" keyboardType="numeric" value={minPrice} onChangeText={setMinPrice} />
              <TextInput style={styles.rangeInput} placeholder="Max Price (₹/kg)" keyboardType="numeric" value={maxPrice} onChangeText={setMaxPrice} />
            </View>
          </View>
        )}

        {/* District Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
          {DISTRICTS.map((d) => (
            <TouchableOpacity
              key={d}
              style={[styles.chip, district === d && styles.chipActive]}
              onPress={() => setDistrict(d)}
            >
              <Text style={[styles.chipText, district === d && { color: '#fff' }]}>{d === 'All' ? 'All Districts' : d}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Buyer Business Type Category Pills with Counts */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 6 }}>
          {BUYER_TYPES.map((bt) => {
            const cnt = bt === 'All' ? totalReqs : (typeCounts[bt] || 0);
            const active = buyerType === bt;
            return (
              <TouchableOpacity
                key={bt}
                style={[styles.chip, active && { backgroundColor: COLORS.buyerBlue }]}
                onPress={() => setBuyerType(bt)}
              >
                <Text style={[styles.chipText, active && { color: '#fff' }]}>
                  {bt}{cnt > 0 ? ` (${cnt})` : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Mode Tabs: Active Procurement Requests vs Buyer Directory */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, viewMode === 'requirements' && styles.tabBtnActive]}
            onPress={() => setViewMode('requirements')}
          >
            <Text style={[styles.tabText, viewMode === 'requirements' && { color: '#fff' }]}>
              📋 Active Requests ({requirements.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, viewMode === 'directory' && styles.tabBtnActive]}
            onPress={() => setViewMode('directory')}
          >
            <Text style={[styles.tabText, viewMode === 'directory' && { color: '#fff' }]}>
              🏢 Buyers ({buyers.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadBuyers(); }} />}
        >
          {viewMode === 'requirements' ? (
            requirements.length === 0 ? (
              <View style={[styles.card, SHADOW, { alignItems: 'center', paddingVertical: 24 }]}>
                <Text style={{ fontSize: 28 }}>📋</Text>
                <Text style={{ fontWeight: '800', color: COLORS.text, marginTop: 6 }}>No procurement requests match these filters.</Text>
                <TouchableOpacity style={[styles.btnGreen, { marginTop: 10, paddingHorizontal: 18 }]} onPress={resetAllFilters}>
                  <Text style={styles.btnText}>Reset Filters</Text>
                </TouchableOpacity>
              </View>
            ) : (
              requirements.map((req) => {
                const phone = (req.contact_phone || req.buyer_phone_user || '').replace(/[^0-9]/g, '');
                return (
                  <View key={req.id} style={[styles.card, SHADOW]}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>🌱 {req.crop_name}</Text>
                      <View style={styles.typePill}>
                        <Text style={styles.typeText}>{req.canonical_business_type || req.business_type}</Text>
                      </View>
                    </View>
                    <Text style={styles.meta}>🏢 Buyer: {req.buyer_name || req.registered_buyer_name}</Text>
                    <Text style={styles.meta}>
                      ⚖️ Qty: {req.required_quantity} {req.unit || 'kg'} &bull; 💰 Target: {req.target_price ? `₹${req.target_price}/${req.unit || 'kg'}` : 'Market Rate'}
                    </Text>
                    <Text style={styles.meta}>📍 {req.village_town ? `${req.village_town}, ` : ''}{req.district}</Text>
                    {!!req.notes && <Text style={[styles.meta, { fontStyle: 'italic' }]}>📝 {req.notes}</Text>}
                    <View style={styles.actions}>
                      {user?.role === 'farmer' && (
                        <TouchableOpacity
                          style={styles.btnAmber}
                          onPress={() => {
                            setOfferBuyer({ id: req.buyer_id, name: req.buyer_name || req.registered_buyer_name });
                            setCropName(req.crop_name || '');
                            setQty(String(req.required_quantity || 100));
                            setPrice(String(req.target_price || 25));
                            setNotes('');
                          }}
                        >
                          <Text style={styles.btnText}>📤 Send Offer</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={styles.btnGreen}
                        onPress={() => navigation?.navigate('Chat', { recipientId: req.buyer_id, recipientName: req.buyer_name || req.registered_buyer_name })}
                      >
                        <Text style={styles.btnText}>💬 Chat</Text>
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
            )
          ) : buyers.length === 0 ? (
            <Text style={styles.empty}>No buyers found matching your filter.</Text>
          ) : (
            buyers.map((b) => {
              const phone = (b.phone || '').replace(/[^0-9]/g, '');
              return (
                <View key={b.id} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{b.business_name || b.name}</Text>
                    <View style={styles.typePill}>
                      <Text style={styles.typeText}>{b.buyer_type || 'Buyer'}</Text>
                    </View>
                  </View>
                  <Text style={styles.meta}>👤 Contact: {b.name}</Text>
                  <Text style={styles.meta}>📍 {b.location || b.district || 'Tamil Nadu'} ({b.district || 'TN'})</Text>
                  <Text style={styles.meta}>✉️ {b.email}</Text>

                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={styles.btnGreen}
                      onPress={() => navigation?.navigate('Chat', { recipientId: b.id, recipientName: b.name })}
                    >
                      <Text style={styles.btnText}>💬 Chat</Text>
                    </TouchableOpacity>
                    {user?.role === 'farmer' && (
                      <TouchableOpacity
                        style={styles.btnAmber}
                        onPress={() => { setOfferBuyer(b); setCropName(''); setNotes(''); }}
                      >
                        <Text style={styles.btnText}>📤 Offer</Text>
                      </TouchableOpacity>
                    )}
                    {phone.length >= 10 && (
                      <>
                        <TouchableOpacity
                          style={styles.btnBlue}
                          onPress={() => Linking.openURL(`tel:${phone}`)}
                        >
                          <Text style={styles.btnText}>📞 Call</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.btnGreen, { backgroundColor: '#15803d' }]}
                          onPress={() => Linking.openURL(`https://wa.me/91${phone.slice(-10)}?text=${encodeURIComponent('Vanakkam! I have fresh farm produce available on FarmFresh Rescue.')}`)}
                        >
                          <Text style={styles.btnText}>WhatsApp</Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      <Modal visible={Boolean(offerBuyer)} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>📤 Send Direct Offer to {offerBuyer?.name}</Text>
            <TextInput style={styles.input} placeholder="Crop Name (e.g. Tomatoes) *" value={cropName} onChangeText={setCropName} />
            <TextInput style={styles.input} placeholder="Quantity (kg) *" keyboardType="numeric" value={qty} onChangeText={setQty} />
            <TextInput style={styles.input} placeholder="Price (₹/kg) *" keyboardType="numeric" value={price} onChangeText={setPrice} />
            <TextInput style={styles.input} placeholder="Quality Description" value={qualityDesc} onChangeText={setQualityDesc} />
            <TextInput style={styles.input} placeholder="Notes (optional)" value={notes} onChangeText={setNotes} />
            <View style={styles.actions}>
              <TouchableOpacity style={styles.btnGreen} onPress={handleSendDirectOffer} disabled={sendingOffer}>
                <Text style={styles.btnText}>{sendingOffer ? 'Sending...' : 'Send Offer'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnBlue, { backgroundColor: COLORS.danger }]} onPress={() => setOfferBuyer(null)}>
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
  header: { backgroundColor: '#fff', padding: 14, borderBottomWidth: 1, borderColor: COLORS.border },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  rangeToggle: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 },
  search: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 11, paddingVertical: 8, fontSize: 13,
  },
  applySmallBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center' },
  resetSmallBtn: { backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1', paddingHorizontal: 10, borderRadius: 10, justifyContent: 'center' },
  rangeBox: { backgroundColor: '#f8fafc', borderRadius: 10, padding: 8, marginTop: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  rangeInput: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  tabRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, backgroundColor: '#f1f5f9', alignItems: 'center' },
  tabBtnActive: { backgroundColor: COLORS.primaryDeep },
  tabText: { fontSize: 11.5, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cardTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, flex: 1, marginRight: 8 },
  typePill: {
    backgroundColor: COLORS.buyerSoft, borderWidth: 1, borderColor: COLORS.buyerBorder,
    paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999,
  },
  typeText: { fontSize: 10, fontWeight: '800', color: '#0369a1' },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btnBlue: { flex: 1, minWidth: 72, backgroundColor: COLORS.buyerBlue, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnGreen: { flex: 1, minWidth: 72, backgroundColor: COLORS.primary, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnAmber: { flex: 1, minWidth: 72, backgroundColor: '#d97706', paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 16, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8,
  },
});
