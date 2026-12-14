import React, { useEffect, useState } from 'react';
import {
  View, Text, Image, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, resolveImageUrl } from '../config/api';
import { COLORS, SHADOW } from '../theme/theme';

export default function ProductDetailScreen({ route, navigation }) {
  const { listingId, initialItem } = route.params;
  const [listing, setListing] = useState(initialItem || null);
  const [reviews, setReviews] = useState([]);
  const [ratingSummary, setRatingSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiRequest(`/api/mobile/listing/${listingId}`);
        if (res.listing) setListing(res.listing);
        setReviews(res.reviews || []);
        setRatingSummary(res.rating_summary || null);
      } catch (_) {
        // Keep initialItem fallback
      } finally {
        setLoading(false);
      }
    })();
  }, [listingId]);

  if (!listing) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  const price = Number(listing.price_per_unit || 0);
  const orig = Number(listing.original_price || 0);
  const discount = orig > price ? Math.round(((orig - price) / orig) * 100) : 0;
  const imgUrl = resolveImageUrl(listing.photo_url || listing.photo);
  const phoneClean = (listing.farmer_phone || '').replace(/\D/g, '').slice(-10);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
        <View style={styles.imgWrap}>
          <Image source={{ uri: imgUrl }} style={styles.img} resizeMode="cover" />
          {discount > 0 && (
            <View style={styles.savePill}>
              <Text style={styles.savePillText}>SAVE {discount}%</Text>
            </View>
          )}
        </View>

        <View style={styles.body}>
          <View style={styles.rowBetween}>
            <Text style={styles.cat}>{listing.category}</Text>
            <Text style={styles.stock}>
              Available: {Number(listing.available_stock ?? listing.quantity ?? 0).toFixed(1)} {listing.unit || 'kg'}
            </Text>
          </View>

          <Text style={styles.name}>{listing.crop_name}</Text>
          <Text style={styles.loc}>
            📍 {listing.village_town}, {listing.district}, Tamil Nadu ({listing.pin_code || 'TN'})
          </Text>

          <View style={styles.priceBox}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={styles.price}>₹{price.toFixed(2)}</Text>
              <Text style={styles.unit}>/ {listing.unit || 'kg'}</Text>
              {orig > price && <Text style={styles.orig}>₹{orig.toFixed(0)}</Text>}
            </View>
            <Text style={styles.harvestDate}>🌾 Harvested: {listing.harvest_date || 'Fresh'}</Text>
          </View>

          {!!listing.description && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Produce Description</Text>
              <Text style={styles.desc}>{listing.description}</Text>
            </View>
          )}

          {/* Seller / Farmer Trust Card */}
          <View style={[styles.card, SHADOW]}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.cardTitle}>👨‍🌾 {listing.farmer_name}</Text>
                <Text style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 2 }}>
                  ★ {Number(listing.seller_rating || 4.8).toFixed(1)} ({listing.total_reviews || reviews.length} reviews)
                </Text>
              </View>
              {listing.is_verified_seller ? (
                <View style={styles.verifiedBadge}>
                  <Text style={styles.verifiedText}>✓ Verified Seller</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.contactRow}>
              <TouchableOpacity
                style={styles.waBtn}
                onPress={() => Linking.openURL(`https://wa.me/91${phoneClean}?text=${encodeURIComponent(`Vanakkam ${listing.farmer_name}, I am interested in ${listing.crop_name} on FarmFresh Rescue.`)}`)}
              >
                <Text style={styles.waBtnText}>💬 WhatsApp</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.callBtn}
                onPress={() => Linking.openURL(`tel:${listing.farmer_phone}`)}
              >
                <Text style={styles.callBtnText}>📞 Call Farmer</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Customer Reviews Section */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>⭐ Customer Reviews</Text>
              {ratingSummary && (
                <Text style={{ fontWeight: '800', color: COLORS.warning }}>
                  ★ {Number(ratingSummary.average_rating || 0).toFixed(1)} ({ratingSummary.total_reviews || reviews.length})
                </Text>
              )}
            </View>

            {loading ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginTop: 10 }} />
            ) : reviews.length === 0 ? (
              <Text style={{ color: COLORS.textMuted, fontSize: 13, marginTop: 6 }}>
                No buyer reviews yet for this batch. Delivered buyers can review from their Dashboard.
              </Text>
            ) : (
              reviews.slice(0, 5).map((rev, idx) => (
                <View key={rev.id || idx} style={styles.reviewItem}>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontWeight: '800', color: COLORS.text, fontSize: 13 }}>{rev.buyer_name}</Text>
                    <Text style={{ color: COLORS.warning, fontWeight: '800', fontSize: 12 }}>★ {rev.rating}</Text>
                  </View>
                  {!!rev.review_title && (
                    <Text style={{ fontWeight: '700', color: COLORS.text, fontSize: 13, marginTop: 2 }}>{rev.review_title}</Text>
                  )}
                  <Text style={{ color: COLORS.textSecondary, fontSize: 12, marginTop: 3 }}>{rev.comment}</Text>
                  {!!rev.seller_response && (
                    <View style={styles.sellerReply}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep }}>Farmer Reply:</Text>
                      <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>{rev.seller_response}</Text>
                    </View>
                  )}
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Checkout CTA */}
      <View style={styles.bottomBar}>
        <View>
          <Text style={{ fontSize: 11, color: COLORS.textMuted, fontWeight: '700' }}>Rescue Price</Text>
          <Text style={{ fontSize: 20, fontWeight: '900', color: COLORS.primaryDark }}>
            ₹{price.toFixed(0)}/{listing.unit || 'kg'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.buyBtn}
          onPress={() => navigation.navigate('Checkout', { listing })}
        >
          <Text style={styles.buyBtnText}>🛒 Order & Pay (UPI QR / COD)</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  imgWrap: { height: 260, backgroundColor: '#e2e8f0', position: 'relative' },
  img: { width: '100%', height: '100%' },
  savePill: {
    position: 'absolute', bottom: 14, left: 14, backgroundColor: COLORS.primary,
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999,
  },
  savePillText: { color: '#fff', fontWeight: '900', fontSize: 12 },
  body: { padding: 16 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cat: { fontSize: 12, fontWeight: '800', color: COLORS.primaryDark, textTransform: 'uppercase' },
  stock: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  name: { fontSize: 22, fontWeight: '900', color: COLORS.text, marginTop: 4 },
  loc: { fontSize: 13, color: COLORS.textMuted, marginTop: 4, marginBottom: 14 },
  priceBox: {
    backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder,
    borderRadius: 14, padding: 14, marginBottom: 14,
  },
  price: { fontSize: 26, fontWeight: '900', color: COLORS.primaryDark },
  unit: { fontSize: 14, color: COLORS.textSecondary, fontWeight: '700' },
  orig: { fontSize: 15, color: '#94a3b8', textDecorationLine: 'line-through' },
  harvestDate: { fontSize: 12, color: COLORS.primaryDeep, fontWeight: '600', marginTop: 4 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  desc: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6, lineHeight: 20 },
  verifiedBadge: {
    backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder,
    paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999,
  },
  verifiedText: { fontSize: 11, fontWeight: '800', color: COLORS.primaryDark },
  contactRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  waBtn: { flex: 1, backgroundColor: '#16a34a', paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  waBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  callBtn: { flex: 1, backgroundColor: '#f1f5f9', paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  callBtnText: { color: COLORS.text, fontWeight: '800', fontSize: 13 },
  reviewItem: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderColor: '#f1f5f9' },
  sellerReply: {
    marginTop: 6, padding: 8, borderRadius: 8, backgroundColor: COLORS.primarySoft,
    borderLeftWidth: 3, borderColor: COLORS.primary,
  },
  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff',
    borderTopWidth: 1, borderColor: COLORS.border, padding: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12,
  },
  buyBtn: {
    flex: 1, backgroundColor: COLORS.primary, paddingVertical: 14,
    borderRadius: 12, alignItems: 'center',
  },
  buyBtnText: { color: '#fff', fontWeight: '900', fontSize: 14 },
});
