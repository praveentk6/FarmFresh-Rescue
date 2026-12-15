import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { COLORS, SHADOW } from '../theme/theme';

export default function AdminLoginScreen({ navigation }) {
  const { loginAdmin } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [secretCode, setSecretCode] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleAdminSignIn() {
    if (!email.trim() || !password || !secretCode.trim()) {
      Alert.alert('Missing Credentials', 'Enter Admin Email, Password, and Admin Secret Access Code.');
      return;
    }
    setSubmitting(true);
    try {
      await loginAdmin(email, password, secretCode);
    } catch (err) {
      Alert.alert('Admin Access Denied', err.message || 'Invalid credentials or secret access code.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
            <Text style={styles.backText}>← Back to Buyer / Farmer Login</Text>
          </TouchableOpacity>

          <View style={styles.headerWrap}>
            <View style={styles.shieldBadge}>
              <Text style={{ fontSize: 32 }}>🛡️</Text>
            </View>
            <Text style={styles.title}>Administrator Portal</Text>
            <Text style={styles.subtitle}>
              Restricted FarmFresh Rescue Command Center &bull; Secret Access Code Required
            </Text>
          </View>

          <View style={[styles.card, SHADOW]}>
            <View style={styles.notice}>
              <Text style={styles.noticeText}>
                🔒 Authorized administrators only. All login attempts and moderation actions are logged.
              </Text>
            </View>

            <Text style={styles.label}>Admin Email Address *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter administrator email"
              placeholderTextColor="#94a3b8"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
            />

            <Text style={styles.label}>Admin Password *</Text>
            <View style={styles.pwRow}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0, borderWidth: 0 }]}
                placeholder="Enter administrator password"
                placeholderTextColor="#94a3b8"
                secureTextEntry={!showPw}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity onPress={() => setShowPw(!showPw)} style={styles.eyeBtn}>
                <Text style={{ fontSize: 16 }}>{showPw ? '🙈' : '👁️'}</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Admin Secret Access Code *</Text>
            <View style={styles.pwRow}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0, borderWidth: 0 }]}
                placeholder="Enter secret access code"
                placeholderTextColor="#94a3b8"
                autoCapitalize="characters"
                secureTextEntry={!showCode}
                value={secretCode}
                onChangeText={setSecretCode}
              />
              <TouchableOpacity onPress={() => setShowCode(!showCode)} style={styles.eyeBtn}>
                <Text style={{ fontSize: 16 }}>{showCode ? '🙈' : '🔑'}</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
              onPress={handleAdminSignIn}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitText}>Unlock Admin Command Center →</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0f172a' },
  container: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  backRow: { marginBottom: 18 },
  backText: { color: '#94a3b8', fontSize: 13, fontWeight: '700' },
  headerWrap: { alignItems: 'center', marginBottom: 22 },
  shieldBadge: {
    width: 68, height: 68, borderRadius: 20, backgroundColor: 'rgba(22,163,74,0.18)',
    borderWidth: 1.5, borderColor: '#22c55e', alignItems: 'center', justifyContent: 'center', marginBottom: 12,
  },
  title: { fontSize: 24, fontWeight: '900', color: '#f8fafc' },
  subtitle: { fontSize: 12, color: '#94a3b8', textAlign: 'center', marginTop: 4 },
  card: {
    backgroundColor: '#fff', borderRadius: 20, padding: 20,
    borderWidth: 1, borderColor: COLORS.border,
  },
  notice: {
    backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca',
    borderRadius: 10, padding: 10, marginBottom: 16,
  },
  noticeText: { color: '#991b1b', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 14, color: COLORS.text, marginBottom: 14,
  },
  pwRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc',
    borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, marginBottom: 16,
  },
  eyeBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  submitBtn: {
    backgroundColor: '#0f172a', paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 4,
  },
  submitText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
