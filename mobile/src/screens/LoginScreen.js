import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

export default function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const { lang, toggleLang } = useLanguage();
  const [role, setRole] = useState('buyer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin() {
    if (!email.trim() || !password) {
      Alert.alert('Missing Fields', 'Please enter your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(role, email, password);
    } catch (err) {
      Alert.alert('Sign In Failed', err.message || 'Invalid credentials. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const isFarmer = role === 'farmer';

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <TouchableOpacity
            style={{ alignSelf: 'flex-end', backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, marginBottom: 6 }}
            onPress={toggleLang}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep }}>
              {lang === 'en' ? 'EN | தமிழ்' : 'தமிழ் | EN'}
            </Text>
          </TouchableOpacity>
          <View style={styles.logoWrap}>
            <View style={styles.logoBadge}>
              <Text style={styles.logoEmoji}>🌾</Text>
            </View>
            <Text style={styles.brandTitle}>FarmFresh Rescue</Text>
            <Text style={styles.brandSubtitle}>
              Tamil Nadu Direct Farm Marketplace &bull; Zero Produce Waste
            </Text>
          </View>

          <View style={[styles.card, SHADOW]}>
            {/* Role Tabs: Buyer & Farmer Only (Admin hidden from public mobile login) */}
            <View style={styles.tabRow}>
              <TouchableOpacity
                style={[styles.tabBtn, !isFarmer && styles.tabBtnBuyerActive]}
                onPress={() => setRole('buyer')}
              >
                <Text style={[styles.tabText, !isFarmer && styles.tabTextActive]}>🛒 Buyer Login</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabBtn, isFarmer && styles.tabBtnFarmerActive]}
                onPress={() => setRole('farmer')}
              >
                <Text style={[styles.tabText, isFarmer && styles.tabTextActive]}>👨‍🌾 Farmer Login</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.roleBanner, isFarmer ? styles.bannerFarmer : styles.bannerBuyer]}>
              <Text style={[styles.roleBannerText, { color: isFarmer ? COLORS.primaryDeep : '#0369a1' }]}>
                {isFarmer
                  ? '👨‍🌾 Farmer Portal • List & sell surplus harvests directly'
                  : '🛒 Buyer Portal • Rescue fresh local farm harvests'}
              </Text>
            </View>

            <Text style={styles.label}>Email Address *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your email address"
              placeholderTextColor="#94a3b8"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
            />

            <Text style={styles.label}>Password *</Text>
            <View style={styles.pwRow}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0, borderWidth: 0 }]}
                placeholder="Enter your password"
                placeholderTextColor="#94a3b8"
                secureTextEntry={!showPw}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity onPress={() => setShowPw(!showPw)} style={styles.eyeBtn}>
                <Text style={{ fontSize: 16 }}>{showPw ? '🙈' : '👁️'}</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={{ alignSelf: 'flex-end', marginBottom: 14 }}
              onPress={() => navigation.navigate('ForgotPassword')}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: COLORS.buyerBlue }}>
                Forgot Password?
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.submitBtn,
                { backgroundColor: isFarmer ? COLORS.primary : COLORS.buyerBlue },
                submitting && { opacity: 0.7 },
              ]}
              onPress={handleLogin}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitText}>
                  {isFarmer ? 'Sign In as Farmer →' : 'Sign In as Buyer →'}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.switchLink}
              onPress={() => navigation.navigate('Register', { initialRole: role })}
            >
              <Text style={styles.switchText}>
                New to FarmFresh Rescue?{' '}
                <Text style={{ color: isFarmer ? COLORS.primary : COLORS.buyerBlue, fontWeight: '800' }}>
                  Create Account
                </Text>
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.adminAccessLink}
            onPress={() => navigation.navigate('AdminLogin')}
          >
            <Text style={styles.adminAccessText}>🔒 Administrator Portal (Secret Code Required)</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  logoWrap: { alignItems: 'center', marginBottom: 24 },
  logoBadge: {
    width: 68, height: 68, borderRadius: 20, backgroundColor: COLORS.primarySoft,
    borderWidth: 2, borderColor: COLORS.primaryBorder, alignItems: 'center', justifyContent: 'center', marginBottom: 12,
  },
  logoEmoji: { fontSize: 34 },
  brandTitle: { fontSize: 26, fontWeight: '900', color: COLORS.primaryDeep },
  brandSubtitle: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', marginTop: 4 },
  card: {
    backgroundColor: COLORS.card, borderRadius: 20, padding: 20,
    borderWidth: 1, borderColor: COLORS.border,
  },
  tabRow: {
    flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 12,
    padding: 4, marginBottom: 14, gap: 6,
  },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  tabBtnBuyerActive: { backgroundColor: COLORS.buyerBlue },
  tabBtnFarmerActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
  tabTextActive: { color: '#fff' },
  roleBanner: { padding: 10, borderRadius: 10, marginBottom: 16, borderWidth: 1 },
  bannerFarmer: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder },
  bannerBuyer: { backgroundColor: COLORS.buyerSoft, borderColor: COLORS.buyerBorder },
  roleBannerText: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 14, color: COLORS.text, marginBottom: 14,
  },
  pwRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc',
    borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, marginBottom: 18,
  },
  eyeBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  submitBtn: { paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  submitText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  switchLink: { marginTop: 18, alignItems: 'center' },
  switchText: { fontSize: 13, color: COLORS.textSecondary },
  adminAccessLink: { marginTop: 22, alignItems: 'center', paddingVertical: 8 },
  adminAccessText: { fontSize: 12, fontWeight: '700', color: '#64748b' },
});
