import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl,
  ActivityIndicator, Modal, TextInput, Alert, Linking, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { apiRequest } from '../config/api';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function AdminDashboardScreen({ route, navigation }) {
  const initialTab = route?.params?.initialTab || 'verifications';
  const [data, setData] = useState(null);
  const [tab, setTab] = useState(initialTab); // verifications | users | orders | reviews | broadcast | logs
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [verifFilter, setVerifFilter] = useState('All');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');

  // Reject Verification Modal & Full Certificate Preview Modal
  const [rejectItem, setRejectItem] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [certPreviewItem, setCertPreviewItem] = useState(null);

  // SMTP Broadcast Studio state
  const [bcAudience, setBcAudience] = useState('both'); // both | buyers | farmers | single
  const [bcTheme, setBcTheme] = useState('auto'); // auto | buyer | seller
  const [bcSingleEmail, setBcSingleEmail] = useState('');
  const [bcSubject, setBcSubject] = useState('');
  const [bcHeadline, setBcHeadline] = useState('');
  const [bcMessage, setBcMessage] = useState('');
  const [bcSending, setBcSending] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');

  // SMTP Settings state
  const [smtpServer, setSmtpServer] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUsername, setSmtpUsername] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [smtpSenderName, setSmtpSenderName] = useState('FarmFresh Rescue Admin');
  const [emailProvider, setEmailProvider] = useState('auto');
  const [httpEmailApiKey, setHttpEmailApiKey] = useState('');
  const [httpSenderEmail, setHttpSenderEmail] = useState('');
  const [testEmailAddr, setTestEmailAddr] = useState('');

  // Razorpay Settings state
  const [rzpKeyId, setRzpKeyId] = useState('');
  const [rzpSecret, setRzpSecret] = useState('');
  const [rzpWebhook, setRzpWebhook] = useState('');

  // Announcements state
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [annRole, setAnnRole] = useState('all');

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/admin/dashboard');
      setData(res);
      if (res?.smtp_config) {
        setSmtpServer(res.smtp_config.smtp_server || 'smtp.gmail.com');
        setSmtpPort(String(res.smtp_config.smtp_port || 587));
        setSmtpUsername(res.smtp_config.smtp_username || '');
        setSmtpSenderName(res.smtp_config.smtp_sender_name || 'FarmFresh Rescue Admin');
        setEmailProvider(res.smtp_config.email_provider || 'auto');
        setHttpSenderEmail(res.smtp_config.http_sender_email || '');
      }
      if (res?.razorpay_config) {
        setRzpKeyId(res.razorpay_config.key_id || '');
      }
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

  async function handlePreviewBroadcast() {
    try {
      const res = await apiRequest('/api/admin/email-preview', {
        method: 'POST',
        body: {
          subject: bcSubject || 'FarmFresh Rescue Update',
          headline: bcHeadline || bcSubject || 'Platform Update',
          plain_message: bcMessage || 'Sample announcement preview.',
          email_theme: bcTheme,
        },
      });
      setPreviewHtml(res.html || '');
    } catch (e) {
      Alert.alert('Preview Error', e.message);
    }
  }

  async function handleVerifyUser(u) {
    try {
      const res = await apiRequest(`/api/mobile/admin/users/${u.id}/verify`, { method: 'POST', body: {} });
      Alert.alert('Verification Updated', res.message);
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleSendUserVerification(u) {
    try {
      const res = await apiRequest(`/api/mobile/admin/users/${u.id}/send-verification`, { method: 'POST', body: {} });
      Alert.alert('Email Sent', res.message);
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  function confirmDeleteUser(u) {
    Alert.alert('Delete User?', `Permanently delete ${u.name} (${u.email})?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await apiRequest(`/api/mobile/admin/users/${u.id}`, { method: 'DELETE' });
            Alert.alert('Deleted', res.message);
            loadDashboard();
          } catch (e) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  }

  async function handleToggleListing(l) {
    try {
      const res = await apiRequest(`/api/mobile/admin/listings/${l.id}`, { method: 'PATCH', body: {} });
      Alert.alert('Updated', res.message);
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  function confirmDeleteListing(l) {
    Alert.alert('Delete Listing?', `Remove "${l.crop_name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/mobile/admin/listings/${l.id}`, { method: 'DELETE' });
            loadDashboard();
          } catch (e) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  }

  async function handleRefundDecision(paymentId, decision) {
    try {
      const res = await apiRequest(`/api/admin/refund/${paymentId}`, {
        method: 'POST',
        body: { decision, notes: `Admin ${decision} via mobile` },
      });
      Alert.alert('Refund Updated', res.message);
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleCreateAnnouncement() {
    if (!annTitle.trim() || !annMsg.trim()) {
      Alert.alert('Missing Fields', 'Enter announcement title and message.');
      return;
    }
    try {
      const res = await apiRequest('/api/mobile/admin/announcements', {
        method: 'POST',
        body: { title: annTitle.trim(), message: annMsg.trim(), target_role: annRole },
      });
      setAnnTitle('');
      setAnnMsg('');
      Alert.alert('Published!', res.message);
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleToggleAnnouncement(id) {
    try {
      await apiRequest(`/api/mobile/admin/announcements/${id}/toggle`, { method: 'POST', body: {} });
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleDeleteAnnouncement(id) {
    try {
      await apiRequest(`/api/mobile/admin/announcements/${id}`, { method: 'DELETE' });
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleSaveSmtp() {
    try {
      const res = await apiRequest('/api/mobile/admin/smtp-config', {
        method: 'POST',
        body: {
          smtp_server: smtpServer.trim(),
          smtp_port: Number(smtpPort || 587),
          smtp_username: smtpUsername.trim(),
          smtp_password: smtpPassword,
          smtp_sender_name: smtpSenderName.trim(),
          email_provider: emailProvider,
          http_email_api_key: httpEmailApiKey.trim(),
          http_sender_email: httpSenderEmail.trim(),
        },
      });
      setSmtpPassword('');
      setHttpEmailApiKey('');
      Alert.alert('SMTP Saved', res.message);
      loadDashboard();
    } catch (e) {
      Alert.alert('SMTP Error', e.message);
    }
  }

  async function handlePreviewSentEmail(emailId) {
    try {
      const res = await apiRequest(`/admin/emails/preview/${emailId}`);
      const html = res?.email?.html_content || res?.email?.body_html || `<pre>${res?.email?.plain_message || res?.email?.subject || 'No preview'}</pre>`;
      setPreviewHtml(html);
    } catch (e) {
      Alert.alert('Preview Error', e.message);
    }
  }

  async function handleTestSmtp() {
    try {
      const res = await apiRequest('/api/mobile/admin/test-smtp', {
        method: 'POST',
        body: { recipient_email: testEmailAddr.trim() || data?.admin?.email },
      });
      Alert.alert(res.success ? 'SMTP Connected' : 'SMTP Test Notice', res.message);
    } catch (e) {
      Alert.alert('Test Error', e.message);
    }
  }

  async function handleSaveRazorpay() {
    try {
      const res = await apiRequest('/api/mobile/admin/razorpay-config', {
        method: 'POST',
        body: {
          razorpay_key_id: rzpKeyId.trim(),
          razorpay_key_secret: rzpSecret.trim(),
          razorpay_webhook_secret: rzpWebhook.trim(),
        },
      });
      setRzpSecret('');
      setRzpWebhook('');
      Alert.alert(res.connected ? 'Razorpay Verified!' : 'Razorpay Saved', res.message);
      loadDashboard();
    } catch (e) {
      Alert.alert('Razorpay Error', e.message);
    }
  }

  async function handleTestRazorpay() {
    try {
      const res = await apiRequest('/api/admin/razorpay/test', { method: 'POST', body: {} });
      Alert.alert(res.connected ? 'Razorpay Live' : 'Razorpay Check', res.message);
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function handleSampleData(action) {
    Alert.alert(
      action === 'remove' ? 'Remove Sample Data?' : 'Reset Demo Data?',
      action === 'remove' ? 'Remove all demo vegetable listings?' : 'Refresh demo vegetable listings with current dates?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            try {
              const res = await apiRequest('/api/mobile/admin/sample-data', { method: 'POST', body: { action } });
              Alert.alert('Done', res.message);
              loadDashboard();
            } catch (e) {
              Alert.alert('Error', e.message);
            }
          },
        },
      ]
    );
  }

  const stats = data?.stats || {};
  const verifications = (data?.verifications || []).filter((v) => {
    if (verifFilter === 'All') return true;
    if (verifFilter === 'Pending Verification') {
      return ['Verification Pending', 'Pending Verification'].includes(v.status);
    }
    return v.status === verifFilter;
  });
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
  const listings = data?.listings || [];
  const payments = data?.payments || [];
  const meetings = data?.meetings || [];
  const announcements = data?.announcements || [];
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
            { key: 'listings', label: `🥕 Lots (${listings.length})` },
            { key: 'orders', label: `📦 Orders (${orders.length})` },
            { key: 'payments', label: `💳 Payments (${payments.length})` },
            { key: 'meetings', label: `🤝 Meets (${meetings.length})` },
            { key: 'announcements', label: `📢 Alerts (${announcements.length})` },
            { key: 'reviews', label: `⭐ Reviews (${reviews.length})` },
            { key: 'broadcast', label: '📧 SMTP Studio' },
            { key: 'settings', label: '⚙️ Config' },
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
                    <Text style={styles.meta}>📍 {v.farm_address || v.farm_location} ({v.district}){v.farm_pincode ? ` - ${v.farm_pincode}` : ''}</Text>
                    <Text style={styles.meta}>
                      🪪 {v.document_type}{v.document_number ? ` • ${v.document_number}` : ''}
                    </Text>

                    {/* Unique Multi-Factor Seller Auth Summary */}
                    <View style={{
                      marginTop: 8, padding: 9, borderRadius: 10,
                      backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
                    }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                        {!!v.unique_auth_code && (
                          <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
                            <Text style={{ fontSize: 10, fontWeight: '900', color: '#14532d' }}>🆔 {v.unique_auth_code}</Text>
                          </View>
                        )}
                        <View style={{ backgroundColor: Number(v.trust_score || 0) >= 75 ? '#dcfce7' : '#fef3c7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
                          <Text style={{ fontSize: 10, fontWeight: '900', color: Number(v.trust_score || 0) >= 75 ? '#15803d' : '#92400e' }}>
                            🛡️ Trust: {v.trust_score ?? 50}%
                          </Text>
                        </View>
                        <View style={{ backgroundColor: v.otp_verified ? '#dbeafe' : '#fee2e2', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
                          <Text style={{ fontSize: 10, fontWeight: '900', color: v.otp_verified ? '#1e40af' : '#b91c1c' }}>
                            {v.otp_verified ? '✅ OTP Verified' : '⏳ OTP Pending'}
                          </Text>
                        </View>
                      </View>
                      {!!v.aadhaar_last4 && <Text style={styles.meta}>🔐 Aadhaar Last 4: XXXX-XXXX-{v.aadhaar_last4}</Text>}
                      {!!v.pan_or_gst && <Text style={styles.meta}>🏛️ PAN / GST / FSSAI: {v.pan_or_gst}</Text>}
                      {!!v.upi_or_bank_holder && <Text style={styles.meta}>🏦 Bank / UPI Holder: {v.upi_or_bank_holder}</Text>}
                      {v.farm_lat != null && v.farm_lng != null && (
                        <Text style={styles.meta}>🛰️ GPS Geo-Tag: {Number(v.farm_lat).toFixed(4)}, {Number(v.farm_lng).toFixed(4)}</Text>
                      )}
                      {!!v.verification_hash && (
                        <Text style={{ fontSize: 10, color: COLORS.textMuted, marginTop: 2, fontFamily: 'monospace' }}>
                          SHA-256: {v.verification_hash}
                        </Text>
                      )}
                    </View>

                    {!!v.selfie_url && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
                        <Image source={{ uri: v.selfie_url }} style={{ width: 54, height: 54, borderRadius: 10, backgroundColor: '#e2e8f0' }} />
                        <Text style={[styles.meta, { flex: 1, fontWeight: '700', color: COLORS.primaryDeep }]}>
                          🤳 Live Farm-Gate Selfie Attached
                        </Text>
                      </View>
                    )}

                    {!!v.rejection_reason && (
                      <Text style={[styles.meta, { color: COLORS.danger, fontWeight: '700' }]}>
                        Reason: {v.rejection_reason}
                      </Text>
                    )}

                    {!!v.document_url && (
                      <TouchableOpacity
                        style={styles.certThumbWrap}
                        onPress={() => setCertPreviewItem(v)}
                        activeOpacity={0.85}
                      >
                        <Image
                          source={{ uri: v.document_url }}
                          style={styles.certThumbImg}
                          resizeMode="cover"
                        />
                        <Text style={styles.certThumbCaption}>
                          📜 Tap to inspect full farmer certification
                        </Text>
                      </TouchableOpacity>
                    )}

                    <View style={styles.actionRow}>
                      {!!v.document_url && (
                        <TouchableOpacity
                          style={styles.btnBlue}
                          onPress={() => setCertPreviewItem(v)}
                        >
                          <Text style={styles.btnText}>📄 View Certificate</Text>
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
                        {u.is_active === 1 ? 'Suspend' : 'Activate'}
                      </Text>
                    </TouchableOpacity>
                    {u.role === 'farmer' && (
                      <TouchableOpacity style={styles.btnBlue} onPress={() => handleVerifyUser(u)}>
                        <Text style={styles.btnText}>{u.is_verified_seller ? 'Unverify' : '✓ Verify'}</Text>
                      </TouchableOpacity>
                    )}
                    {!u.email_verified && (
                      <TouchableOpacity style={styles.btnBlue} onPress={() => handleSendUserVerification(u)}>
                        <Text style={styles.btnText}>✉️ Resend Verify</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity style={styles.btnRed} onPress={() => confirmDeleteUser(u)}>
                      <Text style={styles.btnText}>🗑️ Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </>
          )}

          {/* TAB: LISTINGS MODERATION */}
          {tab === 'listings' && (
            listings.length === 0 ? <Text style={styles.empty}>No listings found.</Text> :
            listings.map((l) => (
              <View key={l.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{l.crop_name} ({l.quantity} {l.unit})</Text>
                  <StatusBadge status={l.status} />
                </View>
                <Text style={styles.meta}>👨‍🌾 {l.farmer_name} &bull; {l.district} &bull; ₹{l.price_per_unit}/{l.unit}</Text>
                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.btnBlue} onPress={() => handleToggleListing(l)}>
                    <Text style={styles.btnText}>{l.status === 'Available' ? 'Mark Sold' : 'Mark Available'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnRed} onPress={() => confirmDeleteListing(l)}>
                    <Text style={styles.btnText}>🗑️ Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}

          {/* TAB: PAYMENTS & REFUNDS */}
          {tab === 'payments' && (
            payments.length === 0 ? <Text style={styles.empty}>No payments recorded yet.</Text> :
            payments.map((p) => (
              <View key={p.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>#{p.order_id} • {p.crop_name}</Text>
                  <StatusBadge status={p.payment_status} />
                </View>
                <Text style={styles.meta}>Buyer: {p.buyer_name} &bull; Seller: {p.farmer_name}</Text>
                <Text style={styles.meta}>₹{p.amount} &bull; {p.payment_method} &bull; Refund: {p.refund_status || 'None'}</Text>
                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.btnBlue} onPress={() => navigation?.navigate('InvoiceReceipt', { type: 'order', id: p.order_id })}>
                    <Text style={styles.btnText}>🧾 Invoice</Text>
                  </TouchableOpacity>
                  {p.refund_status === 'Requested' && (
                    <>
                      <TouchableOpacity style={styles.btnGreen} onPress={() => handleRefundDecision(p.id, 'Approved')}>
                        <Text style={styles.btnText}>✓ Approve Refund</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.btnRed} onPress={() => handleRefundDecision(p.id, 'Rejected')}>
                        <Text style={styles.btnText}>✕ Reject Refund</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </View>
            ))
          )}

          {/* TAB: MEETINGS OVERVIEW */}
          {tab === 'meetings' && (
            meetings.length === 0 ? <Text style={styles.empty}>No direct farm meetings yet.</Text> :
            meetings.map((m) => (
              <View key={m.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{m.product_name} ({m.meeting_code})</Text>
                  <StatusBadge status={m.status} />
                </View>
                <Text style={styles.meta}>👨‍🌾 {m.farmer_name} ↔ 🛒 {m.buyer_name}</Text>
                <Text style={styles.meta}>📅 {m.proposed_date} &bull; {m.proposed_time} &bull; {m.meeting_location}</Text>
              </View>
            ))
          )}

          {/* TAB: ANNOUNCEMENTS CRUD */}
          {tab === 'announcements' && (
            <>
              <View style={[styles.card, SHADOW]}>
                <Text style={styles.cardTitle}>📢 Create Platform Announcement</Text>
                <TextInput style={styles.input} placeholder="Announcement Title *" value={annTitle} onChangeText={setAnnTitle} />
                <TextInput style={[styles.input, { height: 70, textAlignVertical: 'top' }]} multiline placeholder="Announcement Message *" value={annMsg} onChangeText={setAnnMsg} />
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                  {['all', 'buyer', 'farmer'].map((r) => (
                    <TouchableOpacity key={r} style={[styles.filterChip, annRole === r && styles.filterChipActive]} onPress={() => setAnnRole(r)}>
                      <Text style={[styles.filterText, annRole === r && { color: '#fff' }]}>{r.toUpperCase()}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TouchableOpacity style={[styles.btnGreen, { marginTop: 10, paddingVertical: 11 }]} onPress={handleCreateAnnouncement}>
                  <Text style={styles.btnText}>Publish Announcement 📢</Text>
                </TouchableOpacity>
              </View>
              {announcements.map((a) => (
                <View key={a.id} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{a.title}</Text>
                    <StatusBadge status={a.is_active === 1 ? 'Confirmed' : 'Cancelled'} />
                  </View>
                  <Text style={styles.meta}>{a.message}</Text>
                  <View style={styles.actionRow}>
                    <TouchableOpacity style={styles.btnBlue} onPress={() => handleToggleAnnouncement(a.id)}>
                      <Text style={styles.btnText}>{a.is_active === 1 ? 'Disable' : 'Enable'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.btnRed} onPress={() => handleDeleteAnnouncement(a.id)}>
                      <Text style={styles.btnText}>🗑️ Delete</Text>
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
                  <TouchableOpacity style={styles.btnBlue} onPress={() => navigation?.navigate('OrderTracking', { orderId: o.id })}>
                    <Text style={styles.btnText}>🚚 Track</Text>
                  </TouchableOpacity>
                  {o.payment_status === 'Paid' && (
                    <TouchableOpacity style={styles.btnBlue} onPress={() => navigation?.navigate('InvoiceReceipt', { type: 'order', id: o.id })}>
                      <Text style={styles.btnText}>🧾 Invoice</Text>
                    </TouchableOpacity>
                  )}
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
            <>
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

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <TouchableOpacity
                  style={[styles.btnBlue, { paddingVertical: 13 }]}
                  onPress={handlePreviewBroadcast}
                >
                  <Text style={[styles.btnText, { fontSize: 13 }]}>👁️ Preview</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btnGreen, { flex: 1, paddingVertical: 13 }, bcSending && { opacity: 0.7 }]}
                  onPress={handleSendBroadcast}
                  disabled={bcSending}
                >
                  {bcSending ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={[styles.btnText, { fontSize: 14 }]}>🚀 Send Email &amp; Alert</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
            {(data?.sent_emails || []).length > 0 && (
              <View style={[styles.card, SHADOW]}>
                <Text style={styles.cardTitle}>📨 Recent Dispatched Emails ({(data?.sent_emails || []).length})</Text>
                {(data?.sent_emails || []).slice(0, 12).map((se) => (
                  <TouchableOpacity
                    key={se.id}
                    style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: '#f1f5f9', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                    onPress={() => handlePreviewSentEmail(se.id)}
                  >
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={{ fontWeight: '800', fontSize: 12.5, color: COLORS.text }} numberOfLines={1}>{se.subject}</Text>
                      <Text style={styles.meta} numberOfLines={1}>{se.recipient_email} &bull; {se.status}</Text>
                    </View>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.buyerBlue }}>Preview →</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            </>
          )}

          {/* TAB: GATEWAY, SMTP & DEMO DATA CONFIG */}
          {tab === 'settings' && (
            <>
              <View style={[styles.card, SHADOW]}>
                <Text style={styles.cardTitle}>💳 Razorpay Gateway Configuration</Text>
                <Text style={styles.meta}>Current Mode: {(data?.razorpay_config?.mode || 'TEST').toUpperCase()}</Text>
                <TextInput style={styles.input} placeholder="Razorpay Key ID (rzp_test_... / rzp_live_...)" value={rzpKeyId} onChangeText={setRzpKeyId} autoCapitalize="none" />
                <TextInput style={styles.input} placeholder="Razorpay Key Secret (leave blank to keep)" secureTextEntry value={rzpSecret} onChangeText={setRzpSecret} />
                <TextInput style={styles.input} placeholder="Webhook Secret (optional)" secureTextEntry value={rzpWebhook} onChangeText={setRzpWebhook} />
                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.btnGreen} onPress={handleSaveRazorpay}><Text style={styles.btnText}>Save Razorpay</Text></TouchableOpacity>
                  <TouchableOpacity style={styles.btnBlue} onPress={handleTestRazorpay}><Text style={styles.btnText}>🧪 Test Keys</Text></TouchableOpacity>
                </View>
              </View>

              <View style={[styles.card, SHADOW]}>
                <Text style={styles.cardTitle}>✉️ SMTP &amp; HTTP Email Configuration</Text>
                <Text style={styles.label}>Delivery Provider</Text>
                <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
                  {['auto', 'smtp', 'http'].map((ep) => (
                    <TouchableOpacity key={ep} style={[styles.filterChip, emailProvider === ep && styles.filterChipActive]} onPress={() => setEmailProvider(ep)}>
                      <Text style={[styles.filterText, emailProvider === ep && { color: '#fff' }]}>{ep.toUpperCase()}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput style={styles.input} placeholder="SMTP Server (smtp.gmail.com)" value={smtpServer} onChangeText={setSmtpServer} autoCapitalize="none" />
                <TextInput style={styles.input} placeholder="SMTP Port (587)" keyboardType="numeric" value={smtpPort} onChangeText={setSmtpPort} />
                <TextInput style={styles.input} placeholder="SMTP Username" value={smtpUsername} onChangeText={setSmtpUsername} autoCapitalize="none" />
                <TextInput style={styles.input} placeholder="SMTP Password (leave blank to keep)" secureTextEntry value={smtpPassword} onChangeText={setSmtpPassword} />
                <TextInput style={styles.input} placeholder="Sender Name" value={smtpSenderName} onChangeText={setSmtpSenderName} />
                <TextInput style={styles.input} placeholder="HTTP Email API Key (Brevo/Resend, optional)" secureTextEntry value={httpEmailApiKey} onChangeText={setHttpEmailApiKey} autoCapitalize="none" />
                <TextInput style={styles.input} placeholder="HTTP Sender Email (optional)" value={httpSenderEmail} onChangeText={setHttpSenderEmail} autoCapitalize="none" />
                <TextInput style={styles.input} placeholder="Test Recipient Email" value={testEmailAddr} onChangeText={setTestEmailAddr} autoCapitalize="none" />
                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.btnGreen} onPress={handleSaveSmtp}><Text style={styles.btnText}>Save SMTP</Text></TouchableOpacity>
                  <TouchableOpacity style={styles.btnBlue} onPress={handleTestSmtp}><Text style={styles.btnText}>🧪 Test SMTP</Text></TouchableOpacity>
                </View>
              </View>

              <View style={[styles.card, SHADOW]}>
                <Text style={styles.cardTitle}>🌱 Demo Sample Data Controls</Text>
                <Text style={styles.meta}>Active demo listings: {stats.demo_listings_count ?? 0}</Text>
                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.btnBlue} onPress={() => handleSampleData('reset')}><Text style={styles.btnText}>🔄 Reset Demo Data</Text></TouchableOpacity>
                  <TouchableOpacity style={styles.btnRed} onPress={() => handleSampleData('remove')}><Text style={styles.btnText}>🗑️ Remove Demo Data</Text></TouchableOpacity>
                </View>
              </View>
            </>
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

      {/* Live Email HTML Preview Modal */}
      <Modal visible={Boolean(previewHtml)} animationType="slide" onRequestClose={() => setPreviewHtml('')}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={{ backgroundColor: '#0f172a', padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '900', fontSize: 15 }}>📧 Live Email Preview</Text>
            <TouchableOpacity onPress={() => setPreviewHtml('')}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>Close ✕</Text>
            </TouchableOpacity>
          </View>
          {Boolean(previewHtml) && <WebView originWhitelist={['*']} source={{ html: previewHtml }} style={{ flex: 1 }} />}
        </SafeAreaView>
      </Modal>

      {/* Full Farmer Certification Preview Modal */}
      <Modal visible={Boolean(certPreviewItem)} transparent animationType="fade" onRequestClose={() => setCertPreviewItem(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>📜 Farmer Certification</Text>
              <TouchableOpacity onPress={() => setCertPreviewItem(null)}>
                <Text style={{ fontSize: 20, fontWeight: '900', color: COLORS.textMuted }}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.meta}>
              👨‍🌾 {certPreviewItem?.seller_name} • {certPreviewItem?.farm_name} ({certPreviewItem?.district})
            </Text>
            <Text style={styles.meta}>
              🪪 {certPreviewItem?.document_type}{certPreviewItem?.document_number ? ` • ${certPreviewItem.document_number}` : ''}
            </Text>
            {!!certPreviewItem?.document_url && (
              <Image
                source={{ uri: certPreviewItem.document_url }}
                style={styles.certFullImg}
                resizeMode="contain"
              />
            )}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {certPreviewItem?.status !== 'Verified' && (
                <TouchableOpacity
                  style={[styles.btnGreen, { flex: 1, paddingVertical: 11 }]}
                  onPress={() => {
                    const id = certPreviewItem.id;
                    setCertPreviewItem(null);
                    handleReviewVerification(id, 'approve');
                  }}
                >
                  <Text style={styles.btnText}>✓ Approve Seller</Text>
                </TouchableOpacity>
              )}
              {certPreviewItem?.status !== 'Rejected' && (
                <TouchableOpacity
                  style={[styles.btnRed, { flex: 1, paddingVertical: 11 }]}
                  onPress={() => {
                    const item = certPreviewItem;
                    setCertPreviewItem(null);
                    setRejectItem(item);
                    setRejectReason('');
                  }}
                >
                  <Text style={styles.btnText}>✕ Reject</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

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
  certThumbWrap: {
    marginTop: 8, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#f8fafc',
  },
  certThumbImg: { width: '100%', height: 140, backgroundColor: '#f1f5f9' },
  certThumbCaption: {
    fontSize: 11, fontWeight: '700', color: '#0369a1', textAlign: 'center', paddingVertical: 5, backgroundColor: '#eff6ff',
  },
  certFullImg: {
    width: '100%', height: 260, marginTop: 10, borderRadius: 10, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0',
  },
});
