import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS, SHADOW } from '../theme/theme';
import { resolveImageUrl } from '../config/api';

export default function ProductCard({ item, onPress, onOrderNow, onMeetSell, compact = false }) {
  const name = item.crop_name || item.product_name || 'Fresh Produce';
  const price = Number(item.price_per_unit ?? item.rescue_price ?? 0);
  const orig = Number(item.original_price ?? 0);
  const discount = item.discount_percent || (orig > price && orig > 0 ? Math.round(((orig - price) / orig) * 100) : 0);
  const unit = item.unit || 'kg';
  const imgUrl = resolveImageUrl(item.photo_url || item.photo);
  const isUrgent = Boolean(item.is_urgent || item.urgency_level === 'Urgent Sale');

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onPress}
      style={[styles.card, compact && styles.compactCard, SHADOW]}
    >
      <View style={[styles.imgWrap, compact && styles.compactImgWrap]}>
        <Image source={{ uri: imgUrl }} style={styles.img} resizeMode="cover" />
        {isUrgent && (
          <View style={styles.urgentBadge}>
            <Text style={styles.urgentText}>⚡ Urgent Rescue</Text>
          </View>
        )}
        {discount > 0 && (
          <View style={styles.saveBadge}>
            <Text style={styles.saveText}>SAVE {discount}%</Text>
          </View>
        )}
      </View>

      <View style={styles.body}>
        <View style={styles.metaRow}>
          <Text style={styles.category}>{item.category || 'Produce'}</Text>
          <Text style={styles.stock}>{Number(item.quantity || 0).toFixed(0)} {unit}</Text>
        </View>

        <Text style={styles.title} numberOfLines={2}>{name}</Text>

        <Text style={styles.location} numberOfLines={1}>
          📍 {item.village_town || item.farm_location || ''}, {item.district || 'Tamil Nadu'}
        </Text>

        <View style={styles.priceRow}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
            <Text style={styles.price}>₹{price.toFixed(0)}</Text>
            <Text style={styles.unit}>/{unit}</Text>
            {orig > price && <Text style={styles.origPrice}>₹{orig.toFixed(0)}</Text>}
          </View>
          {item.is_verified_seller ? (
            <View style={styles.verifiedPill}>
              <Text style={styles.verifiedText}>✓ Verified</Text>
            </View>
          ) : null}
        </View>

        {(onOrderNow || onMeetSell) && (
          <View style={styles.ctaRow}>
            {onOrderNow && (
              <TouchableOpacity style={[styles.orderBtn, { flex: 1 }]} onPress={onOrderNow} activeOpacity={0.85}>
                <Text style={styles.orderBtnText} numberOfLines={1}>
                  {onMeetSell ? '🛒 Order' : '🛒 Order / Rescue Now'}
                </Text>
              </TouchableOpacity>
            )}
            {onMeetSell && (
              <TouchableOpacity style={[styles.meetBtn, { flex: 1 }]} onPress={onMeetSell} activeOpacity={0.85}>
                <Text style={styles.meetBtnText} numberOfLines={1}>🤝 Meet &amp; Sell</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: 14,
  },
  compactCard: {
    width: 240,
    marginRight: 12,
    marginBottom: 4,
  },
  imgWrap: {
    height: 175,
    backgroundColor: '#e2e8f0',
    position: 'relative',
  },
  compactImgWrap: {
    height: 140,
  },
  img: {
    width: '100%',
    height: '100%',
  },
  urgentBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: '#ea580c',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  urgentText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  saveBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  saveText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  body: {
    padding: 12,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  category: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
    textTransform: 'uppercase',
  },
  stock: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 4,
  },
  location: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: 8,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  price: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  unit: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  origPrice: {
    fontSize: 12,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
  },
  verifiedPill: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  verifiedText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 6,
  },
  orderBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
  },
  orderBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  meetBtn: {
    backgroundColor: COLORS.buyerSoft,
    borderWidth: 1,
    borderColor: COLORS.buyerBorder,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
  },
  meetBtnText: {
    color: '#0369a1',
    fontSize: 12,
    fontWeight: '800',
  },
});
