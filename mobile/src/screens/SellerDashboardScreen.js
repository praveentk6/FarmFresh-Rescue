import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl,
  ActivityIndicator, Modal, TextInput, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function SellerDashboardScreen({ navigation }) {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('listings'); // listings | orders | meetings | verification | reviews | notifications
  const [lang, setLang] = useState('en'); // en | ta
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Add / Edit Listing Modal
  const [addModal, setAddModal] = useState(false);
  const [editingListing, setEditingListing] = useState(null);
  const [cropName, setCropName] = useState('');
  const [category, setCategory] = useState('Vegetables');
  const [qty, setQty] = useState('100');
  const [price, setPrice] = useState('25');
  const [district, setDistrict] = useState('Coimbatore');
  const [isUrgent, setIsUrgent] = useState(true);
  const [listingStatus, setListingStatus] = useState('Available');

  // Seller Verification Form state
  const [vName, setVName] = useState('');
  const [vMobile, setVMobile] = useState('');
  const [vEmail, setVEmail] = useState('');
  const [vFarmName, setVFarmName] = useState('');
  const [vAddress, setVAddress] = useState('');
  const [vDistrict, setVDistrict] = useState('Coimbatore');
  const [vDocType, setVDocType] = useState('Farmer ID / Uzhavar Attai');
  const [vDocNumber, setVDocNumber] = useState('');
  const [vSubmitting, setVSubmitting] = useState(false);

  // Product Reviews Filter / Sort / Reply
  const [starFilter, setStarFilter] = useState(0); // 0 = All, 1..5
  const [reviewSort, setReviewSort] = useState('latest'); // latest | highest | lowest
  const [replyReview, setReplyReview] = useState(null);
  const [replyText, setReplyText] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/farmer/dashboard');
      setData(res);
      const u = res?.user || {};
      const ver = res?.verification || {};
      setVName((prev) => prev || ver.seller_name || u.name || '');
      setVMobile((prev) => prev || ver.mobile_number || u.phone || '');
      setVEmail((prev) => prev || ver.email || u.email || '');
      setVFarmName((prev) => prev || ver.farm_name || '');
      setVAddress((prev) => prev || ver.farm_address || '');
      setVDistrict((prev) => prev || ver.district || u.district || 'Coimbatore');
      setVDocNumber((prev) => prev || ver.document_number || '');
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

  function openAddModal() {
    setEditingListing(null);
    setCropName('');
    setCategory('Vegetables');
    setQty('100');
    setPrice('25');
    setDistrict(data?.user?.district || 'Coimbatore');
    setIsUrgent(true);
    setListingStatus('Available');
    setAddModal(true);
  }

  function openEditModal(item) {
    setEditingListing(item);
    setCropName(item.crop_name || '');
    setCategory(item.category || 'Vegetables');
    setQty(String(item.quantity || ''));
    setPrice(String(item.price_per_unit || ''));
    setDistrict(item.district || 'Coimbatore');
    setIsUrgent(item.urgency_level === 'Urgent Sale');
    setListingStatus(item.status || 'Available');
    setAddModal(true);
  }

  async function handleSaveListing() {
    if (!cropName.trim() || !qty || !price) {
      Alert.alert('Missing Fields', 'Enter crop name, quantity, and selling price.');
      return;
    }
    try {
      if (editingListing) {
        await apiRequest(`/api/mobile/farmer/listings/${editingListing.id}`, {
          method: 'PUT',
          body: {
            crop_name: cropName.trim(),
            quantity: Number(qty),
            price_per_unit: Number(price),
            district: district.trim() || 'Coimbatore',
            urgency_level: isUrgent ? 'Urgent Sale' : 'Normal',
            status: listingStatus,
          },
        });
        Alert.alert('✓ Listing Updated', 'Your produce listing has been updated.');
      } else {
        await apiRequest('/api/mobile/farmer/listings', {
          method: 'POST',
          body: {
            crop_name: cropName.trim(),
            category,
            quantity: Number(qty),
            price_per_unit: Number(price),
            district: district.trim() || 'Coimbatore',
            urgency_level: isUrgent ? 'Urgent Sale' : 'Normal',
          },
        });
        Alert.alert('🌱 Listed for Sale!', 'Your produce is now live on FarmFresh Rescue.');
      }
      setAddModal(false);
      setEditingListing(null);
      loadDashboard();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  function confirmDeleteListing(item) {
    Alert.alert('Delete Produce?', `Remove "${item.crop_name}" from Rescue Market?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/mobile/farmer/listings/${item.id}`, { method: 'DELETE' });
            loadDashboard();
          } catch (e) {
            Alert.alert('Delete Error', e.message);
          }
        },
      },
    ]);
  }

  async function updateOrderStatus(orderId, newStatus) {
    try {
      await apiRequest(`/api/order/${orderId}/status`, {
        method: 'POST',
        body: { status: newStatus, note: `Updated by farmer via mobile app` },
      });
      Alert.alert('Order Updated', `Order #${orderId} is now ${newStatus}.`);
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

  async function handleSubmitVerification() {
    if (!vName.trim() || !vMobile.trim() || !vFarmName.trim() || !vAddress.trim()) {
      Alert.alert('Missing Details', 'Enter Full Name, Mobile Number, Business/Farm Name, and Address.');
      return;
    }
    setVSubmitting(true);
    try {
      const res = await apiRequest('/api/mobile/farmer/verification', {
        method: 'POST',
        body: {
          seller_name: vName.trim(),
          mobile_number: vMobile.trim(),
          email: vEmail.trim(),
          farm_name: vFarmName.trim(),
          farm_address: vAddress.trim(),
          district: vDistrict.trim() || 'Coimbatore',
          document_type: vDocType,
          document_number: vDocNumber.trim(),
        },
      });
      Alert.alert('🛡️ Verification Submitted', res.message || 'Your details are now Pending Admin Approval.');
      loadDashboard();
    } catch (e) {
      Alert.alert('Verification Error', e.message);
    } finally {
      setVSubmitting(false);
    }
  }

  async function handleReplyReview() {
    if (!replyText.trim()) {
      Alert.alert('Reply Required', 'Write a response to your buyer.');
      return;
    }
    try {
      await apiRequest(`/api/seller/reviews/${replyReview.id}/respond`, {
        method: 'POST',
        body: { seller_response: replyText.trim() },
      });
      setReplyReview(null);
      setReplyText('');
      Alert.alert('✓ Reply Posted', 'Your response is now visible on the review.');
      loadDashboard();
    } catch (e) {
      Alert.alert('Reply Error', e.message);
    }
  }

  const stats = data?.stats || {};
  const user = data?.user || {};
  const verification = data?.verification || null;
  const listings = data?.listings || [];
  const orders = data?.orders || [];
  const reschedules = data?.reschedules || [];
  const allReviews = data?.reviews || [];
  const notifications = data?.notifications || [];

  const filteredReviews = allReviews
    .filter((r) => (starFilter === 0 ? true : Number(r.rating) === starFilter))
    .slice()
    .sort((a, b) => {
      if (reviewSort === 'highest') return Number(b.rating) - Number(a.rating);
      if (reviewSort === 'lowest') return Number(a.rating) - Number(b.rating);
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

  const fiveStarCount = allReviews.filter((r) => Number(r.rating) === 5).length;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={styles.title}>
              👨‍🌾 {lang === 'ta' ? 'விவசாயி தளம்' : 'Farmer Portal'}
            </Text>
            <Text style={{ fontSize: 11, color: user.is_verified_seller ? COLORS.primaryDark : '#b45309', fontWeight: '700' }}>
              {user.name ? `${user.name} • ` : ''}
              {user.is_verified_seller
                ? '✓ Verified Seller'
                : `🛡️ ${user.verification_status || 'Not Verified'}`}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity
              style={styles.langPill}
              onPress={() => setLang(lang === 'en' ? 'ta' : 'en')}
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

        {/* Symmetrical 3x2 Farmer Modules Grid */}
        <View style={styles.moduleGrid}>
          <TouchableOpacity style={[styles.moduleTile, { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder }]} onPress={openAddModal}>
            <Text style={styles.moduleIco}>➕</Text>
            <Text style={[styles.moduleText, { color: COLORS.primaryDeep }]} numberOfLines={2}>
              {lang === 'ta' ? 'பொருள் சேர்' : '+ List Produce'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.moduleTile} onPress={() => setTab('orders')}>
            {orders.length > 0 && (
              <View style={styles.tileBadge}><Text style={styles.tileBadgeText}>{orders.length}</Text></View>
            )}
            <Text style={styles.moduleIco}>📦</Text>
            <Text style={styles.moduleText} numberOfLines={2}>
              {lang === 'ta' ? 'ஆர்டர்கள்' : 'My Orders'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.moduleTile} onPress={() => navigation?.navigate('FindBuyers')}>
            <Text style={styles.moduleIco}>👥</Text>
            <Text style={styles.moduleText} numberOfLines={2}>
              {lang === 'ta' ? 'வாங்குபவர்கள்' : 'Find Buyers'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.moduleTile} onPress={() => navigation?.navigate('MandiRates')}>
            <Text style={styles.moduleIco}>💹</Text>
            <Text style={styles.moduleText} numberOfLines={2}>
              {lang === 'ta' ? 'சந்தை விலை' : 'Mandi Rates'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.moduleTile} onPress={() => navigation?.navigate('DemandTrends')}>
            <Text style={styles.moduleIco}>📈</Text>
            <Text style={styles.moduleText} numberOfLines={2}>
              {lang === 'ta' ? 'தேவை கணிப்பு' : 'Demand Trends'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.moduleTile, { backgroundColor: '#ecfdf5', borderColor: '#6ee7b7' }]}
            onPress={() => navigation?.navigate('MeetAndSell')}
          >
            <Text style={styles.moduleIco}>🤝</Text>
            <Text style={[styles.moduleText, { color: '#065f46' }]} numberOfLines={2}>
              {lang === 'ta' ? 'நேரடி விற்பனை' : 'Meet & Sell'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpi}><Text style={styles.kpiVal}>{stats.active_listings ?? 0}</Text><Text style={styles.kpiLbl}>Active</Text></View>
          <View style={styles.kpi}><Text style={styles.kpiVal}>{stats.total_orders ?? 0}</Text><Text style={styles.kpiLbl}>Orders</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.primary }]}>₹{Number(stats.total_revenue || 0).toFixed(0)}</Text><Text style={styles.kpiLbl}>Sales</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.warning }]}>★ {Number(stats.avg_rating || 0).toFixed(1)}</Text><Text style={styles.kpiLbl}>Rating</Text></View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {[
            { key: 'listings', label: `🥕 Listings (${listings.length})` },
            { key: 'orders', label: `📦 Orders (${orders.length})` },
            { key: 'meetings', label: `🔄 Meetings (${reschedules.length})` },
            { key: 'verification', label: '🛡️ Verification' },
            { key: 'reviews', label: `⭐ Reviews (${allReviews.length})` },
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
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadDashboard(); }} />}
        >
          {/* TAB 1: PRODUCE LISTINGS */}
          {tab === 'listings' && (
            listings.length === 0 ? <Text style={styles.empty}>No produce listed yet. Tap "+ Sell Produce" to post your first harvest!</Text> :
            listings.map((l) => (
              <View key={l.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{l.crop_name}</Text>
                  <StatusBadge status={l.status} />
                </View>
                <Text style={styles.meta}>
                  {l.quantity} {l.unit} • ₹{l.price_per_unit}/{l.unit} • {l.district}
                  {l.urgency_level === 'Urgent Sale' ? ' • ⚡ Urgent' : ''}
                </Text>
                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.btnBlue} onPress={() => openEditModal(l)}>
                    <Text style={styles.btnText}>✏️ Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnRed} onPress={() => confirmDeleteListing(l)}>
                    <Text style={styles.btnText}>🗑️ Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}

          {/* TAB 2: INCOMING ORDERS WITH STATUS UPDATES */}
          {tab === 'orders' && (
            orders.length === 0 ? <Text style={styles.empty}>No incoming buyer orders yet.</Text> :
            orders.map((o) => (
              <View key={o.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>#{o.id} • {o.crop_name}</Text>
                  <StatusBadge status={o.status} />
                </View>
                <Text style={styles.meta}>Buyer: {o.buyer_name} ({o.buyer_phone})</Text>
                <Text style={styles.meta}>Qty: {o.requested_quantity} {o.unit} • ₹{Number(o.total_price || 0).toFixed(0)} • {o.payment_status}</Text>
                <View style={styles.actionRow}>
                  {['Pending', 'Requested'].includes(o.status) && (
                    <TouchableOpacity style={styles.btnBlue} onPress={() => updateOrderStatus(o.id, 'Confirmed')}>
                      <Text style={styles.btnText}>✓ Confirm Order</Text>
                    </TouchableOpacity>
                  )}
                  {o.status === 'Confirmed' && (
                    <TouchableOpacity style={styles.btnAmber} onPress={() => updateOrderStatus(o.id, 'In Transit')}>
                      <Text style={styles.btnText}>🚚 Mark In Transit</Text>
                    </TouchableOpacity>
                  )}
                  {!['Delivered', 'Completed', 'Cancelled'].includes(o.status) && (
                    <TouchableOpacity style={styles.btnGreen} onPress={() => updateOrderStatus(o.id, 'Delivered')}>
                      <Text style={styles.btnText}>✅ Mark Delivered</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))
          )}

          {/* TAB 3: MEETING RESCHEDULE REQUESTS */}
          {tab === 'meetings' && (
            reschedules.length === 0 ? <Text style={styles.empty}>No buyer meeting reschedule requests.</Text> :
            reschedules.map((r) => (
              <View key={r.id} style={[styles.card, SHADOW]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{r.product_name || `Meeting #${r.meeting_id}`}</Text>
                  <StatusBadge status={r.status} />
                </View>
                <Text style={styles.meta}>Proposed: {r.proposed_date} at {r.proposed_time}</Text>
                <Text style={styles.meta}>Reason: {r.reason}</Text>
                {r.status === 'Pending' && (
                  <View style={styles.actionRow}>
                    <TouchableOpacity style={styles.btnGreen} onPress={() => respondReschedule(r.id, 'accept')}>
                      <Text style={styles.btnText}>✓ Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.btnRed} onPress={() => respondReschedule(r.id, 'reject')}>
                      <Text style={styles.btnText}>✕ Reject</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}

          {/* TAB 4: SELLER VERIFICATION */}
          {tab === 'verification' && (
            <View style={[styles.card, SHADOW]}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>🛡️ Seller Verification Status</Text>
                <StatusBadge status={user.verification_status || 'Not Verified'} />
              </View>

              {user.is_verified_seller ? (
                <View style={[styles.statusBox, { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder }]}>
                  <Text style={{ fontWeight: '800', color: COLORS.primaryDeep, fontSize: 13 }}>
                    ✅ Your seller account is Verified! Your Verified Seller badge is displayed on your profile and all produce listings.
                  </Text>
                </View>
              ) : verification?.status === 'Rejected' ? (
                <View style={[styles.statusBox, { backgroundColor: COLORS.dangerSoft, borderColor: '#fecaca' }]}>
                  <Text style={{ fontWeight: '800', color: COLORS.danger, fontSize: 13 }}>
                    ❌ Previous Submission Rejected
                  </Text>
                  <Text style={{ color: COLORS.danger, fontSize: 12, marginTop: 4 }}>
                    Reason: {verification.rejection_reason || 'Please check your farm/ID details and resubmit.'}
                  </Text>
                </View>
              ) : verification?.status === 'Pending Verification' ? (
                <View style={[styles.statusBox, { backgroundColor: '#fef3c7', borderColor: '#fcd34d' }]}>
                  <Text style={{ fontWeight: '800', color: '#92400e', fontSize: 13 }}>
                    ⏳ Under Admin Review — Verified badge will activate automatically once approved by Admin.
                  </Text>
                </View>
              ) : (
                <Text style={[styles.meta, { marginVertical: 8 }]}>
                  Submit your farm and identity proof details to earn the Verified Seller trust badge.
                </Text>
              )}

              {!user.is_verified_seller && (
                <>
                  <TextInput style={styles.input} placeholder="Full Name *" value={vName} onChangeText={setVName} />
                  <TextInput style={styles.input} placeholder="Mobile Number *" keyboardType="phone-pad" value={vMobile} onChangeText={setVMobile} />
                  <TextInput style={styles.input} placeholder="Email Address" keyboardType="email-address" autoCapitalize="none" value={vEmail} onChangeText={setVEmail} />
                  <TextInput style={styles.input} placeholder="Business / Farm Name *" value={vFarmName} onChangeText={setVFarmName} />
                  <TextInput style={styles.input} placeholder="Farm / Business Address *" value={vAddress} onChangeText={setVAddress} />
                  <TextInput style={styles.input} placeholder="District (e.g. Coimbatore)" value={vDistrict} onChangeText={setVDistrict} />
                  <TextInput style={styles.input} placeholder="ID Proof Type (Aadhaar / Uzhavar Attai / GST)" value={vDocType} onChangeText={setVDocType} />
                  <TextInput style={styles.input} placeholder="Government ID / License Number" value={vDocNumber} onChangeText={setVDocNumber} />

                  <TouchableOpacity
                    style={[styles.btnGreen, { paddingVertical: 13, marginTop: 12 }, vSubmitting && { opacity: 0.7 }]}
                    onPress={handleSubmitVerification}
                    disabled={vSubmitting}
                  >
                    {vSubmitting ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={[styles.btnText, { fontSize: 14 }]}>Submit for Admin Verification 🛡️</Text>
                    )}
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}

          {/* TAB 5: PRODUCT REVIEWS & RATINGS */}
          {tab === 'reviews' && (
            <>
              <View style={[styles.card, SHADOW, { flexDirection: 'row', justifyContent: 'space-around' }]}>
                <View style={{ alignItems: 'center' }}>
                  <Text style={styles.kpiVal}>{allReviews.length}</Text>
                  <Text style={styles.kpiLbl}>Total Reviews</Text>
                </View>
                <View style={{ alignItems: 'center' }}>
                  <Text style={[styles.kpiVal, { color: COLORS.warning }]}>★ {Number(stats.avg_rating || 0).toFixed(1)}</Text>
                  <Text style={styles.kpiLbl}>Avg Rating</Text>
                </View>
                <View style={{ alignItems: 'center' }}>
                  <Text style={[styles.kpiVal, { color: COLORS.primary }]}>{fiveStarCount}</Text>
                  <Text style={styles.kpiLbl}>5-Star</Text>
                </View>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }} contentContainerStyle={{ gap: 6 }}>
                {[0, 5, 4, 3, 2, 1].map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.chip, starFilter === s && styles.chipActive]}
                    onPress={() => setStarFilter(s)}
                  >
                    <Text style={[styles.chipText, starFilter === s && { color: '#fff' }]}>
                      {s === 0 ? 'All Stars' : `${s} ★`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                {[
                  { k: 'latest', l: 'Latest' },
                  { k: 'highest', l: 'Highest Rated' },
                  { k: 'lowest', l: 'Lowest Rated' },
                ].map((so) => (
                  <TouchableOpacity
                    key={so.k}
                    style={[styles.chip, reviewSort === so.k && { backgroundColor: COLORS.buyerBlue }]}
                    onPress={() => setReviewSort(so.k)}
                  >
                    <Text style={[styles.chipText, reviewSort === so.k && { color: '#fff' }]}>{so.l}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {filteredReviews.length === 0 ? (
                <Text style={styles.empty}>No buyer reviews matching this filter.</Text>
              ) : (
                filteredReviews.map((rev) => (
                  <View key={rev.id} style={[styles.card, SHADOW]}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{rev.product_name || 'Produce'} — {rev.buyer_name}</Text>
                      <Text style={{ color: COLORS.warning, fontWeight: '900' }}>{'★'.repeat(Number(rev.rating || 5))}</Text>
                    </View>
                    <Text style={[styles.meta, { fontSize: 11, color: COLORS.textMuted }]}>
                      {String(rev.created_at || '').slice(0, 10)} &bull; ✓ Verified Purchase
                    </Text>
                    {!!rev.review_title && <Text style={{ fontWeight: '700', marginTop: 4, color: COLORS.text }}>{rev.review_title}</Text>}
                    <Text style={styles.meta}>{rev.comment}</Text>

                    {rev.seller_response ? (
                      <View style={styles.replyBox}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep }}>Your Reply:</Text>
                        <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>{rev.seller_response}</Text>
                      </View>
                    ) : (
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={styles.btnBlue}
                          onPress={() => { setReplyReview(rev); setReplyText(''); }}
                        >
                          <Text style={styles.btnText}>💬 Reply to Buyer</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))
              )}
            </>
          )}

          {/* TAB 6: NOTIFICATIONS / ALERTS */}
          {tab === 'notifications' && (
            notifications.length === 0 ? (
              <Text style={styles.empty}>No alerts or notifications yet.</Text>
            ) : (
              notifications.map((n) => (
                <View key={n.id} style={[styles.card, SHADOW]}>
                  <Text style={styles.cardTitle}>{n.title}</Text>
                  <Text style={styles.meta}>{n.message}</Text>
                  {!!n.created_at && (
                    <Text style={[styles.meta, { fontSize: 10, color: COLORS.textMuted }]}>
                      {String(n.created_at).slice(0, 16)}
                    </Text>
                  )}
                </View>
              ))
            )
          )}
        </ScrollView>
      )}

      {/* + Sell / Edit Produce Modal */}
      <Modal visible={addModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingListing ? '✏️ Edit Produce Listing' : '🌱 List Fresh Produce for Sale'}
            </Text>
            <TextInput style={styles.input} placeholder="Crop / Product Name (e.g. Country Tomatoes)" value={cropName} onChangeText={setCropName} />
            {!editingListing && (
              <TextInput style={styles.input} placeholder="Category (Vegetables / Fruits / Grains)" value={category} onChangeText={setCategory} />
            )}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Quantity (kg)" keyboardType="numeric" value={qty} onChangeText={setQty} />
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Price ₹/kg" keyboardType="numeric" value={price} onChangeText={setPrice} />
            </View>
            <TextInput style={styles.input} placeholder="District (e.g. Coimbatore)" value={district} onChangeText={setDistrict} />
            <TouchableOpacity
              style={[styles.urgentToggle, isUrgent && { backgroundColor: COLORS.urgentSoft, borderColor: COLORS.urgent }]}
              onPress={() => setIsUrgent(!isUrgent)}
            >
              <Text style={{ fontWeight: '800', fontSize: 12, color: isUrgent ? COLORS.urgent : COLORS.textSecondary }}>
                {isUrgent ? '⚡ Urgent Rescue Sale (Featured Priority)' : '🌱 Standard Fresh Listing (Tap for Urgent)'}
              </Text>
            </TouchableOpacity>

            {editingListing && (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                {['Available', 'Sold'].map((st) => (
                  <TouchableOpacity
                    key={st}
                    style={[styles.chip, { flex: 1, alignItems: 'center' }, listingStatus === st && styles.chipActive]}
                    onPress={() => setListingStatus(st)}
                  >
                    <Text style={[styles.chipText, listingStatus === st && { color: '#fff' }]}>{st}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity style={[styles.btnGreen, { flex: 1, paddingVertical: 12 }]} onPress={handleSaveListing}>
                <Text style={styles.btnText}>{editingListing ? 'Save Changes' : 'Publish Produce'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnRed, { paddingVertical: 12 }]} onPress={() => setAddModal(false)}>
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Reply to Buyer Review Modal */}
      <Modal visible={Boolean(replyReview)} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>💬 Reply to {replyReview?.buyer_name}</Text>
            <Text style={styles.meta}>"{replyReview?.comment}"</Text>
            <TextInput
              style={[styles.input, { height: 85, textAlignVertical: 'top' }]}
              multiline
              placeholder="Write your thank-you or response *"
              value={replyText}
              onChangeText={setReplyText}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity style={[styles.btnGreen, { flex: 1, paddingVertical: 12 }]} onPress={handleReplyReview}>
                <Text style={styles.btnText}>Post Reply</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btnRed, { paddingVertical: 12 }]} onPress={() => setReplyReview(null)}>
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
  title: { fontSize: 19, fontWeight: '900', color: COLORS.text },
  addBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10 },
  addBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  langPill: {
    backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1',
    paddingHorizontal: 9, paddingVertical: 6, borderRadius: 999,
  },
  langPillText: { fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep },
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
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8, marginTop: 10,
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
  kpiRow: { flexDirection: 'row', gap: 8, marginVertical: 12 },
  kpi: { flex: 1, backgroundColor: '#f8fafc', borderRadius: 10, padding: 8, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  kpiVal: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  kpiLbl: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  tabBtn: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f1f5f9' },
  tabBtnActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, flex: 1, marginRight: 8 },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  btnGreen: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnBlue: { backgroundColor: COLORS.buyerBlue, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnAmber: { backgroundColor: '#d97706', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnRed: { backgroundColor: COLORS.danger, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  statusBox: { borderRadius: 10, padding: 12, borderWidth: 1, marginVertical: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#e2e8f0' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.text },
  replyBox: {
    marginTop: 8, backgroundColor: COLORS.primarySoft, padding: 10,
    borderRadius: 10, borderWidth: 1, borderColor: COLORS.primaryBorder,
  },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8,
  },
  urgentToggle: {
    marginTop: 10, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border,
    backgroundColor: '#f8fafc', alignItems: 'center',
  },
});
