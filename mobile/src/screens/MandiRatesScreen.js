import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

const CATEGORIES = ['All', 'Vegetables', 'Fruits', 'Grains & Pulses', 'Spices & Herbs'];

export default function MandiRatesScreen() {
  const { tr } = useLanguage();
  const [prices, setPrices] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadPrices = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/market-prices');
      setPrices(res.prices || []);
    } catch (e) {
      Alert.alert('Mandi Rates Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPrices();
  }, [loadPrices]);

  const filtered = prices.filter((p) => {
    if (category !== 'All' && (p.category || '').toLowerCase() !== category.toLowerCase()) {
      return false;
    }
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (p.crop_name || '').toLowerCase().includes(q) ||
      (p.district || '').toLowerCase().includes(q) ||
      (p.market_name || '').toLowerCase().includes(q)
    );
  });

  function renderTrend(trend) {
    const t = String(trend || 'stable').toLowerCase();
    if (t === 'up' || t.includes('ris')) {
      return { label: '↗ Rising', bg: COLORS.primarySoft, color: COLORS.primaryDeep };
    }
    if (t === 'down' || t.includes('fall')) {
      return { label: '↘ Falling', bg: COLORS.dangerSoft, color: COLORS.danger };
    }
    return { label: '→ Stable', bg: '#f1f5f9', color: COLORS.textSecondary };
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>💹 {tr('Tamil Nadu Mandi Rates', 'தமிழ்நாடு மண்டி விலைகள்')}</Text>
        <Text style={styles.sub}>{tr('Live wholesale spot prices across Koyambedu, Ottanchathiram, Pollachi & Madurai.', 'கோயம்பேடு, ஒட்டன்சத்திரம், பொள்ளாச்சி & மதுரை நேரடி மண்டி விலைகள்.')}</Text>
        <TextInput
          style={styles.search}
          placeholder="Search crop, district, or mandi market..."
          value={search}
          onChangeText={setSearch}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {CATEGORIES.map((c) => (
            <TouchableOpacity
              key={c}
              style={[styles.chip, category === c && styles.chipActive]}
              onPress={() => setCategory(c)}
            >
              <Text style={[styles.chipText, category === c && { color: '#fff' }]}>{c}</Text>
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
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadPrices(); }} />}
        >
          {filtered.length === 0 ? (
            <Text style={styles.empty}>No mandi rates match your search.</Text>
          ) : (
            filtered.map((p, idx) => {
              const tr = renderTrend(p.trend);
              return (
                <View key={p.id || idx} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cropTitle}>{p.crop_name}</Text>
                    <View style={[styles.trendBadge, { backgroundColor: tr.bg }]}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: tr.color }}>{tr.label}</Text>
                    </View>
                  </View>
                  <Text style={styles.marketMeta}>
                    📍 {p.market_name || 'Tamil Nadu Mandi'} &bull; {p.district} ({p.category})
                  </Text>

                  <View style={styles.priceGrid}>
                    <View style={styles.priceBox}>
                      <Text style={styles.priceLbl}>Min</Text>
                      <Text style={styles.priceVal}>₹{Number(p.min_price || 0).toFixed(0)}</Text>
                    </View>
                    <View style={[styles.priceBox, styles.modalBox]}>
                      <Text style={[styles.priceLbl, { color: COLORS.primaryDeep }]}>Modal Rate</Text>
                      <Text style={[styles.priceVal, { color: COLORS.primaryDeep }]}>
                        ₹{Number(p.modal_price || 0).toFixed(0)}/{p.unit || 'kg'}
                      </Text>
                    </View>
                    <View style={styles.priceBox}>
                      <Text style={styles.priceLbl}>Max</Text>
                      <Text style={styles.priceVal}>₹{Number(p.max_price || 0).toFixed(0)}</Text>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}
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
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, marginBottom: 10,
  },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cropTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, flex: 1, marginRight: 8 },
  trendBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  marketMeta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4, marginBottom: 10 },
  priceGrid: { flexDirection: 'row', gap: 8 },
  priceBox: {
    flex: 1, backgroundColor: '#f8fafc', borderRadius: 10, paddingVertical: 8,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  modalBox: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder },
  priceLbl: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  priceVal: { fontSize: 15, fontWeight: '900', color: COLORS.text, marginTop: 2 },
});
