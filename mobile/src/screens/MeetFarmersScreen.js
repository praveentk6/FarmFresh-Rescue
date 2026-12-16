import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, Image,
  RefreshControl, ActivityIndicator, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, resolveImageUrl } from '../config/api';
import { useAuth } from '../context/AuthContext';
import ScheduleMeetingModal from '../components/ScheduleMeetingModal';
import { COLORS, SHADOW } from '../theme/theme';

const DISTRICTS = ['All', 'Coimbatore', 'Krishnagiri', 'Dindigul', 'Madurai', 'Salem', 'Erode', 'Theni', 'Thanjavur'];

export default function MeetFarmersScreen({ navigation }) {
  const { user } = useAuth();
  const isFarmer = user?.role === 'farmer';

  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('All');
  const [typeFilter, setTypeFilter] = useState('all'); // all | urgent | rescue | regular
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedProd, setSelectedProd] = useState(null);

  const loadAllProducts = useCallback(async () => {
    try {
      const [listRes, rescueRes] = await Promise.all([
        apiRequest('/api/mobile/listings').catch(() => ({ listings: [] })),
        apiRequest('/api/mobile/rescue-products').catch(() => ({ products: [] })),
      ]);

      const merged = [];
      const seenKeys = new Set();

      (listRes.listings || []).forEach((l) => {
        const key = `${l.farmer_id || 0}::${(l.crop_name || '').toLowerCase().trim()}`;
        seenKeys.add(key);
        merged.push({
          ...l,
          _uid: `listing-${l.id}`,
          _source: 'listing',
          _title: l.crop_name,
          _price: Number(l.price_per_unit || 0),
          _qty: l.quantity,
          _isUrgent: l.urgency_level === 'Urgent Sale',
          _photo: resolveImageUrl(l.photo_url || l.photo),
        });
      });

      (rescueRes.products || []).forEach((rp) => {
        const key = `${rp.farmer_id || 0}::${(rp.product_name || '').toLowerCase().trim()}`;
        if (!seenKeys.has(key)) {
          merged.push({
            ...rp,
            _uid: `rescue-${rp.id}`,
            _source: 'rescue',
            _title: rp.product_name || rp.crop_name,
            _price: Number(rp.rescue_price || rp.price_per_unit || 0),
            _qty: rp.available_quantity ?? rp.quantity,
            _isUrgent: true,
            _photo: resolveImageUrl(rp.image_url || rp.photo_url || rp.photo),
          });
        }
      });

      // For Farmers, prioritize their own products at the top
      if (isFarmer && user?.id) {
        merged.sort((a, b) => Number(b.farmer_id === user.id) - Number(a.farmer_id === user.id));
      }

      setItems(merged);
    } catch (e) {
      Alert.alert('Load Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isFarmer, user?.id]);

  useEffect(() => {
    loadAllProducts();
  }, [loadAllProducts]);

  const filtered = items.filter((p) => {
    if (typeFilter === 'urgent' && !p._isUrgent) return false;
    if (typeFilter === 'rescue' && p._source !== 'rescue') return false;
    if (typeFilter === 'regular' && p._isUrgent) return false;
    if (district !== 'All' && (p.district || '').toLowerCase() !== district.toLowerCase()) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (p._title || '').toLowerCase().includes(q) ||
      (p.farmer_name || '').toLowerCase().includes(q) ||
      (p.district || '').toLowerCase().includes(q)
    );
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={styles.title}>🤝 Direct Meeting (All Products)</Text>
            <Text style={styles.sub}>
              Schedule farm-gate Meet &amp; Sell visits on every product &amp; reschedule anytime.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.myMeetBtn}
            onPress={() => navigation?.navigate('BuyerReschedule')}
          >
            <Text style={styles.myMeetText}>🔄 Reschedule</Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.search}
          placeholder="Search any product, farmer, or district..."
          value={search}
          onChangeText={setSearch}
        />

        {/* Product Type Filter Strip */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
          {[
            { k: 'all', l: `🌾 All Products (${items.length})` },
            { k: 'urgent', l: '⚡ Urgent Rescue' },
            { k: 'rescue', l: '🛒 Rescue Market' },
            { k: 'regular', l: '🥬 Regular Produce' },
          ].map((t) => (
            <TouchableOpacity
              key={t.k}
              style={[styles.typeChip, typeFilter === t.k && styles.typeChipActive]}
              onPress={() => setTypeFilter(t.k)}
            >
              <Text style={[styles.typeChipText, typeFilter === t.k && { color: '#fff' }]}>{t.l}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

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
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadAllProducts(); }} />}
        >
          {filtered.length === 0 ? (
            <Text style={styles.empty}>No products match your filter.</Text>
          ) : (
            filtered.map((p) => {
              const phone = (p.farmer_phone || p.contact_phone || p.whatsapp_number || '').replace(/[^0-9]/g, '');
              return (
                <View key={p._uid} style={[styles.card, SHADOW]}>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    {!!p._photo && <Image source={{ uri: p._photo }} style={styles.thumb} />}
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <Text style={styles.prodName} numberOfLines={1}>{p._title}</Text>
                        {p._isUrgent && (
                          <View style={styles.urgentTag}><Text style={styles.urgentTagText}>⚡ URGENT</Text></View>
                        )}
                      </View>
                      <Text style={styles.meta}>
                        👨‍🌾 {p.farmer_name || 'Verified Farmer'} {p.is_verified_seller ? '✓' : ''}
                      </Text>
                      <Text style={styles.meta}>📍 {p.farm_location || p.village_town || p.district} ({p.district})</Text>
                      <Text style={styles.price}>
                        ₹{p._price.toFixed(0)}/{p.unit || 'kg'}{' '}
                        <Text style={{ fontSize: 11, color: COLORS.textMuted, fontWeight: '600' }}>
                          • Avail: {p._qty || '--'} {p.unit || 'kg'}
                        </Text>
                      </Text>
                    </View>
                  </View>

                  <View style={styles.actions}>
                    <TouchableOpacity style={styles.btnGreen} onPress={() => setSelectedProd(p)}>
                      <Text style={styles.btnText}>
                        🤝 {isFarmer ? 'Invite Buyer Meeting' : 'Direct Meeting'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.btnOutline}
                      onPress={() =>
                        p._source === 'rescue'
                          ? navigation.navigate('RescueProductDetail', { productId: p.id, initialProduct: p })
                          : navigation.navigate('ProductDetail', { listingId: p.id, initialItem: p })
                      }
                    >
                      <Text style={styles.btnOutlineText}>Details</Text>
                    </TouchableOpacity>
                    {phone.length >= 10 && (
                      <TouchableOpacity style={styles.btnBlue} onPress={() => Linking.openURL(`tel:${phone}`)}>
                        <Text style={styles.btnText}>📞</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      <ScheduleMeetingModal
        visible={Boolean(selectedProd)}
        item={selectedProd}
        isRescueProduct={selectedProd?._source === 'rescue'}
        onClose={() => setSelectedProd(null)}
        navigation={navigation}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: '#fff', padding: 16, borderBottomWidth: 1, borderColor: COLORS.border },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  myMeetBtn: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#93c5fd', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9 },
  myMeetText: { fontSize: 11, fontWeight: '800', color: '#0369a1' },
  search: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, marginBottom: 8,
  },
  typeChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder },
  typeChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  typeChipText: { fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep },
  chip: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipActive: { backgroundColor: COLORS.buyerBlue },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  thumb: { width: 78, height: 78, borderRadius: 10, backgroundColor: '#f1f5f9' },
  prodName: { fontSize: 14, fontWeight: '900', color: COLORS.text, flex: 1 },
  urgentTag: { backgroundColor: COLORS.urgentSoft, borderWidth: 1, borderColor: COLORS.urgentBorder, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  urgentTagText: { fontSize: 9, fontWeight: '900', color: COLORS.urgent },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  price: { fontSize: 14, fontWeight: '900', color: COLORS.primaryDeep, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btnGreen: { flex: 1, backgroundColor: COLORS.primary, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center' },
  btnOutline: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: COLORS.border, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center' },
  btnOutlineText: { color: COLORS.text, fontSize: 12, fontWeight: '800' },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
});
