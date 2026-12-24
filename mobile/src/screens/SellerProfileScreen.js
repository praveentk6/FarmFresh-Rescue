import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Image, StyleSheet,
  ActivityIndicator, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, resolveImageUrl } from '../config/api';
import { useAuth } from '../context/AuthContext';
import ScheduleMeetingModal from '../components/ScheduleMeetingModal';
import { COLORS, SHADOW } from '../theme/theme';

export default function SellerProfileScreen({ route, navigation }) {
  const { sellerId } = route.params;
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [meetTarget, setMeetTarget] = useState(null);
  const [meetIsRescue, setMeetIsRescue] = useState(false);

  const loadSeller = useCallback(async () => {
    try {
      const res = await apiRequest(`/api/mobile/seller/${sellerId}`);
      setData(res);
    } catch (e) {
      Alert.alert('Seller Error', e.message);
    } finally {
      setLoading(false);
    }
  }, [sellerId]);

  useEffect(() => {
    loadSeller();
  }, [loadSeller]);

  async function handleToggleFavorite() {
    try {
      const res = await apiRequest(`/api/buyer/favorite-farmer/${sellerId}`, { method: 'POST', body: {} });
      setData((prev) => ({ ...prev, is_favorited: res.favorited ?? !prev?.is_favorited }));
    } catch (e) {
      Alert.alert('Favorite Error', e.message);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      </SafeAreaView>
    );
  }

  const seller = data?.seller || {};
  const rating = data?.rating_summary || {};
  const listings = data?.listings || [];
  const rescue = data?.rescue_products || [];
  const reviews = data?.reviews || [];
  const phoneDigits = (seller.phone || '').replace(/[^0-9]/g, '');

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
        <View style={[styles.card, SHADOW, { alignItems: 'center' }]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(seller.name || 'F')[0].toUpperCase()}</Text>
          </View>
          <Text style={styles.name}>
            {seller.name} {seller.is_verified_seller ? '✓' : ''}
          </Text>
          <Text style={styles.meta}>📍 {seller.location || seller.district}, {seller.district || 'Tamil Nadu'}</Text>
          <View style={styles.badges}>
            {seller.is_verified_seller && (
              <View style={styles.verBadge}>
                <Text style={styles.verText}>
                  🛡️ Verified Seller{seller.seller_auth_id ? ` • ${seller.seller_auth_id}` : ''}
                </Text>
              </View>
            )}
            <View style={styles.ratBadge}>
              <Text style={styles.ratText}>★ {Number(rating.average_rating || 4.8).toFixed(1)} ({rating.total_reviews || reviews.length})</Text>
            </View>
          </View>

          <View style={styles.actions}>
            {user?.role === 'buyer' && (
              <TouchableOpacity
                style={[styles.btn, data?.is_favorited ? styles.btnFavActive : styles.btnOutline]}
                onPress={handleToggleFavorite}
              >
                <Text style={[styles.btnOutlineText, data?.is_favorited && { color: '#fff' }]}>
                  {data?.is_favorited ? '❤️ Saved Farmer' : '🤍 Save Farmer'}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: COLORS.primary }]}
              onPress={() => navigation.navigate('Chat', { recipientId: seller.id, recipientName: seller.name })}
            >
              <Text style={styles.btnText}>💬 Chat</Text>
            </TouchableOpacity>
            {phoneDigits.length >= 10 && (
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: COLORS.buyerBlue }]}
                onPress={() => Linking.openURL(`tel:${phoneDigits}`)}
              >
                <Text style={styles.btnText}>📞 Call</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <Text style={styles.secTitle}>🌾 Active Produce Lots ({listings.length})</Text>
        {listings.map((item) => (
          <View key={item.id} style={[styles.itemCard, SHADOW]}>
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}
              onPress={() => navigation.navigate('ProductDetail', { listingId: item.id, initialItem: item })}
            >
              <Image source={{ uri: resolveImageUrl(item.photo_url || item.photo) }} style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{item.crop_name}</Text>
                <Text style={styles.meta}>{item.quantity} {item.unit} &bull; ₹{item.price_per_unit}/{item.unit}</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.meetMiniBtn}
              onPress={() => {
                setMeetIsRescue(false);
                setMeetTarget({ ...item, farmer_name: seller.name });
              }}
            >
              <Text style={styles.meetMiniText}>🤝 Meet</Text>
            </TouchableOpacity>
          </View>
        ))}

        {rescue.length > 0 && (
          <>
            <Text style={[styles.secTitle, { marginTop: 10 }]}>⚡ Rescue Market Lots ({rescue.length})</Text>
            {rescue.map((rp) => (
              <View key={rp.id} style={[styles.itemCard, SHADOW]}>
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}
                  onPress={() => navigation.navigate('RescueProductDetail', { productId: rp.id, initialProduct: rp })}
                >
                  <Image source={{ uri: resolveImageUrl(rp.photo_url || rp.photo) }} style={styles.thumb} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{rp.product_name}</Text>
                    <Text style={styles.meta}>{rp.quantity} kg &bull; Rescue ₹{rp.rescue_price}/kg</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.meetMiniBtn}
                  onPress={() => {
                    setMeetIsRescue(true);
                    setMeetTarget({ ...rp, farmer_name: seller.name });
                  }}
                >
                  <Text style={styles.meetMiniText}>🤝 Meet</Text>
                </TouchableOpacity>
              </View>
            ))}
          </>
        )}

        <Text style={[styles.secTitle, { marginTop: 10 }]}>⭐ Buyer Reviews ({reviews.length})</Text>
        {reviews.length === 0 ? (
          <Text style={styles.meta}>No reviews yet.</Text>
        ) : (
          reviews.map((r) => (
            <View key={r.id} style={[styles.card, SHADOW]}>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: '800', color: COLORS.text }}>{r.buyer_name}</Text>
                <Text style={{ color: COLORS.warning, fontWeight: '900' }}>{'★'.repeat(Number(r.rating || 5))}</Text>
              </View>
              <Text style={[styles.meta, { marginTop: 4 }]}>{r.comment}</Text>
              {!!r.seller_response && (
                <Text style={[styles.meta, { marginTop: 6, color: COLORS.primaryDeep, fontWeight: '700' }]}>
                  Reply: {r.seller_response}
                </Text>
              )}
            </View>
          ))
        )}
      </ScrollView>

      <ScheduleMeetingModal
        visible={Boolean(meetTarget)}
        item={meetTarget}
        isRescueProduct={meetIsRescue}
        onClose={() => setMeetTarget(null)}
        navigation={navigation}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  avatar: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.primary,
    alignItems: 'center', justifyContent: 'center', marginBottom: 8,
  },
  avatarText: { color: '#fff', fontSize: 26, fontWeight: '900' },
  name: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  meta: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 3 },
  badges: { flexDirection: 'row', gap: 8, marginTop: 10 },
  verBadge: { backgroundColor: COLORS.primarySoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  verText: { color: COLORS.primaryDeep, fontSize: 11, fontWeight: '800' },
  ratBadge: { backgroundColor: COLORS.warningSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  ratText: { color: '#b45309', fontSize: 11, fontWeight: '800' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  btn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10 },
  btnOutline: { borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#f8fafc' },
  btnFavActive: { backgroundColor: '#e11d48' },
  btnOutlineText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  secTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  itemCard: {
    backgroundColor: '#fff', borderRadius: 14, padding: 10, flexDirection: 'row',
    alignItems: 'center', gap: 10, borderWidth: 1, borderColor: COLORS.border, marginBottom: 10,
  },
  thumb: { width: 56, height: 56, borderRadius: 10 },
  itemTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  meetMiniBtn: {
    backgroundColor: COLORS.buyerSoft, borderWidth: 1, borderColor: COLORS.buyerBorder,
    paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9,
  },
  meetMiniText: { fontSize: 11, fontWeight: '900', color: '#0369a1' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
