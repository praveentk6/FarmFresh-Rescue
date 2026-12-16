import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, Image, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { COLORS, SHADOW } from '../theme/theme';

export default function TracePassportScreen({ route }) {
  const { listingId } = route.params;
  const [passport, setPassport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest(`/api/mobile/trace/${listingId}`)
      .then((res) => setPassport(res.passport))
      .catch((e) => Alert.alert('Trace Error', e.message))
      .finally(() => setLoading(false));
  }, [listingId]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      </SafeAreaView>
    );
  }

  if (!passport) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><Text style={{ color: COLORS.textMuted }}>Traceability record unavailable.</Text></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
        <View style={styles.hero}>
          <Text style={styles.tag}>🔖 VERIFIED PRODUCE TRACE PASSPORT</Text>
          <Text style={styles.title}>{passport.crop_name}</Text>
          <Text style={styles.sub}>
            Lot #{passport.id} &bull; {passport.category} &bull; {passport.quantity} {passport.unit}
          </Text>
        </View>

        <View style={[styles.card, SHADOW, { alignItems: 'center' }]}>
          <Text style={styles.cardTitle}>📱 Scannable Origin QR Code</Text>
          <Image source={{ uri: passport.qr_url }} style={styles.qrImg} />
          <Text style={styles.qrHint}>Scan to verify origin &amp; harvest details on FarmFresh Rescue</Text>
          <TouchableOpacity
            style={styles.shareBtn}
            onPress={() =>
              Share.share({
                title: `Trace Passport: ${passport.crop_name}`,
                message: `FarmFresh Rescue Produce Trace Passport for ${passport.crop_name} grown by ${passport.grower_name} (${passport.district}): ${passport.trace_url}`,
              })
            }
          >
            <Text style={styles.shareText}>📤 Share Trace Passport</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>👨‍🌾 Grower &amp; Harvest Origin</Text>
          <Text style={styles.row}>Grower: <Text style={styles.bold}>{passport.grower_name}</Text> {passport.is_verified_seller ? '✓ Verified' : ''}</Text>
          <Text style={styles.row}>Farm Village / Town: <Text style={styles.bold}>{passport.village_town || passport.grower_loc || passport.district}</Text></Text>
          <Text style={styles.row}>District / State: <Text style={styles.bold}>{passport.district}, {passport.state || 'Tamil Nadu'}</Text></Text>
          <Text style={styles.row}>Harvest Date: <Text style={styles.bold}>{passport.harvest_date || 'Fresh Harvest'}</Text></Text>
          <Text style={styles.row}>Price: <Text style={styles.bold}>₹{passport.price_per_unit}/{passport.unit}</Text></Text>
          {!!passport.description && (
            <Text style={[styles.row, { marginTop: 8, color: COLORS.textSecondary }]}>{passport.description}</Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { backgroundColor: COLORS.primaryDeep, borderRadius: 18, padding: 18, marginBottom: 14 },
  tag: { color: '#bbf7d0', fontSize: 11, fontWeight: '900' },
  title: { color: '#fff', fontSize: 22, fontWeight: '900', marginTop: 4 },
  sub: { color: '#dcfce7', fontSize: 13, marginTop: 4 },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, marginBottom: 10 },
  qrImg: { width: 190, height: 190, resizeMode: 'contain', marginVertical: 8 },
  qrHint: { fontSize: 12, color: COLORS.textMuted, textAlign: 'center' },
  shareBtn: {
    marginTop: 12, backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder,
    paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10,
  },
  shareText: { color: COLORS.primaryDeep, fontWeight: '800', fontSize: 13 },
  row: { fontSize: 13.5, color: COLORS.textSecondary, marginBottom: 6 },
  bold: { fontWeight: '800', color: COLORS.text },
});
