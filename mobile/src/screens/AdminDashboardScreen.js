import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl,
  ActivityIndicator, Modal, TextInput, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function AdminDashboardScreen({ route }) {
  const initialTab = route?.params?.initialTab || 'verifications';
  const [data, setData] = useState(null);
  const [tab, setTab] = useState(initialTab); // verifications | users | orders | reviews | broadcast | logs
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [verifFilter, setVerifFilter] = useState('All');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');

  // Reject Verification Modal
  const [rejectItem, setRejectItem] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  // SMTP Broadcast Studio state
  const [bcAudience, setBcAudience] = useState('both'); // both | buyers | farmers | single
  const [bcTheme, setBcTheme] = useState('auto'); // auto | buyer | seller
  const [bcSingleEmail, setBcSingleEmail] = useState('');
  const [bcSubject, setBcSubject] = useState('');
  const [bcHeadline, setBcHeadline] = useState('');
  const [bcMessage, setBcMessage] = useState('');
  const [bcSending, setBcSending] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/admin/dashboard');
      setData(res);
    } catch (e) {
      Alert.alert('Admin Load Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (route?.params?.initialTab) {
      setTab(route.params.initialTab);
    }
  }, [route?.params?.initialTab]);

  async function handleReviewVerification(verificationId, action, reason = '') {
    try {
      await apiRequest(`/api/mobile/admin/verifications/${verificationId}/review`, {
        method: 'POST',
        body: { action, rejection_reason: reason },
      });
      setRejectItem(null);
      setRejectReason('');
      Alert.alert(
        action === 'approve' ? '✅ Seller Verified' : '❌ Verification Rejected',
        action === 'approve'
          ? 'Verified Seller badge is now active on their profile and listings.'
          : 'Seller has been notified with the rejection reason.'
      );
      loadDashboard();
    } catch (e) {
      Alert.alert('Action Failed', e.message);
    }
  }

  async function handleToggleUser(u) {
    try {
      const res = await apiRequest(`/api/mobile/admin/users/${u.id}/toggle-active`, {
        method: 'POST',
        body: {},
      });
      Alert.alert('Updated', res.message || 'User status updated');
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleOrderStatus(orderId, status) {
    try {
      await apiRequest(`/api/order/${orderId}/status`, {
        method: 'POST',
        body: { status, note: `Updated by Admin via mobile app` },
      });
      Alert.alert('Order Updated', `Order #${orderId} marked as ${status}.`);
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  function confirmDeleteReview(rev) {
    Alert.alert(
      'Delete Review?',
      `Remove review #${rev.id} by ${rev.buyer_name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(`/api/mobile/admin/reviews/${rev.id}`, { method: 'DELETE' });
              Alert.alert('Deleted', 'Review removed.');
              loadDashboard();
            } catch (e) {
              Alert.alert('Error', e.message);
            }
          },
        },
      ]
    );
  }

  async function handleSendBroadcast() {
    if (!bcSubject.trim() || !bcMessage.trim()) {
      Alert.alert('Missing Fields', 'Enter both Email Subject and Message.');
      return;
    }
    if (bcAudience === 'single' && !bcSingleEmail.includes('@')) {
      Alert.alert('Invalid Email', 'Enter a valid single recipient email address.');
      return;
    }
    setBcSending(true);
    try {
      const res = await apiRequest('/api/mobile/admin/broadcast', {
        method: 'POST',
        body: {
          target_audience: bcAudience,
          email_theme: bcTheme,
          single_email: bcSingleEmail.trim(),
          subject: bcSubject.trim(),
          headline: bcHeadline.trim() || bcSubject.trim(),
          plain_message: bcMessage.trim(),
        },
      });
      Alert.alert('📧 Broadcast Dispatched!', res.message || `Sent to ${res.sent_count || 0} recipient(s).`);
      setBcSubject('');
      setBcHeadline('');
      setBcMessage('');
    } catch (e) {
      Alert.alert('Broadcast Error', e.message);
    } finally {
      setBcSending(false);
    }
  }

  const stats = data?.stats || {};
  const verifications = (data?.verifications || []).filter((v) =>
    verifFilter === 'All' ? true : v.status === verifFilter
  );
  const users = (data?.users || []).filter((u) => {
    if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
    if (!userSearch.trim()) return true;
    const q = userSearch.trim().toLowerCase();
    return (
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.district || '').toLowerCase().includes(q)
    );
  });
  const orders = data?.orders || [];
  const reviews = data?.reviews || [];
  const logs = data?.activity_logs || [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.title}>🛡️ Admin Command Center</Text>
            <Text style={styles.sub}>
              FarmFresh Rescue Governance &bull; Razorpay: {(stats.razorpay_mode || 'TEST').toUpperCase()}
            </Text>
          </View>
          <View style={styles.pendingPill}>
            <Text style={styles.pendingPillText}>{stats.pending_verifications ?? 0} Pending</Text>
          </View>
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpi}>
            <Text style={styles.kpiVal}>{stats.total_users ?? 0}</Text>
            <Text style={styles.kpiLbl}>Users</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={[styles.kpiVal, { color: COLORS.primary }]}>{stats.active_listings ?? 0}</Text>
            <Text style={styles.kpiLbl}>Active Lots</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={[styles.kpiVal, { color: COLORS.buyerBlue }]}>{stats.total_orders ?? 0}</Text>
            <Text style={styles.kpiLbl}>Orders</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={[styles.kpiVal, { color: COLORS.warning }]}>₹{Number(stats.total_revenue || 0).toFixed(0)}</Text>
            <Text style={styles.kpiLbl}>GMV</Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {[
            { key: 'verifications', label: `🛡️ Verify (${(data?.verifications || []).length})` },
            { key: 'users', label: `👥 Users (${(data?.users || []).length})` },
            { key: 'orders', label: `📦 Orders (${orders.length})` },
            { key: 'reviews', label: `⭐ Reviews (${reviews.length})` },
            { key: 'broadcast', label: '📧 SMTP Studio' },
            { key: 'logs', label: `📜 Logs (${logs.length})` },
          ].map((t) => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabBtn, tab === t.key && styles.tabBtnActive]}
              onPress={() => setTab(t.key)}
            >
              <Text style={[styles.tabText, tab === t.key && { color: '#fff' }]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0f172a" />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadDashboard(); }} />}
        >
          {/* TAB 1: SELLER VERIFICATIONS */}
          {tab === 'verifications' && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 6 }}>
                {['All', 'Pending Verification', 'Verified', 'Rejected'].map((st) => (
                  <TouchableOpacity
                    key={st}
                    style={[styles.filterChip, verifFilter === st && styles.filterChipActive]}
                    onPress={() => setVerifFilter(st)}
                  >
                    <Text style={[styles.filterText, verifFilter === st && { color: '#fff' }]}>{st}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {verifications.length === 0 ? (
                <Text style={styles.empty}>No seller verification requests in this filter.</Text>
              ) : (
                verifications.map((v) => (
                  <View key={v.id} style={[styles.card, SHADOW]}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{v.farm_name || v.seller_name}</Text>
                      <StatusBadge status={v.status} />
                    </View>
                    <Text style={styles.meta}>👨‍🌾 {v.seller_name} &bull; 📞 {v.mobile_number}</Text>
                    {!!v.email && <Text style={styles.meta}>✉️ {v.email}</Text>}
                    <Text style={styles.meta}>📍 {v.farm_address || v.farm_location} ({v.district})</Text>
                    <Text style={styles.meta}>
                      🪪 {v.document_type}{v.document_number ? ` • ${v.document_number}` : ''}
                    </Text>
                    {!!v.rejection_reason && (
                      <Text style={[styles.meta, { color: COLORS.danger, fontWeight: '700' }]}>
                        Reason: {v.rejection_reason}
                      </Text>
                    )}

                    <View style={styles.actionRow}>
                      {!!v.document_url && (
                        <TouchableOpacity
                          style={styles.btnBlue}
                          onPress={() => Linking.openURL(v.document_url)}
                        >
                          <Text style={styles.btnText}>📄 View Proof</Text>
                        </TouchableOpacity>
                      )}
                      {v.status !== 'Verified' && (
                        <TouchableOpacity
                          style={styles.btnGreen}
                          onPress={() => handleReviewVerification(v.id, 'approve')}
                        >
                          <Text style={styles.btnText}>✓ Approve</Text>
                        </TouchableOpacity>
                      )}
                      {v.status !== 'Rejected' && (
                        <TouchableOpacity
                          style={styles.btnRed}
                          onPress={() => { setRejectItem(v); setRejectReason(''); }}
                        >
                          <Text style={styles.btnText}>✕ Reject</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                ))
              )}
            </>
          )}

          {/* TAB 2: USERS */}
          {tab === 'users' && (
            <>
              <TextInput
                style={styles.searchInput}
                placeholder="Search farmers or buyers by name, email, district..."
                value={userSearch}
                onChangeText={setUserSearch}
              />
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                {[
                  { k: 'all', l: 'All' },
                  { k: 'farmer', l: `👨‍🌾 Farmers (${stats.farmers_count ?? 0})` },
                  { k: 'buyer', l: `🛒 Buyers (${stats.buyers_count ?? 0})` },
                ].map((f) => (
                  <TouchableOpacity
                    key={f.k}
                    style={[styles.filterChip, userRoleFilter === f.k && styles.filterChipActive]}
                    onPress={() => setUserRoleFilter(f.k)}
                  >
                    <Text style={[styles.filterText, userRoleFilter === f.k && { color: '#fff' }]}>{f.l}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {users.map((u) => (
                <View key={u.id} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>
                      {u.role === 'farmer' ? '👨‍🌾' : '🛒'} {u.name}{' '}
                      {u.is_verified_seller ? '✓' : ''}
                    </Text>
                    <StatusBadge status={u.is_active === 1 ? 'Confirmed' : 'Rejected'} />
                  </View>
                  <Text style={styles.meta}>{u.email} &bull; {u.phone || 'No phone'}</Text>
                  <Text style={styles.meta}>
                    Role: {u.role.toUpperCase()} &bull; {u.district || 'Tamil Nadu'}
                    {u.role === 'farmer' ? ` • ${u.verification_status || 'Not Verified'}` : ''}
                  </Text>
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={u.is_active === 1 ? styles.btnRed : styles.btnGreen}
                      onPress={() => handleToggleUser(u)}
                    >
                      <Text style={styles.btnText}>
                        {u.is_active === 1 ? 'Suspend Account' : 'Activate Account'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </>
          )}

          {/* TAB 3: ORDERS */}
          {tab === 'orders' && (
            orders.length === 0 ? <Text style={styles.empty}>No orders recorded yet.</Text> :
            orders.map((o) => (
              <View key={o.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>#{o.id} • {o.crop_name}</Text>
                  <StatusBadge status={o.status} />
                </View>
                <Text style={styles.meta}>Buyer: {o.buyer_name} ({o.buyer_phone})</Text>
                <Text style={styles.meta}>Farmer: {o.farmer_name} ({o.district})</Text>
                <Text style={styles.meta}>
                  Qty: {o.requested_quantity} {o.unit} &bull; ₹{Number(o.total_price || 0).toFixed(0)} &bull; {o.payment_status || 'Pending'}
                </Text>
                <View style={styles.actionRow}>
                  {o.status !== 'Confirmed' && o.status !== 'Delivered' && (
                    <TouchableOpacity style={styles.btnBlue} onPress={() => handleOrderStatus(o.id, 'Confirmed')}>
                      <Text style={styles.btnText}>Confirm</Text>
                    </TouchableOpacity>
                  )}
                  {o.status !== 'Delivered' && (
                    <TouchableOpacity style={styles.btnGreen} onPress={() => handleOrderStatus(o.id, 'Delivered')}>
                      <Text style={styles.btnText}>Mark Delivered</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))
          )}

          {/* TAB 4: BUYER REVIEWS MODERATION */}
          {tab === 'reviews' && (
            reviews.length === 0 ? <Text style={styles.empty}>No buyer reviews submitted yet.</Text> :
            reviews.map((rev) => (
              <View key={rev.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{rev.product_name || 'Produce'} — {rev.buyer_name}</Text>
                  <Text style={{ color: COLORS.warning, fontWeight: '900' }}>★ {rev.rating}/5</Text>
                </View>
                <Text style={styles.meta}>Seller: {rev.farmer_name} &bull; {String(rev.created_at || '').slice(0, 10)}</Text>
                {!!rev.review_title && <Text style={{ fontWeight: '700', color: COLORS.text, marginTop: 4 }}>{rev.review_title}</Text>}
                <Text style={styles.meta}>{rev.comment}</Text>
                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.btnRed} onPress={() => confirmDeleteReview(rev)}>
                    <Text style={styles.btnText}>🗑️ Remove Review</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}

          {/* TAB 5: VISUAL SMTP EMAIL & NOTIFICATION BROADCAST */}
          {tab === 'broadcast' && (
            <View style={[styles.card, SHADOW]}>
              <Text style={styles.cardTitle}>📧 Attractive SMTP Email & Alert Studio</Text>
              <Text style={[styles.meta, { marginBottom: 10 }]}>
                Sends styled Buyer/Seller HTML emails via SMTP + live in-app notifications.
              </Text>

              <Text style={styles.label}>Target Audience</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {[
                  { k: 'both', l: 'All Users' },
                  { k: 'buyers', l: '🛒 Buyers' },
                  { k: 'farmers', l: '👨‍🌾 Farmers' },
                  { k: 'single', l: '✉️ Single Email' },
                ].map((a) => (
                  <TouchableOpacity
                    key={a.k}
                    style={[styles.filterChip, bcAudience === a.k && styles.filterChipActive]}
                    onPress={() => setBcAudience(a.k)}
                  >
                    <Text style={[styles.filterText, bcAudience === a.k && { color: '#fff' }]}>{a.l}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Email UI Theme</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                {[
                  { k: 'auto', l: '✨ Auto Role' },
                  { k: 'buyer', l: '💙 Buyer Blue' },
                  { k: 'seller', l: '💚 Farmer Green' },
                ].map((th) => (
                  <TouchableOpacity
                    key={th.k}
                    style={[styles.filterChip, bcTheme === th.k && styles.filterChipActive]}
                    onPress={() => setBcTheme(th.k)}
                  >
                    <Text style={[styles.filterText, bcTheme === th.k && { color: '#fff' }]}>{th.l}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {bcAudience === 'single' && (
                <TextInput
                  style={styles.input}
                  placeholder="Recipient Email Address *"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={bcSingleEmail}
                  onChangeText={setBcSingleEmail}
                />
              )}

              <TextInput
                style={styles.input}
                placeholder="Email Subject *"
                value={bcSubject}
                onChangeText={setBcSubject}
              />
              <TextInput
                style={styles.input}
                placeholder="Banner Headline (Optional)"
                value={bcHeadline}
                onChangeText={setBcHeadline}
              />
              <TextInput
                style={[styles.input, { height: 100, textAlignVertical: 'top' }]}
                multiline
                placeholder="Write your announcement or message *"
                value={bcMessage}
                onChangeText={setBcMessage}
              />

              <TouchableOpacity
                style={[styles.btnGreen, { paddingVertical: 13, marginTop: 12 }, bcSending && { opacity: 0.7 }]}
                onPress={handleSendBroadcast}
                disabled={bcSending}
              >
                {bcSending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={[styles.btnText, { fontSize: 14 }]}>🚀 Send Attractive Email & Alert</Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* TAB 6: ACTIVITY LOGS */}
          {tab === 'logs' && (
            logs.length === 0 ? <Text style={styles.empty}>No activity logs yet.</Text> :
            logs.map((lg) => (
              <View key={lg.id} style={[styles.card, SHADOW]}>
                <Text style={styles.cardTitle}>{lg.action}</Text>
                <Text style={styles.meta}>{lg.details}</Text>
                <Text style={[styles.meta, { fontSize: 11, color: COLORS.textMuted }]}>
                  {lg.user_email} &bull; {lg.created_at}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* Reject Seller Verification Modal */}
      <Modal visible={Boolean(rejectItem)} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>❌ Reject Verification</Text>
            <Text style={styles.meta}>Seller: {rejectItem?.seller_name} ({rejectItem?.farm_name})</Text>
            <TextInput
              style={[styles.input, { height: 85, textAlignVertical: 'top' }]}
              multiline
              placeholder="Enter clear rejection reason shown to the seller *"
              value={rejectReason}
              onChangeText={setRejectReason}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.btnRed, { flex: 1, paddingVertical: 12 }]}
                onPress={() => handleReviewVerification(rejectItem.id, 'reject', rejectReason.trim())}
              >
                <Text style={styles.btnText}>Confirm Reject</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnBlue, { paddingVertical: 12 }]}
                onPress={() => setRejectItem(null)}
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
  header: { backgroundColor: '#fff', padding: 16, borderBottomWidth: 1, borderColor: COLORS.border },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 19, fontWeight: '900', color: '#0f172a' },
  sub: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, marginTop: 2 },
  pendingPill: {
    backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#f59e0b',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
  },
  pendingPillText: { fontSize: 11, fontWeight: '900', color: '#92400e' },
  kpiRow: { flexDirection: 'row', gap: 8, marginVertical: 12 },
  kpi: {
    flex: 1, backgroundColor: '#f8fafc', borderRadius: 10, padding: 8,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  kpiVal: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  kpiLbl: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  tabBtn: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f1f5f9' },
  tabBtnActive: { backgroundColor: '#0f172a' },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  filterChip: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999,
    backgroundColor: '#e2e8f0',
  },
  filterChipActive: { backgroundColor: COLORS.primary },
  filterText: { fontSize: 11, fontWeight: '800', color: COLORS.text },
  searchInput: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, marginBottom: 10,
  },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, flex: 1, marginRight: 8 },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  btnGreen: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnRed: { backgroundColor: COLORS.danger, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.text, marginTop: 6, marginBottom: 4 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, marginTop: 8,
  },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 6 },
});
