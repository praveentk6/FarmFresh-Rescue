import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert,
} from 'react-native';
import { apiRequest } from '../config/api';
import { COLORS } from '../theme/theme';

function offsetDateStr(days) {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

export default function ScheduleMeetingModal({ visible, item, isRescueProduct = false, onClose, onScheduled }) {
  const [qty, setQty] = useState('25');
  const [propDate, setPropDate] = useState(offsetDateStr(1));
  const [propTime, setPropTime] = useState('10:30 AM');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (item && visible) {
      const avail = Number(item.available_quantity ?? item.quantity ?? 25);
      setQty(String(Math.min(25, Math.max(1, Math.round(avail || 25)))));
      setPropDate(offsetDateStr(1));
      setPropTime('10:30 AM');
      const loc = item.farm_location || item.village_town || item.district || 'Tamil Nadu';
      setLocation(`${loc} Farm Gate`);
      setNotes('');
    }
  }, [item, visible]);

  async function handleSubmit() {
    if (!item) return;
    if (!propDate.trim() || !qty || Number(qty) <= 0) {
      Alert.alert('Missing Details', 'Enter a valid quantity and visit date (YYYY-MM-DD).');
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
      if (isRescueProduct) {
        body.product_id = item.id;
      } else {
        body.listing_id = item.id;
      }
      const res = await apiRequest('/api/mobile/meetings/schedule', {
        method: 'POST',
        body,
      });
      onClose?.();
      Alert.alert(
        '🤝 Meet & Sell Scheduled!',
        res.message || 'Direct farm visit requested! You can inspect, negotiate, or reschedule anytime in Meetings.'
      );
      onScheduled?.(res);
    } catch (e) {
      Alert.alert('Schedule Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  const title = item?.crop_name || item?.product_name || 'Fresh Produce';
  const farmer = item?.farmer_name || 'FarmFresh Farmer';

  return (
    <Modal visible={Boolean(visible && item)} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.bg}>
        <View style={styles.card}>
          <Text style={styles.title}>🤝 Schedule Meet &amp; Sell Visit</Text>
          <Text style={styles.sub} numberOfLines={2}>
            {title} &bull; 👨‍🌾 {farmer}
          </Text>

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
            placeholder="Notes for farmer (optional)"
            value={notes}
            onChangeText={setNotes}
          />

          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.btnGreen, { flex: 1 }, submitting && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              <Text style={styles.btnText}>{submitting ? 'Scheduling...' : '🤝 Confirm Meet & Sell'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btnRed} onPress={onClose}>
              <Text style={styles.btnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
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
