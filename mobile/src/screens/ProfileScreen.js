import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  apiRequest, getApiBaseUrl, setApiBaseUrl, RENDER_API_URL, LOCAL_ANDROID_EMULATOR_URL,
} from '../config/api';
import { COLORS, SHADOW } from '../theme/theme';

export default function ProfileScreen({ navigation }) {
  const { user, logout } = useAuth();
  const { lang, toggleLang, tr } = useLanguage();
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());
  const [prices, setPrices] = useState([]);

  useEffect(() => {
    apiRequest('/api/mobile/market-prices')
      .then((res) => setPrices((res.prices || []).slice(0, 6)))
      .catch(() => {});
  }, [serverUrl]);

  async function handleSaveServer(url) {
    const cleaned = await setApiBaseUrl(url);
    setServerUrl(cleaned);
    Alert.alert('Server Updated', `Connected to:\n${cleaned}`);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
        <View style={[styles.profileCard, SHADOW]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(user?.name || 'U')[0].toUpperCase()}</Text>
          </View>
          <Text style={styles.name}>{user?.name}</Text>
          <Text style={styles.email}>{user?.email}</Text>
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>
              {user?.role === 'admin'
                ? '🛡️ Platform Administrator'
                : user?.role === 'farmer'
                  ? '👨‍🌾 Registered Farmer / Seller'
                  : '🛒 Registered Buyer'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <TouchableOpacity style={styles.actionPill} onPress={() => navigation.navigate('EditProfile')}>
              <Text style={styles.actionPillText}>✏️ {tr('Edit Profile', 'சுயவிவரம் திருத்து')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionPill} onPress={toggleLang}>
              <Text style={styles.actionPillText}>🌐 {lang === 'en' ? 'EN → தமிழ்' : 'தமிழ் → EN'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick App Modules & Tools */}
        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>🧰 {tr('Platform Tools & Pages', 'தளக் கருவிகள்')}</Text>
          {[
            { label: '💬 Messages & Chat', screen: 'Chat' },
            { label: '🔔 Notifications Center', screen: 'Notifications' },
            { label: '🤖 FarmFresh AI Assistant', screen: 'AiAssistant' },
            { label: '🎙️ Voice Assistant (EN / தமிழ்)', screen: 'VoiceAssistant' },
            { label: '🔬 AI Produce Quality Grading', screen: 'QualityGrading' },
            { label: '🗺️ Tamil Nadu Live Harvest Map', screen: 'LiveMap' },
            { label: '🌦️ Agro-Weather Alerts', screen: 'WeatherAlerts' },
            { label: 'ℹ️ About FarmFresh Rescue', screen: 'About' },
          ].map((item) => (
            <TouchableOpacity key={item.screen} style={styles.menuRow} onPress={() => navigation.navigate(item.screen)}>
              <Text style={styles.menuLabel}>{item.label}</Text>
              <Text style={styles.menuArrow}>→</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Live Tamil Nadu Mandi Prices Peek */}
        {prices.length > 0 && (
          <View style={[styles.card, SHADOW]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={[styles.cardTitle, { marginBottom: 0 }]}>📊 Live Tamil Nadu Mandi Rates</Text>
              <TouchableOpacity onPress={() => navigation.navigate('MandiRates')}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.primary }}>View All →</Text>
              </TouchableOpacity>
            </View>
            {prices.map((p, idx) => (
              <View key={p.id || idx} style={styles.priceRow}>
                <Text style={{ fontWeight: '700', color: COLORS.text, fontSize: 13 }}>{p.crop_name}</Text>
                <Text style={{ fontWeight: '800', color: COLORS.primaryDark, fontSize: 13 }}>
                  ₹{Number(p.modal_price || p.avg_price || 0).toFixed(0)}/kg
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Backend Server Switcher */}
        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>🔌 Backend API Server</Text>
          <Text style={{ fontSize: 12, color: COLORS.textMuted, marginBottom: 10 }}>
            Switch seamlessly between live Render production and your local Flask server.
          </Text>
          <TextInput
            style={styles.input}
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <TouchableOpacity style={styles.presetBtn} onPress={() => handleSaveServer(RENDER_API_URL)}>
              <Text style={styles.presetText}>☁️ Render Live</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.presetBtn} onPress={() => handleSaveServer(LOCAL_ANDROID_EMULATOR_URL)}>
              <Text style={styles.presetText}>💻 Local (10.0.2.2)</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.presetBtn, { backgroundColor: COLORS.primary }]} onPress={() => handleSaveServer(serverUrl)}>
              <Text style={[styles.presetText, { color: '#fff' }]}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
          <Text style={styles.logoutText}>🚪 Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  profileCard: {
    backgroundColor: '#fff', borderRadius: 18, padding: 22, alignItems: 'center',
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  avatar: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.primary,
    alignItems: 'center', justifyContent: 'center', marginBottom: 10,
  },
  avatarText: { color: '#fff', fontSize: 26, fontWeight: '900' },
  name: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  email: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  rolePill: {
    marginTop: 10, backgroundColor: COLORS.primarySoft, borderWidth: 1,
    borderColor: COLORS.primaryBorder, paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999,
  },
  roleText: { fontSize: 12, fontWeight: '800', color: COLORS.primaryDeep },
  actionPill: {
    backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999,
  },
  actionPillText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  menuRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 11, borderBottomWidth: 1, borderColor: '#f1f5f9',
  },
  menuLabel: { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
  menuArrow: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  priceRow: {
    flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7,
    borderBottomWidth: 1, borderColor: '#f1f5f9',
  },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: COLORS.text,
  },
  presetBtn: {
    flex: 1, backgroundColor: '#f1f5f9', paddingVertical: 9, borderRadius: 8, alignItems: 'center',
  },
  presetText: { fontSize: 11, fontWeight: '800', color: COLORS.text },
  logoutBtn: {
    backgroundColor: COLORS.dangerSoft, borderWidth: 1, borderColor: '#fecaca',
    paddingVertical: 14, borderRadius: 12, alignItems: 'center',
  },
  logoutText: { color: COLORS.danger, fontSize: 15, fontWeight: '900' },
});
