import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl,
  ActivityIndicator, Modal, TextInput, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

function offsetDateStr(days) {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

export default function BuyerRescheduleScreen({ navigation }) {
  const { user } = useAuth();
  const isFarmer = user?.role === 'farmer';

  const [meetings, setMeetings] = useState([]);
  const [reschedules, setReschedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Reschedule Modal state
  const [reschMeeting, setReschMeeting] = useState(null);
  const [newDate, setNewDate] = useState(offsetDateStr(1));
  const [newTime, setNewTime] = useState('10:30 AM');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const endpoint = isFarmer ? '/api/mobile/farmer/dashboard' : '/api/mobile/buyer/dashboard';
      const res = await apiRequest(endpoint);
      setMeetings(res.meetings || []);
      setReschedules(res.reschedules || []);
    } catch (e) {
      Alert.alert('Load Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isFarmer]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openReschedule(m) {
    setReschMeeting(m);
    setNewDate(m.proposed_date || offsetDateStr(1));
    setNewTime(m.proposed_time || '10:30 AM');
    setReason('');
  }

  async function handleSubmitReschedule() {
    if (!newDate.trim() || !reason.trim()) {
      Alert.alert('Missing Details', 'Please choose a new date (YYYY-MM-DD) and enter a reason.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest(`/api/meetings/${reschMeeting.id}/reschedule`, {
        method: 'POST',
        body: {
          proposed_date: newDate.trim(),
          proposed_time: newTime.trim() || '10:30 AM',
          reason: reason.trim(),
        },
      });
      setReschMeeting(null);
      Alert.alert(
        '🔄 Reschedule Sent!',
        isFarmer
          ? 'Your new schedule proposal has been sent to the buyer for approval.'
          : 'Your reschedule request has been sent to the farmer for approval.'
      );
      loadData();
    } catch (e) {
      Alert.alert('Reschedule Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirm(meetingId) {
    try {
      if (isFarmer) {
        await apiRequest(`/api/meeting/${meetingId}/respond`, {
          method: 'POST',
          body: { action: 'accept', notes: 'Accepted by farmer on mobile' },
        });
      } else {
        await apiRequest(`/api/meetings/${meetingId}/confirm`, { method: 'POST', body: {} });
      }
      Alert.alert('✓ Confirmed', 'Meeting schedule confirmed!');
      loadData();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleCancel(meetingId) {
    Alert.alert('Cancel Meeting?', 'Are you sure you want to cancel this farm meeting?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/meetings/${meetingId}/cancel`, { method: 'POST', body: {} });
            Alert.alert('Cancelled', 'Meeting cancelled.');
            loadData();
          } catch (e) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  }

  async function handleRespondReschedule(rescheduleId, action) {
    try {
      const res = await apiRequest(`/api/meetings/reschedule/${rescheduleId}/respond`, {
        method: 'POST',
        body: { action },
      });
      Alert.alert(
        action === 'accept' ? '✓ Reschedule Approved' : '✕ Reschedule Rejected',
        res.message || `Reschedule request ${action}ed.`
      );
      loadData();
    } catch (e) {
      Alert.alert('Response Error', e.message);
    }
  }

  const eligibleMeetings = meetings.filter((m) =>
    ['Pending', 'Confirmed', 'Accepted', 'Rescheduled', 'Reschedule Requested', 'Negotiating'].includes(m.status)
  );
  const pendingReqCount = reschedules.filter((r) => r.status === 'Pending').length;
  const acceptedReqCount = reschedules.filter((r) => ['Accepted', 'Approved', 'Rescheduled'].includes(r.status)).length;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />}
      >
        {/* Header Banner */}
        <View style={[styles.banner, isFarmer && { backgroundColor: COLORS.primaryDeep }]}>
          <View style={styles.rowBetween}>
            <Text style={styles.bannerTag}>
              🔄 {isFarmer ? 'FARMER' : 'BUYER'} MEETING RESCHEDULE MODULE
            </Text>
            <TouchableOpacity
              style={styles.bannerNewBtn}
              onPress={() => navigation.navigate('MeetFarmers')}
            >
              <Text style={styles.bannerNewBtnText}>🤝 + Direct Meet</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.bannerTitle}>Direct Meetings &amp; Rescheduling</Text>
          <Text style={styles.bannerSub}>
            Propose a new date &amp; time on any scheduled meeting or accept/reject incoming reschedule requests in real time.
          </Text>
        </View>

        {/* KPI Strip */}
        <View style={styles.kpiRow}>
          <View style={[styles.kpi, SHADOW]}>
            <Text style={styles.kpiVal}>{eligibleMeetings.length}</Text>
            <Text style={styles.kpiLbl}>Active Visits</Text>
          </View>
          <View style={[styles.kpi, SHADOW]}>
            <Text style={[styles.kpiVal, { color: '#d97706' }]}>{pendingReqCount}</Text>
            <Text style={styles.kpiLbl}>Pending</Text>
          </View>
          <View style={[styles.kpi, SHADOW]}>
            <Text style={[styles.kpiVal, { color: COLORS.primary }]}>{acceptedReqCount}</Text>
            <Text style={styles.kpiLbl}>Approved</Text>
          </View>
          <View style={[styles.kpi, SHADOW]}>
            <Text style={[styles.kpiVal, { color: COLORS.buyerBlue }]}>{reschedules.length}</Text>
            <Text style={styles.kpiLbl}>History</Text>
          </View>
        </View>

        {loading ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={isFarmer ? COLORS.primary : COLORS.buyerBlue} />
          </View>
        ) : (
          <>
            {/* Section 1: Active Meetings Eligible to Reschedule */}
            <Text style={styles.sectionTitle}>📅 Active Direct Meetings ({eligibleMeetings.length})</Text>
            {eligibleMeetings.length === 0 ? (
              <View style={[styles.card, SHADOW, { alignItems: 'center', paddingVertical: 22 }]}>
                <Text style={{ fontSize: 32, marginBottom: 6 }}>🤝</Text>
                <Text style={{ fontWeight: '800', color: COLORS.text, fontSize: 14 }}>No Scheduled Meetings Yet</Text>
                <Text style={[styles.meta, { textAlign: 'center', marginTop: 4 }]}>
                  Schedule a direct farm visit on any product first, then confirm, inspect, or reschedule anytime here.
                </Text>
                <TouchableOpacity
                  style={[styles.btnGreen, { marginTop: 12, paddingHorizontal: 18, paddingVertical: 10 }]}
                  onPress={() => navigation.navigate('MeetFarmers')}
                >
                  <Text style={styles.btnText}>🤝 Schedule a Direct Meeting</Text>
                </TouchableOpacity>
              </View>
            ) : (
              eligibleMeetings.map((m) => (
                <View key={m.id} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{m.product_name || `Meeting #${m.id}`}</Text>
                    <StatusBadge status={m.status} />
                  </View>
                  <Text style={styles.meta}>
                    {isFarmer ? `🛒 Buyer: ${m.buyer_name || 'Buyer'}` : `👨‍🌾 Farmer: ${m.farmer_name || 'Farmer'}`}
                  </Text>
                  <Text style={[styles.meta, { fontWeight: '700', color: COLORS.text }]}>
                    📅 {m.proposed_date} &bull; ⏰ {m.proposed_time}
                  </Text>
                  <Text style={styles.meta}>📍 {m.meeting_location || 'Farm Gate'}</Text>

                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.btnBlue, { flex: 1 }]}
                      onPress={() => openReschedule(m)}
                    >
                      <Text style={styles.btnText}>🔄 Reschedule</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.btnDark}
                      onPress={() => navigation.navigate('MeetingDetail', { meetingId: m.id })}
                    >
                      <Text style={styles.btnText}>🔍 Details</Text>
                    </TouchableOpacity>
                    {['Pending', 'Rescheduled'].includes(m.status) && (
                      <TouchableOpacity style={styles.btnGreen} onPress={() => handleConfirm(m.id)}>
                        <Text style={styles.btnText}>✓</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity style={styles.btnRed} onPress={() => handleCancel(m.id)}>
                      <Text style={styles.btnText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}

            {/* Section 2: Reschedule Requests & History */}
            <Text style={[styles.sectionTitle, { marginTop: 12 }]}>📜 Reschedule Requests &amp; History ({reschedules.length})</Text>
            {reschedules.length === 0 ? (
              <View style={[styles.card, SHADOW]}>
                <Text style={styles.meta}>No reschedule requests yet. Tap "🔄 Reschedule" on any meeting above to propose a new slot.</Text>
              </View>
            ) : (
              reschedules.map((rs) => {
                const requestedByOther = isFarmer
                  ? rs.requested_by === 'buyer'
                  : rs.requested_by === 'farmer';
                const canRespond = rs.status === 'Pending' && requestedByOther;
                return (
                  <View key={rs.id} style={[styles.card, SHADOW]}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{rs.product_name || `Meeting #${rs.meeting_id}`}</Text>
                      <StatusBadge status={rs.status} />
                    </View>
                    <Text style={[styles.meta, { fontWeight: '700', color: COLORS.textSecondary }]}>
                      Requested by: {rs.requested_by === 'farmer' ? '👨‍🌾 Farmer' : '🛒 Buyer'}
                    </Text>
                    {!!rs.original_date && (
                      <Text style={styles.meta}>Original: {rs.original_date} • {rs.original_time}</Text>
                    )}
                    <Text style={[styles.meta, { color: '#0369a1', fontWeight: '800' }]}>
                      Proposed: 📅 {rs.proposed_date} at ⏰ {rs.proposed_time}
                    </Text>
                    <Text style={styles.meta}>📝 Reason: {rs.reason}</Text>
                    {!!rs.created_at && (
                      <Text style={[styles.meta, { fontSize: 10, color: COLORS.textMuted }]}>
                        Requested on {String(rs.created_at).slice(0, 16)}
                      </Text>
                    )}
                    {canRespond && (
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={[styles.btnGreen, { flex: 1 }]}
                          onPress={() => handleRespondReschedule(rs.id, 'accept')}
                        >
                          <Text style={styles.btnText}>✓ Accept New Time</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.btnRed}
                          onPress={() => handleRespondReschedule(rs.id, 'reject')}
                        >
                          <Text style={styles.btnText}>✕ Reject</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* Reschedule Modal */}
      <Modal visible={Boolean(reschMeeting)} transparent animationType="slide" onRequestClose={() => setReschMeeting(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🔄 Reschedule Farm Meeting</Text>
            <Text style={styles.meta}>
              {reschMeeting?.product_name} • Current: {reschMeeting?.proposed_date} ({reschMeeting?.proposed_time})
            </Text>

            <Text style={styles.fieldLbl}>Quick Date:</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
              {[
                { lbl: 'Tomorrow', d: offsetDateStr(1) },
                { lbl: '+2 Days', d: offsetDateStr(2) },
                { lbl: '+3 Days', d: offsetDateStr(3) },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.lbl}
                  style={[styles.chip, newDate === opt.d && styles.chipActive]}
                  onPress={() => setNewDate(opt.d)}
                >
                  <Text style={[styles.chipText, newDate === opt.d && { color: '#fff' }]}>{opt.lbl}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.input} placeholder="New Date (YYYY-MM-DD) *" value={newDate} onChangeText={setNewDate} />

            <Text style={styles.fieldLbl}>Time Slot:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }} contentContainerStyle={{ gap: 6 }}>
              {['09:00 AM', '10:30 AM', '02:00 PM', '04:30 PM', '06:00 PM'].map((slot) => (
                <TouchableOpacity
                  key={slot}
                  style={[styles.chip, newTime === slot && styles.chipActive]}
                  onPress={() => setNewTime(slot)}
                >
                  <Text style={[styles.chipText, newTime === slot && { color: '#fff' }]}>{slot}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput style={styles.input} placeholder="New Time (e.g. 10:30 AM) *" value={newTime} onChangeText={setNewTime} />

            <Text style={styles.fieldLbl}>Quick Reason:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }} contentContainerStyle={{ gap: 6 }}>
              {(isFarmer
                ? ['Harvest timing shifted', 'Sorting produce lot', 'Farm-gate weather delay', 'Prefer evening inspection']
                : ['Transport delay', 'Traffic on route', 'Prefer morning pickup', 'Need extra crates']
              ).map((r) => (
                <TouchableOpacity key={r} style={styles.chip} onPress={() => setReason(r)}>
                  <Text style={styles.chipText}>{r}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput
              style={[styles.input, { height: 70, textAlignVertical: 'top' }]}
              multiline
              placeholder="Reason for rescheduling *"
              value={reason}
              onChangeText={setReason}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.btnBlue, { flex: 1, paddingVertical: 12 }, submitting && { opacity: 0.7 }]}
                onPress={handleSubmitReschedule}
                disabled={submitting}
              >
                <Text style={styles.btnText}>{submitting ? 'Sending...' : '🔄 Send Reschedule Request'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnRed, { paddingVertical: 12 }]}
                onPress={() => setReschMeeting(null)}
              >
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
  banner: {
    backgroundColor: '#0369a1',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  bannerTag: { fontSize: 10, fontWeight: '900', color: '#bae6fd', letterSpacing: 0.7 },
  bannerNewBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  bannerNewBtnText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  bannerTitle: { fontSize: 20, fontWeight: '900', color: '#fff', marginTop: 6 },
  bannerSub: { fontSize: 12, color: '#e0f2fe', marginTop: 4, lineHeight: 17 },
  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  kpi: {
    flex: 1, backgroundColor: '#fff', borderRadius: 12, paddingVertical: 10, alignItems: 'center',
    borderWidth: 1, borderColor: COLORS.border,
  },
  kpiVal: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  kpiLbl: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted, marginTop: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '900', color: COLORS.text, flex: 1 },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnDark: { backgroundColor: '#0f172a', paddingHorizontal: 11, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnGreen: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnRed: { backgroundColor: COLORS.danger, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 4 },
  fieldLbl: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary, marginTop: 10 },
  chip: {
    backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
  },
  chipActive: { backgroundColor: COLORS.buyerBlue, borderColor: COLORS.buyerBlue },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, marginTop: 8,
  },
});
