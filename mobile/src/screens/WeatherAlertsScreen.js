import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

const DISTRICTS = ['All', 'Coimbatore', 'Madurai', 'Chennai', 'Salem', 'Dindigul', 'Krishnagiri', 'Erode', 'Thanjavur'];

export default function WeatherAlertsScreen() {
  const { tr } = useLanguage();
  const [alerts, setAlerts] = useState([]);
  const [district, setDistrict] = useState('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAlerts = useCallback(async () => {
    try {
      const qs = district !== 'All' ? `?district=${encodeURIComponent(district)}` : '';
      const res = await apiRequest(`/api/mobile/weather-alerts${qs}`);
      setAlerts(res.alerts || []);
    } catch (e) {
      Alert.alert('Weather Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [district]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.header}>
        <Text style={styles.title}>🌦️ {tr('Tamil Nadu Agro-Weather Alerts', 'தமிழ்நாடு வேளாண் வானிலை எச்சரிக்கை')}</Text>
        <Text style={styles.sub}>{tr('Harvest spoilage risk & regional weather advisories.', 'அறுவடை பாதுகாப்பு மற்றும் வானிலை ஆலோசனைகள்.')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} contentContainerStyle={{ gap: 6 }}>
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
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadAlerts(); }} />}
        >
          {alerts.length === 0 ? (
            <Text style={styles.empty}>No weather alerts for {district} right now.</Text>
          ) : (
            alerts.map((a, idx) => {
              const sev = (a.severity || a.risk_level || 'Advisory').toLowerCase();
              const isHigh = sev.includes('high') || sev.includes('severe') || sev.includes('urgent');
              return (
                <View
                  key={a.id || idx}
                  style={[
                    styles.card,
                    SHADOW,
                    isHigh && { backgroundColor: COLORS.urgentSoft, borderColor: COLORS.urgentBorder },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{a.district || 'Tamil Nadu'} — {a.alert_type || a.condition || 'Weather Advisory'}</Text>
                    <Text style={[styles.sevPill, isHigh && { backgroundColor: COLORS.urgent }]}>
                      {a.severity || a.risk_level || 'Alert'}
                    </Text>
                  </View>
                  <Text style={styles.msg}>{a.advisory || a.message || a.recommendation}</Text>
                  {!!a.temperature && <Text style={styles.meta}>🌡️ {a.temperature} &bull; 💧 {a.humidity || ''}</Text>}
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
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipActive: { backgroundColor: COLORS.buyerBlue },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '900', color: COLORS.text, flex: 1 },
  sevPill: {
    backgroundColor: COLORS.buyerBlue, color: '#fff', fontSize: 10, fontWeight: '800',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden',
  },
  msg: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6, lineHeight: 19 },
  meta: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginTop: 6 },
});
