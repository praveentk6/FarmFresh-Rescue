import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, TextInput, FlatList, TouchableOpacity, StyleSheet,
  ActivityIndicator, RefreshControl, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import ProductCard from '../components/ProductCard';
import ScheduleMeetingModal from '../components/ScheduleMeetingModal';
import { COLORS } from '../theme/theme';

const CATEGORIES = ['All', 'Vegetables', 'Fruits', 'Grains & Pulses', 'Flowers', 'Other'];
const DISTRICTS = ['All', 'Coimbatore', 'Erode', 'Salem', 'Madurai', 'Dindigul', 'Krishnagiri', 'Chennai', 'Tiruchirappalli', 'Thanjavur', 'Theni'];
const SORTS = [
  { key: 'urgent', label: '⚡ Urgent' },
  { key: 'price_low', label: '₹ Low → High' },
  { key: 'price_high', label: '₹ High → Low' },
  { key: 'newest', label: '🆕 Newest' },
];

export default function MarketScreen({ route, navigation }) {
  const { user } = useAuth();
  const { tr } = useLanguage();
  const [meetItem, setMeetItem] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [district, setDistrict] = useState('All');
  const [minQty, setMinQty] = useState('');
  const [maxQty, setMaxQty] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [urgentOnly, setUrgentOnly] = useState(Boolean(route?.params?.initialUrgent));
  const [sortBy, setSortBy] = useState('urgent');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (route?.params?.initialUrgent !== undefined) {
      setUrgentOnly(Boolean(route.params.initialUrgent));
    }
  }, [route?.params?.initialUrgent]);

  const fetchListings = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.append('q', search.trim());
      if (category !== 'All') qs.append('category', category);
      if (district !== 'All') qs.append('district', district);
      if (minQty.trim()) qs.append('min_qty', minQty.trim());
      if (maxQty.trim()) qs.append('max_qty', maxQty.trim());
      if (minPrice.trim()) qs.append('min_price', minPrice.trim());
      if (maxPrice.trim()) qs.append('max_price', maxPrice.trim());
      if (urgentOnly) qs.append('urgency', 'urgent_only');
      qs.append('sort', sortBy);

      const res = await apiRequest(`/api/mobile/listings?${qs.toString()}`);
      setItems(res.listings || []);
    } catch (e) {
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, category, district, minQty, maxQty, minPrice, maxPrice, urgentOnly, sortBy]);

  useEffect(() => {
    const t = setTimeout(fetchListings, 180);
    return () => clearTimeout(t);
  }, [fetchListings]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={[styles.title, { marginBottom: 0, flex: 1 }]}>
            {urgentOnly ? tr('🚨 Urgent Rescue Market', '🚨 அவசர மீட்பு சந்தை') : tr('🛒 FarmFresh Produce Market', '🛒 பண்ணை விளைபொருள் சந்தை')}
          </Text>
          <TouchableOpacity
            style={{
              backgroundColor: (showFilters || district !== 'All' || minQty || maxQty || minPrice || maxPrice) ? COLORS.primarySoft : '#f1f5f9',
              borderWidth: 1,
              borderColor: (showFilters || district !== 'All' || minQty || maxQty || minPrice || maxPrice) ? COLORS.primary : COLORS.border,
              paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9,
            }}
            onPress={() => setShowFilters(!showFilters)}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep }}>🎛️ Filters</Text>
          </TouchableOpacity>
        </View>
        <TextInput
          style={styles.searchInput}
          placeholder={tr('Search tomato, mango, onion, district...', 'தக்காளி, மாம்பழம், வெங்காயம், மாவட்டம் தேடு...')}
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />

        {showFilters && (
          <View style={{ backgroundColor: '#f8fafc', borderRadius: 10, padding: 8, marginBottom: 8, borderWidth: 1, borderColor: '#e2e8f0' }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
              {DISTRICTS.map((d) => (
                <TouchableOpacity
                  key={d}
                  style={[styles.chip, district === d && { backgroundColor: COLORS.buyerBlue }]}
                  onPress={() => setDistrict(d)}
                >
                  <Text style={[styles.chipText, district === d && { color: '#fff' }]}>{d === 'All' ? 'All Districts' : d}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TextInput style={{ flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, fontSize: 12 }} placeholder="Min Qty (kg)" keyboardType="numeric" value={minQty} onChangeText={setMinQty} />
              <TextInput style={{ flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, fontSize: 12 }} placeholder="Max Qty (kg)" keyboardType="numeric" value={maxQty} onChangeText={setMaxQty} />
            </View>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
              <TextInput style={{ flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, fontSize: 12 }} placeholder="Min ₹/kg" keyboardType="numeric" value={minPrice} onChangeText={setMinPrice} />
              <TextInput style={{ flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, fontSize: 12 }} placeholder="Max ₹/kg" keyboardType="numeric" value={maxPrice} onChangeText={setMaxPrice} />
              <TouchableOpacity
                style={{ backgroundColor: '#fee2e2', paddingHorizontal: 10, borderRadius: 8, justifyContent: 'center' }}
                onPress={() => { setSearch(''); setCategory('All'); setDistrict('All'); setMinQty(''); setMaxQty(''); setMinPrice(''); setMaxPrice(''); setUrgentOnly(false); }}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#b91c1c' }}>Reset</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Category + Urgent Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          <TouchableOpacity
            style={[styles.chip, urgentOnly && styles.chipUrgentActive]}
            onPress={() => setUrgentOnly(!urgentOnly)}
          >
            <Text style={[styles.chipText, urgentOnly && styles.chipTextActive]}>⚡ Urgent Only</Text>
          </TouchableOpacity>
          {CATEGORIES.map((c) => (
            <TouchableOpacity
              key={c}
              style={[styles.chip, category === c && styles.chipActive]}
              onPress={() => setCategory(c)}
            >
              <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Sort Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sortRow}>
          {SORTS.map((s) => (
            <TouchableOpacity
              key={s.key}
              style={[styles.sortChip, sortBy === s.key && styles.sortChipActive]}
              onPress={() => setSortBy(s.key)}
            >
              <Text style={[styles.sortText, sortBy === s.key && { color: COLORS.primaryDark }]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchListings(); }} colors={[COLORS.primary]} />}
          renderItem={({ item }) => (
            <ProductCard
              item={item}
              onPress={() => navigation.navigate('ProductDetail', { listingId: item.id, initialItem: item })}
              onOrderNow={() => navigation.navigate('Checkout', { listing: item })}
              onMeetSell={user?.role !== 'farmer' ? () => setMeetItem(item) : undefined}
            />
          )}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={{ fontSize: 38, marginBottom: 8 }}>🌱</Text>
              <Text style={{ fontWeight: '800', fontSize: 16, color: COLORS.text }}>No matching produce found</Text>
              <Text style={{ color: COLORS.textMuted, marginTop: 4 }}>Try clearing filters or searching another crop.</Text>
            </View>
          }
        />
      )}
      <ScheduleMeetingModal
        visible={Boolean(meetItem)}
        item={meetItem}
        isRescueProduct={false}
        onClose={() => setMeetItem(null)}
        onScheduled={() => navigation.navigate('BuyerReschedule')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10,
    borderBottomWidth: 1, borderColor: COLORS.border,
  },
  title: { fontSize: 20, fontWeight: '900', color: COLORS.text, marginBottom: 10 },
  searchInput: {
    backgroundColor: '#f1f5f9', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10,
    fontSize: 14, color: COLORS.text, marginBottom: 10,
  },
  chipsRow: { gap: 8, paddingBottom: 8 },
  chip: {
    paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999,
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipUrgentActive: { backgroundColor: COLORS.urgent, borderColor: COLORS.urgent },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  chipTextActive: { color: '#fff' },
  sortRow: { gap: 8 },
  sortChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: '#f8fafc' },
  sortChipActive: { backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder },
  sortText: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
});
