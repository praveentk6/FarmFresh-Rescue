import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl,
  ActivityIndicator, Modal, TextInput, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function BuyerDashboardScreen({ navigation }) {
  const { lang, toggleLang } = useLanguage();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('orders'); // orders | offers | meetings | payments | favorites | reviews | notifications
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Counter Offer Modal
  const [counterOffer, setCounterOffer] = useState(null);
  const [counterPrice, setCounterPrice] = useState('');
  const [counterQty, setCounterQty] = useState('');
  const [counterNotes, setCounterNotes] = useState('');

  // Reschedule Modal
  const [reschMeeting, setReschMeeting] = useState(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('10:00 AM');
  const [reason, setReason] = useState('');

  // Write / Edit Review Modal
  const [reviewOrder, setReviewOrder] = useState(null);
  const [editingReview, setEditingReview] = useState(null);
  const [rating, setRating] = useState(5);
  const [qualityRating, setQualityRating] = useState(5);
  const [commRating, setCommRating] = useState(5);
  const [deliveryRating, setDeliveryRating] = useState(5);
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

  function offsetDateStr(days) {
    const d = new Date(Date.now() + days * 86400000);
    return d.toISOString().slice(0, 10);
  }

  function openRescheduleModal(m) {
    setReschMeeting(m);
    setNewDate(m?.proposed_date || offsetDateStr(1));
    setNewTime(m?.proposed_time || '10:30 AM');
    setReason('');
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
      Alert.alert('🔄 Reschedule Request Sent', 'The farmer has been notified of your new proposed meeting schedule!');
      loadDashboard();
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
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  function openNewReview(order) {
    setEditingReview(null);
    setReviewOrder(order);
    setRating(5);
    setQualityRating(5);
    setCommRating(5);
    setDeliveryRating(5);
    setRevTitle('');
    setRevComment('');
  }

  function openEditReview(rev) {
    setReviewOrder(null);
    setEditingReview(rev);
    setRating(Number(rev.rating || 5));
    setQualityRating(Number(rev.quality_rating || rev.rating || 5));
    setCommRating(Number(rev.communication_rating || rev.rating || 5));
    setDeliveryRating(Number(rev.delivery_rating || rev.rating || 5));
    setRevTitle(rev.review_title || '');
    setRevComment(rev.comment || '');
  }

  async function submitOrderReview() {
    if (!revComment.trim()) {
      Alert.alert('Feedback Required', 'Please share your experience with the produce and seller.');
      return;
    }
    try {
      if (editingReview) {
        await apiRequest(`/api/reviews/${editingReview.id}/edit`, {
          method: 'POST',
          body: {
            rating,
            review_title: revTitle.trim() || `${rating}★ Updated Review`,
            comment: revComment.trim(),
            quality_rating: qualityRating,
            communication_rating: commRating,
            delivery_rating: deliveryRating,
          },
        });
        setEditingReview(null);
        Alert.alert('⭐ Review Updated!', 'Your updated review has been saved.');
      } else {
        await apiRequest('/api/reviews/submit', {
          method: 'POST',
          body: {
            order_id: reviewOrder.id,
            farmer_id: reviewOrder.farmer_id,
            rating,
            review_title: revTitle.trim() || `${rating}★ Delivered Produce`,
            comment: revComment.trim(),
            quality_rating: qualityRating,
            communication_rating: commRating,
            delivery_rating: deliveryRating,
          },
        });
        setReviewOrder(null);
        Alert.alert('⭐ Review Submitted!', 'Thank you for rating the seller.');
      }
      setRevTitle('');
      setRevComment('');
      loadDashboard();
    } catch (e) {
      Alert.alert('Review Error', e.message);
    }
  }

  async function respondToOffer(offerId, action) {
    try {
      const payload = { offer_id: offerId, action };
      if (action === 'counter') {
        payload.counter_price = Number(counterPrice);
        payload.counter_quantity = Number(counterQty);
        payload.counter_notes = counterNotes.trim();
      }
      const res = await apiRequest('/api/offers/respond', { method: 'POST', body: payload });
      setCounterOffer(null);
      Alert.alert('Offer Updated', res.message || 'Done');
      loadDashboard();
    } catch (e) {
      Alert.alert('Offer Error', e.message);
    }
  }

  async function cancelOrder(orderId) {
    Alert.alert('Cancel Order?', `Cancel pending order #${orderId}?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await apiRequest(`/api/mobile/order/${orderId}/cancel`, { method: 'POST', body: {} });
            Alert.alert('Cancelled', res.message);
            loadDashboard();
          } catch (e) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  }

  async function markAllNotificationsRead() {
    try {
      await apiRequest('/api/mobile/notifications/read-all', { method: 'POST', body: {} });
      loadDashboard();
    } catch (_) {}
  }

  const stats = data?.stats || {};
  const orders = data?.orders || [];
  const offers = data?.offers || [];
  const payments = data?.payments || [];
  const favorites = data?.favorites || [];
  const meetings = data?.meetings || [];
  const reschedules = data?.reschedules || [];
  const directSales = data?.direct_sales || [];
  const reviews = data?.reviews || [];
  const notifications = data?.notifications || [];

  const StarPicker = ({ label, value, onChange }) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
      <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.textSecondary }}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {[1, 2, 3, 4, 5].map((s) => (
          <TouchableOpacity key={s} onPress={() => onChange(s)}>
            <Text style={{ fontSize: 22, color: s <= value ? '#f59e0b' : '#cbd5e1' }}>★</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={styles.title}>
              🛒 {lang === 'ta' ? 'வாங்குபவர் தளம்' : 'Buyer Portal'}
            </Text>
            <Text style={{ fontSize: 11, color: '#0369a1', fontWeight: '700' }}>
              {data?.user?.name ? `${data.user.name} • ` : ''}Procurement Hub
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity
              style={styles.langPill}
              onPress={toggleLang}
            >
              <Text style={styles.langPillText}>{lang === 'en' ? 'EN | தமிழ்' : 'தமிழ் | EN'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.bellBtn}
              onPress={() => setTab('notifications')}
            >
              <Text style={{ fontSize: 14 }}>🔔</Text>
              {notifications.length > 0 && (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>{notifications.length}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Symmetrical 3x2 Buyer Modules Grid */}
        <View style={styles.moduleGrid}>
          <TouchableOpacity style={styles.moduleTile} onPress={() => navigation?.navigate('MarketTab', { initialUrgent: false })}>
            <Text style={styles.moduleIco}>🥕</Text>
            <Text style={styles.moduleText} numberOfLines={2}>
              {lang === 'ta' ? 'விளைபொருட்கள்' : 'Browse Produce'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.moduleTile, { backgroundColor: COLORS.urgentSoft, borderColor: COLORS.urgentBorder }]} onPress={() => navigation?.navigate('MarketTab', { initialUrgent: true })}>
            <Text style={styles.moduleIco}>⚡</Text>
            <Text style={[styles.moduleText, { color: COLORS.urgent }]} numberOfLines={2}>
              {lang === 'ta' ? 'அவசர மீட்பு' : 'Urgent Rescue'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.moduleTile, { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder }]} onPress={() => navigation?.navigate('RescueMarket')}>
            <Text style={styles.moduleIco}>🛒</Text>
            <Text style={[styles.moduleText, { color: COLORS.primaryDeep }]} numberOfLines={2}>
              {lang === 'ta' ? 'மீட்பு சந்தை' : 'Rescue Market'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.moduleTile} onPress={() => setTab('orders')}>
            {orders.length > 0 && (
              <View style={styles.tileBadge}><Text style={styles.tileBadgeText}>{orders.length}</Text></View>
            )}
            <Text style={styles.moduleIco}>📦</Text>
            <Text style={styles.moduleText} numberOfLines={2}>
              {lang === 'ta' ? 'எனது ஆர்டர்கள்' : 'My Orders'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.moduleTile, { backgroundColor: COLORS.buyerSoft, borderColor: COLORS.buyerBorder }]} onPress={() => navigation?.navigate('PostRequirement')}>
            <Text style={styles.moduleIco}>➕</Text>
            <Text style={[styles.moduleText, { color: '#0369a1' }]} numberOfLines={2}>
              {lang === 'ta' ? '+ தேவை சேர்' : '+ Requirement'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.moduleTile, { backgroundColor: '#ecfdf5', borderColor: '#6ee7b7' }]} onPress={() => navigation?.navigate('MeetFarmers')}>
            <Text style={styles.moduleIco}>🤝</Text>
            <Text style={[styles.moduleText, { color: '#065f46' }]} numberOfLines={2}>
              {lang === 'ta' ? 'நேரடி சந்திப்பு' : 'Direct Meeting'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Dedicated Nearby Farmers & Products + Meeting Reschedule Module Quick Bars */}
        <TouchableOpacity
          style={[styles.rescheduleModuleBar, { backgroundColor: '#ecfdf5', borderColor: '#6ee7b7', marginBottom: 6 }]}
          onPress={() => navigation?.navigate('NearbyBuyer')}
          activeOpacity={0.85}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Text style={{ fontSize: 18 }}>📍</Text>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rescheduleModuleTitle, { color: '#065f46' }]}>
                {lang === 'ta' ? 'அருகிலுள்ள விவசாயிகள் & பொருட்கள்' : 'Nearby Farmers & Products'}
              </Text>
              <Text style={[styles.rescheduleModuleSub, { color: '#047857' }]} numberOfLines={1}>
                Find closest verified farms &amp; fresh produce by distance (km)
              </Text>
            </View>
          </View>
          <View style={[styles.rescheduleModulePill, { backgroundColor: COLORS.primary }]}>
            <Text style={styles.rescheduleModulePillText}>Nearby →</Text>
          </View>
        </TouchableOpacity>

        {/* Dedicated Meeting Reschedule Module Quick Bar */}
        <TouchableOpacity
          style={styles.rescheduleModuleBar}
          onPress={() => navigation?.navigate('BuyerReschedule')}
          activeOpacity={0.85}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Text style={{ fontSize: 18 }}>🔄</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.rescheduleModuleTitle}>
                {lang === 'ta' ? 'சந்திப்பு மாற்றியமைப்பு' : 'Meeting Reschedule Module'}
              </Text>
              <Text style={styles.rescheduleModuleSub} numberOfLines={1}>
                Reschedule farm visits, pick new date/time &amp; view status
              </Text>
            </View>
          </View>
          <View style={styles.rescheduleModulePill}>
            <Text style={styles.rescheduleModulePillText}>
              {reschedules.length > 0 ? `${reschedules.length} Req →` : 'Open →'}
            </Text>
          </View>
        </TouchableOpacity>
        <View style={styles.kpiRow}>
          <View style={styles.kpi}><Text style={styles.kpiVal}>{stats.total_orders ?? 0}</Text><Text style={styles.kpiLbl}>Orders</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.primary }]}>{stats.delivered_orders ?? 0}</Text><Text style={styles.kpiLbl}>Delivered</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.buyerBlue }]}>{stats.meetings_count ?? 0}</Text><Text style={styles.kpiLbl}>Meetings</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.warning }]}>{stats.reviews_count ?? 0}</Text><Text style={styles.kpiLbl}>Reviews</Text></View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {[
            { key: 'orders', label: `📦 Orders (${orders.length})` },
            { key: 'meetings', label: `📅 Meetings (${meetings.length})` },
            { key: 'reschedules', label: `🔄 Reschedule (${reschedules.length})` },
            { key: 'offers', label: `💼 Offers (${offers.length})` },
            { key: 'direct', label: `🤝 Direct Sales (${directSales.length})` },
            { key: 'payments', label: `💳 Payments (${payments.length})` },
            { key: 'favorites', label: `❤️ Saved (${favorites.length})` },
            { key: 'reviews', label: `⭐ Reviews (${reviews.length})` },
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
        </ScrollView>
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

                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.btnBlue} onPress={() => navigation.navigate('OrderTracking', { orderId: o.id })}>
                    <Text style={styles.btnText}>🚚 Track Order</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnGreen} onPress={() => navigation.navigate('Chat', { recipientId: o.farmer_id, recipientName: o.farmer_name, orderId: o.id })}>
                    <Text style={styles.btnText}>💬 Chat</Text>
                  </TouchableOpacity>
                  {o.payment_status === 'Paid' && (
                    <TouchableOpacity style={styles.btnBlue} onPress={() => navigation.navigate('InvoiceReceipt', { type: 'order', id: o.id })}>
                      <Text style={styles.btnText}>🧾 Invoice</Text>
                    </TouchableOpacity>
                  )}
                  {['Pending', 'Requested'].includes(o.status) && (
                    <TouchableOpacity style={styles.btnRed} onPress={() => cancelOrder(o.id)}>
                      <Text style={styles.btnText}>✕ Cancel</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {(o.status === 'Delivered' || o.status === 'Completed') && (
                  <TouchableOpacity style={styles.reviewBtn} onPress={() => openNewReview(o)}>
                    <Text style={styles.reviewBtnText}>⭐ Write a Review</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))
          )}

          {tab === 'offers' && (
            offers.length === 0 ? <Text style={styles.empty}>No farmer offers received yet.</Text> :
            offers.map((off) => (
              <View key={off.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{off.crop_name} • #{off.offer_code}</Text>
                  <StatusBadge status={off.status} />
                </View>
                <Text style={styles.meta}>Farmer: {off.farmer_name} ({off.farmer_district || off.farmer_location})</Text>
                <Text style={styles.meta}>Offer: {off.quantity} kg @ ₹{off.price_per_kg}/kg</Text>
                {!!off.quality_description && <Text style={styles.meta}>Quality: {off.quality_description}</Text>}
                {off.status === 'Pending' && (
                  <View style={styles.actionRow}>
                    <TouchableOpacity style={styles.btnGreen} onPress={() => respondToOffer(off.id, 'accept')}>
                      <Text style={styles.btnText}>✓ Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.btnBlue}
                      onPress={() => { setCounterOffer(off); setCounterPrice(String(off.price_per_kg)); setCounterQty(String(off.quantity)); setCounterNotes(''); }}
                    >
                      <Text style={styles.btnText}>💬 Counter</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.btnRed} onPress={() => respondToOffer(off.id, 'reject')}>
                      <Text style={styles.btnText}>✕ Reject</Text>
                    </TouchableOpacity>
                  </View>
                )}
                {off.order_id && (
                  <TouchableOpacity style={[styles.btnBlue, { marginTop: 8 }]} onPress={() => navigation.navigate('OrderTracking', { orderId: off.order_id })}>
                    <Text style={styles.btnText}>🚚 Track Created Order #{off.order_id}</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))
          )}

          {tab === 'meetings' && (
            <>
              {reschedules.length > 0 && (
                <View style={[styles.card, SHADOW, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}>
                  <Text style={styles.cardTitle}>🔄 Reschedule Requests ({reschedules.length})</Text>
                  {reschedules.map((rs) => (
                    <View key={rs.id} style={{ paddingVertical: 6, borderTopWidth: 1, borderColor: '#dbeafe' }}>
                      <Text style={{ fontWeight: '800', fontSize: 12.5, color: COLORS.text }}>
                        {rs.product_name || `Meeting #${rs.meeting_id}`} — {rs.status}
                      </Text>
                      <Text style={styles.meta}>Proposed: {rs.proposed_date} at {rs.proposed_time} ({rs.reason})</Text>
                    </View>
                  ))}
                </View>
              )}
              {meetings.length === 0 ? <Text style={styles.empty}>No farm meetings scheduled yet.</Text> :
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
                  <TouchableOpacity style={styles.btnBlue} onPress={() => navigation.navigate('MeetingDetail', { meetingId: m.id })}>
                    <Text style={styles.btnText}>🔍 Inspect / Sale</Text>
                  </TouchableOpacity>
                  {['Pending', 'Rescheduled'].includes(m.status) && (
                    <TouchableOpacity style={styles.btnGreen} onPress={() => confirmMeeting(m.id)}>
                      <Text style={styles.btnText}>✓ Confirm</Text>
                    </TouchableOpacity>
                  )}
                  {['Pending', 'Confirmed', 'Accepted', 'Rescheduled'].includes(m.status) && (
                    <TouchableOpacity
                      style={styles.btnBlue}
                      onPress={() => openRescheduleModal(m)}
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
            }
            </>
          )}

          {tab === 'reschedules' && (
            <>
              <View style={[styles.card, SHADOW, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}>
                <Text style={styles.cardTitle}>🔄 Request a Meeting Reschedule</Text>
                <Text style={styles.meta}>
                  Select any upcoming farm meeting below to propose a new date and time. The seller will be notified immediately.
                </Text>
              </View>

              {meetings.filter((m) => ['Pending', 'Confirmed', 'Accepted', 'Rescheduled'].includes(m.status)).length === 0 ? (
                <Text style={styles.empty}>No upcoming meetings available to reschedule. Schedule a meeting from Meet Farmers first!</Text>
              ) : (
                meetings
                  .filter((m) => ['Pending', 'Confirmed', 'Accepted', 'Rescheduled'].includes(m.status))
                  .map((m) => (
                    <View key={`rs-m-${m.id}`} style={[styles.card, SHADOW]}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.cardTitle}>{m.product_name}</Text>
                        <StatusBadge status={m.status} />
                      </View>
                      <Text style={styles.meta}>👨‍🌾 Seller: {m.farmer_name}</Text>
                      <Text style={styles.meta}>📅 Current: {m.proposed_date} &bull; ⏰ {m.proposed_time}</Text>
                      <Text style={styles.meta}>📍 {m.meeting_location}</Text>
                      <View style={styles.actionRow}>
                        <TouchableOpacity style={[styles.btnBlue, { flex: 1 }]} onPress={() => openRescheduleModal(m)}>
                          <Text style={styles.btnText}>🔄 Reschedule Meeting</Text>
                        </TouchableOpacity>
                        {['Pending', 'Rescheduled'].includes(m.status) && (
                          <TouchableOpacity style={styles.btnGreen} onPress={() => confirmMeeting(m.id)}>
                            <Text style={styles.btnText}>✓ Confirm</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  ))
              )}

              <Text style={{ fontSize: 15, fontWeight: '900', color: COLORS.text, marginTop: 8, marginBottom: 8 }}>
                📜 Reschedule History ({reschedules.length})
              </Text>
              {reschedules.length === 0 ? (
                <Text style={styles.meta}>No reschedule requests submitted yet.</Text>
              ) : (
                reschedules.map((rs) => (
                  <View key={`hist-${rs.id}`} style={[styles.card, SHADOW]}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{rs.product_name || `Meeting #${rs.meeting_id}`}</Text>
                      <StatusBadge status={rs.status} />
                    </View>
                    {!!rs.original_date && (
                      <Text style={styles.meta}>Original: {rs.original_date} • {rs.original_time}</Text>
                    )}
                    <Text style={[styles.meta, { color: '#0369a1', fontWeight: '700' }]}>
                      Proposed: 📅 {rs.proposed_date} at ⏰ {rs.proposed_time}
                    </Text>
                    <Text style={styles.meta}>Reason: {rs.reason}</Text>
                    {rs.status === 'Pending' && rs.requested_by === 'farmer' && (
                      <View style={styles.actionRow}>
                        <TouchableOpacity style={styles.btnGreen} onPress={() => respondReschedule(rs.id, 'accept')}>
                          <Text style={styles.btnText}>✓ Accept New Time</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.btnRed} onPress={() => respondReschedule(rs.id, 'reject')}>
                          <Text style={styles.btnText}>✕ Reject</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))
              )}
            </>
          )}

          {tab === 'direct' && (
            directSales.length === 0 ? <Text style={styles.empty}>No completed direct farm purchases yet.</Text> :
            directSales.map((ds) => (
              <View key={ds.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{ds.product_name} ({ds.receipt_number || `#${ds.id}`})</Text>
                  <StatusBadge status={ds.status} />
                </View>
                <Text style={styles.meta}>Farmer: {ds.farmer_name} &bull; {ds.final_quantity || ds.quantity} kg</Text>
                <Text style={styles.meta}>Total: ₹{ds.total_amount} &bull; Method: {ds.payment_method}</Text>
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={styles.btnGreen}
                    onPress={() => navigation.navigate('InvoiceReceipt', { type: 'direct_sale', id: ds.id })}
                  >
                    <Text style={styles.btnText}>🧾 View Receipt</Text>
                  </TouchableOpacity>
                  {ds.meeting_id && (
                    <TouchableOpacity
                      style={styles.btnBlue}
                      onPress={() => navigation.navigate('MeetingDetail', { meetingId: ds.meeting_id })}
                    >
                      <Text style={styles.btnText}>🤝 Meeting Details</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))
          )}

          {tab === 'payments' && (
            payments.length === 0 ? <Text style={styles.empty}>No payment records yet.</Text> :
            payments.map((p) => (
              <View key={p.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>#{p.order_id} • {p.crop_name}</Text>
                  <StatusBadge status={p.payment_status} />
                </View>
                <Text style={styles.meta}>Amount: ₹{Number(p.amount || 0).toFixed(2)} &bull; {p.payment_method}</Text>
                <Text style={styles.meta}>Ref: {p.transaction_id || p.razorpay_payment_id || 'Pending'}</Text>
                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.btnBlue} onPress={() => navigation.navigate('InvoiceReceipt', { type: 'order', id: p.order_id })}>
                    <Text style={styles.btnText}>🧾 View Invoice</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}

          {tab === 'favorites' && (
            favorites.length === 0 ? <Text style={styles.empty}>No favorite farmers saved yet.</Text> :
            favorites.map((fav) => (
              <TouchableOpacity
                key={fav.id}
                style={[styles.card, SHADOW]}
                onPress={() => navigation.navigate('SellerProfile', { sellerId: fav.id })}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>👨‍🌾 {fav.name}</Text>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.primary }}>
                    {fav.active_listings_count || 0} lots →
                  </Text>
                </View>
                <Text style={styles.meta}>📍 {fav.location || 'Tamil Nadu'} &bull; 📞 {fav.phone}</Text>
              </TouchableOpacity>
            ))
          )}

          {tab === 'reviews' && (
            reviews.length === 0 ? <Text style={styles.empty}>You haven't submitted any reviews yet. Delivered orders can be rated from the Orders tab.</Text> :
            reviews.map((rev) => (
              <View key={rev.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{rev.product_name || 'Produce'} — {rev.farmer_name}</Text>
                  <Text style={{ color: COLORS.warning, fontWeight: '900' }}>{'★'.repeat(Number(rev.rating || 5))}</Text>
                </View>
                <Text style={[styles.meta, { fontSize: 11, color: COLORS.textMuted }]}>
                  {String(rev.created_at || '').slice(0, 10)} &bull; ✓ Verified Purchase
                </Text>
                {!!rev.review_title && <Text style={{ fontWeight: '700', marginTop: 4, color: COLORS.text }}>{rev.review_title}</Text>}
                <Text style={styles.meta}>{rev.comment}</Text>
                {!!rev.seller_response && (
                  <View style={styles.replyBox}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep }}>Seller Reply:</Text>
                    <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>{rev.seller_response}</Text>
                  </View>
                )}
                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.btnBlue} onPress={() => openEditReview(rev)}>
                    <Text style={styles.btnText}>✏️ Edit Review</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}

          {tab === 'notifications' && (
            notifications.length === 0 ? <Text style={styles.empty}>No notifications yet.</Text> :
            <>
              <TouchableOpacity style={[styles.btnBlue, { marginBottom: 10, alignSelf: 'flex-end' }]} onPress={markAllNotificationsRead}>
                <Text style={styles.btnText}>✓ Mark All Read</Text>
              </TouchableOpacity>
              {notifications.map((n) => (
                <View key={n.id} style={[styles.card, SHADOW]}>
                  <Text style={styles.cardTitle}>{n.title}</Text>
                  <Text style={[styles.meta, { marginTop: 4 }]}>{n.message}</Text>
                </View>
              ))}
            </>
          )}
        </ScrollView>
      )}

      {/* Counter Offer Modal */}
      <Modal visible={Boolean(counterOffer)} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>💬 Counter Offer — {counterOffer?.crop_name}</Text>
            <TextInput style={styles.input} placeholder="Counter Price (₹/kg)" keyboardType="numeric" value={counterPrice} onChangeText={setCounterPrice} />
            <TextInput style={styles.input} placeholder="Counter Quantity (kg)" keyboardType="numeric" value={counterQty} onChangeText={setCounterQty} />
            <TextInput style={styles.input} placeholder="Notes for Farmer" value={counterNotes} onChangeText={setCounterNotes} />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity style={[styles.btnBlue, { flex: 1, paddingVertical: 12 }]} onPress={() => respondToOffer(counterOffer.id, 'counter')}>
                <Text style={styles.btnText}>Send Counter Offer</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnRed, { paddingVertical: 12 }]} onPress={() => setCounterOffer(null)}>
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Reschedule Meeting Modal with Quick Date, Time & Reason Presets */}
      <Modal visible={Boolean(reschMeeting)} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🔄 Reschedule Meeting</Text>
            <Text style={styles.meta}>
              {reschMeeting?.product_name} • Current: {reschMeeting?.proposed_date} ({reschMeeting?.proposed_time})
            </Text>

            <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.textSecondary, marginTop: 10 }}>Quick Date:</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
              {[
                { lbl: 'Tomorrow', d: offsetDateStr(1) },
                { lbl: '+2 Days', d: offsetDateStr(2) },
                { lbl: '+3 Days', d: offsetDateStr(3) },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.lbl}
                  style={[styles.presetChip, newDate === opt.d && styles.presetChipActive]}
                  onPress={() => setNewDate(opt.d)}
                >
                  <Text style={[styles.presetChipText, newDate === opt.d && { color: '#fff' }]}>{opt.lbl}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.input} placeholder="New Date (YYYY-MM-DD)" value={newDate} onChangeText={setNewDate} />

            <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.textSecondary, marginTop: 6 }}>Quick Time Slot:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }} contentContainerStyle={{ gap: 6 }}>
              {['09:00 AM', '10:30 AM', '02:00 PM', '04:30 PM', '06:00 PM'].map((slot) => (
                <TouchableOpacity
                  key={slot}
                  style={[styles.presetChip, newTime === slot && styles.presetChipActive]}
                  onPress={() => setNewTime(slot)}
                >
                  <Text style={[styles.presetChipText, newTime === slot && { color: '#fff' }]}>{slot}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput style={styles.input} placeholder="New Time (e.g. 11:30 AM)" value={newTime} onChangeText={setNewTime} />

            <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.textSecondary, marginTop: 6 }}>Quick Reason:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }} contentContainerStyle={{ gap: 6 }}>
              {['Transport / Traffic delay', 'Prefer early morning pickup', 'Schedule conflict'].map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.presetChip, reason === r && styles.presetChipActive]}
                  onPress={() => setReason(r)}
                >
                  <Text style={[styles.presetChipText, reason === r && { color: '#fff' }]}>{r}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput style={[styles.input, { height: 68, textAlignVertical: 'top' }]} multiline placeholder="Reason for rescheduling *" value={reason} onChangeText={setReason} />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity style={[styles.btnBlue, { flex: 1, paddingVertical: 12 }]} onPress={submitReschedule}>
                <Text style={styles.btnText}>Submit Reschedule Request</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnRed, { paddingVertical: 12 }]} onPress={() => setReschMeeting(null)}>
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Write / Edit Review Modal with Sub-Ratings */}
      <Modal visible={Boolean(reviewOrder || editingReview)} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingReview ? '✏️ Edit Your Review' : '⭐ Rate Delivered Order'}
            </Text>
            <Text style={styles.meta}>
              {editingReview
                ? `${editingReview.product_name || 'Produce'} • ${editingReview.farmer_name}`
                : `${reviewOrder?.crop_name} • ${reviewOrder?.farmer_name}`}
            </Text>

            <StarPicker label="Overall Rating" value={rating} onChange={setRating} />
            <StarPicker label="Produce Quality" value={qualityRating} onChange={setQualityRating} />
            <StarPicker label="Seller Communication" value={commRating} onChange={setCommRating} />
            <StarPicker label="Delivery Experience" value={deliveryRating} onChange={setDeliveryRating} />

            <TextInput style={styles.input} placeholder="Review Title" value={revTitle} onChangeText={setRevTitle} />
            <TextInput style={[styles.input, { height: 80, textAlignVertical: 'top' }]} multiline placeholder="Share your feedback *" value={revComment} onChangeText={setRevComment} />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity style={[styles.reviewBtn, { flex: 1, marginTop: 0 }]} onPress={submitOrderReview}>
                <Text style={styles.reviewBtnText}>{editingReview ? 'Save Changes ⭐' : 'Submit Review ⭐'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnRed, { paddingVertical: 12 }]} onPress={() => { setReviewOrder(null); setEditingReview(null); }}>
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
  title: { fontSize: 19, fontWeight: '900', color: COLORS.text },
  langPill: {
    backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1',
    paddingHorizontal: 9, paddingVertical: 6, borderRadius: 999,
  },
  langPillText: { fontSize: 11, fontWeight: '800', color: '#0369a1' },
  bellBtn: {
    position: 'relative', backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fed7aa',
    width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute', top: -4, right: -4, backgroundColor: '#ea580c',
    minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3,
  },
  bellBadgeText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  moduleGrid: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8, marginTop: 10, marginBottom: 10,
  },
  moduleTile: {
    position: 'relative',
    width: '31.5%',
    minHeight: 70,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  moduleIco: { fontSize: 20, lineHeight: 22 },
  moduleText: { fontSize: 10.5, fontWeight: '800', color: COLORS.text, textAlign: 'center', lineHeight: 13 },
  tileBadge: {
    position: 'absolute', top: 4, right: 5, backgroundColor: '#0f172a',
    minWidth: 18, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
  },
  tileBadgeText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  rescheduleModuleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#93c5fd',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  rescheduleModuleTitle: { fontSize: 12.5, fontWeight: '900', color: '#0369a1' },
  rescheduleModuleSub: { fontSize: 10.5, fontWeight: '600', color: '#334155', marginTop: 1 },
  rescheduleModulePill: {
    backgroundColor: COLORS.buyerBlue,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  rescheduleModulePillText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  kpi: { flex: 1, backgroundColor: '#f8fafc', borderRadius: 10, padding: 8, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  kpiVal: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  kpiLbl: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  tabBtn: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f1f5f9', alignItems: 'center' },
  tabBtnActive: { backgroundColor: COLORS.buyerBlue },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary },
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
  replyBox: {
    marginTop: 8, backgroundColor: COLORS.primarySoft, padding: 10,
    borderRadius: 10, borderWidth: 1, borderColor: COLORS.primaryBorder,
  },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 6 },
  presetChip: {
    backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
  },
  presetChipActive: { backgroundColor: COLORS.buyerBlue, borderColor: COLORS.buyerBlue },
  presetChipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 10, marginBottom: 4,
  },
});
