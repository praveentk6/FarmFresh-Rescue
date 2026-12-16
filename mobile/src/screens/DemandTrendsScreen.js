import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

export default function DemandTrendsScreen() {
  const { tr } = useLanguage();
  const [crops, setCrops] = useState([]);
  const [filter, setFilter] = useState('All'); // All | High Demand | Medium Demand | Low Demand
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadTrends = useCallback(async () => {
    try {
      const res = await apiRequest('/api/ai/demand-prediction');
      const list = Array.isArray(res) ? res : (res.crops || res.predictions || []);
      setCrops(list);
    } catch (e) {
      Alert.alert('Demand Trends Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTrends();
  }, [loadTrends]);

  const filtered = crops.filter((c) => {
    if (filter === 'All') return true;
    return (c.demand_label || '').toLowerCase().includes(filter.toLowerCase());
  });

  const highCount = crops.filter((c) => (c.demand_label || '').toLowerCase().includes('high')).length;

  function scoreColor(score) {
    if (score >= 75) return COLORS.primary;
    if (score >= 45) return '#d97706';
    return COLORS.danger;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>📈 {tr('AI Demand Trends', 'AI தேவை கணிப்பு')}</Text>
        <Text style={styles.sub}>
          {tr('Real-time buyer demand score, order velocity & harvest selling guidance for Tamil Nadu farmers.', 'தமிழ்நாடு விவசாயிகளுக்கான நேரடி சந்தை தேவை மற்றும் விற்பனை வழிகாட்டி.')}
        </Text>

        <View style={styles.summaryRow}>
          <View style={styles.sumBox}>
            <Text style={styles.sumVal}>{crops.length}</Text>
            <Text style={styles.sumLbl}>Tracked Crops</Text>
          </View>
          <View style={[styles.sumBox, { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder }]}>
            <Text style={[styles.sumVal, { color: COLORS.primaryDeep }]}>{highCount}</Text>
            <Text style={styles.sumLbl}>High Demand 🔥</Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {['All', 'High', 'Moderate', 'Low'].map((f) => (
            <TouchableOpacity
              key={f}
              style={[styles.chip, filter === f && styles.chipActive]}
              onPress={() => setFilter(f)}
            >
              <Text style={[styles.chipText, filter === f && { color: '#fff' }]}>
                {f === 'All' ? 'All Crops' : `${f} Demand`}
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
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadTrends(); }} />}
        >
          {filtered.length === 0 ? (
            <Text style={styles.empty}>No crop demand data for this filter.</Text>
          ) : (
            filtered.map((c, idx) => {
              const score = Math.min(100, Math.max(0, Number(c.demand_score || 0)));
              const barColor = scoreColor(score);
              return (
                <View key={`${c.crop_name}-${idx}`} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cropName}>{c.crop_name}</Text>
                    <View style={[styles.badge, { backgroundColor: `${barColor}18` }]}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: barColor }}>
                        {c.trend || c.demand_label}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.scoreRow}>
                    <Text style={styles.meta}>Demand Score: <Text style={{ fontWeight: '900', color: barColor }}>{score}/100</Text></Text>
                    <Text style={styles.meta}>{c.demand_label}</Text>
                  </View>

                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${score}%`, backgroundColor: barColor }]} />
                  </View>

                  <View style={styles.metricsRow}>
                    <Text style={styles.metricPill}>📦 {c.order_count || 0} Orders</Text>
                    <Text style={styles.metricPill}>🛒 {Math.round(Number(c.ordered_kg || 0))} kg Ordered</Text>
                    <Text style={styles.metricPill}>🌾 {Math.round(Number(c.listed_kg || 0))} kg Listed</Text>
                  </View>

                  {!!c.recommendation && (
                    <View style={styles.tipBox}>
                      <Text style={styles.tipText}>💡 {c.recommendation}</Text>
                    </View>
                  )}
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
  summaryRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  sumBox: {
    flex: 1, backgroundColor: '#f8fafc', borderRadius: 10, padding: 10,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  sumVal: { fontSize: 19, fontWeight: '900', color: COLORS.text },
  sumLbl: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  cropName: { fontSize: 14, fontWeight: '900', color: COLORS.text, flex: 1, marginRight: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  scoreRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  meta: { fontSize: 12, color: COLORS.textSecondary },
  track: { height: 8, backgroundColor: '#f1f5f9', borderRadius: 999, overflow: 'hidden', marginBottom: 10 },
  fill: { height: 8, borderRadius: 999 },
  metricsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metricPill: {
    fontSize: 11, fontWeight: '700', color: COLORS.textSecondary,
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8,
  },
  tipBox: {
    marginTop: 10, backgroundColor: COLORS.primarySoft, borderWidth: 1,
    borderColor: COLORS.primaryBorder, borderRadius: 10, padding: 10,
  },
  tipText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryDeep },
});
