import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { COLORS, SHADOW } from '../theme/theme';

export default function EditProfileScreen({ navigation }) {
  const { refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [stats, setStats] = useState({});
  const [emailVerified, setEmailVerified] = useState(false);
  const [email, setEmail] = useState('');

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [district, setDistrict] = useState('');
  const [pinCode, setPinCode] = useState('');

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiRequest('/api/mobile/profile');
        const u = res.user || {};
        setName(u.name || '');
        setPhone(u.phone || '');
        setLocation(u.location || '');
        setDistrict(u.district || '');
        setPinCode(u.pin_code || '');
        setEmail(u.email || '');
        setEmailVerified(u.email_verified === 1);
        setStats(res.stats || {});
      } catch (e) {
        Alert.alert('Load Error', e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleSaveProfile() {
    if (!name.trim()) {
      Alert.alert('Validation', 'Name cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest('/api/mobile/profile', {
        method: 'PUT',
        body: {
          action: 'update_profile',
          name: name.trim(),
          phone: phone.trim(),
          location: location.trim(),
          district: district.trim(),
          pin_code: pinCode.trim(),
        },
      });
      await refreshUser();
      Alert.alert('✅ Profile Updated', res.message || 'Your details have been saved.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      Alert.alert('Save Error', e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword() {
    if (!currentPw || newPw.length < 6) {
      Alert.alert('Validation', 'Enter current password and a new password (min 6 chars).');
      return;
    }
    if (newPw !== confirmPw) {
      Alert.alert('Mismatch', 'New passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      const res = await apiRequest('/api/mobile/profile', {
        method: 'PUT',
        body: {
          action: 'change_password',
          current_password: currentPw,
          new_password: newPw,
          confirm_password: confirmPw,
        },
      });
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      Alert.alert('🔒 Password Changed', res.message || 'Password updated successfully.');
    } catch (e) {
      Alert.alert('Password Error', e.message);
    } finally {
      setPwBusy(false);
    }
  }

  async function handleResendVerify() {
    try {
      const res = await apiRequest('/api/mobile/auth/resend-verification', {
        method: 'POST',
        body: { email },
      });
      Alert.alert('Verification Email', res.message || 'Verification link sent.');
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
        {/* Account Stats Summary */}
        <View style={[styles.card, SHADOW]}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>📊 Account Activity</Text>
            <View style={[styles.badge, { backgroundColor: emailVerified ? COLORS.primarySoft : COLORS.warningSoft }]}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: emailVerified ? COLORS.primaryDeep : COLORS.warning }}>
                {emailVerified ? '✓ Email Verified' : '⏳ Email Unverified'}
              </Text>
            </View>
          </View>
          {!emailVerified && (
            <TouchableOpacity style={styles.verifyBtn} onPress={handleResendVerify}>
              <Text style={styles.verifyText}>✉️ Resend Verification Email</Text>
            </TouchableOpacity>
          )}
          <View style={styles.statsRow}>
            {Object.entries(stats).map(([k, v]) => (
              <View key={k} style={styles.statBox}>
                <Text style={styles.statVal}>{v}</Text>
                <Text style={styles.statLbl}>{k.replace(/_/g, ' ')}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Edit Profile Details */}
        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>👤 Personal &amp; Location Details</Text>
          <Text style={styles.label}>Full Name *</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Full Name" />

          <Text style={styles.label}>Mobile Number (10 digits)</Text>
          <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="9876543210" />

          <Text style={styles.label}>Village / Town / Address</Text>
          <TextInput style={styles.input} value={location} onChangeText={setLocation} placeholder="e.g. Pollachi" />

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>District</Text>
              <TextInput style={styles.input} value={district} onChangeText={setDistrict} placeholder="Coimbatore" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>PIN Code</Text>
              <TextInput style={styles.input} value={pinCode} onChangeText={setPinCode} keyboardType="number-pad" placeholder="641001" />
            </View>
          </View>

          <TouchableOpacity style={[styles.primaryBtn, saving && { opacity: 0.7 }]} onPress={handleSaveProfile} disabled={saving}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Save Profile Changes ✓</Text>}
          </TouchableOpacity>
        </View>

        {/* Change Password */}
        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>🔒 Change Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Current Password"
            secureTextEntry
            value={currentPw}
            onChangeText={setCurrentPw}
          />
          <TextInput
            style={styles.input}
            placeholder="New Password (min 6 characters)"
            secureTextEntry
            value={newPw}
            onChangeText={setNewPw}
          />
          <TextInput
            style={styles.input}
            placeholder="Confirm New Password"
            secureTextEntry
            value={confirmPw}
            onChangeText={setConfirmPw}
          />
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: COLORS.buyerBlue }, pwBusy && { opacity: 0.7 }]}
            onPress={handleChangePassword}
            disabled={pwBusy}
          >
            {pwBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Update Password</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '900', color: COLORS.text, marginBottom: 10 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  verifyBtn: {
    marginTop: 8, backgroundColor: COLORS.buyerSoft, borderWidth: 1, borderColor: COLORS.buyerBorder,
    paddingVertical: 9, borderRadius: 10, alignItems: 'center',
  },
  verifyText: { color: COLORS.buyerBlue, fontWeight: '800', fontSize: 12 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  statBox: {
    flex: 1, minWidth: '45%', backgroundColor: '#f8fafc', borderRadius: 10, padding: 10,
    borderWidth: 1, borderColor: COLORS.border, alignItems: 'center',
  },
  statVal: { fontSize: 18, fontWeight: '900', color: COLORS.primaryDeep },
  statLbl: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted, textTransform: 'capitalize', marginTop: 2 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginTop: 8, marginBottom: 4 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: COLORS.text, marginTop: 4,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 14,
  },
  primaryBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
