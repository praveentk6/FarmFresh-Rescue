import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, Image, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, Modal, TextInput, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, resolveImageUrl } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

export default function RescueProductDetailScreen({ route, navigation }) {
  const { productId, initialProduct } = route.params;
  const { tr } = useLanguage();
  const [product, setProduct] = useState(initialProduct || null);
  const [seller, setSeller] = useState(null);
  const [ratingSummary, setRatingSummary] = useState({});
  const [loading, setLoading] = useState(true);

  // Schedule Farm Visit Modal
  const [meetOpen, setMeetOpen] = useState(false);
  const [qty, setQty] = useState('25');
  const [propDate, setPropDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [propTime, setPropTime] = useState('10:00 AM');
  const [meetLoc, setMeetLoc] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest(`/api/mobile/rescue-product/${productId}`)
      .then((res) => {
        if (res.product) {
          setProduct(res.product);
          setMeetLoc(`${res.product.farm_location || res.product.district || 'Tamil Nadu'} Farm Gate`);
        }
        setSeller(res.seller || null);
        setRatingSummary(res.rating_summary || {});
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [productId]);

  async function handleScheduleVisit() {
    if (!propDate.trim() || !qty) {
      Alert.alert('Missing Details', 'Enter proposed date (YYYY-MM-DD) and quantity.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest('/api/mobile/meetings/schedule', {
        method: 'POST',
        body: {
          product_id: product.id,
          required_quantity: Number(qty),
          proposed_date: propDate.trim(),
          proposed_time: propTime.trim() || '10:00 AM',
          meeting_location: meetLoc.trim() || 'Farm Gate',
          buyer_notes: notes.trim(),
        },
      });
      setMeetOpen(false);
      Alert.alert('🤝 Meeting Requested!', res.message || 'Farmer notified of your farm-gate visit.');
    } catch (e) {
      Alert.alert('Schedule Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !product) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      </SafeAreaView>
    );
  }

  if (!product) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><Text style={{ color: COLORS.textMuted }}>Product not found.</Text></View>
      </SafeAreaView>
    );
  }

  const mainPhoto = resolveImageUrl(product.photo_url || product.image_url || product.photo);
  const extras = Array.isArray(product.additional_photo_urls) ? product.additional_photo_urls : [];
  const allPhotos = [mainPhoto, ...extras].filter(Boolean);
  const rescuePrice = Number(product.rescue_price || 0);
  const origPrice = Number(product.original_price || 0);
  const discount = origPrice > rescuePrice ? Math.round(((origPrice - rescuePrice) / origPrice) * 100) : 0;
  const phoneDigits = (product.whatsapp_number || seller?.phone || '').replace(/\D/g, '').slice(-10);

  const checkoutListing = {
    id: product.listing_id || product.id,
    crop_name: product.product_name,
    category: product.category,
    quantity: product.available_quantity ?? product.quantity,
    unit: product.unit || 'kg',
    price_per_unit: rescuePrice,
    original_price: origPrice,
    district: product.district,
    farmer_name: product.farmer_name || seller?.name,
    photo_url: mainPhoto,
    urgency_level: 'Urgent Sale',
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.gallery}>
          {allPhotos.map((uri, idx) => (
            <Image key={`${uri}-${idx}`} source={{ uri }} style={styles.heroImg} resizeMode="cover" />
          ))}
        </ScrollView>

        <View style={styles.body}>
          <View style={styles.rowBetween}>
            <Text style={styles.cat}>{product.category}</Text>
            {discount > 0 && <Text style={styles.saveTag}>{discount}% OFF</Text>}
          </View>
          <Text style={styles.title}>{product.product_name}</Text>
          <Text style={styles.loc}>
            📍 {product.farm_location || product.district}, {product.district} ({product.pin_code || 'TN'})
          </Text>

          <View style={styles.priceBox}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={styles.price}>₹{rescuePrice.toFixed(2)}</Text>
              <Text style={styles.unit}>/ {product.unit || 'kg'}</Text>
              {origPrice > rescuePrice && <Text style={styles.strike}>₹{origPrice.toFixed(0)}</Text>}
            </View>
            <Text style={styles.meta}>
              ⚖️ {tr('Available', 'கையிருப்பு')}: {product.available_quantity ?? product.quantity} {product.unit || 'kg'} &bull; 🏅 {product.quality_grade || 'Grade A'}
            </Text>
            <Text style={styles.meta}>
              🌾 {tr('Harvest', 'அறுவடை')}: {product.harvest_date || 'Fresh'}
              {product.expiry_date ? ` • Best before: ${product.expiry_date}` : ''}
            </Text>
          </View>

          {!!product.description && (
            <View style={[styles.card, SHADOW]}>
              <Text style={styles.cardTitle}>{tr('Produce Notes', 'விளைபொருள் விவரம்')}</Text>
              <Text style={styles.desc}>{product.description}</Text>
            </View>
          )}

          {/* Seller Info & Direct Meet / Chat */}
          <View style={[styles.card, SHADOW]}>
            <TouchableOpacity
              onPress={() => product.farmer_id && navigation.navigate('SellerProfile', { sellerId: product.farmer_id })}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>👨‍🌾 {seller?.name || product.farmer_name} →</Text>
                {(seller?.is_verified_seller || product.is_verified_seller) && (
                  <View style={styles.verBadge}><Text style={styles.verText}>✓ Verified</Text></View>
                )}
              </View>
              <Text style={styles.meta}>
                ★ {Number(ratingSummary.average_rating || 4.8).toFixed(1)} ({ratingSummary.total_reviews || 0} reviews) &bull; Tap for Storefront
              </Text>
            </TouchableOpacity>

            <View style={styles.actions}>
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: COLORS.buyerBlue }]}
                onPress={() => setMeetOpen(true)}
              >
                <Text style={styles.btnText}>🤝 {tr('Schedule Farm Visit', 'நேரடி சந்திப்பு')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: COLORS.primary }]}
                onPress={() => navigation.navigate('Chat', {
                  recipientId: product.farmer_id,
                  recipientName: seller?.name || product.farmer_name,
                  mode: 'direct',
                })}
              >
                <Text style={styles.btnText}>💬 {tr('Direct Message', 'செய்தி')}</Text>
              </TouchableOpacity>
              {phoneDigits.length >= 10 && (
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: '#15803d' }]}
                  onPress={() => Linking.openURL(`https://wa.me/91${phoneDigits}`)}
                >
                  <Text style={styles.btnText}>WhatsApp</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <View>
          <Text style={{ fontSize: 11, color: COLORS.textMuted, fontWeight: '700' }}>{tr('Rescue Price', 'மீட்பு விலை')}</Text>
          <Text style={{ fontSize: 20, fontWeight: '900', color: COLORS.primaryDark }}>
            ₹{rescuePrice.toFixed(0)}/{product.unit || 'kg'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.buyBtn}
          onPress={() => navigation.navigate('Checkout', { listing: checkoutListing })}
        >
          <Text style={styles.buyText}>⚡ {tr('Order Now', 'ஆர்டர் செய்')}</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={meetOpen} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🤝 {tr('Schedule Farm-Gate Inspection', 'நேரடி பண்ணை சந்திப்பு')}</Text>
            <TextInput style={styles.input} placeholder="Required Quantity (kg)" keyboardType="numeric" value={qty} onChangeText={setQty} />
            <TextInput style={styles.input} placeholder="Proposed Date (YYYY-MM-DD)" value={propDate} onChangeText={setPropDate} />
            <TextInput style={styles.input} placeholder="Time (e.g. 10:00 AM)" value={propTime} onChangeText={setPropTime} />
            <TextInput style={styles.input} placeholder="Meeting Location" value={meetLoc} onChangeText={setMeetLoc} />
            <TextInput style={styles.input} placeholder="Buyer Notes (optional)" value={notes} onChangeText={setNotes} />
            <View style={styles.actions}>
              <TouchableOpacity style={[styles.btn, { flex: 1, backgroundColor: COLORS.primary }]} onPress={handleScheduleVisit} disabled={submitting}>
                <Text style={styles.btnText}>{submitting ? 'Sending...' : 'Request Meeting'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.danger }]} onPress={() => setMeetOpen(false)}>
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  gallery: { height: 250, backgroundColor: '#e2e8f0' },
  heroImg: { width: 380, height: 250 },
  body: { padding: 16 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cat: { fontSize: 12, fontWeight: '800', color: COLORS.primaryDark, textTransform: 'uppercase' },
  saveTag: { backgroundColor: COLORS.urgent, color: '#fff', fontSize: 11, fontWeight: '900', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  title: { fontSize: 22, fontWeight: '900', color: COLORS.text, marginTop: 4 },
  loc: { fontSize: 13, color: COLORS.textMuted, marginTop: 4, marginBottom: 14 },
  priceBox: {
    backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder,
    borderRadius: 14, padding: 14, marginBottom: 14,
  },
  price: { fontSize: 26, fontWeight: '900', color: COLORS.primaryDark },
  unit: { fontSize: 14, color: COLORS.textSecondary, fontWeight: '700' },
  strike: { fontSize: 15, color: '#94a3b8', textDecorationLine: 'line-through' },
  meta: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 4 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  desc: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6, lineHeight: 20 },
  verBadge: { backgroundColor: COLORS.primarySoft, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  verText: { fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  btn: { paddingHorizontal: 13, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff',
    borderTopWidth: 1, borderColor: COLORS.border, padding: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12,
  },
  buyBtn: { flex: 1, backgroundColor: COLORS.primary, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  buyText: { color: '#fff', fontWeight: '900', fontSize: 14 },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8,
  },
});
