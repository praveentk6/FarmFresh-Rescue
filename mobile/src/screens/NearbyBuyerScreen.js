import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, Image, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, resolveImageUrl } from '../config/api';
import { useAuth } from '../context/AuthContext';
import ScheduleMeetingModal from '../components/ScheduleMeetingModal';
import DistrictGpsPickerModal, { ALL_TN_DISTRICTS, useLiveGps } from '../components/DistrictGpsPickerModal';
import { COLORS, SHADOW } from '../theme/theme';

const RADIUS_OPTIONS = [
  { label: '25 km', val: 25 },
  { label: '50 km', val: 50 },
  { label: '100 km', val: 100 },
  { label: '150 km', val: 150 },
  { label: '200 km', val: 200 },
  { label: 'All TN', val: 0 },
];

const QUICK_DISTRICTS = [
  'Coimbatore', 'Tiruppur', 'Dindigul', 'Erode', 'Madurai',
  'Nilgiris', 'Salem', 'Krishnagiri', 'Theni', 'Tiruchirappalli', 'Thanjavur', 'Chennai',
];

const PROD_CATEGORIES = ['All', 'Vegetables', 'Fruits', 'Grains & Pulses', 'Other'];

export default function NearbyBuyerScreen({ navigation }) {
  const { user } = useAuth();
  const [district, setDistrict] = useState(user?.district || 'Coimbatore');
  const [gpsCoords, setGpsCoords] = useState(null);
  const [showDistModal, setShowDistModal] = useState(false);
  const [radius, setRadius] = useState(150);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [sortBy, setSortBy] = useState('nearest'); // nearest | price_low | urgent
  const [tab, setTab] = useState('products'); // products | farmers
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [meetItem, setMeetItem] = useState(null);

  const { detecting: detectingGps, requestGps, GpsProbeElement } = useLiveGps({
    onCoords: (coords) => setGpsCoords(coords),
    onFallback: () => setShowDistModal(true),
  });

  const loadNearby = useCallback(async (overrides = {}) => {
    try {
      const d = overrides.district !== undefined ? overrides.district : district;
      const g = overrides.gpsCoords !== undefined ? overrides.gpsCoords : gpsCoords;
      const r = overrides.radius !== undefined ? overrides.radius : radius;
      const q = overrides.search !== undefined ? overrides.search : search;
      const c = overrides.category !== undefined ? overrides.category : category;
      const u = overrides.urgentOnly !== undefined ? overrides.urgentOnly : urgentOnly;
      const s = overrides.sortBy !== undefined ? overrides.sortBy : sortBy;

      const params = new URLSearchParams();
      if (g && typeof g.lat === 'number' && typeof g.lng === 'number') {
        params.append('lat', String(g.lat));
        params.append('lng', String(g.lng));
      } else {
        params.append('district', d);
      }
      params.append('radius_km', String(r));
      if (q.trim()) params.append('search', q.trim());
      if (c !== 'All') params.append('category', c);
      if (u) params.append('urgent_only', '1');
      params.append('sort', s);

      const res = await apiRequest(`/api/mobile/nearby/buyer?${params.toString()}`);
      setData(res);
    } catch (e) {
      Alert.alert('Nearby Search Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [district, gpsCoords, radius, search, category, urgentOnly, sortBy]);

  useEffect(() => {
    loadNearby();
  }, [district, gpsCoords, radius, category, urgentOnly, sortBy]);

  const farmers = data?.farmers || [];
  const products = data?.products || [];
  const center = data?.center || { district };

  function openProduct(p) {
    if (p._source === 'rescue') {
      navigation.navigate('RescueProductDetail', { productId: p.id, initialProduct: p });
    } else {
      navigation.navigate('ProductDetail', { listingId: p.id, initialItem: p });
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>📍 Nearby Products &amp; Farmers</Text>
            <Text style={styles.sub}>
              Center: <Text style={{ fontWeight: '900', color: COLORS.primaryDeep }}>{center.district}</Text>
              {radius > 0 ? ` • Within ${radius} km` : ' • All Tamil Nadu'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity
              style={[styles.mapPill, gpsCoords && { backgroundColor: '#0284c7', borderColor: '#0284c7' }]}
              onPress={requestGps}
              disabled={detectingGps}
            >
              <Text style={[styles.mapPillText, gpsCoords && { color: '#fff' }]}>
                {detectingGps ? '📡 ...' : (gpsCoords ? '📡 GPS ✓' : '📡 Live GPS')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.mapPill} onPress={() => navigation.navigate('LiveMap')}>
              <Text style={styles.mapPillText}>🗺️ Map</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
          <TextInput
            style={[styles.search, { flex: 1 }]}
            placeholder="Search nearby crop, farmer, or town..."
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            onSubmitEditing={() => loadNearby()}
          />
          <TouchableOpacity style={styles.searchBtn} onPress={() => loadNearby()}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>Go</Text>
          </TouchableOpacity>
        </View>

        {/* District Selector (All 38 TN Districts + Quick Chips) */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
          <TouchableOpacity
            style={[styles.chip, { backgroundColor: '#0f172a', borderColor: '#0f172a' }]}
            onPress={() => setShowDistModal(true)}
          >
            <Text style={[styles.chipText, { color: '#fff' }]}>🗺️ All 38 Districts ▾</Text>
          </TouchableOpacity>
          {gpsCoords && (
            <TouchableOpacity
              style={[styles.chip, { backgroundColor: '#fee2e2', borderColor: '#fca5a5' }]}
              onPress={() => setGpsCoords(null)}
            >
              <Text style={[styles.chipText, { color: '#b91c1c' }]}>✕ Clear GPS</Text>
            </TouchableOpacity>
          )}
          {QUICK_DISTRICTS.map((d) => (
            <TouchableOpacity
              key={d}
              style={[styles.chip, !gpsCoords && district === d && styles.chipActive]}
              onPress={() => { setGpsCoords(null); setDistrict(d); }}
            >
              <Text style={[styles.chipText, !gpsCoords && district === d && { color: '#fff' }]}>📍 {d}</Text>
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

        {/* Main View Toggle */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'products' && styles.tabBtnActive]}
            onPress={() => setTab('products')}
          >
            <Text style={[styles.tabText, tab === 'products' && { color: '#fff' }]}>
              🥕 Nearby Products ({products.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'farmers' && styles.tabBtnActive]}
            onPress={() => setTab('farmers')}
          >
            <Text style={[styles.tabText, tab === 'farmers' && { color: '#fff' }]}>
              👨‍🌾 Nearby Farmers ({farmers.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Product Sub-Filters (Category + Urgent + Sort) */}
        {tab === 'products' && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
            <TouchableOpacity
              style={[styles.subChip, urgentOnly && { backgroundColor: COLORS.urgent, borderColor: COLORS.urgent }]}
              onPress={() => setUrgentOnly(!urgentOnly)}
            >
              <Text style={[styles.subChipText, urgentOnly && { color: '#fff' }]}>⚡ Urgent</Text>
            </TouchableOpacity>
            {PROD_CATEGORIES.map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.subChip, category === c && { backgroundColor: COLORS.primary, borderColor: COLORS.primary }]}
                onPress={() => setCategory(c)}
              >
                <Text style={[styles.subChipText, category === c && { color: '#fff' }]}>{c}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[styles.subChip, sortBy === 'price_low' && { backgroundColor: COLORS.buyerBlue, borderColor: COLORS.buyerBlue }]}
              onPress={() => setSortBy(sortBy === 'price_low' ? 'nearest' : 'price_low')}
            >
              <Text style={[styles.subChipText, sortBy === 'price_low' && { color: '#fff' }]}>
                {sortBy === 'price_low' ? '₹ Low→High ✓' : '📍 Nearest'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        )}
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
          {tab === 'products' && (
            products.length === 0 ? (
              <View style={[styles.card, SHADOW, { alignItems: 'center', paddingVertical: 24 }]}>
                <Text style={{ fontSize: 28 }}>🥕</Text>
                <Text style={{ fontWeight: '800', color: COLORS.text, marginTop: 6 }}>
                  No produce within {radius > 0 ? `${radius} km of ${center.district}` : center.district}
                </Text>
                <TouchableOpacity
                  style={[styles.btnGreen, { marginTop: 10, paddingHorizontal: 16 }]}
                  onPress={() => { setRadius(0); setCategory('All'); setUrgentOnly(false); setSearch(''); }}
                >
                  <Text style={styles.btnText}>Show All Tamil Nadu Produce</Text>
                </TouchableOpacity>
              </View>
            ) : (
              products.map((p) => {
                const imgUri = resolveImageUrl(p.photo_url || p.photo);
                const distLabel = p.distance_km === 0 ? 'Same Hub' : `${p.distance_km} km`;
                return (
                  <View key={`${p._source || 'l'}-${p.id}`} style={[styles.card, SHADOW]}>
                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      {!!imgUri && <Image source={{ uri: imgUri }} style={styles.thumb} />}
                      <View style={{ flex: 1 }}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.cardTitle} numberOfLines={1}>{p.crop_name || p.product_name}</Text>
                          <View style={styles.distBadge}>
                            <Text style={styles.distText}>📍 {distLabel}</Text>
                          </View>
                        </View>
                        <Text style={styles.meta}>
                          👨‍🌾 {p.farmer_name} {p.is_verified_seller ? '✓ Verified' : ''}
                        </Text>
                        <Text style={styles.meta}>
                          📍 {p.village_town || p.district} ({p.district}) • 🚚 {p.transit_text}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                          <Text style={styles.price}>₹{Number(p.price_per_unit || p.rescue_price || 0).toFixed(0)}/{p.unit || 'kg'}</Text>
                          <Text style={styles.meta}>Avail: {p.quantity} {p.unit || 'kg'}</Text>
                          {(p.is_urgent || p.urgency_level === 'Urgent Sale') && (
                            <View style={styles.urgentBadge}><Text style={styles.urgentText}>⚡ URGENT</Text></View>
                          )}
                        </View>
                      </View>
                    </View>

                    <View style={styles.actions}>
                      <TouchableOpacity style={[styles.btnGreen, { flex: 1 }]} onPress={() => openProduct(p)}>
                        <Text style={styles.btnText}>🛒 View &amp; Order</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.btnBlue, { flex: 1 }]} onPress={() => setMeetItem(p)}>
                        <Text style={styles.btnText}>🤝 Direct Meet</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )
          )}

          {tab === 'farmers' && (
            farmers.length === 0 ? (
              <View style={[styles.card, SHADOW, { alignItems: 'center', paddingVertical: 24 }]}>
                <Text style={{ fontSize: 28 }}>📍</Text>
                <Text style={{ fontWeight: '800', color: COLORS.text, marginTop: 6 }}>No farmers within {radius} km of {center.district}</Text>
                <TouchableOpacity style={[styles.btnGreen, { marginTop: 10, paddingHorizontal: 16 }]} onPress={() => setRadius(0)}>
                  <Text style={styles.btnText}>Expand to All Tamil Nadu</Text>
                </TouchableOpacity>
              </View>
            ) : (
              farmers.map((f) => {
                const phone = (f.phone || '').replace(/[^0-9]/g, '');
                const distLabel = f.distance_km === 0 ? 'Same Hub' : `${f.distance_km} km`;
                return (
                  <View key={f.id} style={[styles.card, SHADOW]}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text style={styles.cardTitle}>👨‍🌾 {f.farm_name || f.name}</Text>
                        <Text style={styles.meta}>{f.name} • {f.district || 'Tamil Nadu'}</Text>
                      </View>
                      <View style={styles.distBadge}>
                        <Text style={styles.distText}>📍 {distLabel}</Text>
                      </View>
                    </View>

                    <View style={styles.badgeRow}>
                      {f.is_verified_seller ? (
                        <View style={styles.verBadge}>
                          <Text style={styles.verText}>
                            🛡️ Verified{f.seller_auth_id ? ` • ${f.seller_auth_id}` : ''}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.unverBadge}><Text style={styles.unverText}>Unverified</Text></View>
                      )}
                      <View style={styles.ratBadge}>
                        <Text style={styles.ratText}>★ {f.avg_rating} ({f.review_count || 0})</Text>
                      </View>
                      <View style={styles.transitBadge}>
                        <Text style={styles.transitText}>🚚 {f.transit_text}</Text>
                      </View>
                    </View>

                    <Text style={styles.meta}>
                      🌾 {f.active_lots || 0} active lots{f.urgent_lots > 0 ? ` • ⚡ ${f.urgent_lots} Urgent` : ''}
                      {f.top_crops_list?.length ? ` • ${f.top_crops_list.join(', ')}` : ''}
                    </Text>

                    <View style={styles.actions}>
                      <TouchableOpacity
                        style={[styles.btnGreen, { flex: 1 }]}
                        onPress={() => navigation.navigate('SellerProfile', { sellerId: f.id })}
                      >
                        <Text style={styles.btnText}>🌾 View Farm &amp; Products</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.btnBlue}
                        onPress={() => navigation.navigate('Chat', { recipientId: f.id, recipientName: f.name, mode: 'direct' })}
                      >
                        <Text style={styles.btnText}>💬 Chat</Text>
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
        </ScrollView>
      )}

      <ScheduleMeetingModal
        visible={Boolean(meetItem)}
        item={meetItem}
        isRescueProduct={meetItem?._source === 'rescue'}
        onClose={() => setMeetItem(null)}
        navigation={navigation}
      />

      <DistrictGpsPickerModal
        visible={showDistModal}
        districts={data?.districts || ALL_TN_DISTRICTS}
        selectedDistrict={district}
        userDistrict={user?.district}
        gpsActive={Boolean(gpsCoords)}
        detectingGps={detectingGps}
        onSelectDistrict={(d) => { setGpsCoords(null); setDistrict(d); }}
        onRequestGps={requestGps}
        onClearGps={() => setGpsCoords(null)}
        onClose={() => setShowDistModal(false)}
      />
      {GpsProbeElement}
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
  chipActive: { backgroundColor: COLORS.buyerBlue, borderColor: COLORS.buyerBlue },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  radChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder },
  radChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  radChipText: { fontSize: 10.5, fontWeight: '800', color: COLORS.primaryDeep },
  subChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1' },
  subChipText: { fontSize: 10.5, fontWeight: '800', color: COLORS.textSecondary },
  tabRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: '#f1f5f9', alignItems: 'center' },
  tabBtnActive: { backgroundColor: COLORS.primaryDeep },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12 },
  cardTitle: { fontSize: 14.5, fontWeight: '900', color: COLORS.text, flex: 1 },
  meta: { fontSize: 11.5, color: COLORS.textSecondary, marginTop: 2 },
  distBadge: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#93c5fd', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  distText: { fontSize: 10.5, fontWeight: '900', color: '#0369a1' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6, marginBottom: 4 },
  verBadge: { backgroundColor: COLORS.primarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  verText: { fontSize: 10, fontWeight: '800', color: COLORS.primaryDeep },
  unverBadge: { backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  unverText: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  ratBadge: { backgroundColor: COLORS.warningSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  ratText: { fontSize: 10, fontWeight: '800', color: '#b45309' },
  transitBadge: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  transitText: { fontSize: 10, fontWeight: '700', color: COLORS.textSecondary },
  urgentBadge: { backgroundColor: COLORS.urgentSoft, borderWidth: 1, borderColor: COLORS.urgentBorder, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  urgentText: { fontSize: 9.5, fontWeight: '900', color: COLORS.urgent },
  thumb: { width: 76, height: 76, borderRadius: 10, backgroundColor: '#f1f5f9' },
  price: { fontSize: 15, fontWeight: '900', color: COLORS.primaryDeep },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btnGreen: { backgroundColor: COLORS.primary, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center' },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center' },
  btnDark: { backgroundColor: '#0f172a', paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
});
