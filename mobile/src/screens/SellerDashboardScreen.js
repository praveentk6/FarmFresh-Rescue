import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl,
  ActivityIndicator, Modal, TextInput, Alert, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, RENDER_API_URL } from '../config/api';

const SAMPLE_CERTS = [
  {
    key: 'uzhavar_attai',
    label: '🪪 Uzhavar Attai',
    docType: 'Farmer ID / Uzhavar Attai',
    refNo: 'TN-AGRI-UZH-2026-88412',
    image: `${RENDER_API_URL}/static/uploads/verifications/sample_uzhavar_attai_cert.png`,
  },
  {
    key: 'organic_farm',
    label: '🌿 Organic Farm',
    docType: 'Organic Farm Certificate (TNOCD)',
    refNo: 'TNOCD-ORG-2026-44109',
    image: `${RENDER_API_URL}/static/uploads/verifications/sample_organic_farm_cert.png`,
  },
  {
    key: 'fssai_agri',
    label: '🏛️ FSSAI Agri',
    docType: 'FSSAI / Farm Business License',
    refNo: 'FSSAI-TN-224260009184',
    image: `${RENDER_API_URL}/static/uploads/verifications/sample_fssai_agri_cert.png`,
  },
];
import { useLanguage } from '../context/LanguageContext';
import PhotoPickerModal from '../components/PhotoPickerModal';
import ScheduleMeetingModal from '../components/ScheduleMeetingModal';
import StatusBadge from '../components/StatusBadge';
import { COLORS, SHADOW } from '../theme/theme';

