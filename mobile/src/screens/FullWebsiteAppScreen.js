import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView,
  BackHandler, Linking, Modal, TextInput, Alert, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import {
  getApiBaseUrl, loadApiConfig, setApiBaseUrl,
  RENDER_API_URL, LOCAL_ANDROID_EMULATOR_URL,
} from '../config/api';
import { COLORS } from '../theme/theme';

const EXTERNAL_SCHEMES = [
  'tel:', 'mailto:', 'sms:', 'whatsapp:', 'upi:', 'tez:',
  'phonepe:', 'paytmmp:', 'gpay:', 'intent:',
];

export default function FullWebsiteAppScreen({ onSwitchToNative }) {
  const webRef = useRef(null);
  const [baseUrl, setBaseUrl] = useState(RENDER_API_URL);
  const [currentUrl, setCurrentUrl] = useState(RENDER_API_URL);
  const [ready, setReady] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [progress, setProgress] = useState(0);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');

  // App Settings / Server Switcher Modal
  const [menuOpen, setMenuOpen] = useState(false);
  const [customUrl, setCustomUrl] = useState(RENDER_API_URL);

  useEffect(() => {
    (async () => {
      const cfg = await loadApiConfig();
      const url = cfg?.baseUrl || RENDER_API_URL;
      setBaseUrl(url);
      setCurrentUrl(url);
      setCustomUrl(url);
      setReady(true);
    })();
  }, []);

  // Native Android Hardware Back Button -> navigates WebView history cleanly
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menuOpen) {
        setMenuOpen(false);
        return true;
      }
      if (canGoBack && webRef.current) {
        webRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack, menuOpen]);

  const navigatePath = useCallback(
    (path) => {
      const cleanBase = baseUrl.replace(/\/+$/, '');
      const target = `${cleanBase}${path}`;
      setLoadError('');
      setCurrentUrl(target);
      setMenuOpen(false);
    },
    [baseUrl]
  );

  async function applyServerUrl(newUrl) {
    const saved = await setApiBaseUrl(newUrl);
    setBaseUrl(saved);
    setCustomUrl(saved);
    setCurrentUrl(saved);
    setLoadError('');
    setInitialLoaded(false);
    setMenuOpen(false);
  }

  function handleShouldStart(request) {
    const url = request?.url || '';
    if (!url) return false;

    const lower = url.toLowerCase();
    // Open native UPI, PhonePe, GPay, Paytm, WhatsApp, Call, Mail apps directly on Android
    if (
      EXTERNAL_SCHEMES.some((s) => lower.startsWith(s)) ||
      lower.startsWith('https://wa.me/') ||
      lower.startsWith('https://api.whatsapp.com/')
    ) {
      Linking.openURL(url).catch(() => {
        Alert.alert('App Not Installed', `Unable to open external link:\n${url}`);
      });
      return false;
    }
    return true;
  }

  // Inject subtle mobile-app polish inside WebView
  const injectedJS = `
    (function() {
      try {
        document.documentElement.classList.add('farmfresh-mobile-app');
      } catch (e) {}
    })();
    true;
  `;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* Compact Native App Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={[styles.iconBtn, !canGoBack && { opacity: 0.35 }]}
          disabled={!canGoBack}
          onPress={() => webRef.current?.goBack()}
          accessibilityLabel="Back"
        >
          <Text style={styles.iconText}>‹</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.brandWrap}
          onPress={() => navigatePath('/')}
          activeOpacity={0.8}
        >
          <Text style={styles.brandTitle} numberOfLines={1}>🌾 FarmFresh Rescue</Text>
          <Text style={styles.brandSub} numberOfLines={1}>
            {baseUrl.includes('onrender.com') ? 'Live Cloud App' : 'Local Server'} &bull; Full Platform
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => {
            setLoadError('');
            webRef.current?.reload();
          }}
          accessibilityLabel="Reload"
        >
          <Text style={styles.iconSmall}>↻</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => setMenuOpen(true)}
          accessibilityLabel="App Menu"
        >
          <Text style={styles.iconSmall}>☰</Text>
        </TouchableOpacity>
      </View>

      {/* Thin Loading Progress Bar */}
      {progress > 0 && progress < 1 && (
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      )}

      {/* Main Full-Website WebView */}
      <View style={styles.webWrap}>
        {ready && !loadError ? (
          <WebView
            ref={webRef}
            source={{ uri: currentUrl }}
            style={styles.web}
            applicationNameForUserAgent="FarmFreshApp/2.0"
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            cacheEnabled
            allowFileAccess
            allowFileAccessFromFileURLs
            allowUniversalAccessFromFileURLs
            geolocationEnabled
            pullToRefreshEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            setSupportMultipleWindows={false}
            mixedContentMode="compatibility"
            injectedJavaScript={injectedJS}
            onShouldStartLoadWithRequest={handleShouldStart}
            onNavigationStateChange={(navState) => {
              setCanGoBack(Boolean(navState.canGoBack));
            }}
            onLoadProgress={({ nativeEvent }) => {
              setProgress(nativeEvent.progress || 0);
            }}
            onLoadEnd={() => {
              setInitialLoaded(true);
              setProgress(1);
            }}
            onError={(syntheticEvent) => {
              const desc = syntheticEvent?.nativeEvent?.description || 'Connection error';
              setLoadError(desc);
              setInitialLoaded(true);
            }}
            onHttpError={(syntheticEvent) => {
              const code = syntheticEvent?.nativeEvent?.statusCode;
              if (code >= 502) {
                setLoadError(`Server is waking up (HTTP ${code}). Tap Retry in a few seconds.`);
              }
            }}
          />
        ) : loadError ? (
          <View style={styles.errorWrap}>
            <Text style={{ fontSize: 46, marginBottom: 10 }}>🌾</Text>
            <Text style={styles.errorTitle}>Unable to Reach Server</Text>
            <Text style={styles.errorMsg}>{loadError}</Text>
            <Text style={styles.errorHint}>Server: {baseUrl}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => {
                  setLoadError('');
                  setInitialLoaded(false);
                }}
              >
                <Text style={styles.primaryBtnText}>↻ Retry Now</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setMenuOpen(true)}
              >
                <Text style={styles.secondaryBtnText}>⚙️ Switch Server</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Branded Cold-Start Splash Overlay */}
        {!initialLoaded && !loadError && (
          <View style={styles.splashOverlay}>
            <View style={styles.splashCircle}>
              <Text style={{ fontSize: 44 }}>🌾</Text>
            </View>
            <Text style={styles.splashTitle}>FarmFresh Rescue</Text>
            <Text style={styles.splashSub}>Loading Buyer, Farmer &amp; Admin Marketplace...</Text>
            <ActivityIndicator size="large" color="#ffffff" style={{ marginTop: 18 }} />
          </View>
        )}
      </View>

      {/* Quick App Menu / Server & Mode Switcher Modal */}
      <Modal visible={menuOpen} transparent animationType="slide" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>🌾 FarmFresh App Menu</Text>
              <TouchableOpacity onPress={() => setMenuOpen(false)}>
                <Text style={{ fontSize: 20, fontWeight: '800', color: COLORS.textMuted }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 440 }} showsVerticalScrollIndicator={false}>
            <Text style={styles.sectionLbl}>🛒 BUYER PROCUREMENT TOOLS</Text>
            <View style={styles.quickGrid}>
              <TouchableOpacity style={styles.qBtn} onPress={() => navigatePath('/listings')}>
                <Text style={styles.qText}>🥕 Browse Produce</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.qBtn, { borderColor: COLORS.urgentBorder, backgroundColor: COLORS.urgentSoft }]} onPress={() => navigatePath('/listings?urgency=urgent_only')}>
                <Text style={[styles.qText, { color: COLORS.urgent }]}>⚡ Urgent Rescue</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.qBtn, { borderColor: COLORS.primaryBorder, backgroundColor: COLORS.primarySoft }]} onPress={() => navigatePath('/rescue-products')}>
                <Text style={[styles.qText, { color: COLORS.primaryDeep }]}>🛒 Rescue Market</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.qBtn} onPress={() => navigatePath('/dashboard/buyer#buyerOrdersSection')}>
                <Text style={styles.qText}>📦 Orders / Enquiries</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.qBtn, { borderColor: COLORS.buyerBorder, backgroundColor: COLORS.buyerSoft }]} onPress={() => navigatePath('/dashboard/buyer#postRequirementSection')}>
                <Text style={[styles.qText, { color: '#0369a1' }]}>➕ + Post Requirement</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.qBtn} onPress={() => navigatePath('/find-sellers')}>
                <Text style={styles.qText}>🤝 Meet Farmers</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.qBtn} onPress={() => navigatePath('/notifications')}>
                <Text style={styles.qText}>🔔 Notifications</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.qBtn} onPress={() => navigatePath('/set-language/ta')}>
                <Text style={styles.qText}>🌐 தமிழ் / EN</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionLbl}>👨‍🌾 SELLER / FARMER TOOLS</Text>
            <View style={styles.quickGrid}>
              <TouchableOpacity style={[styles.qBtn, { borderColor: COLORS.primaryBorder, backgroundColor: COLORS.primarySoft }]} onPress={() => navigatePath('/listing/add')}>
                <Text style={[styles.qText, { color: COLORS.primaryDeep }]}>➕ + List Produce</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.qBtn} onPress={() => navigatePath('/dashboard/farmer')}>
                <Text style={styles.qText}>📦 Orders / Enquiries</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.qBtn} onPress={() => navigatePath('/nearby-buyers')}>
                <Text style={styles.qText}>👥 Find Buyers</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.qBtn} onPress={() => navigatePath('/market-prices')}>
                <Text style={styles.qText}>💹 Mandi Rates</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.qBtn} onPress={() => navigatePath('/demand-prediction')}>
                <Text style={styles.qText}>📈 Demand Trends</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.qBtn, { borderColor: COLORS.primaryBorder, backgroundColor: COLORS.primarySoft }]} onPress={() => navigatePath('/meetings')}>
                <Text style={[styles.qText, { color: COLORS.primaryDeep }]}>🤝 Meet &amp; Sell</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionLbl}>ADMIN &amp; ANALYTICS</Text>
            <View style={styles.quickGrid}>
              <TouchableOpacity style={styles.qBtn} onPress={() => navigatePath('/analytics')}>
                <Text style={styles.qText}>📊 Analytics</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.qBtn} onPress={() => navigatePath('/admin/login')}>
                <Text style={styles.qText}>🛡️ Admin Login</Text>
              </TouchableOpacity>
            </View>
            </ScrollView>

            <Text style={styles.sectionLbl}>BACKEND SERVER</Text>
            <TextInput
              style={styles.input}
              value={customUrl}
              onChangeText={setCustomUrl}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="https://farmfresh-rescue.onrender.com"
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity
                style={styles.presetBtn}
                onPress={() => applyServerUrl(RENDER_API_URL)}
              >
                <Text style={styles.presetText}>☁️ Render Live</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.presetBtn}
                onPress={() => applyServerUrl(LOCAL_ANDROID_EMULATOR_URL)}
              >
                <Text style={styles.presetText}>💻 Emulator</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.presetBtn, { backgroundColor: COLORS.primary }]}
                onPress={() => applyServerUrl(customUrl)}
              >
                <Text style={[styles.presetText, { color: '#fff' }]}>Connect</Text>
              </TouchableOpacity>
            </View>

            {onSwitchToNative && (
              <TouchableOpacity
                style={styles.modeBtn}
                onPress={() => {
                  setMenuOpen(false);
                  onSwitchToNative();
                }}
              >
                <Text style={styles.modeBtnText}>📱 Switch to Native React Native UI Mode</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.primaryDeep },
  topBar: {
    height: 48,
    backgroundColor: COLORS.primaryDeep,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    gap: 6,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { color: '#fff', fontSize: 26, fontWeight: '700', lineHeight: 28 },
  iconSmall: { color: '#fff', fontSize: 17, fontWeight: '800' },
  brandWrap: { flex: 1, paddingHorizontal: 6 },
  brandTitle: { color: '#fff', fontSize: 15, fontWeight: '900' },
  brandSub: { color: '#bbf7d0', fontSize: 10, fontWeight: '700' },
  progressTrack: { height: 3, backgroundColor: '#dcfce7', width: '100%' },
  progressFill: { height: 3, backgroundColor: '#22c55e' },
  webWrap: { flex: 1, backgroundColor: '#ffffff' },
  web: { flex: 1, backgroundColor: '#ffffff' },
  splashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.primaryDeep,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  splashCircle: {
    width: 92,
    height: 92,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  splashTitle: { color: '#fff', fontSize: 26, fontWeight: '900' },
  splashSub: { color: '#dcfce7', fontSize: 13, marginTop: 6, textAlign: 'center' },
  errorWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: COLORS.bg,
  },
  errorTitle: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  errorMsg: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', marginTop: 8 },
  errorHint: { fontSize: 11, color: COLORS.textMuted, marginTop: 6 },
  primaryBtn: {
    backgroundColor: COLORS.primary, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10,
  },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  secondaryBtn: {
    backgroundColor: '#e2e8f0', paddingHorizontal: 16, paddingVertical: 11, borderRadius: 10,
  },
  secondaryBtnText: { color: COLORS.text, fontWeight: '800', fontSize: 13 },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.68)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    paddingBottom: 28,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  sectionLbl: { fontSize: 10, fontWeight: '900', color: COLORS.textMuted, letterSpacing: 0.8, marginTop: 10, marginBottom: 8 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  qBtn: {
    width: '48%',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  qText: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.text,
  },
  presetBtn: {
    flex: 1, backgroundColor: '#f1f5f9', paddingVertical: 10, borderRadius: 9, alignItems: 'center',
  },
  presetText: { fontSize: 11, fontWeight: '800', color: COLORS.text },
  modeBtn: {
    marginTop: 16,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  modeBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.primaryDeep },
});
