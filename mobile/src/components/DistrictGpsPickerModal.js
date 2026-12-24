import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, Modal, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, Platform, PermissionsAndroid, ActivityIndicator, Alert,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { API_BASE_URL } from '../config/api';
import { COLORS } from '../theme/theme';

export const ALL_TN_DISTRICTS = [
  'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore',
  'Dharmapuri', 'Dindigul', 'Erode', 'Kallakurichi', 'Kanchipuram',
  'Kanyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai',
  'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai',
  'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi',
  'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli',
  'Tirupathur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur',
  'Vellore', 'Viluppuram', 'Virudhunagar',
];

const GPS_PROBE_HTML = `<!DOCTYPE html>
<html><head><meta charset="utf-8"/></head><body>
<script>
  try {
    if (!navigator.geolocation) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ ok: false, error: 'Geolocation not supported' }));
    } else {
      navigator.geolocation.getCurrentPosition(
        function(pos) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            ok: true,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          }));
        },
        function(err) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            ok: false,
            error: (err && err.message) ? err.message : 'Location permission denied'
          }));
        },
        { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
      );
    }
  } catch (e) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ ok: false, error: String(e) }));
  }
</script></body></html>`;

export function useLiveGps({ onCoords, onFallback }) {
  const [detecting, setDetecting] = useState(false);
  const [webProbeActive, setWebProbeActive] = useState(false);
  const timeoutRef = useRef(null);

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  const finishProbe = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setDetecting(false);
    setWebProbeActive(false);
  };

  const requestGps = async () => {
    if (detecting) return;
    setDetecting(true);

    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'FarmFresh Rescue Location Permission',
            message: 'Allow FarmFresh Rescue to detect your GPS location to show nearest farm produce and local buyers.',
            buttonNeutral: 'Ask Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'Allow',
          }
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          finishProbe();
          Alert.alert(
            'Location Permission Needed',
            'You can still pick any of the 38 Tamil Nadu districts manually.',
            [{ text: 'Pick District', onPress: () => onFallback && onFallback() }]
          );
          return;
        }
      }

      const geo = typeof navigator !== 'undefined' ? navigator.geolocation : null;
      if (geo && typeof geo.getCurrentPosition === 'function') {
        geo.getCurrentPosition(
          (pos) => {
            finishProbe();
            onCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          },
          () => {
            // Fallback to HTTPS WebView geolocation probe on Android
            setWebProbeActive(true);
            timeoutRef.current = setTimeout(() => {
              finishProbe();
              Alert.alert(
                'GPS Signal Unavailable',
                'Could not get a GPS fix right now. Select your Tamil Nadu district instead.',
                [{ text: 'Pick District', onPress: () => onFallback && onFallback() }]
              );
            }, 9500);
          },
          { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
        );
      } else {
        setWebProbeActive(true);
        timeoutRef.current = setTimeout(() => {
          finishProbe();
          Alert.alert(
            'GPS Signal Unavailable',
            'Could not get a GPS fix right now. Select your Tamil Nadu district instead.',
            [{ text: 'Pick District', onPress: () => onFallback && onFallback() }]
          );
        }, 9500);
      }
    } catch (e) {
      finishProbe();
      if (onFallback) onFallback();
    }
  };

  const handleWebProbeMessage = (event) => {
    try {
      const payload = JSON.parse(event?.nativeEvent?.data || '{}');
      finishProbe();
      if (payload.ok && typeof payload.lat === 'number' && typeof payload.lng === 'number') {
        onCoords({ lat: payload.lat, lng: payload.lng });
      } else {
        Alert.alert(
          'GPS Unavailable',
          payload.error || 'Please choose your Tamil Nadu district from the list.',
          [{ text: 'Pick District', onPress: () => onFallback && onFallback() }]
        );
      }
    } catch {
      finishProbe();
    }
  };

  const GpsProbeElement = webProbeActive ? (
    <View style={{ width: 0, height: 0, overflow: 'hidden', position: 'absolute' }}>
      <WebView
        source={{ html: GPS_PROBE_HTML, baseUrl: API_BASE_URL }}
        javaScriptEnabled
        geolocationEnabled
        onMessage={handleWebProbeMessage}
      />
    </View>
  ) : null;

  return { detecting, requestGps, GpsProbeElement };
}

export default function DistrictGpsPickerModal({
  visible,
  districts,
  selectedDistrict,
  userDistrict,
  gpsActive,
  detectingGps,
  onSelectDistrict,
  onRequestGps,
  onClearGps,
  onClose,
}) {
  const [query, setQuery] = useState('');
  const list = (districts && districts.length > 0 ? districts : ALL_TN_DISTRICTS).filter((d) =>
    d.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>📍 Choose Location (All 38 TN Districts)</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.quickRow}>
            <TouchableOpacity
              style={[styles.gpsBtn, gpsActive && styles.gpsBtnActive]}
              onPress={() => { onClose(); onRequestGps(); }}
              disabled={detectingGps}
            >
              {detectingGps ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.gpsBtnText}>
                  {gpsActive ? '📡 Re-Detect Live GPS' : '📡 Use My Live GPS'}
                </Text>
              )}
            </TouchableOpacity>
            {gpsActive && (
              <TouchableOpacity style={styles.clearBtn} onPress={() => { onClearGps(); onClose(); }}>
                <Text style={styles.clearBtnText}>Clear GPS</Text>
              </TouchableOpacity>
            )}
            {!!userDistrict && (
              <TouchableOpacity
                style={styles.profileBtn}
                onPress={() => { onSelectDistrict(userDistrict); onClose(); }}
              >
                <Text style={styles.profileBtnText}>🏠 {userDistrict}</Text>
              </TouchableOpacity>
            )}
          </View>

          <TextInput
            style={styles.searchInput}
            placeholder="Search any Tamil Nadu district (e.g., Vellore, Karur, Pollachi...)"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
          />

          <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
            <View style={styles.grid}>
              {list.map((d) => {
                const active = !gpsActive && selectedDistrict === d;
                return (
                  <TouchableOpacity
                    key={d}
                    style={[styles.item, active && styles.itemActive]}
                    onPress={() => {
                      onSelectDistrict(d);
                      setQuery('');
                      onClose();
                    }}
                  >
                    <Text style={[styles.itemText, active && { color: '#fff' }]}>
                      {active ? '✓ ' : '📍 '}{d}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {list.length === 0 && (
                <Text style={{ color: COLORS.textMuted, padding: 12 }}>No matching Tamil Nadu district.</Text>
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, maxHeight: '82%' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  title: { fontSize: 15.5, fontWeight: '900', color: COLORS.text },
  closeBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: '#f1f5f9' },
  closeText: { fontSize: 14, fontWeight: '900', color: COLORS.textSecondary },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  gpsBtn: { backgroundColor: '#0284c7', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  gpsBtnActive: { backgroundColor: COLORS.primaryDeep },
  gpsBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  clearBtn: { backgroundColor: '#fee2e2', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  clearBtnText: { color: '#b91c1c', fontSize: 11.5, fontWeight: '800' },
  profileBtn: { backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  profileBtnText: { color: COLORS.primaryDeep, fontSize: 11.5, fontWeight: '800' },
  searchInput: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 16 },
  item: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0' },
  itemActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  itemText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
});
