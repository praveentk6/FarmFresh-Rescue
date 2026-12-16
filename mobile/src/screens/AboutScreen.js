import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

export default function AboutScreen() {
  const { tr } = useLanguage();
  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
        <View style={styles.hero}>
          <Text style={styles.tag}>🌾 ZERO PRODUCE WASTE MISSION</Text>
          <Text style={styles.title}>{tr('About FarmFresh Rescue', 'FarmFresh Rescue பற்றி')}</Text>
          <Text style={styles.sub}>
            Connecting Tamil Nadu farmers directly with bulk buyers, supermarkets, hotels, and households to rescue surplus harvests before spoilage.
          </Text>
        </View>

        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>🌱 Why FarmFresh Rescue?</Text>
          <Text style={styles.body}>
            Every day, tons of fresh vegetables, fruits, and greens risk post-harvest spoilage due to middlemen delays, sudden weather shifts, or unsold mandi lots. FarmFresh Rescue gives farmers instant visibility to nearby buyers with urgent pricing, AI freshness guidance, and farm-gate meet-and-sell tools.
          </Text>
        </View>

        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>⚡ Core Platform Pillars</Text>
          {[
            '1. Urgent Rescue Marketplace — Flash-priority clearance for time-sensitive harvests.',
            '2. Direct Meet & Sell — Farm-gate quality inspection, price negotiation, and verified receipts.',
            '3. AI Agro-Intelligence — Freshness prediction, smart pricing, visual quality grading & demand trends.',
            '4. Traceability & Trust — Verified Seller badges, produce QR passports, and OTP handover security.',
            '5. Flexible Payments — Razorpay Checkout, BHIM UPI Scan & Pay QR, and Cash on Delivery.',
          ].map((item, idx) => (
            <Text key={idx} style={styles.bullet}>{item}</Text>
          ))}
        </View>

        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>📍 Coverage</Text>
          <Text style={styles.body}>
            Serving all 38 districts across Tamil Nadu including Coimbatore, Madurai, Krishnagiri, Dindigul, Salem, Erode, Theni, Thanjavur, Tiruchirappalli, and Chennai.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  hero: { backgroundColor: COLORS.primaryDeep, borderRadius: 18, padding: 20, marginBottom: 14 },
  tag: { color: '#bbf7d0', fontSize: 11, fontWeight: '900', letterSpacing: 0.7 },
  title: { color: '#fff', fontSize: 22, fontWeight: '900', marginTop: 4 },
  sub: { color: '#dcfce7', fontSize: 13, marginTop: 6, lineHeight: 19 },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  cardTitle: { fontSize: 16, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  body: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 20 },
  bullet: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 20, marginBottom: 6 },
});
