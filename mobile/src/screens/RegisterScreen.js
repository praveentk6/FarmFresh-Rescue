import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest } from '../config/api';
import { COLORS, SHADOW } from '../theme/theme';

const BUYER_TYPES = [
  'Vegetable Shops',
  'Supermarkets',
  'Hotels and Restaurants',
  'Wholesalers',
  'Food Processing Companies',
  'Individual Consumers',
];

export default function RegisterScreen({ route, navigation }) {
  const { register } = useAuth();
  const { tr } = useLanguage();
  const [role, setRole] = useState(route?.params?.initialRole || 'buyer');
  const [userType, setUserType] = useState('Supermarkets');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [district, setDistrict] = useState('Coimbatore');
  const [pinCode, setPinCode] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSendOtp() {
    if (!email.trim() || !email.includes('@')) {
      Alert.alert('Invalid Email', 'Enter a valid email address first.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest('/api/auth/send-registration-otp', {
        method: 'POST',
        body: { email: email.trim().toLowerCase(), name: name.trim() || 'Member' },
      });
      setOtpSent(true);
      const hint = res.otp_code ? `\n(Fallback OTP: ${res.otp_code})` : '';
      Alert.alert('OTP Sent', (res.message || 'Check your email for the 6-digit OTP.') + hint);
    } catch (err) {
      Alert.alert('OTP Error', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp() {
    if (otpCode.trim().length !== 6) {
      Alert.alert('Invalid OTP', 'Please enter the 6-digit OTP.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/api/auth/verify-registration-otp', {
        method: 'POST',
        body: { email: email.trim().toLowerCase(), otp_code: otpCode.trim() },
      });
      setOtpVerified(true);
      Alert.alert('Verified!', 'Your email is verified. You can now finish registration.');
    } catch (err) {
      Alert.alert('Verification Failed', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister() {
    if (!name.trim() || !email.trim() || !phone.trim() || !password) {
      Alert.alert('Missing Information', 'Please complete all required fields.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters long.');
      return;
    }
    setBusy(true);
    try {
      await register(role, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        district: district.trim() || 'Coimbatore',
        location: location.trim() || district.trim() || 'Tamil Nadu',
        pin_code: pinCode.trim() || '641001',
        user_type: role === 'buyer' ? userType : 'Farmer',
        password,
        confirm_password: password,
        otp_code: otpCode.trim(),
        email_otp_verified: otpVerified ? '1' : '0',
      });
    } catch (err) {
      Alert.alert('Registration Failed', err.message);
    } finally {
      setBusy(false);
    }
  }

  const isFarmer = role === 'farmer';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{tr('Create FarmFresh Account', 'புதிய FarmFresh கணக்கு தொடங்கு')}</Text>
        <Text style={styles.subtitle}>{tr("Join Tamil Nadu's direct zero-waste produce network", 'தமிழ்நாட்டின் நேரடி வீணாக்குதல் இல்லா விளைபொருள் சந்தையில் இணையுங்கள்')}</Text>

        <View style={[styles.card, SHADOW]}>
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabBtn, !isFarmer && { backgroundColor: COLORS.buyerBlue }]}
              onPress={() => setRole('buyer')}
            >
              <Text style={[styles.tabText, !isFarmer && { color: '#fff' }]}>🛒 Buyer Sign Up</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, isFarmer && { backgroundColor: COLORS.primary }]}
              onPress={() => setRole('farmer')}
            >
              <Text style={[styles.tabText, isFarmer && { color: '#fff' }]}>👨‍🌾 Farmer Sign Up</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Full Name *</Text>
          <TextInput style={styles.input} placeholder="Enter your full name" value={name} onChangeText={setName} />

          <Text style={styles.label}>Email Address *</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              placeholder="Enter your email address"
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={(v) => { setEmail(v); setOtpVerified(false); }}
            />
            <TouchableOpacity style={styles.otpBtn} onPress={handleSendOtp} disabled={busy}>
              <Text style={styles.otpBtnText}>{otpVerified ? '✓ Verified' : 'Send OTP'}</Text>
            </TouchableOpacity>
          </View>

          {otpSent && !otpVerified && (
            <View style={styles.otpBox}>
              <Text style={styles.otpHint}>Enter 6-Digit Email OTP:</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0, textAlign: 'center', letterSpacing: 4, fontWeight: '800' }]}
                  placeholder="------"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={otpCode}
                  onChangeText={setOtpCode}
                />
                <TouchableOpacity style={[styles.otpBtn, { backgroundColor: COLORS.primary }]} onPress={handleVerifyOtp}>
                  <Text style={[styles.otpBtnText, { color: '#fff' }]}>Verify</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {!isFarmer && (
            <>
              <Text style={styles.label}>Buyer / Business Type *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 6 }}>
                {BUYER_TYPES.map((bt) => (
                  <TouchableOpacity
                    key={bt}
                    style={[
                      { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: COLORS.border },
                      userType === bt && { backgroundColor: COLORS.buyerBlue, borderColor: COLORS.buyerBlue },
                    ]}
                    onPress={() => setUserType(bt)}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '800', color: userType === bt ? '#fff' : COLORS.textSecondary }}>{bt}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          )}

          <Text style={styles.label}>Mobile Number (10 digits) *</Text>
          <TextInput style={styles.input} placeholder="Enter 10-digit mobile number" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />

          <Text style={styles.label}>Village / Town / Address</Text>
          <TextInput style={styles.input} placeholder="e.g. Pollachi, Gandhipuram" value={location} onChangeText={setLocation} />

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>District (Tamil Nadu) *</Text>
              <TextInput style={styles.input} placeholder="e.g. Coimbatore" value={district} onChangeText={setDistrict} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>PIN Code</Text>
              <TextInput style={styles.input} placeholder="641001" keyboardType="number-pad" value={pinCode} onChangeText={setPinCode} />
            </View>
          </View>

          <Text style={styles.label}>Password *</Text>
          <TextInput style={styles.input} placeholder="Minimum 6 characters" secureTextEntry value={password} onChangeText={setPassword} />

          <TouchableOpacity
            style={[styles.submitBtn, { backgroundColor: isFarmer ? COLORS.primary : COLORS.buyerBlue }]}
            onPress={handleRegister}
            disabled={busy}
          >
            {busy ? <ActivityIndicator color="#fff" /> : (
              <Text style={styles.submitText}>
                {isFarmer ? 'Register Farmer Account →' : 'Register Buyer Account →'}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={{ marginTop: 14, alignItems: 'center' }} onPress={() => navigation.goBack()}>
            <Text style={{ fontSize: 13, color: COLORS.textSecondary }}>
              Already have an account? <Text style={{ color: COLORS.primary, fontWeight: '800' }}>Sign In</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '900', color: COLORS.primaryDeep, textAlign: 'center' },
  subtitle: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', marginTop: 4, marginBottom: 18 },
  card: { backgroundColor: COLORS.card, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: COLORS.border },
  tabRow: { flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 12, padding: 4, marginBottom: 16, gap: 6 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  tabText: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.text, marginBottom: 5 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: COLORS.text, marginBottom: 12,
  },
  otpBtn: {
    backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primary,
    borderRadius: 10, paddingHorizontal: 12, justifyContent: 'center',
  },
  otpBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.primaryDark },
  otpBox: {
    backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder,
    borderRadius: 12, padding: 12, marginBottom: 12,
  },
  otpHint: { fontSize: 12, fontWeight: '700', color: COLORS.primaryDeep, marginBottom: 8 },
  submitBtn: { paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 6 },
  submitText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
