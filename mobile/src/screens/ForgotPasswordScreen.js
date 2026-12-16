import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { COLORS, SHADOW } from '../theme/theme';

export default function ForgotPasswordScreen({ navigation }) {
  const [step, setStep] = useState(1); // 1 = request token, 2 = reset with token
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleRequestReset() {
    if (!email.trim() || !email.includes('@')) {
      Alert.alert('Invalid Email', 'Enter your registered email address.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: email.trim().toLowerCase() },
      });
      if (res.token) {
        setToken(res.token);
      }
      Alert.alert(
        'Reset Token Ready',
        res.token
          ? `Your password reset token has been generated and pre-filled.\n\nToken: ${res.token}`
          : res.message || 'Check your email for the reset token.'
      );
      setStep(2);
    } catch (e) {
      Alert.alert('Request Failed', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword() {
    if (!token.trim()) {
      Alert.alert('Token Required', 'Enter the password reset token.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPw) {
      Alert.alert('Mismatch', 'Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: { token: token.trim(), password },
      });
      Alert.alert('Password Updated', res.message || 'You can now sign in with your new password.', [
        { text: 'Back to Sign In', onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      Alert.alert('Reset Failed', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={[styles.card, SHADOW]}>
            <Text style={styles.badge}>🔐 ACCOUNT RECOVERY</Text>
            <Text style={styles.title}>
              {step === 1 ? 'Forgot Your Password?' : 'Set a New Password'}
            </Text>
            <Text style={styles.sub}>
              {step === 1
                ? 'Enter your registered email to generate a secure password reset token.'
                : 'Enter the reset token and choose a new password (minimum 6 characters).'}
            </Text>

            {step === 1 ? (
              <>
                <Text style={styles.label}>Registered Email *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="farmer@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                />
                <TouchableOpacity
                  style={[styles.btn, busy && { opacity: 0.7 }]}
                  onPress={handleRequestReset}
                  disabled={busy}
                >
                  {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Generate Reset Token →</Text>}
                </TouchableOpacity>
                <TouchableOpacity style={styles.linkBtn} onPress={() => setStep(2)}>
                  <Text style={styles.linkText}>Already have a reset token? Enter it here</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.label}>Reset Token *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Paste reset token"
                  autoCapitalize="none"
                  value={token}
                  onChangeText={setToken}
                />
                <Text style={styles.label}>New Password *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Minimum 6 characters"
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />
                <Text style={styles.label}>Confirm New Password *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Re-enter password"
                  secureTextEntry
                  value={confirmPw}
                  onChangeText={setConfirmPw}
                />
                <TouchableOpacity
                  style={[styles.btn, busy && { opacity: 0.7 }]}
                  onPress={handleResetPassword}
                  disabled={busy}
                >
                  {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Update Password ✓</Text>}
                </TouchableOpacity>
                <TouchableOpacity style={styles.linkBtn} onPress={() => setStep(1)}>
                  <Text style={styles.linkText}>← Request a new token</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: {
    backgroundColor: '#fff', borderRadius: 20, padding: 20,
    borderWidth: 1, borderColor: COLORS.border,
  },
  badge: { fontSize: 11, fontWeight: '900', color: COLORS.primaryDark, marginBottom: 6 },
  title: { fontSize: 22, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 13, color: COLORS.textMuted, marginTop: 4, marginBottom: 16, lineHeight: 19 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 6 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, color: COLORS.text, marginBottom: 14,
  },
  btn: {
    backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 4,
  },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  linkBtn: { marginTop: 14, alignItems: 'center' },
  linkText: { color: COLORS.buyerBlue, fontSize: 13, fontWeight: '700' },
});
