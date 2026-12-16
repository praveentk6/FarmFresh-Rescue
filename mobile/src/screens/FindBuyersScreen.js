import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Linking, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

const DISTRICTS = ['All', 'Coimbatore', 'Chennai', 'Madurai', 'Salem', 'Erode', 'Tiruchirappalli', 'Thanjavur', 'Dindigul'];
const BUYER_TYPES = ['All', 'Supermarkets', 'Hotels and Restaurants', 'Wholesalers', 'Vegetable Shops', 'Food Processing'];

export default function FindBuyersScreen({ navigation }) {
  const { user } = useAuth();
  const { tr } = useLanguage();
  const [buyers, setBuyers] = useState([]);
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState('All');
  const [buyerType, setBuyerType] = useState('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Send Direct Offer Modal (for farmers)
  const [offerBuyer, setOfferBuyer] = useState(null);
  const [cropName, setCropName] = useState('');
  const [qty, setQty] = useState('100');
  const [price, setPrice] = useState('25');
  const [qualityDesc, setQualityDesc] = useState('Fresh Grade A Farm Harvest');
  const [notes, setNotes] = useState('');
  const [sendingOffer, setSendingOffer] = useState(false);

  const loadBuyers = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.append('q', q.trim());
      if (district !== 'All') params.append('district', district);
      if (buyerType !== 'All') params.append('buyer_type', buyerType);
      const res = await apiRequest(`/api/mobile/buyers-directory?${params.toString()}`);
      setBuyers(res.buyers || []);
    } catch (e) {
      Alert.alert('Directory Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [q, district, buyerType]);

  useEffect(() => {
    loadBuyers();
  }, [loadBuyers]);

  async function handleSendDirectOffer() {
    if (!cropName.trim() || !qty || !price) {
      Alert.alert('Missing Fields', 'Enter crop name, quantity, and price.');
      return;
    }
    setSendingOffer(true);
    try {
      const res = await apiRequest('/api/offers/submit', {
        method: 'POST',
        body: {
          buyer_id: offerBuyer.id,
          crop_name: cropName.trim(),
          quantity: Number(qty),
          price_per_kg: Number(price),
          quality_description: qualityDesc.trim(),
          notes: notes.trim(),
        },
      });
      setOfferBuyer(null);
      Alert.alert('📤 Offer Sent!', res.message || `Offer sent to ${offerBuyer.name}.`);
    } catch (e) {
      Alert.alert('Offer Error', e.message);
    } finally {
      setSendingOffer(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>🤝 {tr('Find Nearby Buyers', 'அருகிலுள்ள வாங்குபவர்கள்')}</Text>
        <Text style={styles.sub}>
          {tr('Direct wholesale buyers, hotels, supermarkets & traders across Tamil Nadu.', 'தமிழ்நாடு முழுவதும் நேரடி மொத்த வியாபாரிகள் & கடைகள்.')}
        </Text>
        <TextInput
          style={styles.search}
          placeholder="Search buyer, hotel, supermarket, district..."
          value={q}
          onChangeText={setQ}
          returnKeyType="search"
          onSubmitEditing={loadBuyers}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 6 }}>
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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {BUYER_TYPES.map((bt) => (
            <TouchableOpacity
              key={bt}
              style={[styles.chip, buyerType === bt && { backgroundColor: COLORS.buyerBlue }]}
              onPress={() => setBuyerType(bt)}
            >
              <Text style={[styles.chipText, buyerType === bt && { color: '#fff' }]}>{bt}</Text>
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

                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={styles.btnGreen}
                      onPress={() => navigation?.navigate('Chat', { recipientId: b.id, recipientName: b.name })}
                    >
                      <Text style={styles.btnText}>💬 Chat</Text>
                    </TouchableOpacity>
                    {user?.role === 'farmer' && (
                      <TouchableOpacity
                        style={styles.btnAmber}
                        onPress={() => { setOfferBuyer(b); setCropName(''); setNotes(''); }}
                      >
                        <Text style={styles.btnText}>📤 Offer</Text>
                      </TouchableOpacity>
                    )}
                    {phone.length >= 10 && (
                      <>
                        <TouchableOpacity
                          style={styles.btnBlue}
                          onPress={() => Linking.openURL(`tel:${phone}`)}
                        >
                          <Text style={styles.btnText}>📞 Call</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.btnGreen, { backgroundColor: '#15803d' }]}
                          onPress={() => Linking.openURL(`https://wa.me/91${phone.slice(-10)}?text=${encodeURIComponent('Vanakkam! I have fresh farm produce available on FarmFresh Rescue.')}`)}
                        >
                          <Text style={styles.btnText}>WhatsApp</Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      <Modal visible={Boolean(offerBuyer)} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>📤 Send Direct Offer to {offerBuyer?.name}</Text>
            <TextInput style={styles.input} placeholder="Crop Name (e.g. Tomatoes) *" value={cropName} onChangeText={setCropName} />
            <TextInput style={styles.input} placeholder="Quantity (kg) *" keyboardType="numeric" value={qty} onChangeText={setQty} />
            <TextInput style={styles.input} placeholder="Price (₹/kg) *" keyboardType="numeric" value={price} onChangeText={setPrice} />
            <TextInput style={styles.input} placeholder="Quality Description" value={qualityDesc} onChangeText={setQualityDesc} />
            <TextInput style={styles.input} placeholder="Notes (optional)" value={notes} onChangeText={setNotes} />
            <View style={styles.actions}>
              <TouchableOpacity style={styles.btnGreen} onPress={handleSendDirectOffer} disabled={sendingOffer}>
                <Text style={styles.btnText}>{sendingOffer ? 'Sending...' : 'Send Offer'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnBlue, { backgroundColor: COLORS.danger }]} onPress={() => setOfferBuyer(null)}>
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btnBlue: { flex: 1, minWidth: 72, backgroundColor: COLORS.buyerBlue, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnGreen: { flex: 1, minWidth: 72, backgroundColor: COLORS.primary, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnAmber: { flex: 1, minWidth: 72, backgroundColor: '#d97706', paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 16, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8,
  },
});
