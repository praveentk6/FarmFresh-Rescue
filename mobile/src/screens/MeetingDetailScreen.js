import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Modal, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function MeetingDetailScreen({ route, navigation }) {
  const { meetingId } = route.params;
  const { user } = useAuth();
  const [meeting, setMeeting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Inspection Modal
  const [inspectOpen, setInspectOpen] = useState(false);
  const [freshness, setFreshness] = useState('Good / Fresh');
  const [quality, setQuality] = useState('Grade A');
  const [actualWeight, setActualWeight] = useState('');
  const [packaging, setPackaging] = useState('Intact crates / boxes');
  const [inspNotes, setInspNotes] = useState('');

  // Negotiation Modal
  const [negoOpen, setNegoOpen] = useState(false);
  const [counterPrice, setCounterPrice] = useState('');
  const [finalPrice, setFinalPrice] = useState('');
  const [finalQty, setFinalQty] = useState('');
  const [negoNotes, setNegoNotes] = useState('');

  // Direct Sale Modal
  const [saleOpen, setSaleOpen] = useState(false);
  const [payMethod, setPayMethod] = useState('UPI');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  // Buyer Reschedule Modal
  const [reschOpen, setReschOpen] = useState(false);
  const [reschDate, setReschDate] = useState('');
  const [reschTime, setReschTime] = useState('10:30 AM');
  const [reschReason, setReschReason] = useState('');

  const loadMeeting = useCallback(async () => {
    try {
      const res = await apiRequest(`/api/mobile/meeting/${meetingId}`);
      const m = res.meeting;
      setMeeting(m);
      if (m) {
        setActualWeight(String(m.required_quantity || ''));
        setFinalQty(String(m.required_quantity || ''));
        setFinalPrice(String(m.original_rescue_price || 25));
        setCounterPrice(String(m.original_rescue_price || 25));
      }
    } catch (e) {
      Alert.alert('Meeting Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [meetingId]);

  useEffect(() => {
    loadMeeting();
  }, [loadMeeting]);

  async function handleInspect() {
    try {
      const res = await apiRequest(`/api/mobile/meeting/${meetingId}/inspect`, {
        method: 'POST',
        body: {
          product_freshness: freshness,
          product_quality: quality,
          actual_weight: Number(actualWeight || meeting.required_quantity),
          packaging_condition: packaging,
          status: 'Approved',
          buyer_notes: user?.role === 'buyer' ? inspNotes : '',
          farmer_notes: user?.role === 'farmer' ? inspNotes : '',
        },
      });
      setInspectOpen(false);
      Alert.alert('Inspection Saved', res.message);
      loadMeeting();
    } catch (e) {
      Alert.alert('Inspection Error', e.message);
    }
  }

  async function handleNegotiate() {
    try {
      const res = await apiRequest(`/api/mobile/meeting/${meetingId}/negotiate`, {
        method: 'POST',
        body: {
          counter_price: counterPrice ? Number(counterPrice) : null,
          final_agreed_price: finalPrice ? Number(finalPrice) : null,
          final_quantity: Number(finalQty || meeting.required_quantity),
          notes: negoNotes,
        },
      });
      setNegoOpen(false);
      Alert.alert('Negotiation Updated', res.message);
      loadMeeting();
    } catch (e) {
      Alert.alert('Negotiation Error', e.message);
    }
  }

  async function handleConfirmAgreement() {
    try {
      const res = await apiRequest(`/api/meeting/${meetingId}/confirm-negotiation`, { method: 'POST', body: {} });
      Alert.alert('Agreement Confirmed!', res.message);
      loadMeeting();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleBuyerReschedule() {
    if (!reschDate.trim() || !reschReason.trim()) {
      Alert.alert('Missing Fields', 'Please enter a new date (YYYY-MM-DD) and reason.');
      return;
    }
    try {
      await apiRequest(`/api/meetings/${meetingId}/reschedule`, {
        method: 'POST',
        body: { proposed_date: reschDate.trim(), proposed_time: reschTime.trim() || '10:30 AM', reason: reschReason.trim() },
      });
      setReschOpen(false);
      Alert.alert('🔄 Reschedule Sent', 'Your reschedule request has been sent to the farmer!');
      loadMeeting();
    } catch (e) {
      Alert.alert('Reschedule Error', e.message);
    }
  }

  async function handleRecordSale() {
    try {
      const res = await apiRequest(`/api/mobile/meeting/${meetingId}/direct-sale`, {
        method: 'POST',
        body: {
          payment_method: payMethod,
          payment_reference: payRef.trim(),
          payment_notes: payNotes.trim(),
        },
      });
      setSaleOpen(false);
      Alert.alert('Sale Recorded!', res.message);
      loadMeeting();
    } catch (e) {
      Alert.alert('Sale Error', e.message);
    }
  }

  async function handleDualConfirmSale(saleId) {
    try {
      const res = await apiRequest(`/api/direct-sale/${saleId}/confirm`, {
        method: 'POST',
        body: { payment_verified: true, notes: 'Confirmed on mobile' },
      });
      Alert.alert('Sale Confirmation', res.message);
      loadMeeting();
    } catch (e) {
      Alert.alert('Confirm Error', e.message);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      </SafeAreaView>
    );
  }

  if (!meeting) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><Text style={{ color: COLORS.textMuted }}>Meeting not found.</Text></View>
      </SafeAreaView>
    );
  }

  const peerId = user?.role === 'farmer' ? meeting.buyer_id : meeting.farmer_id;
  const peerName = user?.role === 'farmer' ? meeting.buyer_name : meeting.farmer_name;
  const peerPhone = (user?.role === 'farmer' ? meeting.buyer_phone : meeting.farmer_phone) || '';
  const insp = meeting.inspection;
  const nego = meeting.negotiation;
  const sale = meeting.sale;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadMeeting(); }} />}
      >
        <View style={[styles.card, SHADOW]}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{meeting.product_name} ({meeting.meeting_code})</Text>
            <StatusBadge status={meeting.status} />
          </View>
          <Text style={styles.meta}>Counterparty: {peerName}</Text>
          <Text style={styles.meta}>📅 {meeting.proposed_date} &bull; ⏰ {meeting.proposed_time}</Text>
          <Text style={styles.meta}>📍 {meeting.meeting_location}</Text>
          <Text style={styles.meta}>⚖️ Requested: {meeting.required_quantity} kg</Text>

          <View style={styles.actions}>
            {['buyer', 'farmer'].includes(user?.role) && ['Pending', 'Confirmed', 'Accepted', 'Rescheduled', 'Negotiating'].includes(meeting.status) && (
              <TouchableOpacity
                style={styles.btnBlue}
                onPress={() => {
                  setReschDate(meeting.proposed_date || new Date(Date.now() + 86400000).toISOString().slice(0, 10));
                  setReschTime(meeting.proposed_time || '10:30 AM');
                  setReschReason('');
                  setReschOpen(true);
                }}
              >
                <Text style={styles.btnText}>🔄 Reschedule</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.btnGreen}
              onPress={() => navigation.navigate('Chat', { recipientId: peerId, recipientName: peerName, meetingId: meeting.id, mode: 'direct' })}
            >
              <Text style={styles.btnText}>💬 Direct Message</Text>
            </TouchableOpacity>
            {peerPhone.length >= 10 && (
              <TouchableOpacity style={styles.btnBlue} onPress={() => Linking.openURL(`tel:${peerPhone}`)}>
                <Text style={styles.btnText}>📞 Call</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Step 1: Inspection */}
        <View style={[styles.card, SHADOW]}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>1️⃣ Farm-Gate Quality Inspection</Text>
            <TouchableOpacity style={styles.smallBtn} onPress={() => setInspectOpen(true)}>
              <Text style={styles.smallBtnText}>{insp ? 'Update' : 'Record'}</Text>
            </TouchableOpacity>
          </View>
          {insp ? (
            <>
              <Text style={styles.meta}>Grade: {insp.product_quality} &bull; Freshness: {insp.product_freshness}</Text>
              <Text style={styles.meta}>Actual Weight: {insp.actual_weight} kg &bull; Packaging: {insp.packaging_condition}</Text>
            </>
          ) : (
            <Text style={styles.meta}>No physical inspection recorded yet.</Text>
          )}
        </View>

        {/* Step 2: Negotiation */}
        <View style={[styles.card, SHADOW]}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>2️⃣ Price Negotiation</Text>
            <TouchableOpacity style={styles.smallBtn} onPress={() => setNegoOpen(true)}>
              <Text style={styles.smallBtnText}>Propose Terms</Text>
            </TouchableOpacity>
          </View>
          {nego ? (
            <>
              <Text style={styles.meta}>
                Agreed Price: ₹{nego.final_agreed_price || nego.counter_price || '--'}/kg &bull; Qty: {nego.final_quantity} kg
              </Text>
              <Text style={styles.meta}>Status: {nego.status}</Text>
              {nego.status !== 'Agreed' && (
                <TouchableOpacity style={[styles.btnGreen, { marginTop: 8 }]} onPress={handleConfirmAgreement}>
                  <Text style={styles.btnText}>✓ Confirm Agreed Terms</Text>
                </TouchableOpacity>
              )}
            </>
          ) : (
            <Text style={styles.meta}>No negotiation terms entered yet.</Text>
          )}
        </View>

        {/* Step 3: Direct Sale & Receipt */}
        <View style={[styles.card, SHADOW]}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>3️⃣ Direct Sale &amp; Receipt</Text>
            {!sale && (
              <TouchableOpacity style={styles.smallBtn} onPress={() => setSaleOpen(true)}>
                <Text style={styles.smallBtnText}>Record Sale</Text>
              </TouchableOpacity>
            )}
          </View>
          {sale ? (
            <>
              <Text style={styles.meta}>Receipt: {sale.receipt_number || `#${sale.id}`} &bull; Status: {sale.status}</Text>
              <Text style={styles.meta}>Amount: ₹{sale.total_amount} via {sale.payment_method}</Text>
              <View style={styles.actions}>
                {sale.status !== 'Completed' && (
                  <TouchableOpacity style={styles.btnGreen} onPress={() => handleDualConfirmSale(sale.id)}>
                    <Text style={styles.btnText}>✓ Confirm Payment &amp; Complete</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.btnBlue}
                  onPress={() => navigation.navigate('InvoiceReceipt', { type: 'direct_sale', id: sale.id })}
                >
                  <Text style={styles.btnText}>🧾 View Sale Receipt</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <Text style={styles.meta}>Record payment method (Cash / UPI / Bank Transfer) to finalize direct sale.</Text>
          )}
        </View>
      </ScrollView>

      {/* Buyer Reschedule Modal */}
      <Modal visible={reschOpen} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🔄 Reschedule Farm Meeting</Text>
            <Text style={styles.meta}>Current: {meeting?.proposed_date} • {meeting?.proposed_time}</Text>
            <TextInput style={styles.input} placeholder="New Date (YYYY-MM-DD) *" value={reschDate} onChangeText={setReschDate} />
            <TextInput style={styles.input} placeholder="New Time (e.g. 10:30 AM)" value={reschTime} onChangeText={setReschTime} />
            <TextInput style={[styles.input, { height: 70, textAlignVertical: 'top' }]} multiline placeholder="Reason for rescheduling *" value={reschReason} onChangeText={setReschReason} />
            <View style={styles.actions}>
              <TouchableOpacity style={[styles.btnBlue, { flex: 1 }]} onPress={handleBuyerReschedule}>
                <Text style={styles.btnText}>Submit Reschedule</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnRed} onPress={() => setReschOpen(false)}>
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Inspection Modal */}
      <Modal visible={inspectOpen} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🔍 Record Product Inspection</Text>
            <TextInput style={styles.input} placeholder="Freshness (Good / Fresh)" value={freshness} onChangeText={setFreshness} />
            <TextInput style={styles.input} placeholder="Quality Grade (Grade A / B)" value={quality} onChangeText={setQuality} />
            <TextInput style={styles.input} placeholder="Actual Weight (kg)" keyboardType="numeric" value={actualWeight} onChangeText={setActualWeight} />
            <TextInput style={styles.input} placeholder="Packaging Condition" value={packaging} onChangeText={setPackaging} />
            <TextInput style={styles.input} placeholder="Inspection Notes" value={inspNotes} onChangeText={setInspNotes} />
            <View style={styles.actions}>
              <TouchableOpacity style={[styles.btnGreen, { flex: 1 }]} onPress={handleInspect}><Text style={styles.btnText}>Save Inspection</Text></TouchableOpacity>
              <TouchableOpacity style={styles.btnRed} onPress={() => setInspectOpen(false)}><Text style={styles.btnText}>Cancel</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Negotiation Modal */}
      <Modal visible={negoOpen} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>💬 Price Negotiation</Text>
            <TextInput style={styles.input} placeholder="Counter Price ₹/kg" keyboardType="numeric" value={counterPrice} onChangeText={setCounterPrice} />
            <TextInput style={styles.input} placeholder="Final Agreed Price ₹/kg" keyboardType="numeric" value={finalPrice} onChangeText={setFinalPrice} />
            <TextInput style={styles.input} placeholder="Final Quantity (kg)" keyboardType="numeric" value={finalQty} onChangeText={setFinalQty} />
            <TextInput style={styles.input} placeholder="Negotiation Notes" value={negoNotes} onChangeText={setNegoNotes} />
            <View style={styles.actions}>
              <TouchableOpacity style={[styles.btnGreen, { flex: 1 }]} onPress={handleNegotiate}><Text style={styles.btnText}>Save Terms</Text></TouchableOpacity>
              <TouchableOpacity style={styles.btnRed} onPress={() => setNegoOpen(false)}><Text style={styles.btnText}>Cancel</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Direct Sale Modal */}
      <Modal visible={saleOpen} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🧾 Record Direct Farm Sale</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginVertical: 6 }}>
              {['Cash', 'UPI', 'Bank Transfer'].map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.chip, payMethod === m && styles.chipActive]}
                  onPress={() => setPayMethod(m)}
                >
                  <Text style={[styles.chipText, payMethod === m && { color: '#fff' }]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.input} placeholder="Payment Reference / UTR (optional)" value={payRef} onChangeText={setPayRef} />
            <TextInput style={styles.input} placeholder="Notes (optional)" value={payNotes} onChangeText={setPayNotes} />
            <View style={styles.actions}>
              <TouchableOpacity style={[styles.btnGreen, { flex: 1 }]} onPress={handleRecordSale}><Text style={styles.btnText}>Confirm Sale</Text></TouchableOpacity>
              <TouchableOpacity style={styles.btnRed} onPress={() => setSaleOpen(false)}><Text style={styles.btnText}>Cancel</Text></TouchableOpacity>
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
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '900', color: COLORS.text, flex: 1, marginRight: 8 },
  cardTitle: { fontSize: 14.5, fontWeight: '900', color: COLORS.text },
  meta: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  btnGreen: { backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnRed: { backgroundColor: COLORS.danger, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  smallBtn: { backgroundColor: COLORS.primarySoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  smallBtnText: { color: COLORS.primaryDeep, fontSize: 11, fontWeight: '800' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8,
  },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
});
