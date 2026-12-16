import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function InvoiceReceiptScreen({ route }) {
  const { type = 'order', id } = route.params; // type: 'order' | 'direct_sale'
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const path = type === 'direct_sale'
      ? `/api/mobile/direct-sale/${id}/receipt`
      : `/api/mobile/order/${id}/invoice`;
    apiRequest(path)
      .then((res) => setDoc(res.invoice || res.receipt))
      .catch((e) => Alert.alert('Receipt Error', e.message))
      .finally(() => setLoading(false));
  }, [type, id]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      </SafeAreaView>
    );
  }

  if (!doc) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><Text style={{ color: COLORS.textMuted }}>Invoice/receipt not found.</Text></View>
      </SafeAreaView>
    );
  }

  const isSale = type === 'direct_sale';
  const titleText = isSale ? `Receipt ${doc.receipt_number || `#DS-${doc.id}`}` : `Invoice #ORD-${doc.order_id || id}`;
  const amount = isSale ? doc.total_amount : doc.amount;

  function shareReceipt() {
    Share.share({
      title: titleText,
      message: `${titleText}\nFarmFresh Rescue\nItem: ${doc.crop_name || doc.product_name}\nAmount: ₹${amount}\nStatus: ${doc.payment_status || doc.status}\nRef: ${doc.transaction_id || doc.payment_reference || 'N/A'}`,
    });
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
        <View style={[styles.card, SHADOW]}>
          <View style={styles.headerBanner}>
            <Text style={styles.brand}>🌾 FarmFresh Rescue</Text>
            <Text style={styles.docTitle}>{titleText}</Text>
            <StatusBadge status={doc.payment_status || doc.status || 'Paid'} />
          </View>

          {Object.entries(doc).map(([k, v]) => {
            if (v === null || v === undefined || v === '' || typeof v === 'object') return null;
            return (
              <View key={k} style={styles.row}>
                <Text style={styles.key}>{k.replace(/_/g, ' ')}</Text>
                <Text style={styles.val}>{String(v)}</Text>
              </View>
            );
          })}

          <TouchableOpacity style={styles.shareBtn} onPress={shareReceipt}>
            <Text style={styles.shareText}>📤 Share / Save Receipt</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: '#fff', borderRadius: 18, padding: 18,
    borderWidth: 1, borderColor: COLORS.border,
  },
  headerBanner: {
    alignItems: 'center', paddingBottom: 14, borderBottomWidth: 1, borderColor: COLORS.border, marginBottom: 12, gap: 6,
  },
  brand: { fontSize: 12, fontWeight: '900', color: COLORS.primaryDeep },
  docTitle: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  row: {
    flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8,
    borderBottomWidth: 1, borderColor: '#f1f5f9', gap: 10,
  },
  key: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, textTransform: 'capitalize', flex: 1 },
  val: { fontSize: 12.5, fontWeight: '800', color: COLORS.text, flex: 1.3, textAlign: 'right' },
  shareBtn: {
    marginTop: 16, backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 13, alignItems: 'center',
  },
  shareText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
