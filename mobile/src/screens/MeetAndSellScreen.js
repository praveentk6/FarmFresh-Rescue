import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl,
  ActivityIndicator, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function MeetAndSellScreen({ navigation }) {
  const [meetings, setMeetings] = useState([]);
  const [reschedules, setReschedules] = useState([]);
  const [tab, setTab] = useState('meetings'); // meetings | reschedules
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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
});
