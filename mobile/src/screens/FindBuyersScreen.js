import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { COLORS, SHADOW } from '../theme/theme';

const DISTRICTS = ['All', 'Coimbatore', 'Chennai', 'Madurai', 'Salem', 'Erode', 'Tiruchirappalli', 'Thanjavur', 'Dindigul'];

export default function FindBuyersScreen() {
  const [buyers, setBuyers] = useState([]);
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadBuyers = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.append('q', q.trim());
      if (district !== 'All') params.append('district', district);
      const res = await apiRequest(`/api/mobile/buyers-directory?${params.toString()}`);
      setBuyers(res.buyers || []);
    } catch (e) {
      Alert.alert('Directory Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [q, district]);

  useEffect(() => {
    loadBuyers();
  }, [loadBuyers]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>🤝 Find Nearby Buyers</Text>
        <Text style={styles.sub}>Direct wholesale buyers, hotels, supermarkets &amp; traders across Tamil Nadu.</Text>
        <TextInput
          style={styles.search}
          placeholder="Search buyer, hotel, supermarket, district..."
          value={q}
          onChangeText={setQ}
          returnKeyType="search"
          onSubmitEditing={loadBuyers}
        />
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
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadBuyers(); }} />}
        >
          {buyers.length === 0 ? (
            <Text style={styles.empty}>No buyers found matching your filter.</Text>
          ) : (
            buyers.map((b) => {
              const phone = (b.phone || '').replace(/[^0-9]/g, '');
              return (
                <View key={b.id} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{b.business_name || b.name}</Text>
                    <View style={styles.typePill}>
                      <Text style={styles.typeText}>{b.buyer_type || 'Buyer'}</Text>
                    </View>
                  </View>
                  <Text style={styles.meta}>👤 Contact: {b.name}</Text>
                  <Text style={styles.meta}>📍 {b.location || b.district || 'Tamil Nadu'} ({b.district || 'TN'})</Text>
                  <Text style={styles.meta}>✉️ {b.email}</Text>

                  {phone.length >= 10 && (
                    <View style={styles.actions}>
                      <TouchableOpacity
                        style={styles.btnBlue}
                        onPress={() => Linking.openURL(`tel:${phone}`)}
                      >
                        <Text style={styles.btnText}>📞 Call Buyer</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.btnGreen}
                        onPress={() => Linking.openURL(`https://wa.me/91${phone.slice(-10)}?text=${encodeURIComponent('Vanakkam! I have fresh farm produce available on FarmFresh Rescue.')}`)}
                      >
                        <Text style={styles.btnText}>💬 WhatsApp</Text>
                      </TouchableOpacity>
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cardTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, flex: 1, marginRight: 8 },
  typePill: {
    backgroundColor: COLORS.buyerSoft, borderWidth: 1, borderColor: COLORS.buyerBorder,
    paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999,
  },
  typeText: { fontSize: 10, fontWeight: '800', color: '#0369a1' },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btnBlue: { flex: 1, backgroundColor: COLORS.buyerBlue, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnGreen: { flex: 1, backgroundColor: COLORS.primary, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
});
