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
  }, [search, category, urgentOnly, sortBy]);

  useEffect(() => {
    const t = setTimeout(fetchListings, 180);
    return () => clearTimeout(t);
  }, [fetchListings]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {urgentOnly ? tr('🚨 Urgent Rescue Market', '🚨 அவசர மீட்பு சந்தை') : tr('🛒 FarmFresh Produce Market', '🛒 பண்ணை விளைபொருள் சந்தை')}
        </Text>
        <TextInput
          style={styles.searchInput}
          placeholder={tr('Search tomato, mango, onion, district...', 'தக்காளி, மாம்பழம், வெங்காயம், மாவட்டம் தேடு...')}
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />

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
