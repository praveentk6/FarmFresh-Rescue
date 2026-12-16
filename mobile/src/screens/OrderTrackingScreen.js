import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, Image, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, getApiBaseUrl, getAuthToken } from '../config/api';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function OrderTrackingScreen({ route, navigation }) {
  const { orderId } = route.params;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Action Modals
  const [harvestModal, setHarvestModal] = useState(false);
  const [harvestStatus, setHarvestStatus] = useState('Harvested & Packed');
  const [harvestNotes, setHarvestNotes] = useState('');

  const [deliveryModal, setDeliveryModal] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState('Farm Pickup');
  const [pickupDatetime, setPickupDatetime] = useState('');
  const [deliveryPartner, setDeliveryPartner] = useState('');

  const [handoverModal, setHandoverModal] = useState(false);
  const [otpInput, setOtpInput] = useState('');

  const [refundModal, setRefundModal] = useState(false);
  const [refundReason, setRefundReason] = useState('');

  const loadTrack = useCallback(async () => {
    try {
      const res = await apiRequest(`/api/mobile/order/${orderId}/track`);
      setData(res);
    } catch (e) {
      Alert.alert('Tracking Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadTrack();
  }, [loadTrack]);

  async function handleCancelOrder() {
    Alert.alert('Cancel Order', `Cancel pending order #${orderId}?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await apiRequest(`/api/mobile/order/${orderId}/cancel`, { method: 'POST', body: {} });
            Alert.alert('Cancelled', res.message);
            loadTrack();
          } catch (e) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  }

  async function handleHarvestUpdate() {
    try {
      const res = await apiRequest('/api/order/harvest-update', {
        method: 'POST',
        body: { order_id: orderId, harvest_status: harvestStatus, harvest_notes: harvestNotes },
      });
      setHarvestModal(false);
      Alert.alert('Harvest Updated', res.message);
      loadTrack();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleQualityDecision(decision) {
    try {
      const res = await apiRequest('/api/order/quality-decision', {
        method: 'POST',
        body: { order_id: orderId, decision, notes: `Buyer ${decision} via mobile` },
      });
      Alert.alert('Quality Recorded', res.message);
      loadTrack();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleScheduleDelivery() {
    try {
      const res = await apiRequest('/api/order/delivery-schedule', {
        method: 'POST',
        body: {
          order_id: orderId,
          delivery_mode: deliveryMode,
          pickup_datetime: pickupDatetime,
          delivery_partner: deliveryPartner,
          delivery_status: 'Scheduled',
        },
      });
      setDeliveryModal(false);
      Alert.alert('Logistics Scheduled', res.message);
      loadTrack();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleVerifyHandover() {
    if (!otpInput.trim()) {
      Alert.alert('OTP Required', 'Enter the 6-digit buyer handover OTP or QR token.');
      return;
    }
    try {
      const res = await apiRequest('/api/order/handover-verify', {
        method: 'POST',
        body: { order_id: orderId, otp: otpInput.trim() },
      });
      setHandoverModal(false);
      Alert.alert('Handover Verified!', res.message);
      loadTrack();
    } catch (e) {
      Alert.alert('Verification Failed', e.message);
    }
  }

  async function handleUpdateLocation() {
    try {
      const fc = data?.farm_coords || {};
      const res = await apiRequest(`/api/order/update-location/${orderId}`, {
        method: 'POST',
        body: { lat: fc.lat || 11.0168, lng: fc.lng || 76.9558, status: 'In Transit', note: 'Dispatched from farm hub via mobile' },
      });
      Alert.alert('Location Updated', res.message || 'Live transit ping recorded.');
      loadTrack();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleRequestRefund() {
    if (!refundReason.trim()) {
      Alert.alert('Reason Required', 'Describe the quality or delivery issue.');
      return;
    }
    try {
      const res = await apiRequest('/api/payment/refund-request', {
        method: 'POST',
        body: { order_id: orderId, payment_id: data?.payment?.id, reason: refundReason.trim() },
      });
      setRefundModal(false);
      Alert.alert('Refund Requested', res.message);
      loadTrack();
    } catch (e) {
      Alert.alert('Refund Error', e.message);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      </SafeAreaView>
    );
  }

  const order = data?.order || {};
  const stages = data?.stage_timeline || [];
  const dist = data?.distance_info || {};
  const payment = data?.payment;
  const isFarmer = data?.is_farmer;
  const isBuyer = data?.is_buyer;
  const token = getAuthToken();

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadTrack(); }} />}
      >
        <View style={[styles.card, SHADOW]}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>Order #{order.id} • {order.crop_name}</Text>
            <StatusBadge status={order.status} />
          </View>
          <Text style={styles.meta}>Qty: {order.requested_quantity} {order.unit} &bull; Total: ₹{Number(order.total_price || 0).toFixed(0)}</Text>
          <Text style={styles.meta}>Farmer: {order.farmer_name} ({order.farm_district})</Text>
          <Text style={styles.meta}>Buyer: {order.buyer_name} ({order.buyer_phone})</Text>
          {dist.distance_km != null && (
            <Text style={[styles.meta, { color: COLORS.buyerBlue, fontWeight: '700' }]}>
              🚚 Route Distance: ~{dist.distance_km} km ({data?.farm_coords?.hub} → {data?.buyer_coords?.hub})
            </Text>
          )}

          <View style={styles.actions}>
            {payment && (
              <TouchableOpacity
                style={styles.btnBlue}
                onPress={() => navigation.navigate('InvoiceReceipt', { type: 'order', id: orderId })}
              >
                <Text style={styles.btnText}>🧾 View Invoice</Text>
              </TouchableOpacity>
            )}
            {isBuyer && ['Pending', 'Requested'].includes(order.status) && (
              <TouchableOpacity style={styles.btnRed} onPress={handleCancelOrder}>
                <Text style={styles.btnText}>✕ Cancel Order</Text>
              </TouchableOpacity>
            )}
            {isBuyer && payment && payment.payment_status === 'Paid' && payment.refund_status !== 'Requested' && (
              <TouchableOpacity style={styles.btnAmber} onPress={() => setRefundModal(true)}>
                <Text style={styles.btnText}>↩️ Request Refund</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Handover OTP / QR Security */}
        {(order.handover_otp || order.handover_qr_token) && (
          <View style={[styles.card, SHADOW, { borderColor: COLORS.primaryBorder, backgroundColor: COLORS.primarySoft }]}>
            <Text style={styles.cardTitle}>🔐 Secure Handover Verification</Text>
            {isBuyer && order.handover_otp && (
              <>
                <Text style={{ fontSize: 13, color: COLORS.textSecondary }}>
                  Share this 6-digit OTP with the farmer upon receiving produce:
                </Text>
                <Text style={styles.otpCode}>{order.handover_otp}</Text>
                <Image
                  source={{
                    uri: `${getApiBaseUrl()}/order/${orderId}/handover-qr`,
                    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
                  }}
                  style={styles.qrImg}
                />
              </>
            )}
            {isFarmer && order.status !== 'Delivered' && (
              <TouchableOpacity style={styles.btnGreen} onPress={() => setHandoverModal(true)}>
                <Text style={styles.btnText}>🔑 Verify Buyer Handover OTP</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Fulfillment Workflow Actions */}
        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>⚙️ Fulfillment &amp; Logistics Actions</Text>
          <View style={styles.actions}>
            {isFarmer && (
              <>
                <TouchableOpacity style={styles.btnGreen} onPress={() => setHarvestModal(true)}>
                  <Text style={styles.btnText}>🌾 Update Harvest</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnBlue} onPress={handleUpdateLocation}>
                  <Text style={styles.btnText}>📍 Ping In-Transit</Text>
                </TouchableOpacity>
              </>
            )}
            {isBuyer && order.status !== 'Cancelled' && (
              <>
                <TouchableOpacity style={styles.btnGreen} onPress={() => handleQualityDecision('approve')}>
                  <Text style={styles.btnText}>✓ Approve Quality</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnRed} onPress={() => handleQualityDecision('issue')}>
                  <Text style={styles.btnText}>⚠️ Flag Quality Issue</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity style={styles.btnAmber} onPress={() => setDeliveryModal(true)}>
              <Text style={styles.btnText}>🚚 Schedule Delivery</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 11-Stage Order Timeline */}
        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>📋 Order Progress Timeline</Text>
          {stages.map((st, idx) => {
            const done = st.completed || st.status === 'completed';
            return (
              <View key={st.key || idx} style={styles.stageRow}>
                <View style={[styles.dot, done && styles.dotDone]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.stageTitle, done && { color: COLORS.primaryDeep }]}>
                    {idx + 1}. {st.label || st.title || st.stage}
                  </Text>
                  {!!st.timestamp && <Text style={styles.stageTime}>{st.timestamp}</Text>}
                  {!!st.note && <Text style={styles.stageNote}>{st.note}</Text>}
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Harvest Modal */}
      <Modal visible={harvestModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🌾 Update Harvest Status</Text>
            {['Harvesting in Progress', 'Harvested & Packed', 'Ready for Dispatch'].map((s) => (
              <TouchableOpacity
                key={s}
                style={[styles.choiceBtn, harvestStatus === s && styles.choiceActive]}
                onPress={() => setHarvestStatus(s)}
              >
                <Text style={[styles.choiceText, harvestStatus === s && { color: '#fff' }]}>{s}</Text>
              </TouchableOpacity>
            ))}
            <TextInput style={styles.input} placeholder="Harvest notes (optional)" value={harvestNotes} onChangeText={setHarvestNotes} />
            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.btnGreen, { flex: 1 }]} onPress={handleHarvestUpdate}><Text style={styles.btnText}>Save</Text></TouchableOpacity>
              <TouchableOpacity style={styles.btnRed} onPress={() => setHarvestModal(false)}><Text style={styles.btnText}>Cancel</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delivery Schedule Modal */}
      <Modal visible={deliveryModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🚚 Schedule Pickup / Delivery</Text>
            <TextInput style={styles.input} placeholder="Mode (Farm Pickup / Direct Delivery)" value={deliveryMode} onChangeText={setDeliveryMode} />
            <TextInput style={styles.input} placeholder="Pickup Date & Time (e.g. 2026-12-17 09:00 AM)" value={pickupDatetime} onChangeText={setPickupDatetime} />
            <TextInput style={styles.input} placeholder="Delivery Partner / Vehicle (optional)" value={deliveryPartner} onChangeText={setDeliveryPartner} />
            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.btnGreen, { flex: 1 }]} onPress={handleScheduleDelivery}><Text style={styles.btnText}>Save Schedule</Text></TouchableOpacity>
              <TouchableOpacity style={styles.btnRed} onPress={() => setDeliveryModal(false)}><Text style={styles.btnText}>Cancel</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Handover OTP Modal */}
      <Modal visible={handoverModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🔑 Verify Order Handover</Text>
            <Text style={styles.meta}>Enter the 6-digit OTP shown on the buyer's phone.</Text>
            <TextInput style={styles.input} placeholder="6-digit OTP" keyboardType="number-pad" value={otpInput} onChangeText={setOtpInput} />
            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.btnGreen, { flex: 1 }]} onPress={handleVerifyHandover}><Text style={styles.btnText}>Confirm Delivery ✓</Text></TouchableOpacity>
              <TouchableOpacity style={styles.btnRed} onPress={() => setHandoverModal(false)}><Text style={styles.btnText}>Cancel</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Refund Modal */}
      <Modal visible={refundModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>↩️ Request Payment Refund</Text>
            <TextInput
              style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
              multiline
              placeholder="Explain quality deviation or delivery issue *"
              value={refundReason}
              onChangeText={setRefundReason}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.btnAmber, { flex: 1 }]} onPress={handleRequestRefund}><Text style={styles.btnText}>Submit Request</Text></TouchableOpacity>
              <TouchableOpacity style={styles.btnRed} onPress={() => setRefundModal(false)}><Text style={styles.btnText}>Cancel</Text></TouchableOpacity>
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
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '900', color: COLORS.text, flex: 1, marginRight: 8 },
  cardTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  meta: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btnGreen: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnAmber: { backgroundColor: '#d97706', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnRed: { backgroundColor: COLORS.danger, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  otpCode: {
    fontSize: 28, fontWeight: '900', letterSpacing: 6, color: COLORS.primaryDeep,
    textAlign: 'center', marginVertical: 10, backgroundColor: '#fff', paddingVertical: 10, borderRadius: 12,
  },
  qrImg: { width: 150, height: 150, alignSelf: 'center', marginTop: 6 },
  stageRow: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderColor: '#f1f5f9' },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#cbd5e1', marginTop: 4 },
  dotDone: { backgroundColor: COLORS.primary },
  stageTitle: { fontSize: 13, fontWeight: '800', color: COLORS.textSecondary },
  stageTime: { fontSize: 11, color: COLORS.textMuted },
  stageNote: { fontSize: 12, color: COLORS.textSecondary },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 10 },
  choiceBtn: { padding: 10, borderRadius: 10, backgroundColor: '#f1f5f9', marginBottom: 6 },
  choiceActive: { backgroundColor: COLORS.primary },
  choiceText: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
});
