import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, Image, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, resolveImageUrl } from '../config/api';
import { useAuth } from '../context/AuthContext';
import ScheduleMeetingModal from '../components/ScheduleMeetingModal';
import { COLORS, SHADOW } from '../theme/theme';

const RADIUS_OPTIONS = [
  { label: '25 km', val: 25 },
  { label: '50 km', val: 50 },
  { label: '100 km', val: 100 },
  { label: '200 km', val: 200 },
  { label: 'All TN', val: 0 },
];

const QUICK_DISTRICTS = [
  'Coimbatore', 'Erode', 'Salem', 'Madurai', 'Dindigul',
  'Krishnagiri', 'Chennai', 'Trichy', 'Thanjavur', 'Theni', 'Pollachi',
];

export default function NearbySellerScreen({ navigation }) {
  const { user } = useAuth();
  const [district, setDistrict] = useState(user?.district || 'Coimbatore');
  const [radius, setRadius] = useState(150);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('buyers'); // buyers | demand | products
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [meetItem, setMeetItem] = useState(null);

  const loadNearby = useCallback(async (distOverride, radOverride, searchOverride) => {
    try {
      const d = distOverride !== undefined ? distOverride : district;
      const r = radOverride !== undefined ? radOverride : radius;
      const q = searchOverride !== undefined ? searchOverride : search;
      const qs = `district=${encodeURIComponent(d)}&radius_km=${encodeURIComponent(r)}&search=${encodeURIComponent(q.trim())}`;
      const res = await apiRequest(`/api/mobile/nearby/seller?${qs}`);
      setData(res);
    } catch (e) {
      Alert.alert('Nearby Search Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [district, radius, search]);

  useEffect(() => {
    loadNearby();
  }, [district, radius]);

  const buyers = data?.buyers || [];
  const requirements = data?.requirements || [];
  const products = data?.products || [];
  const center = data?.center || { district };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>📍 Nearby Buyers &amp; Local Products</Text>
            <Text style={styles.sub}>
              Farm hub: <Text style={{ fontWeight: '800', color: COLORS.primaryDeep }}>{center.district}</Text>
              {radius > 0 ? ` • Within ${radius} km` : ' • All Tamil Nadu'}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.mapPill}
            onPress={() => navigation.navigate('LiveMap')}
          >
            <Text style={styles.mapPillText}>🗺️ Map</Text>
          </TouchableOpacity>
        </View>

        <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
          <TextInput
            style={[styles.search, { flex: 1 }]}
            placeholder="Search nearby buyer, crop demand, or district..."
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={() => loadNearby(district, radius, search)}
          />
          <TouchableOpacity style={styles.searchBtn} onPress={() => loadNearby(district, radius, search)}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>Go</Text>
          </TouchableOpacity>
        </View>

        {/* District Selector */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
          {QUICK_DISTRICTS.map((d) => (
            <TouchableOpacity
              key={d}
              style={[styles.chip, district === d && styles.chipActive]}
              onPress={() => setDistrict(d)}
            >
              <Text style={[styles.chipText, district === d && { color: '#fff' }]}>📍 {d}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Radius Selector */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 6 }}>
          {RADIUS_OPTIONS.map((opt) => (
            <TouchableOpacity
              key={opt.label}
              style={[styles.radChip, radius === opt.val && styles.radChipActive]}
              onPress={() => setRadius(opt.val)}
            >
              <Text style={[styles.radChipText, radius === opt.val && { color: '#fff' }]}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* 3-Tab Switcher */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'buyers' && styles.tabBtnActive]}
            onPress={() => setTab('buyers')}
          >
            <Text style={[styles.tabText, tab === 'buyers' && { color: '#fff' }]} numberOfLines={1}>
              🛒 Buyers ({buyers.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'demand' && styles.tabBtnActive]}
            onPress={() => setTab('demand')}
          >
            <Text style={[styles.tabText, tab === 'demand' && { color: '#fff' }]} numberOfLines={1}>
              📋 Needs ({requirements.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'products' && styles.tabBtnActive]}
            onPress={() => setTab('products')}
          >
            <Text style={[styles.tabText, tab === 'products' && { color: '#fff' }]} numberOfLines={1}>
              🌾 Products ({products.length})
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
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadNearby(); }} />}
        >
          {/* TAB 1: NEARBY BUYERS */}
          {tab === 'buyers' && (
            buyers.length === 0 ? (
              <View style={[styles.card, SHADOW, { alignItems: 'center', paddingVertical: 24 }]}>
                <Text style={{ fontSize: 28 }}>🛒</Text>
                <Text style={{ fontWeight: '800', color: COLORS.text, marginTop: 6 }}>No buyers within {radius} km of {district}</Text>
                <TouchableOpacity style={[styles.btnGreen, { marginTop: 10, paddingHorizontal: 16 }]} onPress={() => setRadius(0)}>
                  <Text style={styles.btnText}>Expand to All Tamil Nadu</Text>
                </TouchableOpacity>
              </View>
            ) : (
              buyers.map((b) => {
                const phone = (b.phone || '').replace(/[^0-9]/g, '');
                return (
                  <View key={b.id} style={[styles.card, SHADOW]}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text style={styles.cardTitle}>🛒 {b.name}</Text>
                        <Text style={styles.meta}>
                          {b.user_type || 'Procurement Buyer'} • {b.location || b.district} ({b.district})
                        </Text>
                      </View>
                      <View style={styles.distBadge}>
                        <Text style={styles.distText}>📍 {b.distance_km} km</Text>
                      </View>
                    </View>

                    <View style={styles.badgeRow}>
                      <View style={styles.transitBadge}>
                        <Text style={styles.transitText}>🚚 {b.transit_text}</Text>
                      </View>
                      <View style={styles.needBadge}>
                        <Text style={styles.needText}>📋 {b.open_needs || 0} Open Needs</Text>
                      </View>
                      <View style={styles.ordBadge}>
                        <Text style={styles.ordText}>📦 {b.total_orders || 0} Orders</Text>
                      </View>
                    </View>

                    <View style={styles.actions}>
                      <TouchableOpacity
                        style={[styles.btnGreen, { flex: 1 }]}
                        onPress={() => navigation.navigate('Chat', { recipientId: b.id, recipientName: b.name, mode: 'direct' })}
                      >
                        <Text style={styles.btnText}>💬 Pitch Harvest</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.btnBlue, { flex: 1 }]}
                        onPress={() => navigation.navigate('MeetFarmers')}
                      >
                        <Text style={styles.btnText}>🤝 Direct Meet</Text>
                      </TouchableOpacity>
                      {phone.length >= 10 && (
                        <TouchableOpacity style={styles.btnDark} onPress={() => Linking.openURL(`tel:${phone}`)}>
                          <Text style={styles.btnText}>📞</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })
            )
          )}

          {/* TAB 2: NEARBY BUYER DEMAND / REQUIREMENTS */}
          {tab === 'demand' && (
            requirements.length === 0 ? (
              <View style={[styles.card, SHADOW, { alignItems: 'center', paddingVertical: 24 }]}>
                <Text style={{ fontSize: 28 }}>📋</Text>
                <Text style={{ fontWeight: '800', color: COLORS.text, marginTop: 6 }}>No open requirements within {radius} km</Text>
                <TouchableOpacity style={[styles.btnGreen, { marginTop: 10, paddingHorizontal: 16 }]} onPress={() => setRadius(0)}>
                  <Text style={styles.btnText}>Show All Tamil Nadu Demand</Text>
                </TouchableOpacity>
              </View>
            ) : (
              requirements.map((req) => (
                <View key={req.id} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>🌱 {req.crop_name} ({req.quantity_needed || req.quantity} kg)</Text>
                    <View style={styles.distBadge}>
                      <Text style={styles.distText}>📍 {req.distance_km} km</Text>
                    </View>
                  </View>
                  <Text style={styles.meta}>
                    🛒 {req.buyer_name} ({req.buyer_type || 'Buyer'}) • 📍 {req.delivery_location || req.district}
                  </Text>
                  <Text style={styles.meta}>
                    💰 Target: ₹{req.max_price_per_kg || req.expected_price || '--'}/kg • 🚚 {req.transit_text}
                  </Text>
                  <View style={styles.actions}>
                    <TouchableOpacity style={[styles.btnGreen, { flex: 1 }]} onPress={() => navigation.navigate('FarmerOffers')}>
                      <Text style={styles.btnText}>💼 Send Quote / Offer</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.btnBlue}
                      onPress={() => navigation.navigate('Chat', { recipientId: req.buyer_id, recipientName: req.buyer_name, mode: 'direct' })}
                    >
                      <Text style={styles.btnText}>💬 Chat</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )
          )}

          {/* TAB 3: NEARBY LOCAL PRODUCTS (MY LOTS + LOCAL MARKET BENCHMARK) */}
          {tab === 'products' && (
            products.length === 0 ? (
              <View style={[styles.card, SHADOW, { alignItems: 'center', paddingVertical: 24 }]}>
                <Text style={{ fontSize: 28 }}>🌾</Text>
                <Text style={{ fontWeight: '800', color: COLORS.text, marginTop: 6 }}>No local produce found within {radius} km</Text>
                <TouchableOpacity style={[styles.btnGreen, { marginTop: 10, paddingHorizontal: 16 }]} onPress={() => setRadius(0)}>
                  <Text style={styles.btnText}>View All Tamil Nadu Products</Text>
                </TouchableOpacity>
              </View>
            ) : (
              products.map((p) => {
                const imgUri = resolveImageUrl(p.photo_url || p.photo);
                return (
                  <View key={p.id} style={[styles.card, SHADOW, p.is_mine && { borderColor: COLORS.primary, backgroundColor: '#f0fdf4' }]}>
                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      {!!imgUri && <Image source={{ uri: imgUri }} style={styles.thumb} />}
                      <View style={{ flex: 1 }}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.cardTitle} numberOfLines={1}>{p.crop_name}</Text>
                          <View style={styles.distBadge}>
                            <Text style={styles.distText}>📍 {p.distance_km} km</Text>
                          </View>
                        </View>
                        <Text style={styles.meta}>
                          {p.is_mine ? '⭐ Your Farm Lot' : `👨‍🌾 ${p.farmer_name}`} • {p.district}
                        </Text>
                        <Text style={styles.price}>
                          ₹{Number(p.price_per_unit || 0).toFixed(0)}/{p.unit || 'kg'}{' '}
                          <Text style={styles.meta}>• {p.quantity} {p.unit || 'kg'}</Text>
                        </Text>
                      </View>
                    </View>
                    <View style={styles.actions}>
                      <TouchableOpacity
                        style={[styles.btnGreen, { flex: 1 }]}
                        onPress={() => setMeetItem(p)}
                      >
                        <Text style={styles.btnText}>🤝 Invite Buyer Direct Meet</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.btnBlue}
                        onPress={() => navigation.navigate('ProductDetail', { listingId: p.id, initialItem: p })}
                      >
                        <Text style={styles.btnText}>View</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )
          )}
        </ScrollView>
      )}

      <ScheduleMeetingModal
        visible={Boolean(meetItem)}
        item={meetItem}
        isRescueProduct={false}
        onClose={() => setMeetItem(null)}
        navigation={navigation}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: '#fff', padding: 14, borderBottomWidth: 1, borderColor: COLORS.border },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  mapPill: { backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  mapPillText: { fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep },
  search: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
  searchBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center' },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  radChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#93c5fd' },
  radChipActive: { backgroundColor: COLORS.buyerBlue, borderColor: COLORS.buyerBlue },
  radChipText: { fontSize: 10.5, fontWeight: '800', color: '#0369a1' },
  tabRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: '#f1f5f9', alignItems: 'center' },
  tabBtnActive: { backgroundColor: COLORS.primaryDeep },
  tabText: { fontSize: 11.5, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12 },
  cardTitle: { fontSize: 14.5, fontWeight: '900', color: COLORS.text, flex: 1 },
  meta: { fontSize: 11.5, color: COLORS.textSecondary, marginTop: 2 },
  distBadge: { backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#6ee7b7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  distText: { fontSize: 10.5, fontWeight: '900', color: '#065f46' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  transitBadge: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  transitText: { fontSize: 10, fontWeight: '700', color: COLORS.textSecondary },
  needBadge: { backgroundColor: '#eff6ff', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  needText: { fontSize: 10, fontWeight: '800', color: '#0369a1' },
  ordBadge: { backgroundColor: COLORS.warningSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  ordText: { fontSize: 10, fontWeight: '800', color: '#b45309' },
  thumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: '#f1f5f9' },
  price: { fontSize: 14.5, fontWeight: '900', color: COLORS.primaryDeep, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btnGreen: { backgroundColor: COLORS.primary, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center' },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center' },
  btnDark: { backgroundColor: '#0f172a', paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
});
