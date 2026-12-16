import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert, ActivityIndicator,
} from 'react-native';
import { apiRequest } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/theme';

function offsetDateStr(days) {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

export default function ScheduleMeetingModal({
  visible,
  item,
  isRescueProduct = false,
  onClose,
  onScheduled,
  navigation,
}) {
  const { user } = useAuth();
  const isFarmer = user?.role === 'farmer';

  const [qty, setQty] = useState('25');
  const [propDate, setPropDate] = useState(offsetDateStr(1));
  const [propTime, setPropTime] = useState('10:30 AM');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Farmer mode: pick a buyer to invite for a direct meeting
  const [buyers, setBuyers] = useState([]);
  const [loadingBuyers, setLoadingBuyers] = useState(false);
  const [selectedBuyerId, setSelectedBuyerId] = useState(null);

  useEffect(() => {
    if (item && visible) {
      const avail = Number(item.available_quantity ?? item.quantity ?? 25);
      setQty(String(Math.min(25, Math.max(1, Math.round(avail || 25)))));
      setPropDate(offsetDateStr(1));
      setPropTime('10:30 AM');
      const loc = item.farm_location || item.village_town || item.district || 'Tamil Nadu';
      setLocation(`${loc} Farm Gate`);
      setNotes('');

      if (isFarmer) {
        setLoadingBuyers(true);
        apiRequest('/api/mobile/buyers-directory')
          .then((res) => {
            const list = res.buyers || [];
            setBuyers(list);
            if (list.length > 0) setSelectedBuyerId(list[0].id);
          })
          .catch(() => setBuyers([]))
          .finally(() => setLoadingBuyers(false));
      }
    }
  }, [item, visible, isFarmer]);

  async function handleSubmit() {
    if (!item) return;
    if (!propDate.trim() || !qty || Number(qty) <= 0) {
      Alert.alert('Missing Details', 'Enter a valid quantity and visit date (YYYY-MM-DD).');
      return;
    }
    if (isFarmer && !selectedBuyerId) {
      Alert.alert('Select Buyer', 'Please select a buyer to invite for this direct meeting.');
      return;
    }
    setSubmitting(true);
    try {
      const body = {
        required_quantity: Number(qty),
        proposed_date: propDate.trim(),
        proposed_time: propTime.trim() || '10:30 AM',
        meeting_location: location.trim() || 'Farm Gate',
        buyer_notes: notes.trim(),
      };
      if (isRescueProduct || item._source === 'rescue') {
        body.product_id = item.product_id || item.id;
      } else {
        body.listing_id = item.listing_id || item.id;
      }
      if (isFarmer && selectedBuyerId) {
        body.buyer_id = selectedBuyerId;
      }

      const res = await apiRequest('/api/mobile/meetings/schedule', {
        method: 'POST',
        body,
      });
      onClose?.();

      const buttons = [{ text: 'Done', style: 'cancel' }];
      if (navigation) {
        buttons.push({
          text: '🔄 View / Reschedule',
          onPress: () => navigation.navigate('BuyerReschedule'),
        });
      }
      Alert.alert(
        '🤝 Direct Meeting Scheduled!',
        res.message || 'Direct farm meeting scheduled! Both buyer and farmer can inspect, negotiate, or reschedule anytime.',
        buttons
      );
      onScheduled?.(res);
    } catch (e) {
      Alert.alert('Schedule Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  const title = item?.crop_name || item?.product_name || 'Fresh Produce';
  const farmer = item?.farmer_name || (isFarmer ? user?.name : 'FarmFresh Farmer');

  return (
    <Modal visible={Boolean(visible && item)} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.bg}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.title}>
              🤝 {isFarmer ? 'Schedule Direct Meeting with Buyer' : 'Schedule Direct Meeting'}
            </Text>
            <Text style={styles.sub} numberOfLines={2}>
              {title} &bull; 👨‍🌾 {farmer}
            </Text>

            {isFarmer && (
              <View style={{ marginTop: 6 }}>
                <Text style={styles.lbl}>Select Buyer to Invite *:</Text>
                {loadingBuyers ? (
                  <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 8 }} />
                ) : buyers.length === 0 ? (
                  <Text style={{ fontSize: 11, color: COLORS.danger, marginTop: 4 }}>
                    No registered buyers found right now.
                  </Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }} contentContainerStyle={{ gap: 6 }}>
                    {buyers.slice(0, 15).map((b) => {
                      const active = selectedBuyerId === b.id;
                      return (
                        <TouchableOpacity
                          key={b.id}
                          style={[styles.chip, active && styles.chipBuyerActive]}
                          onPress={() => setSelectedBuyerId(b.id)}
                        >
                          <Text style={[styles.chipText, active && { color: '#fff' }]}>
                            🛒 {b.name} {b.district ? `(${b.district})` : ''}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}
              </View>
            )}

            <Text style={styles.lbl}>Quick Date:</Text>
            <View style={styles.chipRow}>
              {[
                { l: 'Tomorrow', d: offsetDateStr(1) },
                { l: '+2 Days', d: offsetDateStr(2) },
                { l: '+3 Days', d: offsetDateStr(3) },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.l}
                  style={[styles.chip, propDate === opt.d && styles.chipActive]}
                  onPress={() => setPropDate(opt.d)}
                >
                  <Text style={[styles.chipText, propDate === opt.d && { color: '#fff' }]}>{opt.l}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.input} placeholder="Visit Date (YYYY-MM-DD) *" value={propDate} onChangeText={setPropDate} />

            <Text style={styles.lbl}>Time Slot:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }} contentContainerStyle={{ gap: 6 }}>
              {['09:00 AM', '10:30 AM', '02:00 PM', '04:30 PM', '06:00 PM'].map((slot) => (
                <TouchableOpacity
                  key={slot}
                  style={[styles.chip, propTime === slot && styles.chipActive]}
                  onPress={() => setPropTime(slot)}
                >
                  <Text style={[styles.chipText, propTime === slot && { color: '#fff' }]}>{slot}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Quantity (kg) *"
                keyboardType="numeric"
                value={qty}
                onChangeText={setQty}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Time"
                value={propTime}
                onChangeText={setPropTime}
              />
            </View>

            <TextInput style={styles.input} placeholder="Meeting Location" value={location} onChangeText={setLocation} />
            <TextInput
              style={[styles.input, { height: 60, textAlignVertical: 'top' }]}
              multiline
              placeholder={isFarmer ? 'Notes for buyer (optional)' : 'Notes for farmer (optional)'}
              value={notes}
              onChangeText={setNotes}
            />

            <View style={styles.actions}>
              <TouchableOpacity
                style={[styles.btnGreen, { flex: 1 }, submitting && { opacity: 0.7 }]}
                onPress={handleSubmit}
                disabled={submitting}
              >
                <Text style={styles.btnText}>{submitting ? 'Scheduling...' : '🤝 Confirm Direct Meeting'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnRed} onPress={onClose}>
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  title: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3, marginBottom: 4 },
  lbl: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary, marginTop: 8 },
  chipRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  chip: {
    backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipBuyerActive: { backgroundColor: COLORS.buyerBlue, borderColor: COLORS.buyerBlue },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, marginTop: 8,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  btnGreen: { backgroundColor: COLORS.primary, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  btnRed: { backgroundColor: COLORS.danger, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 13, fontWeight: '800' },
});
