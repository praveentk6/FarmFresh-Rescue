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

export default function NearbyBuyerScreen({ navigation }) {
  const { user } = useAuth();
  const [district, setDistrict] = useState(user?.district || 'Coimbatore');
  const [radius, setRadius] = useState(150);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('farmers'); // farmers | products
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
      const res = await apiRequest(`/api/mobile/nearby/buyer?${qs}`);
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

  const farmers = data?.farmers || [];
  const products = data?.products || [];
  const center = data?.center || { district };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>📍 Nearby Farmers &amp; Products</Text>
            <Text style={styles.sub}>
              Centered on <Text style={{ fontWeight: '800', color: COLORS.primaryDeep }}>{center.district}</Text>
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
            placeholder="Search nearby farmer, crop, or town..."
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

        {/* Main View Toggle */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'farmers' && styles.tabBtnActive]}
            onPress={() => setTab('farmers')}
          >
            <Text style={[styles.tabText, tab === 'farmers' && { color: '#fff' }]}>
              👨‍🌾 Nearby Farmers ({farmers.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'products' && styles.tabBtnActive]}
            onPress={() => setTab('products')}
          >
            <Text style={[styles.tabText, tab === 'products' && { color: '#fff' }]}>
              🥕 Nearby Products ({products.length})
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
          {tab === 'farmers' && (
            farmers.length === 0 ? (
              <View style={[styles.card, SHADOW, { alignItems: 'center', paddingVertical: 24 }]}>
                <Text style={{ fontSize: 28 }}>📍</Text>
                <Text style={{ fontWeight: '800', color: COLORS.text, marginTop: 6 }}>No farmers within {radius} km of {district}</Text>
                <TouchableOpacity style={[styles.btnGreen, { marginTop: 10, paddingHorizontal: 16 }]} onPress={() => setRadius(0)}>
                  <Text style={styles.btnText}>Expand to All Tamil Nadu</Text>
                </TouchableOpacity>
              </View>
            ) : (
              farmers.map((f) => {
                const phone = (f.phone || '').replace(/[^0-9]/g, '');
                return (
                  <View key={f.id} style={[styles.card, SHADOW]}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text style={styles.cardTitle}>
                          👨‍🌾 {f.farm_name || f.name}
                        </Text>
                        <Text style={styles.meta}>
                          {f.name} • {f.district || 'Tamil Nadu'}
                        </Text>
                      </View>
                      <View style={styles.distBadge}>
                        <Text style={styles.distText}>📍 {f.distance_km} km</Text>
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
                        <View style={styles.unverBadge}>
                          <Text style={styles.unverText}>Unverified</Text>
                        </View>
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

          {tab === 'products' && (
            products.length === 0 ? (
              <View style={[styles.card, SHADOW, { alignItems: 'center', paddingVertical: 24 }]}>
                <Text style={{ fontSize: 28 }}>🥕</Text>
                <Text style={{ fontWeight: '800', color: COLORS.text, marginTop: 6 }}>No produce within {radius} km of {district}</Text>
                <TouchableOpacity style={[styles.btnGreen, { marginTop: 10, paddingHorizontal: 16 }]} onPress={() => setRadius(0)}>
                  <Text style={styles.btnText}>Show All Tamil Nadu Produce</Text>
                </TouchableOpacity>
              </View>
            ) : (
              products.map((p) => {
                const imgUri = resolveImageUrl(p.photo_url || p.photo);
                return (
                  <View key={p.id} style={[styles.card, SHADOW]}>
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
                          👨‍🌾 {p.farmer_name} {p.is_verified_seller ? '✓ Verified' : ''}
                        </Text>
                        <Text style={styles.meta}>
                          📍 {p.village_town || p.district} ({p.district}) • 🚚 {p.transit_text}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                          <Text style={styles.price}>₹{Number(p.price_per_unit || 0).toFixed(0)}/{p.unit || 'kg'}</Text>
                          <Text style={styles.meta}>Avail: {p.quantity} {p.unit || 'kg'}</Text>
                          {p.urgency_level === 'Urgent Sale' && (
                            <View style={styles.urgentBadge}><Text style={styles.urgentText}>⚡ URGENT</Text></View>
                          )}
                        </View>
                      </View>
                    </View>

                    <View style={styles.actions}>
                      <TouchableOpacity
                        style={[styles.btnGreen, { flex: 1 }]}
                        onPress={() => navigation.navigate('ProductDetail', { listingId: p.id, initialItem: p })}
                      >
                        <Text style={styles.btnText}>🛒 View &amp; Order</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.btnBlue, { flex: 1 }]}
                        onPress={() => setMeetItem(p)}
                      >
                        <Text style={styles.btnText}>🤝 Direct Meet</Text>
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
  chipActive: { backgroundColor: COLORS.buyerBlue, borderColor: COLORS.buyerBlue },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  radChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder },
  radChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  radChipText: { fontSize: 10.5, fontWeight: '800', color: COLORS.primaryDeep },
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
