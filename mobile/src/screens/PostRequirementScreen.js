import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { COLORS, SHADOW } from '../theme/theme';

const CATEGORIES = ['Vegetables', 'Fruits', 'Grains & Pulses', 'Spices & Herbs', 'Flowers'];

export default function PostRequirementScreen() {
  const [requirements, setRequirements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [cropName, setCropName] = useState('');
  const [category, setCategory] = useState('Vegetables');
  const [qty, setQty] = useState('100');
  const [targetPrice, setTargetPrice] = useState('');
  const [district, setDistrict] = useState('Chennai');
  const [notes, setNotes] = useState('');

  const loadRequirements = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/buyer/requirements');
      setRequirements(res.requirements || []);
    } catch (e) {
      Alert.alert('Load Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRequirements();
  }, [loadRequirements]);

  async function handlePost() {
    if (!cropName.trim() || !qty || !district.trim()) {
      Alert.alert('Missing Fields', 'Enter crop name, required quantity (kg), and district.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest('/api/mobile/buyer/requirements', {
        method: 'POST',
        body: {
          crop_name: cropName.trim(),
          category,
          required_quantity: Number(qty),
          target_price: targetPrice ? Number(targetPrice) : null,
          district: district.trim(),
          notes: notes.trim(),
        },
      });
      setCropName('');
      setTargetPrice('');
      setNotes('');
      Alert.alert('✅ Requirement Posted!', res.message || 'Nearby farmers can now view and contact you.');
      loadRequirements();
    } catch (e) {
      Alert.alert('Post Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  function confirmDelete(reqItem) {
    Alert.alert('Remove Requirement?', `Delete your requirement for ${reqItem.crop_name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/mobile/buyer/requirements/${reqItem.id}`, { method: 'DELETE' });
            loadRequirements();
          } catch (e) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadRequirements(); }} />}
      >
        <View style={[styles.card, SHADOW]}>
          <Text style={styles.title}>➕ Post Procurement Requirement</Text>
          <Text style={styles.sub}>
            Tell Tamil Nadu farmers what produce you need — farmers with matching harvests will reach out directly.
          </Text>

          <Text style={styles.label}>Crop / Produce Needed *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Fresh Country Tomatoes, Small Onions"
            value={cropName}
            onChangeText={setCropName}
          />

          <Text style={styles.label}>Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
            {CATEGORIES.map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.chip, category === c && styles.chipActive]}
                onPress={() => setCategory(c)}
              >
                <Text style={[styles.chipText, category === c && { color: '#fff' }]}>{c}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Quantity (kg) *</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                placeholder="100"
                value={qty}
                onChangeText={setQty}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Target Price (₹/kg)</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                placeholder="Optional"
                value={targetPrice}
                onChangeText={setTargetPrice}
              />
            </View>
          </View>

          <Text style={styles.label}>Delivery / Pickup District *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Chennai, Coimbatore, Madurai"
            value={district}
            onChangeText={setDistrict}
          />

          <Text style={styles.label}>Quality / Delivery Notes</Text>
          <TextInput
            style={[styles.input, { height: 70, textAlignVertical: 'top' }]}
            multiline
            placeholder="Grade preference, delivery timing, packaging..."
            value={notes}
            onChangeText={setNotes}
          />

          <TouchableOpacity
            style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
            onPress={handlePost}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitText}>➕ Publish Requirement</Text>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>📋 Your Active Requirements ({requirements.length})</Text>
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.buyerBlue} style={{ marginTop: 20 }} />
        ) : requirements.length === 0 ? (
          <Text style={styles.empty}>You haven't posted any buying requirements yet.</Text>
        ) : (
          requirements.map((r) => (
            <View key={r.id} style={[styles.card, SHADOW]}>
              <View style={styles.rowBetween}>
                <Text style={styles.reqTitle}>{r.crop_name}</Text>
                <View style={styles.statusPill}>
                  <Text style={styles.statusText}>{r.status || 'Active'}</Text>
                </View>
              </View>
              <Text style={styles.meta}>
                ⚖️ {r.required_quantity} {r.unit || 'kg'}
                {r.target_price ? ` • Target ₹${r.target_price}/${r.unit || 'kg'}` : ''}
              </Text>
              <Text style={styles.meta}>📍 {r.district} ({r.category})</Text>
              {!!r.notes && <Text style={styles.meta}>📝 {r.notes}</Text>}

              <TouchableOpacity style={styles.delBtn} onPress={() => confirmDelete(r)}>
                <Text style={styles.delText}>🗑️ Remove Requirement</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 3, marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.text, marginTop: 6, marginBottom: 4 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: COLORS.text, marginBottom: 6,
  },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipActive: { backgroundColor: COLORS.buyerBlue },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  submitBtn: {
    backgroundColor: COLORS.buyerBlue, paddingVertical: 13, borderRadius: 12,
    alignItems: 'center', marginTop: 10,
  },
  submitText: { color: '#fff', fontSize: 14, fontWeight: '900' },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: COLORS.text, marginBottom: 10, marginTop: 4 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 20, fontSize: 13 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  reqTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, flex: 1, marginRight: 8 },
  statusPill: {
    backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder,
    paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999,
  },
  statusText: { fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  delBtn: {
    marginTop: 10, alignSelf: 'flex-start', backgroundColor: COLORS.dangerSoft,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8,
  },
  delText: { fontSize: 12, fontWeight: '800', color: COLORS.danger },
});
