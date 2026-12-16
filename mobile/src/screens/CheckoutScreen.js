import React, { useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, Modal, Image, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { apiRequest, getApiBaseUrl, getAuthToken, resolveImageUrl } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

const UPI_APPS = ['Google Pay', 'PhonePe', 'Paytm', 'BHIM UPI', 'Other UPI'];

export default function CheckoutScreen({ route, navigation }) {
  const { listing } = route.params;
  const { user } = useAuth();
  const { tr } = useLanguage();
  const unitPrice = Number(listing.price_per_unit ?? listing.rescue_price ?? 0);
  const maxStock = Math.max(1, Number(listing.available_stock ?? listing.quantity ?? 50));

  const [qty, setQty] = useState(Math.min(10, maxStock));
  const [deliveryMode, setDeliveryMode] = useState('pickup');
  const [address, setAddress] = useState(user?.location || user?.district || '');
  const [payMethod, setPayMethod] = useState('QR'); // QR | COD | RAZORPAY_WEB
  const [busy, setBusy] = useState(false);

  // Scan & Pay QR Modal State
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [qrSession, setQrSession] = useState(null);
  const [upiApp, setUpiApp] = useState('Google Pay');
  const [utrNumber, setUtrNumber] = useState('');
  const [payerUpi, setPayerUpi] = useState('');

  // In-App Razorpay Standard Checkout WebView Modal
  const [razorpayWebUrl, setRazorpayWebUrl] = useState('');
  const [activeOrderId, setActiveOrderId] = useState(null);

  const deliveryFee = deliveryMode === 'delivery' ? 60 : 0;
  const subtotal = Math.round(qty * unitPrice * 100) / 100;
  const total = Math.round((subtotal + deliveryFee) * 100) / 100;

  async function handleProceed() {
    if (deliveryMode === 'delivery' && !address.trim()) {
      Alert.alert('Address Required', 'Please enter your delivery address.');
      return;
    }
    setBusy(true);
    try {
      // 1. Create pending marketplace order on Flask backend
      const ord = await apiRequest('/api/mobile/orders/create', {
        method: 'POST',
        body: {
          listing_id: listing.listing_id || listing.id,
          quantity: qty,
          delivery_mode: deliveryMode,
          delivery_address: address.trim(),
        },
      });

      if (payMethod === 'COD') {
        const codRes = await apiRequest('/api/payment/cod', {
          method: 'POST',
          body: {
            order_id: ord.order_id,
            quantity: qty,
            delivery_charges: deliveryFee,
            delivery_address: address.trim(),
          },
        });
        Alert.alert(
          '✅ COD Order Confirmed!',
          `Order #ORD-${ord.order_id} placed!\nTransaction: ${codRes.transaction_id}\nPay ₹${total.toFixed(2)} upon delivery.`,
          [{ text: 'View My Orders', onPress: () => navigation.navigate('MainTabs', { screen: 'DashboardTab' }) }]
        );
        return;
      }

      if (payMethod === 'RAZORPAY_WEB') {
        const token = getAuthToken() || '';
        const nextPath = `/checkout/${ord.order_id}`;
        const bridgeUrl = `${getApiBaseUrl()}/api/mobile/webview-bridge?token=${encodeURIComponent(token)}&next=${encodeURIComponent(nextPath)}`;
        setActiveOrderId(ord.order_id);
        setRazorpayWebUrl(bridgeUrl);
        return;
      }

      // 2. Initiate Scan & Pay Razorpay UPI QR session
      const qrRes = await apiRequest('/api/payment/qr/initiate', {
        method: 'POST',
        body: {
          order_id: ord.order_id,
          quantity: qty,
          delivery_mode: deliveryMode,
          delivery_charges: deliveryFee,
          delivery_address: address.trim(),
        },
      });
      setQrSession({
        ...qrRes,
        order_id: ord.order_id,
        qr_image_url: resolveImageUrl(qrRes.qr_image_url || '/static/images/farmfresh_razorpay_qr.png'),
      });
      setUtrNumber('');
      setQrModalVisible(true);
    } catch (err) {
      Alert.alert('Checkout Error', err.message || 'Could not start checkout.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmQr() {
    const cleanUtr = utrNumber.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (cleanUtr.length < 6) {
      Alert.alert('Invalid UTR', 'Please enter a valid 6–30 character UPI UTR / Reference number from your UPI app.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest('/api/payment/qr/confirm', {
        method: 'POST',
        body: {
          order_id: qrSession.order_id,
          transaction_id: qrSession.transaction_id,
          qr_reference: qrSession.qr_reference,
          utr_number: cleanUtr,
          upi_app: upiApp,
          payer_upi_id: payerUpi.trim(),
        },
      });
      setQrModalVisible(false);
      Alert.alert(
        '🎉 UPI QR Payment Confirmed!',
        `Order #ORD-${qrSession.order_id} is Paid!\nUTR: ${res.utr_number}\nInvoice: ${res.transaction_id}`,
        [{ text: 'View My Orders', onPress: () => navigation.navigate('MainTabs', { screen: 'DashboardTab' }) }]
      );
    } catch (err) {
      Alert.alert('Verification Failed', err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        {/* Product Summary */}
        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>📦 {listing.crop_name || listing.product_name}</Text>
          <Text style={styles.sub}>
            Farmer: {listing.farmer_name} &bull; ₹{unitPrice.toFixed(2)} / {listing.unit || 'kg'}
          </Text>

          <View style={styles.qtyRow}>
            <Text style={{ fontWeight: '700', color: COLORS.text }}>Quantity ({listing.unit || 'kg'}):</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TouchableOpacity style={styles.qtyBtn} onPress={() => setQty(Math.max(1, qty - 5))}>
                <Text style={styles.qtyBtnText}>−</Text>
              </TouchableOpacity>
              <Text style={styles.qtyVal}>{qty.toFixed(0)}</Text>
              <TouchableOpacity style={styles.qtyBtn} onPress={() => setQty(Math.min(maxStock, qty + 5))}>
                <Text style={styles.qtyBtnText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Delivery Options */}
        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>🚚 {tr('Delivery Method', 'டெலிவரி முறை')}</Text>
          <TouchableOpacity
            style={[styles.optionCard, deliveryMode === 'pickup' && styles.optionActive]}
            onPress={() => setDeliveryMode('pickup')}
          >
            <Text style={styles.optionTitle}>Direct Farmgate Pickup (Free — ₹0)</Text>
            <Text style={styles.optionSub}>Collect directly from {listing.district}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.optionCard, deliveryMode === 'delivery' && styles.optionActive]}
            onPress={() => setDeliveryMode('delivery')}
          >
            <Text style={styles.optionTitle}>Agri-Logistics Delivery (+₹60)</Text>
            <Text style={styles.optionSub}>Regional tempo/van delivery to your address</Text>
          </TouchableOpacity>

          <TextInput
            style={styles.input}
            placeholder="Delivery / handover address"
            value={address}
            onChangeText={setAddress}
          />
        </View>

        {/* Payment Method */}
        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>💳 {tr('Payment Method', 'கட்டண முறை')}</Text>

          <TouchableOpacity
            style={[styles.optionCard, payMethod === 'QR' && styles.optionActive]}
            onPress={() => setPayMethod('QR')}
          >
            <Text style={styles.optionTitle}>📱 Scan & Pay — Razorpay BHIM UPI QR</Text>
            <Text style={styles.optionSub}>Recommended • Scan with GPay, PhonePe, Paytm, BHIM & enter UTR</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.optionCard, payMethod === 'RAZORPAY_WEB' && styles.optionActive]}
            onPress={() => setPayMethod('RAZORPAY_WEB')}
          >
            <Text style={styles.optionTitle}>🌐 Razorpay Online (Cards / NetBanking)</Text>
            <Text style={styles.optionSub}>Opens Razorpay Standard Checkout in secure browser</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.optionCard, payMethod === 'COD' && styles.optionActive]}
            onPress={() => setPayMethod('COD')}
          >
            <Text style={styles.optionTitle}>💵 Cash on Delivery (COD)</Text>
            <Text style={styles.optionSub}>Pay cash upon physical produce handover</Text>
          </TouchableOpacity>
        </View>

        {/* Totals */}
        <View style={[styles.card, SHADOW]}>
          <View style={styles.totalRow}>
            <Text style={styles.sub}>Subtotal ({qty} × ₹{unitPrice.toFixed(0)})</Text>
            <Text style={{ fontWeight: '700' }}>₹{subtotal.toFixed(2)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.sub}>Delivery Charges</Text>
            <Text style={{ fontWeight: '700' }}>₹{deliveryFee.toFixed(2)}</Text>
          </View>
          <View style={[styles.totalRow, { borderTopWidth: 1, borderColor: COLORS.border, paddingTop: 10, marginTop: 6 }]}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: COLORS.text }}>Total Payable</Text>
            <Text style={{ fontSize: 22, fontWeight: '900', color: COLORS.primaryDark }}>₹{total.toFixed(2)}</Text>
          </View>

          <TouchableOpacity style={styles.payBtn} onPress={handleProceed} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : (
              <Text style={styles.payBtnText}>
                {payMethod === 'QR'
                  ? `📱 Scan QR & Pay ₹${total.toFixed(2)}`
                  : payMethod === 'COD'
                  ? `💵 Confirm COD Order (₹${total.toFixed(2)})`
                  : `🔒 Pay with Razorpay (₹${total.toFixed(2)})`}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* In-App Razorpay Standard Checkout WebView Modal */}
      <Modal visible={Boolean(razorpayWebUrl)} animationType="slide" onRequestClose={() => setRazorpayWebUrl('')}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={styles.modalHeader}>
            <Text style={{ color: '#fff', fontWeight: '900', fontSize: 15 }}>
              🔒 Razorpay Checkout {activeOrderId ? `• #ORD-${activeOrderId}` : ''}
            </Text>
            <TouchableOpacity
              onPress={() => {
                setRazorpayWebUrl('');
                navigation.navigate('MainTabs', { screen: 'DashboardTab' });
              }}
            >
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>Done ✕</Text>
            </TouchableOpacity>
          </View>
          {Boolean(razorpayWebUrl) && (
            <WebView
              source={{ uri: razorpayWebUrl }}
              javaScriptEnabled
              domStorageEnabled
              onNavigationStateChange={(navState) => {
                if (navState.url && navState.url.includes('/invoice')) {
                  setRazorpayWebUrl('');
                  navigation.navigate('InvoiceReceipt', { type: 'order', id: activeOrderId });
                }
              }}
            />
          )}
        </SafeAreaView>
      </Modal>

      {/* Scan & Pay Razorpay BHIM UPI QR Modal */}
      <Modal visible={qrModalVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={{ color: '#fff', fontWeight: '900', fontSize: 16 }}>📱 Scan & Pay — Razorpay UPI QR</Text>
                <TouchableOpacity onPress={() => setQrModalVisible(false)}>
                  <Text style={{ color: '#fff', fontSize: 22, fontWeight: '800' }}>×</Text>
                </TouchableOpacity>
              </View>

              <View style={{ padding: 16, alignItems: 'center' }}>
                <View style={styles.amountPill}>
                  <Text style={{ fontWeight: '900', color: COLORS.primaryDeep, fontSize: 16 }}>
                    Pay Exactly: ₹{Number(qrSession?.amount || total).toFixed(2)}
                  </Text>
                </View>

                {!!qrSession?.qr_image_url && (
                  <Image
                    source={{ uri: qrSession.qr_image_url }}
                    style={styles.qrImg}
                    resizeMode="contain"
                  />
                )}

                <Text style={{ fontSize: 12, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 12 }}>
                  Scan with GPay, PhonePe, Paytm, or BHIM and enter your 12-digit UTR below:
                </Text>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 12 }}>
                  {UPI_APPS.map((app) => (
                    <TouchableOpacity
                      key={app}
                      style={[styles.appPill, upiApp === app && styles.appPillActive]}
                      onPress={() => setUpiApp(app)}
                    >
                      <Text style={[styles.appPillText, upiApp === app && { color: COLORS.primaryDeep }]}>{app}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <TextInput
                  style={[styles.input, { width: '100%' }]}
                  placeholder="Enter 12-digit UPI UTR / Ref No. *"
                  value={utrNumber}
                  onChangeText={setUtrNumber}
                  autoCapitalize="characters"
                />
                <TextInput
                  style={[styles.input, { width: '100%' }]}
                  placeholder="Your UPI ID (optional, e.g. test@razorpay)"
                  value={payerUpi}
                  onChangeText={setPayerUpi}
                  autoCapitalize="none"
                />

                <TouchableOpacity style={[styles.payBtn, { width: '100%' }]} onPress={handleConfirmQr} disabled={busy}>
                  {busy ? <ActivityIndicator color="#fff" /> : (
                    <Text style={styles.payBtnText}>✓ Verify & Complete QR Transaction</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 16, paddingBottom: 32 },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  sub: { fontSize: 13, color: COLORS.textMuted },
  qtyRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: '#f1f5f9',
  },
  qtyBtn: {
    width: 34, height: 34, borderRadius: 8, backgroundColor: '#f1f5f9',
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#cbd5e1',
  },
  qtyBtnText: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  qtyVal: { fontSize: 16, fontWeight: '900', minWidth: 36, textAlign: 'center' },
  optionCard: {
    padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.border,
    backgroundColor: '#fff', marginBottom: 8,
  },
  optionActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  optionTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  optionSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, marginTop: 6, marginBottom: 6,
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  payBtn: {
    backgroundColor: COLORS.primary, paddingVertical: 14, borderRadius: 12,
    alignItems: 'center', marginTop: 10,
  },
  payBtnText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.78)', justifyContent: 'center', padding: 16 },
  modalScroll: { flexGrow: 1, justifyContent: 'center' },
  modalCard: { backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden' },
  modalHeader: {
    backgroundColor: '#072654', padding: 14, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center',
  },
  amountPill: {
    backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder,
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, marginBottom: 10,
  },
  qrImg: { width: 220, height: 280, borderRadius: 12, marginBottom: 10 },
  appPill: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999,
    borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#f8fafc',
  },
  appPillActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  appPillText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
});
