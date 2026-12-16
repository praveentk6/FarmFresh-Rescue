import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, Image,
  RefreshControl, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, resolveImageUrl } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import ScheduleMeetingModal from '../components/ScheduleMeetingModal';
import { COLORS, SHADOW } from '../theme/theme';

const CATS = ['All', 'Fresh Vegetables', 'Fresh Fruits', 'Other Farm Products'];

export default function RescueMarketScreen({ navigation }) {
  const { user } = useAuth();
  const { tr } = useLanguage();
  const [products, setProducts] = useState([]);
  const [meetProd, setMeetProd] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState('discount'); // discount | price_asc | price_desc
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadMarket = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/rescue-products');
      setProducts(res.products || []);
    } catch (e) {
      Alert.alert('Rescue Market Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadMarket();
  }, [loadMarket]);

  const filtered = products
    .filter((p) => {
      if (category !== 'All' && !(p.category || '').toLowerCase().includes(category.split(' ')[1]?.toLowerCase() || category.toLowerCase())) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return (
        (p.product_name || '').toLowerCase().includes(q) ||
        (p.district || '').toLowerCase().includes(q) ||
        (p.farmer_name || '').toLowerCase().includes(q)
      );
    })
    .slice()
    .sort((a, b) => {
      if (sort === 'price_asc') return Number(a.rescue_price || 0) - Number(b.rescue_price || 0);
      if (sort === 'price_desc') return Number(b.rescue_price || 0) - Number(a.rescue_price || 0);
      return Number(b.discount_percent || 0) - Number(a.discount_percent || 0);
    });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.title}>🛒 {tr('Rescue Market', 'மீட்பு சந்தை')}</Text>
          {user?.role === 'farmer' && (
            <TouchableOpacity
              style={{ backgroundColor: COLORS.urgent, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 }}
              onPress={() => navigation.navigate('RescueProductsManager', { autoOpenAdd: true })}
            >
              <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>⚡ + Add Urgent</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.sub}>
          {tr('Discounted surplus harvests directly from Tamil Nadu farms — up to 50% off mandi rates.', 'தமிழ்நாடு பண்ணைகளிலிருந்து 50% வரை தள்ளுபடியில் நேரடி விளைபொருட்கள்.')}
        </Text>
        <TextInput
          style={styles.search}
          placeholder="Search tomatoes, onions, mango, coconut..."
          value={search}
          onChangeText={setSearch}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
          {CATS.map((c) => (
            <TouchableOpacity
              key={c}
              style={[styles.chip, category === c && styles.chipActive]}
              onPress={() => setCategory(c)}
            >
              <Text style={[styles.chipText, category === c && { color: '#fff' }]}>{c}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[
            { k: 'discount', l: '🔥 Best Discount' },
            { k: 'price_asc', l: '₹ Low → High' },
            { k: 'price_desc', l: '₹ High → Low' },
          ].map((s) => (
            <TouchableOpacity
              key={s.k}
              style={[styles.chip, sort === s.k && { backgroundColor: COLORS.buyerBlue }]}
              onPress={() => setSort(s.k)}
            >
              <Text style={[styles.chipText, sort === s.k && { color: '#fff' }]}>{s.l}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadMarket(); }} />}
        >
          {filtered.length === 0 ? (
            <Text style={styles.empty}>No rescue products match your search.</Text>
          ) : (
            <View style={styles.grid}>
              {filtered.map((p) => {
                const imgUri = resolveImageUrl(p.image_url || p.photo_url);
                const listingObj = {
                  id: p.listing_id || p.id,
                  crop_name: p.product_name,
                  category: p.category,
                  quantity: p.available_quantity,
                  unit: p.unit || 'kg',
                  price_per_unit: p.rescue_price,
                  original_price: p.original_price,
                  district: p.district,
                  farmer_name: p.farmer_name,
                  photo_url: imgUri,
                  urgency_level: 'Urgent Sale',
                };
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.card, SHADOW]}
                    activeOpacity={0.9}
                    onPress={() => navigation.navigate('RescueProductDetail', { productId: p.id, initialProduct: p })}
                  >
                    <View style={{ position: 'relative' }}>
                      {!!imgUri && <Image source={{ uri: imgUri }} style={styles.img} />}
                      {Number(p.discount_percent || 0) > 0 && (
                        <View style={styles.discBadge}>
                          <Text style={styles.discText}>{Math.round(p.discount_percent)}% OFF</Text>
                        </View>
                      )}
                    </View>
                    <View style={{ padding: 10 }}>
                      <Text style={styles.name} numberOfLines={1}>{p.product_name}</Text>
                      <Text style={styles.meta} numberOfLines={1}>👨‍🌾 {p.farmer_name} {p.is_verified_seller ? '✓' : ''}</Text>
                      <Text style={styles.meta} numberOfLines={1}>📍 {p.district} • {p.available_quantity} {p.unit || 'kg'}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                        <Text style={styles.price}>₹{Number(p.rescue_price || 0).toFixed(0)}/{p.unit || 'kg'}</Text>
                        {Number(p.original_price || 0) > Number(p.rescue_price || 0) && (
                          <Text style={styles.strike}>₹{Number(p.original_price).toFixed(0)}</Text>
                        )}
                      </View>
                      <View style={{ flexDirection: 'row', gap: 5, marginTop: 8 }}>
                        <TouchableOpacity
                          style={[styles.orderBtn, { flex: 1, marginTop: 0 }]}
                          onPress={() => navigation.navigate('Checkout', { listing: listingObj })}
                        >
                          <Text style={styles.orderBtnText}>⚡ Order</Text>
                        </TouchableOpacity>
                        {user?.role !== 'farmer' && (
                          <TouchableOpacity
                            style={[styles.orderBtn, { flex: 1, marginTop: 0, backgroundColor: COLORS.buyerBlue }]}
                            onPress={() => setMeetProd(p)}
                          >
                            <Text style={styles.orderBtnText}>🤝 Meet</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
      <ScheduleMeetingModal
        visible={Boolean(meetProd)}
        item={meetProd}
        isRescueProduct={true}
        onClose={() => setMeetProd(null)}
        onScheduled={() => navigation.navigate('BuyerReschedule')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: '#fff', padding: 16, borderBottomWidth: 1, borderColor: COLORS.border },
  title: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2, marginBottom: 10 },
  search: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, marginBottom: 8,
  },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  card: {
    width: '48%', backgroundColor: '#fff', borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden',
  },
  img: { width: '100%', height: 115, backgroundColor: '#f1f5f9' },
  discBadge: {
    position: 'absolute', top: 8, left: 8, backgroundColor: COLORS.urgent,
    paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6,
  },
  discText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  name: { fontSize: 13, fontWeight: '900', color: COLORS.text },
  meta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  price: { fontSize: 15, fontWeight: '900', color: COLORS.primaryDeep },
  strike: { fontSize: 11, color: COLORS.textMuted, textDecorationLine: 'line-through' },
  orderBtn: {
    marginTop: 8, backgroundColor: COLORS.primary, paddingVertical: 8,
    borderRadius: 8, alignItems: 'center',
  },
  orderBtnText: { color: '#fff', fontSize: 12, fontWeight: '900' },
});
