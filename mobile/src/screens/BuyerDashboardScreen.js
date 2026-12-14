import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl,
  ActivityIndicator, Modal, TextInput, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function BuyerDashboardScreen() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('orders'); // orders | meetings | notifications
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Reschedule Modal
  const [reschMeeting, setReschMeeting] = useState(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('10:00 AM');
  const [reason, setReason] = useState('');

  // Review Modal (Strictly for Delivered / Completed Orders)
  const [reviewOrder, setReviewOrder] = useState(null);
  const [rating, setRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/buyer/dashboard');
      setData(res);
    } catch (e) {
      Alert.alert('Load Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function confirmMeeting(meetingId) {
    try {
      await apiRequest(`/api/meetings/${meetingId}/confirm`, { method: 'POST', body: {} });
      Alert.alert('Confirmed', 'Meeting schedule confirmed!');
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function cancelMeeting(meetingId) {
    try {
      await apiRequest(`/api/meetings/${meetingId}/cancel`, { method: 'POST', body: {} });
      Alert.alert('Cancelled', 'Meeting cancelled.');
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function submitReschedule() {
    if (!newDate.trim() || !reason.trim()) {
      Alert.alert('Missing Fields', 'Please enter a new date (YYYY-MM-DD) and reason.');
      return;
    }
    try {
      await apiRequest(`/api/meetings/${reschMeeting.id}/reschedule`, {
        method: 'POST',
        body: { proposed_date: newDate.trim(), proposed_time: newTime.trim(), reason: reason.trim() },
      });
      setReschMeeting(null);
      Alert.alert('Request Sent', 'Reschedule request sent to the seller!');
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function submitOrderReview() {
    if (!revComment.trim()) {
      Alert.alert('Feedback Required', 'Please share your experience with the produce and seller.');
      return;
    }
    try {
      await apiRequest('/api/reviews/submit', {
        method: 'POST',
        body: {
          order_id: reviewOrder.id,
          farmer_id: reviewOrder.farmer_id,
          rating,
          review_title: revTitle.trim() || `${rating}★ Delivered Produce`,
          comment: revComment.trim(),
          quality_rating: rating,
          communication_rating: rating,
          delivery_rating: rating,
        },
      });
      setReviewOrder(null);
      setRevTitle('');
      setRevComment('');
      Alert.alert('⭐ Review Submitted!', 'Thank you for rating the seller.');
      loadDashboard();
    } catch (e) {
      Alert.alert('Review Error', e.message);
    }
  }

  const stats = data?.stats || {};
  const orders = data?.orders || [];
  const meetings = data?.meetings || [];
  const notifications = data?.notifications || [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>🛒 Buyer Dashboard</Text>
        <View style={styles.kpiRow}>
          <View style={styles.kpi}><Text style={styles.kpiVal}>{stats.total_orders ?? 0}</Text><Text style={styles.kpiLbl}>Orders</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.primary }]}>{stats.delivered_orders ?? 0}</Text><Text style={styles.kpiLbl}>Delivered</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.buyerBlue }]}>{stats.meetings_count ?? 0}</Text><Text style={styles.kpiLbl}>Meetings</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.warning }]}>{stats.reviews_count ?? 0}</Text><Text style={styles.kpiLbl}>Reviews</Text></View>
        </View>

        <View style={styles.tabs}>
          {[
            { key: 'orders', label: `📦 Orders (${orders.length})` },
            { key: 'meetings', label: `📅 Meetings (${meetings.length})` },
            { key: 'notifications', label: `🔔 Alerts (${notifications.length})` },
          ].map((t) => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabBtn, tab === t.key && styles.tabBtnActive]}
              onPress={() => setTab(t.key)}
            >
              <Text style={[styles.tabText, tab === t.key && { color: '#fff' }]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.buyerBlue} /></View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadDashboard(); }} />}
        >
          {tab === 'orders' && (
            orders.length === 0 ? <Text style={styles.empty}>No orders yet. Explore Urgent Rescue to place your first order!</Text> :
            orders.map((o) => (
              <View key={o.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>#{o.id} • {o.crop_name}</Text>
                  <StatusBadge status={o.status} />
                </View>
                <Text style={styles.meta}>
                  Qty: {o.requested_quantity} {o.unit} &bull; Total: ₹{Number(o.total_price || 0).toFixed(0)} &bull; {o.payment_status || 'Unpaid'}
                </Text>
                <Text style={styles.meta}>Farmer: {o.farmer_name} ({o.district})</Text>

                {(o.status === 'Delivered' || o.status === 'Completed') && (
                  <TouchableOpacity
                    style={styles.reviewBtn}
                    onPress={() => { setReviewOrder(o); setRating(5); }}
                  >
                    <Text style={styles.reviewBtnText}>⭐ Write a Review</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))
          )}

          {tab === 'meetings' && (
            meetings.length === 0 ? <Text style={styles.empty}>No farm meetings scheduled yet.</Text> :
            meetings.map((m) => (
              <View key={m.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{m.product_name}</Text>
                  <StatusBadge status={m.status} />
                </View>
                <Text style={styles.meta}>Seller: {m.farmer_name}</Text>
                <Text style={styles.meta}>📅 {m.proposed_date} &bull; ⏰ {m.proposed_time}</Text>
                <Text style={styles.meta}>📍 {m.meeting_location}</Text>

                <View style={styles.actionRow}>
                  {['Pending', 'Rescheduled'].includes(m.status) && (
                    <TouchableOpacity style={styles.btnGreen} onPress={() => confirmMeeting(m.id)}>
                      <Text style={styles.btnText}>✓ Confirm</Text>
                    </TouchableOpacity>
                  )}
                  {['Pending', 'Confirmed', 'Rescheduled'].includes(m.status) && (
                    <TouchableOpacity
                      style={styles.btnBlue}
                      onPress={() => { setReschMeeting(m); setNewDate(m.proposed_date || ''); setNewTime(m.proposed_time || '10:00 AM'); setReason(''); }}
                    >
                      <Text style={styles.btnText}>🔄 Reschedule</Text>
                    </TouchableOpacity>
                  )}
                  {['Pending', 'Confirmed', 'Rescheduled', 'Reschedule Requested'].includes(m.status) && (
                    <TouchableOpacity style={styles.btnRed} onPress={() => cancelMeeting(m.id)}>
                      <Text style={styles.btnText}>✕ Cancel</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))
          )}

          {tab === 'notifications' && (
            notifications.length === 0 ? <Text style={styles.empty}>No notifications yet.</Text> :
            notifications.map((n) => (
              <View key={n.id} style={[styles.card, SHADOW]}>
                <Text style={styles.cardTitle}>{n.title}</Text>
                <Text style={[styles.meta, { marginTop: 4 }]}>{n.message}</Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* Reschedule Meeting Modal */}
      <Modal visible={Boolean(reschMeeting)} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🔄 Reschedule Meeting</Text>
            <Text style={styles.meta}>Current: {reschMeeting?.proposed_date} • {reschMeeting?.proposed_time}</Text>
            <TextInput style={styles.input} placeholder="New Date (YYYY-MM-DD)" value={newDate} onChangeText={setNewDate} />
            <TextInput style={styles.input} placeholder="New Time (e.g. 11:30 AM)" value={newTime} onChangeText={setNewTime} />
            <TextInput style={[styles.input, { height: 70 }]} multiline placeholder="Reason for rescheduling *" value={reason} onChangeText={setReason} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={[styles.btnBlue, { flex: 1, paddingVertical: 12 }]} onPress={submitReschedule}>
                <Text style={styles.btnText}>Submit Request</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnRed, { paddingVertical: 12 }]} onPress={() => setReschMeeting(null)}>
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Write a Review Modal */}
      <Modal visible={Boolean(reviewOrder)} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>⭐ Rate Delivered Order</Text>
            <Text style={styles.meta}>{reviewOrder?.crop_name} • {reviewOrder?.farmer_name}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginVertical: 12, justifyContent: 'center' }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity key={star} onPress={() => setRating(star)}>
                  <Text style={{ fontSize: 30, color: star <= rating ? '#f59e0b' : '#cbd5e1' }}>★</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.input} placeholder="Review Title" value={revTitle} onChangeText={setRevTitle} />
            <TextInput style={[styles.input, { height: 80 }]} multiline placeholder="Share your feedback *" value={revComment} onChangeText={setRevComment} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={[styles.reviewBtn, { flex: 1, marginTop: 0 }]} onPress={submitOrderReview}>
                <Text style={styles.reviewBtnText}>Submit Review ⭐</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnRed, { paddingVertical: 12 }]} onPress={() => setReviewOrder(null)}>
                <Text style={styles.btnText}>Close</Text>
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
  title: { fontSize: 20, fontWeight: '900', color: COLORS.text, marginBottom: 12 },
  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  kpi: { flex: 1, backgroundColor: '#f8fafc', borderRadius: 10, padding: 8, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  kpiVal: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  kpiLbl: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  tabs: { flexDirection: 'row', gap: 6 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f1f5f9', alignItems: 'center' },
  tabBtnActive: { backgroundColor: COLORS.buyerBlue },
  tabText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, flex: 1, marginRight: 8 },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  btnGreen: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  btnRed: { backgroundColor: COLORS.danger, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  reviewBtn: { backgroundColor: '#f59e0b', paddingVertical: 10, borderRadius: 10, alignItems: 'center', marginTop: 10 },
  reviewBtnText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 6 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 10, marginBottom: 4,
  },
});