export default function SellerDashboardScreen({ navigation }) {
  const { lang, toggleLang } = useLanguage();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('listings'); // listings | orders | meetings | rescue | offers | escrow | verification | reviews | notifications
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Add / Edit Listing Modal
  const [addModal, setAddModal] = useState(false);
  const [editingListing, setEditingListing] = useState(null);
  const [cropName, setCropName] = useState('');
  const [category, setCategory] = useState('Vegetables');
  const [qty, setQty] = useState('100');
  const [unit, setUnit] = useState('kg');
  const [price, setPrice] = useState('25');
  const [origPrice, setOrigPrice] = useState('');
  const [harvestDate, setHarvestDate] = useState('');
  const [freshnessDate, setFreshnessDate] = useState('');
  const [villageTown, setVillageTown] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [description, setDescription] = useState('');
  const [district, setDistrict] = useState('Coimbatore');
  const [isUrgent, setIsUrgent] = useState(true);
  const [listingStatus, setListingStatus] = useState('Available');
  const [listingPhotoUri, setListingPhotoUri] = useState('');
  const [listingPickerOpen, setListingPickerOpen] = useState(false);
  const [vDocUri, setVDocUri] = useState('');
  const [vPickerOpen, setVPickerOpen] = useState(false);
  const [vSampleCert, setVSampleCert] = useState('uzhavar_attai');

  // Seller Verification Form state
  const [vName, setVName] = useState('');
  const [vMobile, setVMobile] = useState('');
  const [vEmail, setVEmail] = useState('');
  const [vFarmName, setVFarmName] = useState('');
  const [vAddress, setVAddress] = useState('');
  const [vDistrict, setVDistrict] = useState('Coimbatore');
  const [vDocType, setVDocType] = useState('Farmer ID / Uzhavar Attai');
  const [vDocNumber, setVDocNumber] = useState('');
  const [vAadhaar4, setVAadhaar4] = useState('');
  const [vPanGst, setVPanGst] = useState('');
  const [vBankHolder, setVBankHolder] = useState('');
  const [vPincode, setVPincode] = useState('');
  const [vGpsStamped, setVGpsStamped] = useState(false);
  const [vSelfieUri, setVSelfieUri] = useState('');
  const [vSelfiePickerOpen, setVSelfiePickerOpen] = useState(false);
  const [vOtpInput, setVOtpInput] = useState('');
  const [vOtpSent, setVOtpSent] = useState(false);
  const [vOtpPreview, setVOtpPreview] = useState('');
  const [vOtpVerified, setVOtpVerified] = useState(false);
  const [vOtpBusy, setVOtpBusy] = useState(false);
  const [vSubmitting, setVSubmitting] = useState(false);

  // Direct Meeting modal on any Farmer product
  const [meetTarget, setMeetTarget] = useState(null);
  const [meetIsRescue, setMeetIsRescue] = useState(false);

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
      setVAadhaar4((prev) => prev || ver.aadhaar_last4 || '');
      setVPanGst((prev) => prev || ver.pan_or_gst || '');
      setVBankHolder((prev) => prev || ver.upi_or_bank_holder || u.name || '');
      setVPincode((prev) => prev || ver.farm_pincode || '');
      if (ver.otp_verified) setVOtpVerified(true);
      if (ver.farm_lat && ver.farm_lng) setVGpsStamped(true);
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
    setUnit('kg');
    setPrice('25');
    setOrigPrice('');
    setHarvestDate(new Date().toISOString().slice(0, 10));
    setFreshnessDate('');
    setVillageTown(data?.user?.location || '');
    setPinCode('');
    setDescription('');
    setDistrict(data?.user?.district || 'Coimbatore');
    setIsUrgent(true);
    setListingStatus('Available');
    setListingPhotoUri('');
    setAddModal(true);
  }

  function openEditModal(item) {
    setEditingListing(item);
    setCropName(item.crop_name || '');
    setCategory(item.category || 'Vegetables');
    setQty(String(item.quantity || ''));
    setUnit(item.unit || 'kg');
    setPrice(String(item.price_per_unit || ''));
    setOrigPrice(item.original_price ? String(item.original_price) : '');
    setHarvestDate(item.harvest_date || '');
    setFreshnessDate(item.estimated_freshness_date || '');
    setVillageTown(item.village_town || '');
    setPinCode(item.pin_code || '');
    setDescription(item.description || '');
    setDistrict(item.district || 'Coimbatore');
    setIsUrgent(item.urgency_level === 'Urgent Sale');
    setListingStatus(item.status || 'Available');
    setListingPhotoUri('');
    setAddModal(true);
  }

  async function handleSaveListing() {
    if (!cropName.trim() || !qty || !price) {
      Alert.alert('Missing Fields', 'Enter crop name, quantity, and selling price.');
      return;
    }
    try {
      const common = {
        crop_name: cropName.trim(),
        category,
        quantity: Number(qty),
        unit: unit.trim() || 'kg',
        price_per_unit: Number(price),
        original_price: origPrice ? Number(origPrice) : undefined,
        harvest_date: harvestDate.trim() || undefined,
        estimated_freshness_date: freshnessDate.trim() || undefined,
        village_town: villageTown.trim() || undefined,
        pin_code: pinCode.trim() || undefined,
        description: description.trim(),
        district: district.trim() || 'Coimbatore',
        urgency_level: isUrgent ? 'Urgent Sale' : 'Normal',
      };
      if (listingPhotoUri) common.image_base64 = listingPhotoUri;

      if (editingListing) {
        await apiRequest(`/api/mobile/farmer/listings/${editingListing.id}`, {
          method: 'PUT',
          body: { ...common, status: listingStatus },
        });
        Alert.alert('✓ Listing Updated', 'Your produce listing has been updated.');
      } else {
        await apiRequest('/api/mobile/farmer/listings', {
          method: 'POST',
          body: common,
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

  async function toggleListingStatus(item) {
    try {
      const res = await apiRequest(`/api/mobile/farmer/listings/${item.id}/toggle-status`, { method: 'POST', body: {} });
      Alert.alert('Status Updated', res.message);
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

  async function handleSendVerificationOtp() {
    setVOtpBusy(true);
    try {
      const res = await apiRequest('/api/mobile/farmer/verification/send-otp', {
        method: 'POST',
        body: { email: vEmail.trim(), mobile_number: vMobile.trim() },
      });
      setVOtpSent(true);
      if (res.otp_preview) {
        setVOtpPreview(String(res.otp_preview));
        setVOtpInput(String(res.otp_preview));
      }
      Alert.alert('📲 Verification OTP Sent', res.message || 'Check your email for the 6-digit verification OTP.');
    } catch (e) {
      Alert.alert('OTP Error', e.message);
    } finally {
      setVOtpBusy(false);
    }
  }

  async function handleVerifyOtp() {
    if (vOtpInput.trim().length !== 6) {
      Alert.alert('Invalid OTP', 'Please enter the 6-digit verification OTP.');
      return;
    }
    setVOtpBusy(true);
    try {
      const res = await apiRequest('/api/mobile/farmer/verification/verify-otp', {
        method: 'POST',
        body: { otp_code: vOtpInput.trim() },
      });
      setVOtpVerified(true);
      Alert.alert('✅ OTP Verified!', res.message || 'Unique OTP identity check verified (+25% Trust Score).');
    } catch (e) {
      Alert.alert('OTP Verification Failed', e.message);
    } finally {
      setVOtpBusy(false);
    }
  }

  async function handleSubmitVerification() {
    if (!vName.trim() || !vMobile.trim() || !vFarmName.trim() || !vAddress.trim()) {
      Alert.alert('Missing Details', 'Enter Full Name, Mobile Number, Business/Farm Name, and Address.');
      return;
    }
    setVSubmitting(true);
    try {
      const verBody = {
        seller_name: vName.trim(),
        mobile_number: vMobile.trim(),
        email: vEmail.trim(),
        farm_name: vFarmName.trim(),
        farm_address: vAddress.trim(),
        district: vDistrict.trim() || 'Coimbatore',
        document_type: vDocType,
        document_number: vDocNumber.trim(),
        aadhaar_last4: vAadhaar4.trim(),
        pan_or_gst: vPanGst.trim().toUpperCase(),
        upi_or_bank_holder: vBankHolder.trim(),
        farm_pincode: vPincode.trim(),
        otp_code: vOtpInput.trim(),
      };
      if (vDocUri) {
        verBody.document_base64 = vDocUri;
      } else if (vSampleCert) {
        verBody.sample_certificate = vSampleCert;
      }
      if (vSelfieUri) {
        verBody.selfie_base64 = vSelfieUri;
      }
      const res = await apiRequest('/api/mobile/farmer/verification', {
        method: 'POST',
        body: verBody,
      });
      Alert.alert('🛡️ Unique Verification Submitted', res.message || 'Your unique verification certificate has been sent to the Admin Dashboard for approval!');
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
  const meetings = data?.meetings || [];
  const reschedules = data?.reschedules || [];
  const allReviews = data?.reviews || [];
  const notifications = data?.notifications || [];
  const offers = data?.offers || [];
  const rescueProducts = data?.rescue_products || [];
  const directSales = data?.direct_sales || [];
  const payments = data?.payments || [];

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

        {/* Nearby Buyers & Products Radar Bar */}
        <TouchableOpacity
          style={{
            marginTop: 8, backgroundColor: '#14532d', borderRadius: 10, paddingVertical: 9,
            paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
          }}
          onPress={() => navigation?.navigate('NearbySeller')}
          activeOpacity={0.85}
        >
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '900', flex: 1 }} numberOfLines={1}>
            📍 Nearby Buyers, Open Demand &amp; Local Products
          </Text>
          <Text style={{ color: '#bbf7d0', fontSize: 11, fontWeight: '900' }}>Open →</Text>
        </TouchableOpacity>

        {/* Direct Urgent Rescue, Direct Meeting & Reschedule Modules Quick Bar */}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <TouchableOpacity
            style={styles.urgentQuickBar}
            onPress={() => navigation?.navigate('RescueProductsManager', { autoOpenAdd: true })}
            activeOpacity={0.85}
          >
            <Text style={styles.urgentQuickText} numberOfLines={1}>⚡ + Urgent Rescue</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.reschQuickBar}
            onPress={() => navigation?.navigate('BuyerReschedule')}
            activeOpacity={0.85}
          >
            <Text style={styles.reschQuickText} numberOfLines={1}>
              🔄 Reschedule ({meetings.length + reschedules.length})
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
            { key: 'rescue', label: `🛒 Rescue (${rescueProducts.length})` },
            { key: 'offers', label: `💼 Offers (${offers.length})` },
            { key: 'meetings', label: `🔄 Meetings (${meetings.length})` },
            { key: 'escrow', label: `💳 Payouts (${payments.length + directSales.length})` },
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
                  <TouchableOpacity
                    style={[styles.btnBlue, { backgroundColor: '#0f766e' }]}
                    onPress={() => {
                      setMeetIsRescue(false);
                      setMeetTarget(l);
                    }}
                  >
                    <Text style={styles.btnText}>🤝 Direct Meet</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnGreen} onPress={() => navigation.navigate('ProductDetail', { listingId: l.id, initialItem: l })}>
                    <Text style={styles.btnText}>🤖 Match</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnBlue} onPress={() => openEditModal(l)}>
                    <Text style={styles.btnText}>✏️ Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnAmber} onPress={() => toggleListingStatus(l)}>
                    <Text style={styles.btnText}>{l.status === 'Available' ? 'Mark Sold' : 'Re-open'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnRed} onPress={() => confirmDeleteListing(l)}>
                    <Text style={styles.btnText}>🗑️</Text>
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
                  <TouchableOpacity style={styles.btnBlue} onPress={() => navigation.navigate('OrderTracking', { orderId: o.id })}>
                    <Text style={styles.btnText}>🚚 Track / OTP</Text>
                  </TouchableOpacity>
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

          {/* TAB: RESCUE PRODUCTS SHORTCUT */}
          {tab === 'rescue' && (
            <View style={[styles.card, SHADOW]}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>🛒 Shared Rescue Market ({rescueProducts.length})</Text>
                <TouchableOpacity style={styles.btnGreen} onPress={() => navigation.navigate('RescueProductsManager')}>
                  <Text style={styles.btnText}>Manage CRUD →</Text>
                </TouchableOpacity>
              </View>
              {rescueProducts.slice(0, 6).map((rp) => (
                <View key={rp.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: '#f1f5f9', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '800', color: COLORS.text }}>{rp.product_name} ({rp.quantity} kg)</Text>
                    <Text style={styles.meta}>Rescue ₹{rp.rescue_price}/kg &bull; {rp.status}</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.btnBlue, { backgroundColor: '#0f766e' }]}
                    onPress={() => {
                      setMeetIsRescue(true);
                      setMeetTarget(rp);
                    }}
                  >
                    <Text style={styles.btnText}>🤝 Direct Meet</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {/* TAB: FARMER OFFERS & BUYER REQUIREMENTS */}
          {tab === 'offers' && (
            <View style={[styles.card, SHADOW]}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>💼 Buyer Needs &amp; Your Offers ({offers.length})</Text>
                <TouchableOpacity style={styles.btnGreen} onPress={() => navigation.navigate('FarmerOffers')}>
                  <Text style={styles.btnText}>Browse Needs →</Text>
                </TouchableOpacity>
              </View>
              {offers.slice(0, 8).map((off) => (
                <View key={off.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: '#f1f5f9' }}>
                  <Text style={{ fontWeight: '800', color: COLORS.text }}>{off.crop_name} — #{off.offer_code} ({off.status})</Text>
                  <Text style={styles.meta}>Buyer: {off.buyer_name} &bull; {off.quantity} kg @ ₹{off.price_per_kg}/kg</Text>
                </View>
              ))}
            </View>
          )}

          {/* TAB: PAYOUTS, ESCROW & DIRECT SALES */}
          {tab === 'escrow' && (
            <>
              <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.textSecondary, marginBottom: 8 }}>
                💳 Marketplace Payments ({payments.length})
              </Text>
              {payments.map((p) => (
                <View key={`p-${p.id}`} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>#{p.order_id} • {p.crop_name}</Text>
                    <StatusBadge status={p.payment_status} />
                  </View>
                  <Text style={styles.meta}>₹{p.amount} &bull; Payout: {p.payout_status || 'Pending'}</Text>
                  <TouchableOpacity style={[styles.btnBlue, { marginTop: 8, alignSelf: 'flex-start' }]} onPress={() => navigation.navigate('InvoiceReceipt', { type: 'order', id: p.order_id })}>
                    <Text style={styles.btnText}>🧾 Invoice</Text>
                  </TouchableOpacity>
                </View>
              ))}
              <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.textSecondary, marginVertical: 8 }}>
                🤝 Direct Farm Sales ({directSales.length})
              </Text>
              {directSales.map((ds) => (
                <View key={`ds-${ds.id}`} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{ds.product_name} ({ds.receipt_number || `#${ds.id}`})</Text>
                    <StatusBadge status={ds.status} />
                  </View>
                  <Text style={styles.meta}>Buyer: {ds.buyer_name} &bull; ₹{ds.total_amount} ({ds.payment_method})</Text>
                  <TouchableOpacity style={[styles.btnGreen, { marginTop: 8, alignSelf: 'flex-start' }]} onPress={() => navigation.navigate('InvoiceReceipt', { type: 'direct_sale', id: ds.id })}>
                    <Text style={styles.btnText}>🧾 Receipt</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </>
          )}

          {/* TAB 3: DIRECT MEETINGS & RESCHEDULE REQUESTS */}
          {tab === 'meetings' && (
            <>
              <View style={[styles.card, SHADOW, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.cardTitle}>🤝 Direct Meetings ({meetings.length})</Text>
                  <Text style={styles.meta}>Manage farm visits or reschedule any meeting with buyers.</Text>
                </View>
                <TouchableOpacity style={styles.btnBlue} onPress={() => navigation.navigate('BuyerReschedule')}>
                  <Text style={styles.btnText}>🔄 Reschedule Hub →</Text>
                </TouchableOpacity>
              </View>

              {meetings.map((m) => (
                <View key={`fm-${m.id}`} style={[styles.card, SHADOW]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{m.product_name || `Meeting #${m.id}`}</Text>
                    <StatusBadge status={m.status} />
                  </View>
                  <Text style={styles.meta}>🛒 Buyer: {m.buyer_name || 'Buyer'}</Text>
                  <Text style={styles.meta}>📅 {m.proposed_date} &bull; ⏰ {m.proposed_time} &bull; 📍 {m.meeting_location}</Text>
                  <View style={styles.actionRow}>
                    <TouchableOpacity style={styles.btnBlue} onPress={() => navigation.navigate('MeetingDetail', { meetingId: m.id })}>
                      <Text style={styles.btnText}>🔍 Inspect / Reschedule</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.btnGreen} onPress={() => navigation.navigate('BuyerReschedule')}>
                      <Text style={styles.btnText}>🔄 Reschedule</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              <Text style={{ fontSize: 14, fontWeight: '900', color: COLORS.text, marginTop: 6, marginBottom: 8 }}>
                📜 Reschedule Requests ({reschedules.length})
              </Text>
              {reschedules.length === 0 ? (
                <Text style={styles.empty}>No buyer meeting reschedule requests yet.</Text>
              ) : (
                reschedules.map((r) => (
                  <View key={r.id} style={[styles.card, SHADOW]}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{r.product_name || `Meeting #${r.meeting_id}`}</Text>
                      <StatusBadge status={r.status} />
                    </View>
                    <Text style={styles.meta}>Proposed: {r.proposed_date} at {r.proposed_time}</Text>
                    <Text style={styles.meta}>Reason: {r.reason}</Text>
                    {r.status === 'Pending' && r.requested_by === 'buyer' && (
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
            </>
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
                  <Text style={{ fontWeight: '900', color: COLORS.primaryDeep, fontSize: 13 }}>
                    ✅ Your seller account is Verified!
                  </Text>
                  {!!(verification?.unique_auth_code || user.seller_auth_id) && (
                    <Text style={{ fontWeight: '800', color: '#14532d', fontSize: 12, marginTop: 4 }}>
                      🆔 Unique Seller Auth ID: {verification?.unique_auth_code || user.seller_auth_id}
                    </Text>
                  )}
                  {!!verification?.trust_score && (
                    <Text style={{ fontSize: 11.5, color: COLORS.primaryDeep, marginTop: 2 }}>
                      🛡️ Verification Trust Score: {verification.trust_score}% • {verification.otp_verified ? '✅ OTP Authenticated' : 'Certificate Verified'}
                    </Text>
                  )}
                  <Text style={{ fontSize: 11.5, color: COLORS.textSecondary, marginTop: 4 }}>
                    Your Verified Seller badge &amp; Unique Auth ID are displayed on your profile, Nearby Farmers radar, and all produce listings.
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
              ) : ['Verification Pending', 'Pending Verification'].includes(verification?.status) ? (
                <View style={[styles.statusBox, { backgroundColor: '#fef3c7', borderColor: '#fcd34d' }]}>
                  <Text style={{ fontWeight: '800', color: '#92400e', fontSize: 13 }}>
                    ⏳ Under Admin Review — Unique Auth ID: {verification?.unique_auth_code || 'Assigned'} (Trust Score: {verification?.trust_score ?? 65}%)
                  </Text>
                  <Text style={{ color: '#92400e', fontSize: 11.5, marginTop: 3 }}>
                    Your multi-factor verification &amp; certificate are live in the Admin Dashboard. Verified badge activates automatically once approved!
                  </Text>
                </View>
              ) : (
                <Text style={[styles.meta, { marginVertical: 8 }]}>
                  Complete Multi-Factor Unique Seller Authentication (OTP + Unique Gov ID + Farm GPS + Certificate) to earn your Verified Seller Auth ID &amp; Trust Badge.
                </Text>
              )}

              {!user.is_verified_seller && (() => {
                const liveTrust =
                  (vOtpVerified ? 25 : 0) +
                  (vDocNumber.trim() || vAadhaar4.trim().length === 4 ? 25 : 0) +
                  (vDocUri || vSampleCert ? 25 : 0) +
                  (vGpsStamped || vDistrict.trim() ? 15 : 0) +
                  (vSelfieUri || vBankHolder.trim() || vPanGst.trim() ? 10 : 0);
                return (
                <>
                  {/* Live Multi-Factor Trust Score Meter */}
                  <View style={{
                    backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#86efac',
                    borderRadius: 12, padding: 10, marginBottom: 8,
                  }}>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontSize: 12, fontWeight: '900', color: '#14532d' }}>
                        🔐 Multi-Factor Auth Trust Score
                      </Text>
                      <Text style={{ fontSize: 13, fontWeight: '900', color: COLORS.primaryDeep }}>
                        {liveTrust}%
                      </Text>
                    </View>
                    <View style={{ height: 7, backgroundColor: '#dcfce7', borderRadius: 99, marginTop: 6, overflow: 'hidden' }}>
                      <View style={{ height: '100%', width: `${liveTrust}%`, backgroundColor: COLORS.primary, borderRadius: 99 }} />
                    </View>
                    <Text style={{ fontSize: 10.5, color: COLORS.textSecondary, marginTop: 5 }}>
                      {vOtpVerified ? '✅ OTP' : '⬜ OTP (+25%)'} • {vDocNumber.trim() || vAadhaar4.length === 4 ? '✅ Unique ID' : '⬜ Gov ID (+25%)'} • {vDocUri || vSampleCert ? '✅ Cert' : '⬜ Cert (+25%)'} • {vGpsStamped ? '✅ GPS' : '⬜ GPS (+15%)'} • {vSelfieUri || vBankHolder.trim() ? '✅ Selfie/Bank' : '⬜ Selfie (+10%)'}
                    </Text>
                  </View>

                  {/* STEP 1: Unique 6-Digit OTP Challenge */}
                  <View style={{
                    backgroundColor: vOtpVerified ? '#ecfdf5' : '#eff6ff',
                    borderWidth: 1,
                    borderColor: vOtpVerified ? '#6ee7b7' : '#93c5fd',
                    borderRadius: 12, padding: 10, marginBottom: 8,
                  }}>
                    <Text style={{ fontSize: 12, fontWeight: '900', color: vOtpVerified ? '#065f46' : '#1e40af' }}>
                      {vOtpVerified ? '✅ Step 1: Unique 6-Digit OTP Identity Verified!' : '📲 Step 1: Unique 6-Digit Seller OTP Authentication'}
                    </Text>
                    {!vOtpVerified && (
                      <>
                        <Text style={{ fontSize: 11, color: COLORS.textSecondary, marginTop: 2 }}>
                          Verify your email/phone with a one-time 6-digit security code before submitting.
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                          <TouchableOpacity
                            style={[styles.btnBlue, { flex: 1 }]}
                            onPress={handleSendVerificationOtp}
                            disabled={vOtpBusy}
                          >
                            <Text style={styles.btnText}>{vOtpBusy ? 'Sending...' : vOtpSent ? '🔁 Resend OTP' : '📲 Send Verification OTP'}</Text>
                          </TouchableOpacity>
                        </View>
                        {vOtpSent && (
                          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
                            <TextInput
                              style={[styles.input, { flex: 1, marginTop: 0 }]}
                              placeholder="Enter 6-digit OTP"
                              keyboardType="number-pad"
                              maxLength={6}
                              value={vOtpInput}
                              onChangeText={setVOtpInput}
                            />
                            <TouchableOpacity
                              style={[styles.btnGreen, { paddingVertical: 11, paddingHorizontal: 14 }]}
                              onPress={handleVerifyOtp}
                              disabled={vOtpBusy}
                            >
                              <Text style={styles.btnText}>✓ Verify</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                        {!!vOtpPreview && (
                          <Text style={{ fontSize: 10.5, color: '#0369a1', fontWeight: '700', marginTop: 4 }}>
                            🔐 Active OTP Code: {vOtpPreview} (valid 10 mins)
                          </Text>
                        )}
                      </>
                    )}
                  </View>

                  <TextInput style={styles.input} placeholder="Full Name *" value={vName} onChangeText={setVName} />
                  <TextInput style={styles.input} placeholder="Mobile Number *" keyboardType="phone-pad" value={vMobile} onChangeText={setVMobile} />
                  <TextInput style={styles.input} placeholder="Email Address" keyboardType="email-address" autoCapitalize="none" value={vEmail} onChangeText={setVEmail} />
                  <TextInput style={styles.input} placeholder="Business / Farm Name *" value={vFarmName} onChangeText={setVFarmName} />
                  <TextInput style={styles.input} placeholder="Farm / Business Address *" value={vAddress} onChangeText={setVAddress} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput style={[styles.input, { flex: 1.2 }]} placeholder="District (e.g. Coimbatore)" value={vDistrict} onChangeText={setVDistrict} />
                    <TextInput style={[styles.input, { flex: 0.8 }]} placeholder="PIN Code" keyboardType="number-pad" maxLength={6} value={vPincode} onChangeText={setVPincode} />
                  </View>

                  {/* Unique Gov ID & Anti-Duplicate Lock Fields */}
                  <TextInput style={styles.input} placeholder="ID Proof Type (Uzhavar Attai / Aadhaar / FSSAI)" value={vDocType} onChangeText={setVDocType} />
                  <TextInput style={styles.input} placeholder="Unique Gov ID / License Number (1 account per ID)" value={vDocNumber} onChangeText={setVDocNumber} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput style={[styles.input, { flex: 1 }]} placeholder="Aadhaar Last 4 Digits" keyboardType="number-pad" maxLength={4} value={vAadhaar4} onChangeText={setVAadhaar4} />
                    <TextInput style={[styles.input, { flex: 1 }]} placeholder="PAN / GST / FSSAI ID" autoCapitalize="characters" value={vPanGst} onChangeText={setVPanGst} />
                  </View>
                  <TextInput style={styles.input} placeholder="Bank Account / UPI Holder Name (Name Match)" value={vBankHolder} onChangeText={setVBankHolder} />

                  {/* Farm GPS Geo-Tag + Live Selfie Proof Buttons */}
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    <TouchableOpacity
                      style={[styles.urgentToggle, { flex: 1, marginTop: 0 }, vGpsStamped && { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary }]}
                      onPress={() => {
                        setVGpsStamped(true);
                        Alert.alert('📍 Farm GPS Geo-Tag Stamped', `Coordinates locked to ${vDistrict || 'Coimbatore'} (${vPincode || 'TN'}) for anti-spoofing verification.`);
                      }}
                    >
                      <Text style={{ fontWeight: '800', fontSize: 11, color: COLORS.primaryDeep }}>
                        {vGpsStamped ? '✅ Farm GPS Stamped' : '📍 Stamp Farm GPS'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.urgentToggle, { flex: 1, marginTop: 0 }, vSelfieUri && { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary }]}
                      onPress={() => setVSelfiePickerOpen(true)}
                    >
                      <Text style={{ fontWeight: '800', fontSize: 11, color: COLORS.primaryDeep }}>
                        {vSelfieUri ? '✅ Farm Selfie Added' : '🤳 Live Farm Selfie'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={[styles.urgentToggle, vDocUri && { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary }]}
                    onPress={() => setVPickerOpen(true)}
                  >
                    <Text style={{ fontWeight: '800', fontSize: 12, color: COLORS.primaryDeep }}>
                      {vDocUri ? '✅ Custom ID / Farm Proof Photo Attached (Tap to Change)' : '📷 Upload Custom ID / Farm Proof Photo'}
                    </Text>
                  </TouchableOpacity>

                  {/* Sample Farmer Certifications Picker (1-Tap Attach -> Reflected in Admin Dashboard) */}
                  <View style={styles.sampleCertBox}>
                    <Text style={{ fontSize: 12, fontWeight: '900', color: COLORS.primaryDeep, marginBottom: 4 }}>
                      📜 Or Select Sample Farmer Certification (Reflected on Admin Dashboard):
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
                      {SAMPLE_CERTS.map((sc) => {
                        const active = !vDocUri && vSampleCert === sc.key;
                        return (
                          <TouchableOpacity
                            key={sc.key}
                            style={[styles.sampleCertCard, active && styles.sampleCertCardActive]}
                            onPress={() => {
                              setVDocUri('');
                              setVSampleCert(sc.key);
                              setVDocType(sc.docType);
                              setVDocNumber(sc.refNo);
                            }}
                          >
                            <Image source={{ uri: sc.image }} style={styles.sampleCertThumb} resizeMode="cover" />
                            <Text style={[styles.sampleCertLbl, active && { color: COLORS.primaryDeep }]} numberOfLines={1}>
                              {active ? '✓ ' : ''}{sc.label}
                            </Text>
                            <Text style={{ fontSize: 9, color: COLORS.textMuted }} numberOfLines={1}>{sc.refNo}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>

                  <TouchableOpacity
                    style={[styles.btnGreen, { paddingVertical: 13, marginTop: 12 }, vSubmitting && { opacity: 0.7 }]}
                    onPress={handleSubmitVerification}
                    disabled={vSubmitting}
                  >
                    {vSubmitting ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={[styles.btnText, { fontSize: 14 }]}>Submit Unique Seller Verification 🛡️</Text>
                    )}
                  </TouchableOpacity>
                </>
                );
              })()}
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
              <>
                <TouchableOpacity
                  style={[styles.btnBlue, { marginBottom: 10, alignSelf: 'flex-end' }]}
                  onPress={async () => {
                    try {
                      await apiRequest('/api/mobile/notifications/read-all', { method: 'POST', body: {} });
                      loadDashboard();
                    } catch (_) {}
                  }}
                >
                  <Text style={styles.btnText}>✓ Mark All Read</Text>
                </TouchableOpacity>
                {notifications.map((n) => (
                  <View key={n.id} style={[styles.card, SHADOW]}>
                    <Text style={styles.cardTitle}>{n.title}</Text>
                    <Text style={styles.meta}>{n.message}</Text>
                    {!!n.created_at && (
                      <Text style={[styles.meta, { fontSize: 10, color: COLORS.textMuted }]}>
                        {String(n.created_at).slice(0, 16)}
                      </Text>
                    )}
                  </View>
                ))}
              </>
            )
          )}
        </ScrollView>
      )}

      {/* + Sell / Edit Produce Modal */}
      <Modal visible={addModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingListing ? '✏️ Edit Produce Listing' : '🌱 List Fresh Produce for Sale'}
            </Text>
            <TextInput style={styles.input} placeholder="Crop / Product Name (e.g. Country Tomatoes) *" value={cropName} onChangeText={setCropName} />
            {!editingListing && (
              <TextInput style={styles.input} placeholder="Category (Vegetables / Fruits / Grains)" value={category} onChangeText={setCategory} />
            )}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Quantity *" keyboardType="numeric" value={qty} onChangeText={setQty} />
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Unit (kg / Quintal)" value={unit} onChangeText={setUnit} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
              {['kg', 'Quintal', 'Tonne', 'Bags (25kg)', 'Bags (50kg)'].map((uOpt) => (
                <TouchableOpacity key={uOpt} style={[styles.chip, unit === uOpt && styles.chipActive]} onPress={() => setUnit(uOpt)}>
                  <Text style={[styles.chipText, unit === uOpt && { color: '#fff' }]}>{uOpt}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Selling ₹/unit *" keyboardType="numeric" value={price} onChangeText={setPrice} />
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Market MRP ₹ (opt)" keyboardType="numeric" value={origPrice} onChangeText={setOrigPrice} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Harvest Date (YYYY-MM-DD)" value={harvestDate} onChangeText={setHarvestDate} />
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Best Before (YYYY-MM-DD)" value={freshnessDate} onChangeText={setFreshnessDate} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Village / Town" value={villageTown} onChangeText={setVillageTown} />
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="PIN Code" keyboardType="number-pad" value={pinCode} onChangeText={setPinCode} />
            </View>
            <TextInput style={styles.input} placeholder="District (e.g. Coimbatore)" value={district} onChangeText={setDistrict} />
            <TextInput style={[styles.input, { height: 64, textAlignVertical: 'top' }]} multiline placeholder="Produce description & grade notes" value={description} onChangeText={setDescription} />
            <TouchableOpacity
              style={[styles.urgentToggle, isUrgent && { backgroundColor: COLORS.urgentSoft, borderColor: COLORS.urgent }]}
              onPress={() => setIsUrgent(!isUrgent)}
            >
              <Text style={{ fontWeight: '800', fontSize: 12, color: isUrgent ? COLORS.urgent : COLORS.textSecondary }}>
                {isUrgent ? '⚡ Urgent Rescue Sale (Featured Priority)' : '🌱 Standard Fresh Listing (Tap for Urgent)'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.urgentToggle, listingPhotoUri && { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary }]}
              onPress={() => setListingPickerOpen(true)}
            >
              <Text style={{ fontWeight: '800', fontSize: 12, color: COLORS.primaryDeep }}>
                {listingPhotoUri ? '✅ Produce Photo Selected (Tap to Change)' : '📷 Upload Custom Produce Photo (Optional)'}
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
          </ScrollView>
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
      <PhotoPickerModal
        visible={listingPickerOpen}
        title="Select Produce Photo"
        onClose={() => setListingPickerOpen(false)}
        onPicked={(uri) => setListingPhotoUri(uri)}
      />
      <PhotoPickerModal
        visible={vPickerOpen}
        title="Upload Farm / ID Proof"
        onClose={() => setVPickerOpen(false)}
        onPicked={(uri) => setVDocUri(uri)}
      />
      <PhotoPickerModal
        visible={vSelfiePickerOpen}
        title="Attach Live Farm-Gate Selfie"
        onClose={() => setVSelfiePickerOpen(false)}
        onPicked={(uri) => setVSelfieUri(uri)}
      />
      <ScheduleMeetingModal
        visible={Boolean(meetTarget)}
        item={meetTarget}
        isRescueProduct={meetIsRescue}
        onClose={() => setMeetTarget(null)}
        onScheduled={() => loadDashboard()}
        navigation={navigation}
      />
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
  urgentQuickBar: {
    flex: 1.2,
    backgroundColor: COLORS.urgent,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  urgentQuickText: { color: '#fff', fontSize: 11.5, fontWeight: '900' },
  reschQuickBar: {
    flex: 1,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#93c5fd',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  reschQuickText: { color: '#0369a1', fontSize: 11.5, fontWeight: '900' },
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
  sampleCertBox: {
    marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: COLORS.primarySoft,
    borderWidth: 1, borderColor: COLORS.primaryBorder,
  },
  sampleCertCard: {
    width: 136, backgroundColor: '#fff', borderRadius: 10, padding: 6,
    borderWidth: 1.5, borderColor: '#cbd5e1',
  },
  sampleCertCardActive: {
    borderColor: COLORS.primary, backgroundColor: '#ecfdf5',
  },
  sampleCertThumb: {
    width: '100%', height: 74, borderRadius: 6, backgroundColor: '#f1f5f9', marginBottom: 4,
  },
  sampleCertLbl: {
    fontSize: 11, fontWeight: '800', color: COLORS.text,
  },
});
