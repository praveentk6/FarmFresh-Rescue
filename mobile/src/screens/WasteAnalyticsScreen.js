import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, RefreshControl, ActivityIndicator, Alert,
  TouchableOpacity, Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

export default function WasteAnalyticsScreen() {
  const { tr } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAnalytics = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/analytics');
      setData(res);
    } catch (e) {
      Alert.alert('Analytics Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const s = data?.summary || {};
  const categories = data?.categories || [];
  const districts = data?.districts || [];
  const maxCatLots = Math.max(1, ...categories.map((c) => Number(c.lots || 0)));
  const maxDistLots = Math.max(1, ...districts.map((d) => Number(d.lots || 0)));

  async function handleExportCsv() {
    try {
      const res = await apiRequest('/api/mobile/analytics/export-csv');
      await Share.share({
        title: 'FarmFresh Rescue Analytics CSV',
        message: res.csv || 'No records available.',
      });
    } catch (e) {
      Alert.alert('Export Error', e.message);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadAnalytics(); }} />}
      >
        <View style={styles.banner}>
          <Text style={styles.bannerTag}>🌍 LIVE IMPACT TRACKER</Text>
          <Text style={styles.bannerTitle}>{tr('Waste Prevention Analytics', 'வீணாக்குதல் தடுப்பு பகுப்பாய்வு')}</Text>
          <Text style={styles.bannerSub}>
            {tr('Real-time Tamil Nadu produce rescued from spoilage & farmer income protected.', 'தமிழ்நாட்டில் அழுகாமல் மீட்கப்பட்ட விளைபொருட்கள் மற்றும் விவசாயி வருமானம்.')}
          </Text>
          <TouchableOpacity
            style={{
              marginTop: 12, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.18)',
              paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10,
            }}
            onPress={handleExportCsv}
          >
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>📤 Export Analytics CSV</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          <>
            <View style={styles.grid}>
              <View style={[styles.kpiCard, SHADOW, { borderColor: COLORS.primaryBorder, backgroundColor: COLORS.primarySoft }]}>
                <Text style={[styles.kpiVal, { color: COLORS.primaryDeep }]}>
                  {Number(s.total_kg_saved || 0).toLocaleString()} kg
                </Text>
                <Text style={styles.kpiLbl}>Produce Rescued</Text>
              </View>
              <View style={[styles.kpiCard, SHADOW]}>
                <Text style={[styles.kpiVal, { color: COLORS.primary }]}>
                  ₹{Number(s.total_value_saved || 0).toLocaleString()}
                </Text>
                <Text style={styles.kpiLbl}>Farmer Value Saved</Text>
              </View>
              <View style={[styles.kpiCard, SHADOW]}>
                <Text style={[styles.kpiVal, { color: COLORS.buyerBlue }]}>
                  {Number(s.co2_prevented_kg || 0).toLocaleString()} kg
                </Text>
                <Text style={styles.kpiLbl}>CO₂ Prevented</Text>
              </View>
              <View style={[styles.kpiCard, SHADOW, { borderColor: COLORS.urgentBorder, backgroundColor: COLORS.urgentSoft }]}>
                <Text style={[styles.kpiVal, { color: COLORS.urgent }]}>
                  {s.urgent_listings ?? 0}
                </Text>
                <Text style={styles.kpiLbl}>Active Urgent Lots</Text>
              </View>
            </View>

            <View style={[styles.card, SHADOW]}>
              <Text style={styles.cardTitle}>🤝 Network Scale</Text>
              <View style={styles.netRow}>
                <View style={styles.netItem}>
                  <Text style={styles.netVal}>{s.farmers_count ?? 0}</Text>
                  <Text style={styles.netLbl}>Farmers</Text>
                </View>
                <View style={styles.netItem}>
                  <Text style={styles.netVal}>{s.buyers_count ?? 0}</Text>
                  <Text style={styles.netLbl}>Buyers</Text>
                </View>
                <View style={styles.netItem}>
                  <Text style={styles.netVal}>{s.completed_orders ?? 0}</Text>
                  <Text style={styles.netLbl}>Orders Rescued</Text>
                </View>
                <View style={styles.netItem}>
                  <Text style={styles.netVal}>{s.active_listings ?? 0}</Text>
                  <Text style={styles.netLbl}>Live Lots</Text>
                </View>
              </View>
            </View>

            {categories.length > 0 && (
              <View style={[styles.card, SHADOW]}>
                <Text style={styles.cardTitle}>🥕 Supply by Produce Category</Text>
                {categories.map((c, idx) => {
                  const pct = Math.max(8, Math.round((Number(c.lots || 0) / maxCatLots) * 100));
                  return (
                    <View key={c.category || idx} style={styles.barItem}>
                      <View style={styles.barHeader}>
                        <Text style={styles.barLabel}>{c.category || 'Other'}</Text>
                        <Text style={styles.barVal}>{c.lots} lots • {Math.round(Number(c.qty || 0))} kg</Text>
                      </View>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: COLORS.primary }]} />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {districts.length > 0 && (
              <View style={[styles.card, SHADOW]}>
                <Text style={styles.cardTitle}>📍 Top Active Tamil Nadu Districts</Text>
                {districts.map((d, idx) => {
                  const pct = Math.max(8, Math.round((Number(d.lots || 0) / maxDistLots) * 100));
                  return (
                    <View key={d.district || idx} style={styles.barItem}>
                      <View style={styles.barHeader}>
                        <Text style={styles.barLabel}>{d.district}</Text>
                        <Text style={styles.barVal}>{d.lots} lots • {Math.round(Number(d.qty || 0))} kg</Text>
                      </View>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: COLORS.buyerBlue }]} />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  banner: {
    backgroundColor: COLORS.primaryDeep, borderRadius: 18, padding: 18, marginBottom: 14,
  },
  bannerTag: { fontSize: 10, fontWeight: '800', color: '#86efac', letterSpacing: 0.7 },
  bannerTitle: { fontSize: 22, fontWeight: '900', color: '#fff', marginTop: 2 },
  bannerSub: { fontSize: 12, color: '#dcfce7', marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  kpiCard: {
    width: '48%', backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border,
  },
  kpiVal: { fontSize: 19, fontWeight: '900', color: COLORS.text },
  kpiLbl: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, marginTop: 3 },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, marginBottom: 12 },
  netRow: { flexDirection: 'row', justifyContent: 'space-between' },
  netItem: { alignItems: 'center', flex: 1 },
  netVal: { fontSize: 18, fontWeight: '900', color: COLORS.primaryDeep },
  netLbl: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, marginTop: 2 },
  barItem: { marginBottom: 10 },
  barHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  barLabel: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  barVal: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary },
  barTrack: { height: 8, backgroundColor: '#f1f5f9', borderRadius: 999, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 999 },
});
