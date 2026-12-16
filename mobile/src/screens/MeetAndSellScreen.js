import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl,
  ActivityIndicator, Alert, Linking, Modal, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

function offsetDateStr(days) {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

export default function MeetAndSellScreen({ navigation }) {
  const [meetings, setMeetings] = useState([]);
  const [reschedules, setReschedules] = useState([]);
  const [tab, setTab] = useState('meetings'); // meetings | reschedules
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Farmer Reschedule Meeting Modal
  const [reschTarget, setReschTarget] = useState(null);
  const [reschDate, setReschDate] = useState(offsetDateStr(1));
  const [reschTime, setReschTime] = useState('10:30 AM');
  const [reschReason, setReschReason] = useState('');
  const [reschBusy, setReschBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/farmer/dashboard');
      setMeetings(res.meetings || []);
      setReschedules(res.reschedules || []);
    } catch (e) {
      Alert.alert('Meet & Sell Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function respondMeeting(meetingId, action) {
    try {
      const res = await apiRequest(`/api/meeting/${meetingId}/respond`, {
        method: 'POST',
        body: { action, notes: `Seller ${action}ed via mobile Meet & Sell` },
      });
      Alert.alert('Meeting Updated', res.message || `Meeting ${action}ed.`);
      loadData();
    } catch (e) {
      Alert.alert('Action Error', e.message);
    }
  }

  async function confirmDeal(meetingId) {
    try {
      const res = await apiRequest(`/api/meeting/${meetingId}/confirm-negotiation`, {
        method: 'POST',
        body: {},
      });
      Alert.alert('🤝 Deal Confirmed!', res.message || 'Direct farm sale terms confirmed.');
      loadData();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function respondReschedule(rescheduleId, action) {
    try {
      await apiRequest(`/api/meetings/reschedule/${rescheduleId}/respond`, {
        method: 'POST',
        body: { action },
      });
      Alert.alert('Updated', `Reschedule request ${action}ed.`);
      loadData();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function submitFarmerReschedule() {
    if (!reschDate.trim() || !reschReason.trim()) {
      Alert.alert('Missing Details', 'Enter a new date (YYYY-MM-DD) and reason.');
      return;
    }
    setReschBusy(true);
    try {
      await apiRequest(`/api/meetings/${reschTarget.id}/reschedule`, {
        method: 'POST',
        body: {
          proposed_date: reschDate.trim(),
          proposed_time: reschTime.trim() || '10:30 AM',
          reason: reschReason.trim(),
        },
      });
      setReschTarget(null);
      Alert.alert('🔄 Reschedule Sent', 'Buyer has been notified of your proposed new meeting schedule.');
      loadData();
    } catch (e) {
      Alert.alert('Reschedule Error', e.message);
    } finally {
      setReschBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>🤝 Meet &amp; Sell Hub</Text>
        <Text style={styles.sub}>
          Manage direct buyer farm visits, inspect &amp; negotiate produce deals, and approve reschedules.
        </Text>

        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'meetings' && styles.tabActive]}
            onPress={() => setTab('meetings')}
          >
            <Text style={[styles.tabText, tab === 'meetings' && { color: '#fff' }]}>
              📅 Scheduled Visits ({meetings.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'reschedules' && styles.tabActive]}
            onPress={() => setTab('reschedules')}
          >
            <Text style={[styles.tabText, tab === 'reschedules' && { color: '#fff' }]}>
              🔄 Reschedule Requests ({reschedules.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />}
        >
          {tab === 'meetings' && (
            meetings.length === 0 ? (
              <Text style={styles.empty}>No direct farm meetings scheduled yet.</Text>
            ) : (
              meetings.map((m) => {
                const phone = (m.buyer_phone || '').replace(/[^0-9]/g, '');
                return (
                  <View key={m.id} style={[styles.card, SHADOW]}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{m.product_name || `Meeting #${m.id}`}</Text>
                      <StatusBadge status={m.status} />
                    </View>
                    <Text style={styles.meta}>🛒 Buyer: {m.buyer_name || 'Buyer'}</Text>
                    <Text style={styles.meta}>📅 {m.proposed_date} &bull; ⏰ {m.proposed_time}</Text>
                    <Text style={styles.meta}>📍 {m.meeting_location || 'Farm Gate'}</Text>
                    {!!m.quantity && (
                      <Text style={styles.meta}>⚖️ Qty: {m.quantity} kg &bull; Quoted: ₹{m.quoted_price || m.agreed_price || '--'}/kg</Text>
                    )}

                    <View style={styles.actions}>
                      <TouchableOpacity
                        style={styles.btnBlue}
                        onPress={() => navigation.navigate('MeetingDetail', { meetingId: m.id })}
                      >
                        <Text style={styles.btnText}>🔍 Inspect / Negotiate</Text>
                      </TouchableOpacity>
                      {m.status === 'Pending' && (
                        <>
                          <TouchableOpacity style={styles.btnGreen} onPress={() => respondMeeting(m.id, 'accept')}>
                            <Text style={styles.btnText}>✓ Accept Visit</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.btnRed} onPress={() => respondMeeting(m.id, 'reject')}>
                            <Text style={styles.btnText}>✕ Decline</Text>
                          </TouchableOpacity>
                        </>
                      )}
                      {['Pending', 'Confirmed', 'Accepted', 'Rescheduled', 'Negotiating'].includes(m.status) && (
                        <TouchableOpacity
                          style={[styles.btnBlue, { backgroundColor: '#0369a1' }]}
                          onPress={() => {
                            setReschTarget(m);
                            setReschDate(m.proposed_date || offsetDateStr(1));
                            setReschTime(m.proposed_time || '10:30 AM');
                            setReschReason('');
                          }}
                        >
                          <Text style={styles.btnText}>🔄 Reschedule</Text>
                        </TouchableOpacity>
                      )}
                      {['Confirmed', 'Accepted', 'Rescheduled', 'Negotiating'].includes(m.status) && (
                        <TouchableOpacity style={styles.btnGreen} onPress={() => confirmDeal(m.id)}>
                          <Text style={styles.btnText}>🤝 Confirm Direct Sale</Text>
                        </TouchableOpacity>
                      )}
                      {phone.length >= 10 && (
                        <TouchableOpacity style={styles.btnBlue} onPress={() => Linking.openURL(`tel:${phone}`)}>
                          <Text style={styles.btnText}>📞 Call Buyer</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })
            )
          )}

          {tab === 'reschedules' && (
            reschedules.length === 0 ? (
              <Text style={styles.empty}>No buyer reschedule requests right now.</Text>
            ) : (
              reschedules.map((r) => (
                <View key={r.id} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{r.product_name || `Meeting #${r.meeting_id}`}</Text>
                    <StatusBadge status={r.status} />
                  </View>
                  <Text style={styles.meta}>New Schedule: 📅 {r.proposed_date} at ⏰ {r.proposed_time}</Text>
                  <Text style={styles.meta}>Reason: {r.reason}</Text>
                  {r.status === 'Pending' && (
                    <View style={styles.actions}>
                      <TouchableOpacity style={styles.btnGreen} onPress={() => respondReschedule(r.id, 'accept')}>
                        <Text style={styles.btnText}>✓ Approve Reschedule</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.btnRed} onPress={() => respondReschedule(r.id, 'reject')}>
                        <Text style={styles.btnText}>✕ Reject</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ))
            )
          )}
        </ScrollView>
      )}

      {/* Farmer Reschedule Meeting Modal */}
      <Modal visible={Boolean(reschTarget)} transparent animationType="slide" onRequestClose={() => setReschTarget(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🔄 Reschedule Buyer Meeting</Text>
            <Text style={styles.meta}>
              {reschTarget?.product_name} • Current: {reschTarget?.proposed_date} ({reschTarget?.proposed_time})
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
              {[
                { l: 'Tomorrow', d: offsetDateStr(1) },
                { l: '+2 Days', d: offsetDateStr(2) },
                { l: '+3 Days', d: offsetDateStr(3) },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.l}
                  style={[styles.chip, reschDate === opt.d && styles.chipActive]}
                  onPress={() => setReschDate(opt.d)}
                >
                  <Text style={[styles.chipText, reschDate === opt.d && { color: '#fff' }]}>{opt.l}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.input} placeholder="New Date (YYYY-MM-DD) *" value={reschDate} onChangeText={setReschDate} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 6 }}>
              {['09:00 AM', '10:30 AM', '02:00 PM', '04:30 PM', '06:00 PM'].map((slot) => (
                <TouchableOpacity
                  key={slot}
                  style={[styles.chip, reschTime === slot && styles.chipActive]}
                  onPress={() => setReschTime(slot)}
                >
                  <Text style={[styles.chipText, reschTime === slot && { color: '#fff' }]}>{slot}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput style={styles.input} placeholder="New Time (e.g. 10:30 AM)" value={reschTime} onChangeText={setReschTime} />
            <TextInput
              style={[styles.input, { height: 68, textAlignVertical: 'top' }]}
              multiline
              placeholder="Reason for rescheduling (e.g. Harvest timing change) *"
              value={reschReason}
              onChangeText={setReschReason}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <TouchableOpacity
                style={[styles.btnGreen, { flex: 1, paddingVertical: 11, alignItems: 'center' }, reschBusy && { opacity: 0.7 }]}
                onPress={submitFarmerReschedule}
                disabled={reschBusy}
              >
                <Text style={styles.btnText}>{reschBusy ? 'Sending...' : 'Send Reschedule'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnRed, { paddingVertical: 11 }]} onPress={() => setReschTarget(null)}>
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
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2, marginBottom: 12 },
  tabs: { flexDirection: 'row', gap: 8 },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: '#f1f5f9', alignItems: 'center' },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cardTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, flex: 1, marginRight: 8 },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btnGreen: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  btnRed: { backgroundColor: COLORS.danger, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 4 },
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
});
